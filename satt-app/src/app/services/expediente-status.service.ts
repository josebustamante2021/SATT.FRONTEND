import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, computed, inject, makeEnvironmentProviders } from '@angular/core';
import { Observable, catchError, defer, map, of, throwError } from 'rxjs';
import { ProposalWorkflowService } from './proposal-workflow.service';

/** Estado de expediente asociado a 1 o N etapas de `/configuracion/etapas`, sin campos de auditoría ni seguridad. */
export interface ExpedienteStatusDto {
  id: string;
  description: string;
  /** Ids de los registros de etapa (`ModalityStageRecord.id`); cada uno pertenece a una modalidad, que se deduce de la etapa. */
  stageIds: string[];
  /** Posición del estado dentro de cada etapa (independiente por etapa), indexada por id de etapa. */
  orders: Record<string, number>;
  active: boolean;
  /** Anulación lógica: el registro se conserva, pero ya no admite cambios ni cuenta para nuevas configuraciones. */
  voided: boolean;
}

export interface CreateExpedienteStatusDto {
  description: string;
  stageIds: string[];
  /** Posición solicitada por etapa; una posición fuera de rango se ubica al final de esa etapa. */
  orders: Record<string, number>;
}

export interface UpdateExpedienteStatusDto extends CreateExpedienteStatusDto {
  active: boolean;
}

export interface ExpedienteStatusesRepository {
  list(): Observable<ExpedienteStatusDto[]>;
  create(payload: CreateExpedienteStatusDto): Observable<ExpedienteStatusDto>;
  update(id: string, payload: UpdateExpedienteStatusDto): Observable<ExpedienteStatusDto>;
  setActive(id: string, active: boolean): Observable<ExpedienteStatusDto>;
  void(id: string): Observable<ExpedienteStatusDto>;
}

export interface ExpedienteStageOption {
  id: string;
  name: string;
  order: number;
  active: boolean;
  modalityId: string;
  modalityName: string;
}

export const EXPEDIENTE_STATUSES_REPOSITORY = new InjectionToken<ExpedienteStatusesRepository>('EXPEDIENTE_STATUSES_REPOSITORY');
const EXPEDIENTE_STATUSES_API_ENDPOINT = new InjectionToken<string>('EXPEDIENTE_STATUSES_API_ENDPOINT');
const EXPEDIENTE_STATUSES_STORAGE_KEY = 'satt-estados-expediente';

@Injectable({ providedIn: 'root' })
export class ExpedienteStatusesService {
  private readonly repository = inject(EXPEDIENTE_STATUSES_REPOSITORY);
  private readonly workflow = inject(ProposalWorkflowService);

  /** Etapas tomadas directamente del mantenimiento de etapas (no se duplica el catálogo). */
  readonly stages = computed<ExpedienteStageOption[]>(() => {
    const modalities = new Map(this.workflow.modalities().map((modality) => [modality.id, modality]));
    return this.workflow.modalityStages()
      .flatMap((stage) => {
        const modality = modalities.get(stage.modalityId);
        if (!modality) return [];
        return [{
          id: stage.id,
          name: stage.name,
          order: stage.order,
          active: stage.active && modality.active,
          modalityId: modality.id,
          modalityName: modality.name,
        }];
      })
      .sort((a, b) => a.modalityName.localeCompare(b.modalityName) || a.order - b.order);
  });

  list(): Observable<ExpedienteStatusDto[]> { return this.repository.list(); }

  create(payload: CreateExpedienteStatusDto): Observable<ExpedienteStatusDto> {
    const invalid = this.stagesError(payload.stageIds, []);
    return invalid ? throwError(() => new Error(invalid)) : this.repository.create(payload);
  }

  /** `currentStageIds`: etapas ya asociadas; se conservan aunque hayan quedado inactivas. */
  update(id: string, payload: UpdateExpedienteStatusDto, currentStageIds: string[]): Observable<ExpedienteStatusDto> {
    const invalid = this.stagesError(payload.stageIds, currentStageIds);
    return invalid ? throwError(() => new Error(invalid)) : this.repository.update(id, payload);
  }

  setActive(id: string, active: boolean): Observable<ExpedienteStatusDto> { return this.repository.setActive(id, active); }
  void(id: string): Observable<ExpedienteStatusDto> { return this.repository.void(id); }

  private stagesError(stageIds: string[], keep: string[]): string {
    if (!stageIds.length) return 'Selecciona al menos una etapa del estado de expediente.';
    for (const stageId of stageIds) {
      const stage = this.stages().find((item) => item.id === stageId);
      if (!stage) return 'Una de las etapas seleccionadas ya no existe en el mantenimiento de etapas.';
      if (!stage.active && !keep.includes(stageId)) return `La etapa “${stage.name}” (${stage.modalityName}) está inactiva y no admite nuevas configuraciones.`;
    }
    return '';
  }
}

@Injectable()
export class MockExpedienteStatusesRepository implements ExpedienteStatusesRepository {
  private readonly workflow = inject(ProposalWorkflowService);
  private memoryRows: ExpedienteStatusDto[] = [];

  list(): Observable<ExpedienteStatusDto[]> {
    return this.run(() => this.readRows());
  }

  create(payload: CreateExpedienteStatusDto): Observable<ExpedienteStatusDto> {
    return this.run(() => {
      const rows = this.readRows();
      const stageIds = this.uniqueStages(payload.stageIds);
      const description = this.normalizeDescription(payload.description, rows, stageIds);
      const row: ExpedienteStatusDto = { id: this.nextId(rows), description, stageIds, orders: this.placeOrders(rows, stageIds, payload.orders), active: true, voided: false };
      this.writeRows(this.reorder([...rows, row], row));
      return this.clone(row);
    });
  }

  update(id: string, payload: UpdateExpedienteStatusDto): Observable<ExpedienteStatusDto> {
    return this.run(() => {
      const rows = this.readRows();
      const current = this.mutable(rows, id);
      const stageIds = this.uniqueStages(payload.stageIds);
      const description = this.normalizeDescription(payload.description, rows, stageIds, id);
      const updated: ExpedienteStatusDto = { ...current, description, stageIds, orders: this.placeOrders(rows, stageIds, payload.orders, id), active: payload.active };
      const next = rows.map((row) => row.id === id ? updated : row);
      this.writeRows(this.reorder(next, updated, current.stageIds));
      return this.clone(updated);
    });
  }

  setActive(id: string, active: boolean): Observable<ExpedienteStatusDto> {
    return this.run(() => {
      const rows = this.readRows();
      const updated = { ...this.mutable(rows, id), active };
      this.writeRows(rows.map((row) => row.id === id ? updated : row));
      return this.clone(updated);
    });
  }

  void(id: string): Observable<ExpedienteStatusDto> {
    return this.run(() => {
      const rows = this.readRows();
      const current = this.mutable(rows, id);
      const updated = { ...current, active: false, voided: true };
      const next = rows.map((row) => row.id === id ? updated : row);
      this.writeRows(this.reorder(next, undefined, current.stageIds));
      return this.clone(updated);
    });
  }

  private run<T>(operation: () => T): Observable<T> {
    return defer(() => of(operation()));
  }

  private mutable(rows: ExpedienteStatusDto[], id: string): ExpedienteStatusDto {
    const row = rows.find((item) => item.id === id);
    if (!row) throw new Error('No se encontró el estado de expediente solicitado.');
    if (row.voided) throw new Error('El estado de expediente está anulado y ya no admite cambios.');
    return row;
  }

  private uniqueStages(stageIds: string[]): string[] {
    const unique = [...new Set(stageIds.filter(Boolean))];
    if (!unique.length) throw new Error('Selecciona al menos una etapa del estado de expediente.');
    return unique;
  }

  private normalizeDescription(value: string, rows: ExpedienteStatusDto[], stageIds: string[], ignoreId?: string): string {
    const normalized = value.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error('La descripción del estado de expediente es obligatoria.');
    if (normalized.length > 100) throw new Error('La descripción no puede superar los 100 caracteres.');
    const key = normalized.toLocaleLowerCase();
    if (rows.some((row) => row.id !== ignoreId && !row.voided && row.description.toLocaleLowerCase() === key
      && row.stageIds.some((stageId) => stageIds.includes(stageId)))) {
      throw new Error('Ya existe un estado con esa descripción en alguna de las etapas seleccionadas.');
    }
    return normalized;
  }

  /** El orden es independiente por etapa: va de 1 a (estados vigentes de la etapa + 1); fuera de rango se ubica al final. */
  private placeOrders(rows: ExpedienteStatusDto[], stageIds: string[], requested: Record<string, number>, ignoreId?: string): Record<string, number> {
    const orders: Record<string, number> = {};
    for (const stageId of stageIds) {
      const siblings = rows.filter((row) => row.id !== ignoreId && !row.voided && row.stageIds.includes(stageId)).length;
      const order = requested[stageId];
      if (order !== undefined && (!Number.isInteger(order) || order < 1)) {
        throw new Error('El orden debe ser un número entero mayor o igual a 1.');
      }
      orders[stageId] = Math.min(order ?? siblings + 1, siblings + 1);
    }
    return orders;
  }

  /** Inserta `moved` en su posición y renumera 1..n cada etapa destino y las de origen que dejó. */
  private reorder(rows: ExpedienteStatusDto[], moved?: ExpedienteStatusDto, previousStageIds: string[] = []): ExpedienteStatusDto[] {
    const affected = new Set<string>([...(moved?.stageIds ?? []), ...previousStageIds]);
    const renumbered = new Map<string, Record<string, number>>();
    const ordersOf = (row: ExpedienteStatusDto): Record<string, number> => renumbered.get(row.id) ?? { ...row.orders };
    for (const stageId of affected) {
      const group = rows.filter((row) => row.stageIds.includes(stageId) && !row.voided && row.id !== moved?.id)
        .sort((a, b) => (a.orders[stageId] ?? 0) - (b.orders[stageId] ?? 0));
      if (moved && moved.stageIds.includes(stageId)) group.splice(Math.max(0, (moved.orders[stageId] ?? group.length + 1) - 1), 0, moved);
      group.forEach((row, index) => renumbered.set(row.id, { ...ordersOf(row), [stageId]: index + 1 }));
    }
    return rows.map((row) => {
      const orders = renumbered.get(row.id);
      if (!orders) return row;
      // Conserva solo las etapas vigentes del registro (descarta posiciones de etapas retiradas).
      return { ...row, orders: Object.fromEntries(row.stageIds.map((stageId) => [stageId, orders[stageId] ?? row.orders[stageId] ?? 1])) };
    });
  }

  private clone(row: ExpedienteStatusDto): ExpedienteStatusDto {
    return { ...row, stageIds: [...row.stageIds], orders: { ...row.orders } };
  }

  private readRows(): ExpedienteStatusDto[] {
    if (typeof localStorage === 'undefined') return this.memoryRows.map((row) => this.clone(row));
    let stored: string | null;
    try {
      stored = localStorage.getItem(EXPEDIENTE_STATUSES_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer el catálogo local de estados de expediente.');
    }
    if (stored === null) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('El catálogo local de estados de expediente contiene datos inválidos.');
    }
    if (Array.isArray(parsed)) parsed = parsed.map((row) => this.migrateLegacyRow(row));
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isRow(row))) {
      throw new Error('El catálogo local de estados de expediente no coincide con el modelo esperado.');
    }
    // Las etapas viven en SATT.API: los ids del prototipo local (`tesis-revision`) se traducen al ID_ETAPA.
    this.memoryRows = (parsed as ExpedienteStatusDto[]).map((row) => this.resolveStages(this.clone(row)));
    return this.memoryRows.map((row) => this.clone(row));
  }

  private resolveStages(row: ExpedienteStatusDto): ExpedienteStatusDto {
    const orders: Record<string, number> = {};
    for (const [stageId, order] of Object.entries(row.orders ?? {})) orders[this.workflow.resolveStageId(stageId)] = order;
    return { ...row, stageIds: [...new Set(row.stageIds.map((stageId) => this.workflow.resolveStageId(stageId)))], orders };
  }

  private writeRows(rows: ExpedienteStatusDto[]): void {
    this.memoryRows = rows.map((row) => this.clone(row));
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(EXPEDIENTE_STATUSES_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar el catálogo local de estados de expediente.');
    }
  }

  private nextId(rows: ExpedienteStatusDto[]): string {
    const ids = new Set(rows.map((row) => row.id));
    const prefix = `estado-expediente-${Date.now()}`;
    let id = prefix;
    let suffix = 1;
    while (ids.has(id)) id = `${prefix}-${suffix++}`;
    return id;
  }

  /** Migra filas guardadas con una sola etapa (`stageId`, `order`) al modelo de N etapas. */
  private migrateLegacyRow(value: unknown): unknown {
    if (typeof value !== 'object' || value === null) return value;
    const { stageId, order, ...rest } = value as Record<string, unknown>;
    if (Array.isArray(rest['stageIds'])) return rest;
    if (typeof stageId !== 'string') return value;
    return { ...rest, stageIds: stageId ? [stageId] : [], orders: stageId ? { [stageId]: typeof order === 'number' ? order : 1 } : {} };
  }

  private isRow(value: unknown): value is ExpedienteStatusDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    return typeof row['id'] === 'string'
      && typeof row['description'] === 'string'
      && Array.isArray(row['stageIds']) && row['stageIds'].every((item) => typeof item === 'string')
      && typeof row['orders'] === 'object' && row['orders'] !== null
      && typeof row['active'] === 'boolean'
      && typeof row['voided'] === 'boolean';
  }
}

/** Etapa de un estado tal como la expone SATT.API (`ESTADO_EXPEDIENTE_ETAPA`). */
interface EstadoExpedienteEtapaApi {
  idEtapa: number;
  orden: number;
}

/** Estado de expediente tal como lo expone SATT.API (`/api/EstadoExpediente`, tabla `ESTADO_EXPEDIENTE`). */
interface EstadoExpedienteApi {
  idEstado: number;
  codigo: string;
  /** Fase del proceso (INSCRIPCION, REVISION, ...); la deduce la base en los estados nuevos. */
  etapa: string;
  nombre: string;
  orden: number;
  activo: boolean;
  anulado: boolean;
  etapas: EstadoExpedienteEtapaApi[];
}

interface EstadoExpedienteSaveApi {
  codigo: string;
  etapa?: string;
  nombre: string;
  orden?: number;
  activo: boolean;
  anulado?: boolean;
  /** Sin `etapas` la base conserva las guardadas. */
  etapas?: EstadoExpedienteEtapaApi[];
}

interface EstadoExpedienteApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: string[];
}

/**
 * Adaptador de SATT.API: la descripción es `NOMBRE`, las etapas son `ID_ETAPA` con su orden por etapa y anular es `ANULADO = 1`.
 * El código de un estado nuevo se genera desde la descripción; código, fase y orden general se conservan al editar.
 * La base reubica el estado en la posición pedida de cada etapa y renumera las demás (los anulados van al final).
 */
@Injectable()
export class HttpExpedienteStatusesRepository implements ExpedienteStatusesRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(EXPEDIENTE_STATUSES_API_ENDPOINT).replace(/\/$/, '');
  private readonly rows = new Map<string, EstadoExpedienteApi>();

  constructor() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(EXPEDIENTE_STATUSES_STORAGE_KEY);
    } catch {
      // Sin acceso al almacenamiento local no hay copia antigua que limpiar.
    }
  }

  list(): Observable<ExpedienteStatusDto[]> {
    return this.http.get<EstadoExpedienteApiResponse<EstadoExpedienteApi[]>>(this.endpoint).pipe(
      map((response) => {
        this.rows.clear();
        for (const row of response.data ?? []) this.rows.set(String(row.idEstado), row);
        return (response.data ?? []).map((row) => this.toDto(row));
      }),
      catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudieron cargar los estados de expediente.'))),
    );
  }

  create(payload: CreateExpedienteStatusDto): Observable<ExpedienteStatusDto> {
    return defer(() => this.send('POST', this.endpoint, {
      codigo: this.newCode(payload.description),
      nombre: this.description(payload.description),
      activo: true,
      etapas: this.stages(payload.stageIds, payload.orders),
    }, 'No se pudo crear el estado de expediente.'));
  }

  update(id: string, payload: UpdateExpedienteStatusDto): Observable<ExpedienteStatusDto> {
    return defer(() => {
      const current = this.current(id);
      return this.send('PUT', this.urlFor(id), {
        ...this.keep(current),
        nombre: this.description(payload.description),
        activo: payload.active,
        etapas: this.stages(payload.stageIds, payload.orders),
      }, 'No se pudo actualizar el estado de expediente.');
    });
  }

  setActive(id: string, active: boolean): Observable<ExpedienteStatusDto> {
    return defer(() => {
      const current = this.current(id);
      return this.send('PUT', this.urlFor(id), { ...this.keep(current), nombre: current.nombre, activo: active },
        'No se pudo cambiar el estado del registro.');
    });
  }

  void(id: string): Observable<ExpedienteStatusDto> {
    return defer(() => {
      const current = this.current(id);
      return this.send('PUT', this.urlFor(id), { ...this.keep(current), nombre: current.nombre, activo: false, anulado: true },
        'No se pudo anular el estado de expediente.');
    });
  }

  private send(method: 'POST' | 'PUT', url: string, body: EstadoExpedienteSaveApi, fallback: string): Observable<ExpedienteStatusDto> {
    return this.http.request<EstadoExpedienteApiResponse<EstadoExpedienteApi>>(method, url, { body }).pipe(
      map((response) => {
        this.rows.set(String(response.data.idEstado), response.data);
        return this.toDto(response.data);
      }),
      catchError((error: unknown) => throwError(() => this.toError(error, fallback))),
    );
  }

  private current(id: string): EstadoExpedienteApi {
    const row = this.rows.get(id);
    if (!row) throw new Error('No se encontró el estado de expediente solicitado.');
    if (row.anulado) throw new Error('El estado de expediente está anulado y ya no admite cambios.');
    return row;
  }

  /** Datos que la pantalla no edita y se conservan tal como están en la base. */
  private keep(row: EstadoExpedienteApi): Pick<EstadoExpedienteSaveApi, 'codigo' | 'etapa' | 'orden'> {
    return { codigo: row.codigo, etapa: row.etapa, orden: row.orden };
  }

  private toDto(row: EstadoExpedienteApi): ExpedienteStatusDto {
    const etapas = row.etapas ?? [];
    return {
      id: String(row.idEstado),
      description: row.nombre,
      stageIds: etapas.map((etapa) => String(etapa.idEtapa)),
      orders: Object.fromEntries(etapas.map((etapa) => [String(etapa.idEtapa), etapa.orden])),
      active: row.activo,
      voided: row.anulado,
    };
  }

  private description(value: string): string {
    const normalized = value.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error('La descripción del estado de expediente es obligatoria.');
    if (normalized.length > 100) throw new Error('La descripción no puede superar los 100 caracteres.');
    return normalized;
  }

  /** Etapas sin repetir; una posición inválida u omitida queda al final de la etapa. */
  private stages(stageIds: string[], orders: Record<string, number>): EstadoExpedienteEtapaApi[] {
    const unique = [...new Set(stageIds.filter(Boolean))];
    if (!unique.length) throw new Error('Selecciona al menos una etapa del estado de expediente.');
    return unique.map((stageId) => {
      const idEtapa = Number(stageId);
      if (!Number.isInteger(idEtapa) || idEtapa < 1) throw new Error('Una de las etapas seleccionadas ya no existe en el mantenimiento de etapas.');
      const order = orders[stageId];
      if (order !== undefined && (!Number.isInteger(order) || order < 1)) throw new Error('El orden debe ser un número entero mayor o igual a 1.');
      return { idEtapa, orden: order ?? 999999 };
    });
  }

  /** CODIGO único (letras, números y `_`, máximo 40) a partir de la descripción: «En revisión» → `EN_REVISION`. */
  private newCode(description: string): string {
    const base = description.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'ESTADO';
    const used = new Set([...this.rows.values()].map((row) => row.codigo.toUpperCase()));
    let code = base;
    for (let suffix = 2; used.has(code); suffix++) code = `${base.slice(0, 40 - String(suffix).length - 1)}_${suffix}`;
    return code;
  }

  private urlFor(id: string): string {
    return `${this.endpoint}/${encodeURIComponent(id)}`;
  }

  private toError(error: unknown, fallback: string): Error {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<EstadoExpedienteApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return new Error(details ? `${body.message} ${details}` : body.message);
      if (error.status === 0) return new Error(`${fallback} Verifica que SATT.API esté en ejecución.`);
    }
    return error instanceof Error && error.message ? error : new Error(fallback);
  }
}

export function provideMockExpedienteStatusesRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: EXPEDIENTE_STATUSES_REPOSITORY, useClass: MockExpedienteStatusesRepository },
  ]);
}

export function provideHttpExpedienteStatusesRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de estados de expediente.');
  return makeEnvironmentProviders([
    provideHttpClient(),
    { provide: EXPEDIENTE_STATUSES_API_ENDPOINT, useValue: endpoint },
    { provide: EXPEDIENTE_STATUSES_REPOSITORY, useClass: HttpExpedienteStatusesRepository },
  ]);
}
