import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, computed, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, tap, throwError } from 'rxjs';

/** Modelo de ROL_DOCENTE (diccionario IDO_SATT) sin campos de auditoría. */
export interface TeacherRoleDto {
  id: string;
  name: string;
  active: boolean;
}

export interface CreateTeacherRoleDto {
  name: string;
}

export interface UpdateTeacherRoleDto {
  name: string;
  active: boolean;
}

export interface TeacherRolesRepository {
  list(): Observable<TeacherRoleDto[]>;
  create(payload: CreateTeacherRoleDto): Observable<TeacherRoleDto>;
  update(id: string, payload: UpdateTeacherRoleDto): Observable<TeacherRoleDto>;
  setActive(id: string, active: boolean): Observable<TeacherRoleDto>;
  delete(id: string): Observable<void>;
}

export const TEACHER_ROLES_REPOSITORY = new InjectionToken<TeacherRolesRepository>('TEACHER_ROLES_REPOSITORY');
const TEACHER_ROLES_API_ENDPOINT = new InjectionToken<string>('TEACHER_ROLES_API_ENDPOINT');
const TEACHER_ROLES_STORAGE_KEY = 'satt-rol-docente';

const seedRoles = (): TeacherRoleDto[] => [
  { id: 'rol-docente-asesor', name: 'Asesor', active: true },
  { id: 'rol-docente-revisor', name: 'Revisor', active: true },
  { id: 'rol-docente-jurado', name: 'Jurado', active: true },
  { id: 'rol-docente-miembro-ciei', name: 'Miembro CIEI', active: true },
];

@Injectable({ providedIn: 'root' })
export class TeacherRolesService {
  private readonly repository = inject(TEACHER_ROLES_REPOSITORY);

  /** Copia reactiva del catálogo para alimentar selectores de otros mantenimientos. */
  readonly roles = signal<TeacherRoleDto[]>([]);
  readonly activeRoles = computed(() => this.roles().filter((role) => role.active));

  list(): Observable<TeacherRoleDto[]> {
    return this.repository.list().pipe(tap((rows) => this.roles.set(rows)));
  }
  create(payload: CreateTeacherRoleDto): Observable<TeacherRoleDto> { return this.repository.create(payload); }
  update(id: string, payload: UpdateTeacherRoleDto): Observable<TeacherRoleDto> { return this.repository.update(id, payload); }
  setActive(id: string, active: boolean): Observable<TeacherRoleDto> { return this.repository.setActive(id, active); }
  delete(id: string): Observable<void> { return this.repository.delete(id); }
}

@Injectable()
export class MockTeacherRolesRepository implements TeacherRolesRepository {
  private memoryRows: TeacherRoleDto[] = seedRoles();

  list(): Observable<TeacherRoleDto[]> {
    return this.run(() => this.readRows());
  }

  create(payload: CreateTeacherRoleDto): Observable<TeacherRoleDto> {
    return this.run(() => {
      const rows = this.readRows();
      const name = this.normalizeName(payload.name, rows);
      const row: TeacherRoleDto = { id: this.nextId(rows), name, active: true };
      this.writeRows([...rows, row]);
      return { ...row };
    });
  }

  update(id: string, payload: UpdateTeacherRoleDto): Observable<TeacherRoleDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      const name = this.normalizeName(payload.name, rows, id);
      const updated = { ...rows[index], name, active: payload.active };
      rows[index] = updated;
      this.writeRows(rows);
      return { ...updated };
    });
  }

  setActive(id: string, active: boolean): Observable<TeacherRoleDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      const updated = { ...rows[index], active };
      rows[index] = updated;
      this.writeRows(rows);
      return { ...updated };
    });
  }

  delete(id: string): Observable<void> {
    return this.run(() => {
      const rows = this.readRows();
      this.indexOf(rows, id);
      this.writeRows(rows.filter((row) => row.id !== id));
    });
  }

  private run<T>(operation: () => T): Observable<T> {
    return defer(() => of(operation()));
  }

  private indexOf(rows: TeacherRoleDto[], id: string): number {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) throw new Error('No se encontró el rol docente solicitado.');
    return index;
  }

  private readRows(): TeacherRoleDto[] {
    if (typeof localStorage === 'undefined') return this.memoryRows.map((row) => ({ ...row }));

    let stored: string | null;
    try {
      stored = localStorage.getItem(TEACHER_ROLES_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer el catálogo local de roles docentes.');
    }
    if (stored === null) {
      this.memoryRows = seedRoles();
      this.writeRows(this.memoryRows);
      return this.memoryRows.map((row) => ({ ...row }));
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('El catálogo local de roles docentes contiene datos inválidos.');
    }
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isRow(row))) {
      throw new Error('El catálogo local de roles docentes no coincide con el modelo esperado.');
    }
    this.memoryRows = parsed.map((row) => ({ ...row }));
    return this.memoryRows.map((row) => ({ ...row }));
  }

  private writeRows(rows: TeacherRoleDto[]): void {
    this.memoryRows = rows.map((row) => ({ ...row }));
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(TEACHER_ROLES_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar el catálogo local de roles docentes.');
    }
  }

  private normalizeName(name: string, rows: TeacherRoleDto[], ignoreId?: string): string {
    const normalized = name.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error('El nombre del rol docente es obligatorio.');
    if (normalized.length > 100) throw new Error('El nombre del rol docente no puede superar los 100 caracteres.');
    const key = normalized.toLocaleLowerCase();
    if (rows.some((row) => row.id !== ignoreId && row.name.trim().toLocaleLowerCase() === key)) {
      throw new Error('Ya existe un rol docente con ese nombre.');
    }
    return normalized;
  }

  private nextId(rows: TeacherRoleDto[]): string {
    const ids = new Set(rows.map((row) => row.id));
    const prefix = `rol-docente-${Date.now()}`;
    let id = prefix;
    let suffix = 1;
    while (ids.has(id)) id = `${prefix}-${suffix++}`;
    return id;
  }

  private isRow(value: unknown): value is TeacherRoleDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    return typeof row['id'] === 'string'
      && typeof row['name'] === 'string'
      && typeof row['active'] === 'boolean';
  }
}

/** Rol docente tal como lo expone SATT.API (`/api/RolDocente`, tabla `ROL_DOCENTE`). */
interface RolDocenteApi {
  idRol: number;
  nombre: string;
  activo: boolean;
}

interface RolDocenteApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: string[];
}

/** Adaptador de SATT.API: el id es `ID_ROL` como texto; «Eliminar» deja el rol inactivo porque la API no borra. */
@Injectable()
export class HttpTeacherRolesRepository implements TeacherRolesRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(TEACHER_ROLES_API_ENDPOINT).replace(/\/$/, '');
  private rows: TeacherRoleDto[] = [];

  constructor() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(TEACHER_ROLES_STORAGE_KEY);
    } catch {
      // Sin acceso al almacenamiento local no hay copia antigua que limpiar.
    }
  }

  list(): Observable<TeacherRoleDto[]> {
    return this.http.get<RolDocenteApiResponse<RolDocenteApi[]>>(this.endpoint).pipe(
      map((response) => {
        this.rows = (response.data ?? []).map((row) => this.toDto(row));
        return this.rows.map((row) => ({ ...row }));
      }),
      catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudieron cargar los roles docentes.'))),
    );
  }

  create(payload: CreateTeacherRoleDto): Observable<TeacherRoleDto> {
    return defer(() => this.save('POST', this.endpoint, { nombre: this.normalizeName(payload.name), activo: true },
      'No se pudo crear el rol docente.'));
  }

  update(id: string, payload: UpdateTeacherRoleDto): Observable<TeacherRoleDto> {
    return defer(() => {
      this.current(id);
      return this.save('PUT', this.urlFor(id), { nombre: this.normalizeName(payload.name, id), activo: payload.active },
        'No se pudo actualizar el rol docente.');
    });
  }

  setActive(id: string, active: boolean): Observable<TeacherRoleDto> {
    return defer(() => this.save('PUT', this.urlFor(id), { nombre: this.current(id).name, activo: active },
      'No se pudo cambiar el estado del rol docente.'));
  }

  delete(id: string): Observable<void> {
    return defer(() => {
      const current = this.current(id);
      // La API no borra: DELETE inactiva y rechaza un rol que ya está inactivo.
      if (!current.active) return of(undefined);
      return this.http.delete<RolDocenteApiResponse<boolean>>(this.urlFor(id)).pipe(
        map(() => undefined),
        catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudo eliminar el rol docente.'))),
      );
    });
  }

  private save(method: 'POST' | 'PUT', url: string, body: { nombre: string; activo: boolean }, fallback: string): Observable<TeacherRoleDto> {
    return this.http.request<RolDocenteApiResponse<RolDocenteApi>>(method, url, { body }).pipe(
      map((response) => {
        const row = this.toDto(response.data);
        this.rows = [...this.rows.filter((item) => item.id !== row.id), row];
        return { ...row };
      }),
      catchError((error: unknown) => throwError(() => this.toError(error, fallback))),
    );
  }

  private current(id: string): TeacherRoleDto {
    const row = this.rows.find((item) => item.id === id);
    if (!row) throw new Error('No se encontró el rol docente solicitado.');
    return row;
  }

  private normalizeName(name: string, ignoreId?: string): string {
    const normalized = name.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error('El nombre del rol docente es obligatorio.');
    if (normalized.length > 100) throw new Error('El nombre del rol docente no puede superar los 100 caracteres.');
    const key = normalized.toLocaleLowerCase();
    if (this.rows.some((row) => row.id !== ignoreId && row.name.trim().toLocaleLowerCase() === key)) {
      throw new Error('Ya existe un rol docente con ese nombre.');
    }
    return normalized;
  }

  private toDto(row: RolDocenteApi): TeacherRoleDto {
    return { id: String(row.idRol), name: row.nombre, active: row.activo };
  }

  private urlFor(id: string): string {
    return `${this.endpoint}/${encodeURIComponent(id)}`;
  }

  private toError(error: unknown, fallback: string): Error {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<RolDocenteApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return new Error(details ? `${body.message} ${details}` : body.message);
      if (error.status === 0) return new Error(`${fallback} Verifica que SATT.API esté en ejecución.`);
    }
    return error instanceof Error && error.message ? error : new Error(fallback);
  }
}

export function provideMockTeacherRolesRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TEACHER_ROLES_REPOSITORY, useClass: MockTeacherRolesRepository },
  ]);
}

export function provideHttpTeacherRolesRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de roles docentes.');
  return makeEnvironmentProviders([
    provideHttpClient(),
    { provide: TEACHER_ROLES_API_ENDPOINT, useValue: endpoint },
    { provide: TEACHER_ROLES_REPOSITORY, useClass: HttpTeacherRolesRepository },
  ]);
}
