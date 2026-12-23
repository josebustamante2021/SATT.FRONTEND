import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, switchMap, tap, throwError } from 'rxjs';

export interface ButtonDto {
  id: string;
  description: string;
  active: boolean;
}

export interface CreateButtonDto {
  description: string;
}

export interface UpdateButtonDto {
  description: string;
  active: boolean;
}

export interface ButtonsRepository {
  list(): Observable<ButtonDto[]>;
  create(payload: CreateButtonDto): Observable<ButtonDto>;
  update(id: string, payload: UpdateButtonDto): Observable<ButtonDto>;
  setActive(id: string, active: boolean): Observable<ButtonDto>;
  delete(id: string): Observable<void>;
}

export const BUTTONS_REPOSITORY = new InjectionToken<ButtonsRepository>('BUTTONS_REPOSITORY');
const BUTTONS_API_ENDPOINT = new InjectionToken<string>('BUTTONS_API_ENDPOINT');
const BUTTONS_STORAGE_KEY = 'satt-buttons';
const BUTTONS_SEED_KEY = 'satt-buttons-seed-v1';
/** Botones base del sistema: se registran una sola vez en el catálogo local; luego se administran en `/configuracion/botones`. */
const DEFAULT_BUTTON_DESCRIPTIONS = ['Consultar', 'Crear', 'Editar', 'Eliminar', 'Inactivar', 'Enviar notificaciones por expediente', 'Asignar revisor', 'Revisar'];

@Injectable({ providedIn: 'root' })
export class ButtonsService {
  private readonly repository = inject(BUTTONS_REPOSITORY);

  /** Copia reactiva del catálogo (null hasta cargarlo): permisos y pantallas la usan para no ofrecer botones inexistentes o inactivos. */
  readonly items = signal<ButtonDto[] | null>(null);

  constructor() { this.refresh(); }

  refresh(): void { this.repository.list().subscribe({ next: (rows) => this.items.set(rows), error: () => undefined }); }

  list(): Observable<ButtonDto[]> { return this.repository.list().pipe(tap((rows) => this.items.set(rows))); }
  create(payload: CreateButtonDto): Observable<ButtonDto> { return this.repository.create(payload).pipe(tap(() => this.refresh())); }
  update(id: string, payload: UpdateButtonDto): Observable<ButtonDto> { return this.repository.update(id, payload).pipe(tap(() => this.refresh())); }
  setActive(id: string, active: boolean): Observable<ButtonDto> { return this.repository.setActive(id, active).pipe(tap(() => this.refresh())); }
  delete(id: string): Observable<void> { return this.repository.delete(id).pipe(tap(() => this.refresh())); }
}

@Injectable()
export class MockButtonsRepository implements ButtonsRepository {
  private memoryRows: ButtonDto[] = [];

  list(): Observable<ButtonDto[]> {
    return this.run(() => this.readRows());
  }

  create(payload: CreateButtonDto): Observable<ButtonDto> {
    return this.run(() => {
      const description = this.normalizeDescription(payload.description);
      const rows = this.readRows();
      const row: ButtonDto = { id: this.nextId(rows), description, active: true };
      this.writeRows([...rows, row]);
      return { ...row };
    });
  }

  update(id: string, payload: UpdateButtonDto): Observable<ButtonDto> {
    return this.run(() => {
      const description = this.normalizeDescription(payload.description);
      const rows = this.readRows();
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) throw new Error('No se encontró el botón solicitado.');
      const updated = { ...rows[index], description, active: payload.active };
      rows[index] = updated;
      this.writeRows(rows);
      return { ...updated };
    });
  }

  setActive(id: string, active: boolean): Observable<ButtonDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) throw new Error('No se encontró el botón solicitado.');
      const updated = { ...rows[index], active };
      rows[index] = updated;
      this.writeRows(rows);
      return { ...updated };
    });
  }

  delete(id: string): Observable<void> {
    return this.run(() => {
      const rows = this.readRows();
      if (!rows.some((row) => row.id === id)) throw new Error('No se encontró el botón solicitado.');
      this.writeRows(rows.filter((row) => row.id !== id));
    });
  }

  private run<T>(operation: () => T): Observable<T> {
    return defer(() => of(operation()));
  }

  private readRows(): ButtonDto[] {
    if (typeof localStorage === 'undefined') return this.memoryRows.map((row) => ({ ...row }));

    let stored: string | null;
    try {
      stored = localStorage.getItem(BUTTONS_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer el catálogo local de botones.');
    }
    if (stored === null) {
      this.memoryRows = [];
      return this.seedDefaults([]);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('El catálogo local de botones contiene datos inválidos.');
    }
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isButtonDto(row))) {
      throw new Error('El catálogo local de botones no coincide con el modelo esperado.');
    }
    this.memoryRows = parsed.map((row) => ({ ...row }));
    return this.seedDefaults(this.memoryRows).map((row) => ({ ...row }));
  }

  /** Agrega una sola vez los botones base que falten; si luego se eliminan o inactivan, no se reponen. */
  private seedDefaults(rows: ButtonDto[]): ButtonDto[] {
    try {
      if (localStorage.getItem(BUTTONS_SEED_KEY)) return rows;
      const key = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase();
      const next = [...rows];
      for (const description of DEFAULT_BUTTON_DESCRIPTIONS) {
        if (!next.some((row) => key(row.description) === key(description))) next.push({ id: this.nextId(next), description, active: true });
      }
      localStorage.setItem(BUTTONS_STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(BUTTONS_SEED_KEY, '1');
      this.memoryRows = next.map((row) => ({ ...row }));
      return next;
    } catch {
      return rows;
    }
  }

  private writeRows(rows: ButtonDto[]): void {
    this.memoryRows = rows.map((row) => ({ ...row }));
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(BUTTONS_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar el catálogo local de botones.');
    }
  }

  private normalizeDescription(description: string): string {
    const normalized = description.trim();
    if (!normalized) throw new Error('La descripción del botón es obligatoria.');
    return normalized;
  }

  private nextId(rows: ButtonDto[]): string {
    const ids = new Set(rows.map((row) => row.id));
    const prefix = `button-${Date.now()}`;
    let id = prefix;
    let suffix = 1;
    while (ids.has(id)) id = `${prefix}-${suffix++}`;
    return id;
  }

  private isButtonDto(value: unknown): value is ButtonDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    return typeof row['id'] === 'string'
      && typeof row['description'] === 'string'
      && typeof row['active'] === 'boolean';
  }
}

/** Botón tal como lo devuelve SATT.API (BotonResponseDto). */
interface BotonApiDto {
  idBoton: number;
  descripcion: string;
  activo: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: string[];
}

/**
 * Adaptador para SATT.API (`/api/Boton`, tabla IDO_SATT.BOTONES).
 * La API no tiene PATCH ni borrado físico: activar/inactivar se hace con PUT (descripción + estado)
 * y DELETE deja el botón inactivo (ACTIVO = 0).
 */
@Injectable()
export class HttpButtonsRepository implements ButtonsRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(BUTTONS_API_ENDPOINT);

  list(): Observable<ButtonDto[]> {
    return this.unwrap(this.http.get<ApiResponse<BotonApiDto[]>>(this.endpoint), 'No se pudo cargar el catálogo de botones.')
      .pipe(map((rows) => rows.map((row) => this.toButton(row))));
  }

  create(payload: CreateButtonDto): Observable<ButtonDto> {
    return this.unwrap(this.http.post<ApiResponse<BotonApiDto>>(this.endpoint, { descripcion: payload.description.trim(), activo: true }), 'No se pudo crear el botón.')
      .pipe(map((row) => this.toButton(row)));
  }

  update(id: string, payload: UpdateButtonDto): Observable<ButtonDto> {
    return this.unwrap(this.http.put<ApiResponse<BotonApiDto>>(this.urlFor(id), { descripcion: payload.description.trim(), activo: payload.active }), 'No se pudo actualizar el botón.')
      .pipe(map((row) => this.toButton(row)));
  }

  setActive(id: string, active: boolean): Observable<ButtonDto> {
    return this.unwrap(this.http.get<ApiResponse<BotonApiDto>>(this.urlFor(id)), 'No se encontró el botón solicitado.')
      .pipe(switchMap((row) => this.update(id, { description: row.descripcion, active })));
  }

  delete(id: string): Observable<void> {
    return this.unwrap(this.http.delete<ApiResponse<boolean>>(this.urlFor(id)), 'No se pudo eliminar el botón.')
      .pipe(map(() => undefined));
  }

  private toButton(row: BotonApiDto): ButtonDto {
    return { id: String(row.idBoton), description: row.descripcion, active: row.activo };
  }

  /** Extrae `data` y convierte las respuestas de error de la API en Error con su mensaje. */
  private unwrap<T>(request: Observable<ApiResponse<T>>, fallback: string): Observable<T> {
    return request.pipe(
      map((response) => {
        if (!response.success || response.data === null) throw new Error(response.message || fallback);
        return response.data;
      }),
      catchError((error: unknown) => throwError(() => new Error(this.errorMessage(error, fallback)))),
    );
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'No se pudo conectar con SATT.API. Verifica que el backend esté activo en http://localhost:5292.';
      const body = error.error as Partial<ApiResponse<unknown>> | null;
      const detail = [body?.message, ...(body?.errors ?? [])].filter((value): value is string => !!value).join(' ');
      return detail || fallback;
    }
    return error instanceof Error ? error.message : fallback;
  }

  private urlFor(id: string): string {
    return `${this.endpoint.replace(/\/$/, '')}/${encodeURIComponent(id)}`;
  }
}

export function provideMockButtonsRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: BUTTONS_REPOSITORY, useClass: MockButtonsRepository },
  ]);
}

export function provideHttpButtonsRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de botones.');
  // HttpClient ya lo provee app.config.ts (provideHttpClient).
  return makeEnvironmentProviders([
    { provide: BUTTONS_API_ENDPOINT, useValue: endpoint },
    { provide: BUTTONS_REPOSITORY, useClass: HttpButtonsRepository },
  ]);
}
