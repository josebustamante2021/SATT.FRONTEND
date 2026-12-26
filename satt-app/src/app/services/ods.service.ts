import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, computed, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, switchMap, tap, throwError } from 'rxjs';

/** Modelo de ODS (Objetivos de Desarrollo Sostenible) sin campos de auditoría ni de seguridad. */
export interface OdsDto {
  id: string;
  name: string;
  active: boolean;
}

export interface CreateOdsDto {
  name: string;
}

export interface UpdateOdsDto {
  name: string;
  active: boolean;
}

export interface OdsRepository {
  list(): Observable<OdsDto[]>;
  create(payload: CreateOdsDto): Observable<OdsDto>;
  update(id: string, payload: UpdateOdsDto): Observable<OdsDto>;
  setActive(id: string, active: boolean): Observable<OdsDto>;
  delete(id: string): Observable<void>;
}

export const ODS_REPOSITORY = new InjectionToken<OdsRepository>('ODS_REPOSITORY');
const ODS_API_ENDPOINT = new InjectionToken<string>('ODS_API_ENDPOINT');
const ODS_STORAGE_KEY = 'satt-ods';

const odsNames = [
  'Fin de la pobreza', 'Hambre cero', 'Salud y bienestar', 'Educación de calidad', 'Igualdad de género',
  'Agua limpia y saneamiento', 'Energía asequible y no contaminante', 'Trabajo decente y crecimiento económico',
  'Industria, innovación e infraestructura', 'Reducción de las desigualdades', 'Ciudades y comunidades sostenibles',
  'Producción y consumo responsables', 'Acción por el clima', 'Vida submarina', 'Vida de ecosistemas terrestres',
  'Paz, justicia e instituciones sólidas', 'Alianzas para lograr los objetivos',
];
const seedOds = (): OdsDto[] => odsNames.map((name, index) => ({ id: `ods-${index + 1}`, name, active: true }));

@Injectable({ providedIn: 'root' })
export class OdsService {
  private readonly repository = inject(ODS_REPOSITORY);

  /** Copia reactiva del catálogo para alimentar selectores de otros mantenimientos. */
  readonly items = signal<OdsDto[]>([]);
  readonly activeOds = computed(() => this.items().filter((item) => item.active));

  list(): Observable<OdsDto[]> {
    return this.repository.list().pipe(tap((rows) => this.items.set(rows)));
  }
  create(payload: CreateOdsDto): Observable<OdsDto> { return this.repository.create(payload); }
  update(id: string, payload: UpdateOdsDto): Observable<OdsDto> { return this.repository.update(id, payload); }
  setActive(id: string, active: boolean): Observable<OdsDto> { return this.repository.setActive(id, active); }
  delete(id: string): Observable<void> { return this.repository.delete(id); }
}

@Injectable()
export class MockOdsRepository implements OdsRepository {
  private memoryRows: OdsDto[] = seedOds();

  list(): Observable<OdsDto[]> {
    return this.run(() => this.readRows());
  }

  create(payload: CreateOdsDto): Observable<OdsDto> {
    return this.run(() => {
      const rows = this.readRows();
      const name = this.normalizeName(payload.name, rows);
      const row: OdsDto = { id: this.nextId(rows), name, active: true };
      this.writeRows([...rows, row]);
      return { ...row };
    });
  }

  update(id: string, payload: UpdateOdsDto): Observable<OdsDto> {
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

  setActive(id: string, active: boolean): Observable<OdsDto> {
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

  private indexOf(rows: OdsDto[], id: string): number {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) throw new Error('No se encontró el ODS solicitado.');
    return index;
  }

  private readRows(): OdsDto[] {
    if (typeof localStorage === 'undefined') return this.memoryRows.map((row) => ({ ...row }));

    let stored: string | null;
    try {
      stored = localStorage.getItem(ODS_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer el catálogo local de ODS.');
    }
    if (stored === null) {
      this.memoryRows = seedOds();
      this.writeRows(this.memoryRows);
      return this.memoryRows.map((row) => ({ ...row }));
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('El catálogo local de ODS contiene datos inválidos.');
    }
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isRow(row))) {
      throw new Error('El catálogo local de ODS no coincide con el modelo esperado.');
    }
    this.memoryRows = parsed.map((row) => ({ ...row }));
    return this.memoryRows.map((row) => ({ ...row }));
  }

  private writeRows(rows: OdsDto[]): void {
    this.memoryRows = rows.map((row) => ({ ...row }));
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(ODS_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar el catálogo local de ODS.');
    }
  }

  private normalizeName(name: string, rows: OdsDto[], ignoreId?: string): string {
    const normalized = name.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error('El nombre del ODS es obligatorio.');
    if (normalized.length > 100) throw new Error('El nombre del ODS no puede superar los 100 caracteres.');
    const key = normalized.toLocaleLowerCase();
    if (rows.some((row) => row.id !== ignoreId && row.name.trim().toLocaleLowerCase() === key)) {
      throw new Error('Ya existe un ODS con ese nombre.');
    }
    return normalized;
  }

  private nextId(rows: OdsDto[]): string {
    const ids = new Set(rows.map((row) => row.id));
    const prefix = `ods-${Date.now()}`;
    let id = prefix;
    let suffix = 1;
    while (ids.has(id)) id = `${prefix}-${suffix++}`;
    return id;
  }

  private isRow(value: unknown): value is OdsDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    return typeof row['id'] === 'string'
      && typeof row['name'] === 'string'
      && typeof row['active'] === 'boolean';
  }
}

/** Registro de `/api/Ods` (OdsResponseDto); NUMERO es único entre 1 y 17. */
interface OdsApiDto {
  idOds: number;
  numero: number;
  nombre: string;
  activo: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors?: string[];
}

@Injectable()
export class HttpOdsRepository implements OdsRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(ODS_API_ENDPOINT);

  list(): Observable<OdsDto[]> {
    return this.unwrap(this.http.get<ApiResponse<OdsApiDto[]>>(this.endpoint), 'No se pudo cargar el catálogo de ODS.').pipe(
      map((rows) => {
        // El catálogo vive en SATT.API: se descarta la copia local anterior.
        try { localStorage.removeItem(ODS_STORAGE_KEY); } catch { /* Sin almacenamiento local disponible. */ }
        return [...rows].sort((a, b) => a.numero - b.numero).map((row) => this.toOds(row));
      }),
    );
  }

  /** La pantalla no captura el número: se asigna el primer número libre del 1 al 17. */
  create(payload: CreateOdsDto): Observable<OdsDto> {
    return this.unwrap(this.http.get<ApiResponse<OdsApiDto[]>>(this.endpoint), 'No se pudo cargar el catálogo de ODS.').pipe(
      switchMap((rows) => {
        const used = new Set(rows.map((row) => row.numero));
        const numero = Array.from({ length: 17 }, (_, index) => index + 1).find((value) => !used.has(value));
        if (this.isDuplicate(rows, payload.name)) return throwError(() => new Error('Ya existe un ODS con ese nombre.'));
        if (numero === undefined) {
          return throwError(() => new Error('Ya están registrados los 17 ODS. Modifica o reactiva uno existente.'));
        }
        return this.unwrap(
          this.http.post<ApiResponse<OdsApiDto>>(this.endpoint, { numero, nombre: payload.name.trim(), activo: true }),
          'No se pudo crear el ODS.',
        );
      }),
      map((row) => this.toOds(row)),
    );
  }

  update(id: string, payload: UpdateOdsDto): Observable<OdsDto> {
    return this.save(id, (row) => ({ numero: row.numero, nombre: payload.name.trim(), activo: payload.active }), payload.name);
  }

  setActive(id: string, active: boolean): Observable<OdsDto> {
    return this.save(id, (row) => ({ numero: row.numero, nombre: row.nombre, activo: active }));
  }

  /** SATT.API no borra: DELETE deja el ODS inactivo. */
  delete(id: string): Observable<void> {
    return this.unwrap(this.http.delete<ApiResponse<boolean>>(this.urlFor(id)), 'No se pudo eliminar el ODS.').pipe(map(() => undefined));
  }

  /** Lee el registro actual para conservar el número al guardar. */
  private save(id: string, body: (row: OdsApiDto) => Omit<OdsApiDto, 'idOds'>, name?: string): Observable<OdsDto> {
    return this.unwrap(this.http.get<ApiResponse<OdsApiDto[]>>(this.endpoint), 'No se pudo cargar el catálogo de ODS.').pipe(
      switchMap((rows) => {
        const row = rows.find((item) => String(item.idOds) === id);
        if (!row) return throwError(() => new Error('No se encontró el ODS solicitado.'));
        if (name !== undefined && this.isDuplicate(rows, name, row.idOds)) return throwError(() => new Error('Ya existe un ODS con ese nombre.'));
        return this.unwrap(this.http.put<ApiResponse<OdsApiDto>>(this.urlFor(id), body(row)), 'No se pudo actualizar el ODS.');
      }),
      map((row) => this.toOds(row)),
    );
  }

  private isDuplicate(rows: OdsApiDto[], name: string, ignoreId?: number): boolean {
    const key = name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    return rows.some((row) => row.idOds !== ignoreId && row.nombre.trim().replace(/\s+/g, ' ').toLocaleLowerCase() === key);
  }

  private toOds(row: OdsApiDto): OdsDto {
    return { id: String(row.idOds), name: row.nombre, active: row.activo };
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

export function provideMockOdsRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: ODS_REPOSITORY, useClass: MockOdsRepository },
  ]);
}

export function provideHttpOdsRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de ODS.');
  return makeEnvironmentProviders([
    provideHttpClient(),
    { provide: ODS_API_ENDPOINT, useValue: endpoint },
    { provide: ODS_REPOSITORY, useClass: HttpOdsRepository },
  ]);
}
