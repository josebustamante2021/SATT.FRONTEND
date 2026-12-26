import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, computed, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, switchMap, tap, throwError } from 'rxjs';

/** Modelo de ENMIENDA sin campos de auditoría ni de seguridad. */
export interface AmendmentDto {
  id: string;
  type: string;
  active: boolean;
}

export interface CreateAmendmentDto {
  type: string;
}

export interface UpdateAmendmentDto {
  type: string;
  active: boolean;
}

export interface AmendmentsRepository {
  list(): Observable<AmendmentDto[]>;
  create(payload: CreateAmendmentDto): Observable<AmendmentDto>;
  update(id: string, payload: UpdateAmendmentDto): Observable<AmendmentDto>;
  setActive(id: string, active: boolean): Observable<AmendmentDto>;
  delete(id: string): Observable<void>;
}

export const AMENDMENTS_REPOSITORY = new InjectionToken<AmendmentsRepository>('AMENDMENTS_REPOSITORY');
const AMENDMENTS_API_ENDPOINT = new InjectionToken<string>('AMENDMENTS_API_ENDPOINT');
const AMENDMENTS_STORAGE_KEY = 'satt-enmiendas';

const amendmentTypes = [
  'Cambio de título', 'Cambio de objetivos', 'Cambio de metodología', 'Cambio de población o muestra',
  'Cambio de instrumentos', 'Cambio de asesor', 'Ampliación de plazo',
];
const seedAmendments = (): AmendmentDto[] => amendmentTypes.map((type, index) => ({ id: `enmienda-${index + 1}`, type, active: true }));

@Injectable({ providedIn: 'root' })
export class AmendmentsService {
  private readonly repository = inject(AMENDMENTS_REPOSITORY);

  /** Copia reactiva del catálogo para alimentar selectores de otros mantenimientos. */
  readonly items = signal<AmendmentDto[]>([]);
  readonly activeAmendments = computed(() => this.items().filter((item) => item.active));

  list(): Observable<AmendmentDto[]> {
    return this.repository.list().pipe(tap((rows) => this.items.set(rows)));
  }
  create(payload: CreateAmendmentDto): Observable<AmendmentDto> { return this.repository.create(payload); }
  update(id: string, payload: UpdateAmendmentDto): Observable<AmendmentDto> { return this.repository.update(id, payload); }
  setActive(id: string, active: boolean): Observable<AmendmentDto> { return this.repository.setActive(id, active); }
  delete(id: string): Observable<void> { return this.repository.delete(id); }
}

@Injectable()
export class MockAmendmentsRepository implements AmendmentsRepository {
  private memoryRows: AmendmentDto[] = seedAmendments();

  list(): Observable<AmendmentDto[]> {
    return this.run(() => this.readRows());
  }

  create(payload: CreateAmendmentDto): Observable<AmendmentDto> {
    return this.run(() => {
      const rows = this.readRows();
      const type = this.normalizeName(payload.type, rows);
      const row: AmendmentDto = { id: this.nextId(rows), type, active: true };
      this.writeRows([...rows, row]);
      return { ...row };
    });
  }

  update(id: string, payload: UpdateAmendmentDto): Observable<AmendmentDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      const type = this.normalizeName(payload.type, rows, id);
      const updated = { ...rows[index], type, active: payload.active };
      rows[index] = updated;
      this.writeRows(rows);
      return { ...updated };
    });
  }

  setActive(id: string, active: boolean): Observable<AmendmentDto> {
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

  private indexOf(rows: AmendmentDto[], id: string): number {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) throw new Error('No se encontró la enmienda solicitada.');
    return index;
  }

  private readRows(): AmendmentDto[] {
    if (typeof localStorage === 'undefined') return this.memoryRows.map((row) => ({ ...row }));

    let stored: string | null;
    try {
      stored = localStorage.getItem(AMENDMENTS_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer el catálogo local de enmiendas.');
    }
    if (stored === null) {
      this.memoryRows = seedAmendments();
      this.writeRows(this.memoryRows);
      return this.memoryRows.map((row) => ({ ...row }));
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('El catálogo local de enmiendas contiene datos inválidos.');
    }
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isRow(row))) {
      throw new Error('El catálogo local de enmiendas no coincide con el modelo esperado.');
    }
    this.memoryRows = parsed.map((row) => ({ ...row }));
    return this.memoryRows.map((row) => ({ ...row }));
  }

  private writeRows(rows: AmendmentDto[]): void {
    this.memoryRows = rows.map((row) => ({ ...row }));
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(AMENDMENTS_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar el catálogo local de enmiendas.');
    }
  }

  private normalizeName(type: string, rows: AmendmentDto[], ignoreId?: string): string {
    const normalized = type.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error('El tipo de enmienda es obligatorio.');
    if (normalized.length > 100) throw new Error('El tipo de enmienda no puede superar los 100 caracteres.');
    const key = normalized.toLocaleLowerCase();
    if (rows.some((row) => row.id !== ignoreId && row.type.trim().toLocaleLowerCase() === key)) {
      throw new Error('Ya existe una enmienda con ese tipo.');
    }
    return normalized;
  }

  private nextId(rows: AmendmentDto[]): string {
    const ids = new Set(rows.map((row) => row.id));
    const prefix = `enmienda-${Date.now()}`;
    let id = prefix;
    let suffix = 1;
    while (ids.has(id)) id = `${prefix}-${suffix++}`;
    return id;
  }

  private isRow(value: unknown): value is AmendmentDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    return typeof row['id'] === 'string'
      && typeof row['type'] === 'string'
      && typeof row['active'] === 'boolean';
  }
}

/** Registro de `/api/TipoEnmienda` (TipoEnmiendaResponseDto); CODIGO es el que usa ENMIENDA.TIPO. */
interface TipoEnmiendaApiDto {
  idTipoEnmienda: number;
  codigo: string;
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
export class HttpAmendmentsRepository implements AmendmentsRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(AMENDMENTS_API_ENDPOINT);

  list(): Observable<AmendmentDto[]> {
    return this.unwrap(this.http.get<ApiResponse<TipoEnmiendaApiDto[]>>(this.endpoint), 'No se pudo cargar el catálogo de tipos de enmienda.').pipe(
      map((rows) => {
        // El catálogo vive en SATT.API: se descarta la copia local anterior.
        try { localStorage.removeItem(AMENDMENTS_STORAGE_KEY); } catch { /* Sin almacenamiento local disponible. */ }
        return rows.map((row) => this.toAmendment(row));
      }),
    );
  }

  /** La API genera el código desde el nombre y rechaza nombres repetidos. */
  create(payload: CreateAmendmentDto): Observable<AmendmentDto> {
    return this.unwrap(
      this.http.post<ApiResponse<TipoEnmiendaApiDto>>(this.endpoint, { nombre: payload.type.trim(), activo: true }),
      'No se pudo crear el tipo de enmienda.',
    ).pipe(map((row) => this.toAmendment(row)));
  }

  /** La API conserva el código. */
  update(id: string, payload: UpdateAmendmentDto): Observable<AmendmentDto> {
    return this.unwrap(
      this.http.put<ApiResponse<TipoEnmiendaApiDto>>(this.urlFor(id), { nombre: payload.type.trim(), activo: payload.active }),
      'No se pudo actualizar el tipo de enmienda.',
    ).pipe(map((row) => this.toAmendment(row)));
  }

  setActive(id: string, active: boolean): Observable<AmendmentDto> {
    return this.unwrap(this.http.get<ApiResponse<TipoEnmiendaApiDto>>(this.urlFor(id)), 'No se encontró el tipo de enmienda solicitado.')
      .pipe(switchMap((row) => this.update(id, { type: row.nombre, active })));
  }

  /** SATT.API no borra: DELETE deja el tipo inactivo. */
  delete(id: string): Observable<void> {
    return this.unwrap(this.http.delete<ApiResponse<boolean>>(this.urlFor(id)), 'No se pudo eliminar el tipo de enmienda.').pipe(map(() => undefined));
  }

  private toAmendment(row: TipoEnmiendaApiDto): AmendmentDto {
    return { id: String(row.idTipoEnmienda), type: row.nombre, active: row.activo };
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

export function provideMockAmendmentsRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: AMENDMENTS_REPOSITORY, useClass: MockAmendmentsRepository },
  ]);
}

export function provideHttpAmendmentsRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de enmiendas.');
  return makeEnvironmentProviders([
    provideHttpClient(),
    { provide: AMENDMENTS_API_ENDPOINT, useValue: endpoint },
    { provide: AMENDMENTS_REPOSITORY, useClass: HttpAmendmentsRepository },
  ]);
}
