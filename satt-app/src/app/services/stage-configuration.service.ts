import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, tap, throwError } from 'rxjs';
import { AccessControlService } from './access-control.service';
import { ProgramPlanCatalogService } from './program-plan-catalog.service';
import { ProposalWorkflowService } from './proposal-workflow.service';
import { profileIdForRoleCode, roleCodeForProfileId } from './profile-role-codes';
import { RequirementCatalogService, RequirementCatalogItem } from './requirement-catalog.service';

/**
 * Configuración de requisitos y reglas de una etapa de /configuracion/etapas.
 * Solo guarda ids de los catálogos existentes (requisitos, carreras, locales, programa/plan/motivo/acción y perfiles);
 * no duplica ningún catálogo y no incluye campos de auditoría ni de seguridad.
 */
export interface StageRequirementConfigDto {
  requirementId: string;
  mandatory: boolean;
  slaDays: number;
  slaUnit: RequirementCatalogItem['slaUnit'];
  /** Id del perfil responsable ('' = el definido en el requisito). */
  responsibleProfileId: string;
  notificationIds: string[];
}

export interface StageConfigurationDto {
  id: string;
  /** Id de ModalityStageRecord (/configuracion/etapas). */
  stageId: string;
  careerIds: string[];
  branchIds: string[];
  programPlanIds: string[];
  profileIds: string[];
  requirements: StageRequirementConfigDto[];
  active: boolean;
}

export type SaveStageConfigurationDto = Omit<StageConfigurationDto, 'id'>;

export interface StageConfigurationsRepository {
  list(): Observable<StageConfigurationDto[]>;
  save(payload: SaveStageConfigurationDto): Observable<StageConfigurationDto>;
  setActive(stageId: string, active: boolean): Observable<StageConfigurationDto>;
}

export const STAGE_CONFIGURATIONS_REPOSITORY = new InjectionToken<StageConfigurationsRepository>('STAGE_CONFIGURATIONS_REPOSITORY');
const STAGE_CONFIGURATIONS_API_ENDPOINT = new InjectionToken<string>('STAGE_CONFIGURATIONS_API_ENDPOINT');
const STAGE_CONFIGURATIONS_STORAGE_KEY = 'satt-stage-configurations';

@Injectable({ providedIn: 'root' })
export class StageConfigurationsService {
  private readonly repository = inject(STAGE_CONFIGURATIONS_REPOSITORY);
  private readonly workflow = inject(ProposalWorkflowService);
  private readonly programPlans = inject(ProgramPlanCatalogService);
  private readonly requirements = inject(RequirementCatalogService);
  private readonly access = inject(AccessControlService);

  /** Copia reactiva para consumir la configuración desde otras pantallas (p. ej. la bandeja). */
  readonly items = signal<StageConfigurationDto[]>([]);

  list(): Observable<StageConfigurationDto[]> {
    return this.repository.list().pipe(tap((rows) => this.items.set(rows)));
  }

  find(stageId: string): StageConfigurationDto | undefined {
    return this.items().find((item) => item.stageId === stageId);
  }

  /** Valida referencias contra los catálogos vigentes y guarda (la validación del servidor debe repetirse en el backend). */
  save(payload: SaveStageConfigurationDto): Observable<StageConfigurationDto> {
    const error = this.validate(payload);
    if (error) return throwError(() => new Error(error));
    return this.repository.save(payload).pipe(tap((saved) => this.items.update((rows) =>
      rows.some((row) => row.stageId === saved.stageId)
        ? rows.map((row) => row.stageId === saved.stageId ? saved : row)
        : [...rows, saved])));
  }

  setActive(stageId: string, active: boolean): Observable<StageConfigurationDto> {
    return this.repository.setActive(stageId, active).pipe(tap((saved) =>
      this.items.update((rows) => rows.map((row) => row.stageId === saved.stageId ? saved : row))));
  }

  validate(payload: SaveStageConfigurationDto): string | null {
    const stage = this.workflow.modalityStages().find((item) => item.id === payload.stageId);
    if (!stage) return 'La etapa seleccionada no existe en /configuracion/etapas.';
    if (!stage.active) return 'La etapa está inactiva y no admite configuración nueva.';
    // Carreras (`/api/Programa`) y locales (`/api/SedeCampus`) de SATT.API, los mismos del formulario de usuarios.
    const careers = new Set(this.access.programCatalog().filter((item) => item.active).map((item) => item.id));
    const branches = new Set(this.access.campusCatalog().filter((item) => item.active).map((item) => item.id));
    const plans = new Set(this.programPlans.items().filter((item) => item.active).map((item) => item.id));
    const profiles = new Set(this.access.activeProfiles().map((item) => String(item.id)));
    const requirementIds = new Set(this.requirements.items().filter((item) => item.active).map((item) => item.id));
    if (!payload.careerIds.length) return 'Selecciona al menos una carrera.';
    if (!payload.branchIds.length) return 'Selecciona al menos un local.';
    if (!payload.programPlanIds.length) return 'Selecciona al menos un programa/plan/motivo/acción.';
    if (!payload.profileIds.length) return 'Selecciona al menos un perfil.';
    if (!payload.careerIds.every((id) => careers.has(id))) return 'Hay carreras inexistentes o inactivas en la selección.';
    if (!payload.branchIds.every((id) => branches.has(id))) return 'Hay locales inexistentes o inactivos en la selección.';
    if (!payload.programPlanIds.every((id) => plans.has(id))) return 'Hay programas/planes inexistentes o inactivos en la selección.';
    if (!payload.profileIds.every((id) => profiles.has(id))) return 'Hay perfiles inexistentes o inactivos en la selección.';
    if (!payload.requirements.length) return 'Configura al menos un requisito.';
    const seen = new Set<string>();
    for (const requirement of payload.requirements) {
      if (!requirementIds.has(requirement.requirementId)) return 'Hay requisitos inexistentes o inactivos en la selección.';
      if (seen.has(requirement.requirementId)) return 'Un requisito no puede configurarse dos veces en la misma etapa.';
      seen.add(requirement.requirementId);
      if (!Number.isInteger(requirement.slaDays) || requirement.slaDays < 1) return 'El SLA de cada requisito debe ser un entero de 1 o más.';
      if (requirement.responsibleProfileId && !profiles.has(requirement.responsibleProfileId)) return 'El responsable de un requisito no es un perfil activo.';
    }
    return null;
  }
}

@Injectable()
export class MockStageConfigurationsRepository implements StageConfigurationsRepository {
  private memoryRows: StageConfigurationDto[] = [];

  list(): Observable<StageConfigurationDto[]> {
    return this.run(() => this.readRows());
  }

  save(payload: SaveStageConfigurationDto): Observable<StageConfigurationDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = rows.findIndex((row) => row.stageId === payload.stageId);
      const saved: StageConfigurationDto = { ...this.clone(payload), id: index >= 0 ? rows[index].id : `etapa-config-${Date.now()}` };
      if (index >= 0) rows[index] = saved;
      else rows.push(saved);
      this.writeRows(rows);
      return this.clone(saved);
    });
  }

  setActive(stageId: string, active: boolean): Observable<StageConfigurationDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = rows.findIndex((row) => row.stageId === stageId);
      if (index < 0) throw new Error('La etapa no tiene configuración guardada.');
      rows[index] = { ...rows[index], active };
      this.writeRows(rows);
      return this.clone(rows[index]);
    });
  }

  private run<T>(operation: () => T): Observable<T> {
    return defer(() => of(operation()));
  }

  private clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  private readRows(): StageConfigurationDto[] {
    if (typeof localStorage === 'undefined') return this.clone(this.memoryRows);
    let stored: string | null;
    try {
      stored = localStorage.getItem(STAGE_CONFIGURATIONS_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer la configuración local de etapas.');
    }
    if (stored === null) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('La configuración local de etapas contiene datos inválidos.');
    }
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isRow(row))) {
      throw new Error('La configuración local de etapas no coincide con el modelo esperado.');
    }
    this.memoryRows = this.clone(parsed);
    return this.clone(this.memoryRows);
  }

  private writeRows(rows: StageConfigurationDto[]): void {
    this.memoryRows = this.clone(rows);
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STAGE_CONFIGURATIONS_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar la configuración local de etapas.');
    }
  }

  private isRow(value: unknown): value is StageConfigurationDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    const strings = (key: string) => Array.isArray(row[key]) && (row[key] as unknown[]).every((item) => typeof item === 'string');
    return typeof row['id'] === 'string' && typeof row['stageId'] === 'string' && typeof row['active'] === 'boolean'
      && strings('careerIds') && strings('branchIds') && strings('programPlanIds') && strings('profileIds')
      && Array.isArray(row['requirements']);
  }
}

/** Configuración de etapa tal como la devuelve SATT.API (`/api/ConfigEtapa`, tabla `IDO_SATT.CONFIG_ETAPA`). */
interface ConfigEtapaApiDto {
  idConfigEtapa: number;
  idEtapa: number;
  programas: number[];
  campus: number[];
  planes: number[];
  roles: string[];
  requisitos: Array<{ idRequisito: number; obligatorio: boolean; sla: number; unidadSla: string; rolResponsable: string | null; notificaciones: string[] }>;
  activo: boolean;
}

interface ConfigEtapaApiResponse<T> { success: boolean; message?: string; data?: T; errors?: string[]; }

const SLA_UNITS: Record<RequirementCatalogItem['slaUnit'], string> = { hours: 'HORAS', days: 'DIAS', 'business-days': 'DIAS_HABILES' };
const slaUnitFromApi = (value: string): RequirementCatalogItem['slaUnit'] =>
  (Object.keys(SLA_UNITS) as Array<RequirementCatalogItem['slaUnit']>).find((key) => SLA_UNITS[key] === (value ?? '').toUpperCase()) ?? 'business-days';
const numericIds = (ids: string[]): number[] =>
  [...new Set(ids.filter((id) => /^\d+$/.test(id)).map(Number))];
/** Los ids de notificación del frontend (`req-status`) son el TIPO de `/api/ConfigNotificacion` (`REQ_STATUS`). */
const notificationTipo = (id: string): string => id.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 40);
const notificationId = (tipo: string): string => tipo.toLowerCase().replace(/_/g, '-');

/**
 * Adaptador de SATT.API (`/api/ConfigEtapa`). La etapa es su `ID_ETAPA` (`/configuracion/etapas`, tabla `ETAPAS`);
 * carreras (`ID_PROGRAMA`), locales (`IDCAMPUS`), programa plan (`ID_PLAN_MOTIVO`) y requisitos (`ID_REQUISITO`)
 * por id; perfiles y responsables por código de ROL; notificaciones por TIPO. Guardar crea (POST) la primera vez
 * y actualiza (PUT) después; la API no borra: desactivar es `ACTIVO = 0`.
 */
@Injectable()
export class HttpStageConfigurationsRepository implements StageConfigurationsRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(STAGE_CONFIGURATIONS_API_ENDPOINT).replace(/\/$/, '');
  /** Última copia leída o guardada, por etapa: da el ID_CONFIG_ETAPA para el PUT. */
  private readonly rows = new Map<string, StageConfigurationDto>();

  constructor() {
    try {
      localStorage.removeItem(STAGE_CONFIGURATIONS_STORAGE_KEY);
    } catch {
      // Sin almacenamiento local no hay nada que limpiar.
    }
  }

  list(): Observable<StageConfigurationDto[]> {
    return this.http.get<ConfigEtapaApiResponse<ConfigEtapaApiDto[]>>(this.endpoint).pipe(
      map((response) => this.unwrap(response, 'No se pudo leer la configuración de etapas desde SATT.API.').map((dto) => this.fromApi(dto))),
      tap((items) => { this.rows.clear(); items.forEach((item) => this.rows.set(item.stageId, item)); }),
      catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudo leer la configuración de etapas desde SATT.API.'))),
    );
  }

  save(payload: SaveStageConfigurationDto): Observable<StageConfigurationDto> {
    const existing = this.rows.get(payload.stageId);
    const body = this.toApi(payload);
    const request = existing && /^\d+$/.test(existing.id)
      ? this.http.put<ConfigEtapaApiResponse<ConfigEtapaApiDto>>(`${this.endpoint}/${existing.id}`, body)
      : this.http.post<ConfigEtapaApiResponse<ConfigEtapaApiDto>>(this.endpoint, body);
    return request.pipe(
      map((response) => this.fromApi(this.unwrap(response, 'No se pudo guardar la configuración de la etapa.'))),
      tap((saved) => this.rows.set(saved.stageId, saved)),
      catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudo guardar la configuración de la etapa.'))),
    );
  }

  setActive(stageId: string, active: boolean): Observable<StageConfigurationDto> {
    const existing = this.rows.get(stageId);
    if (!existing) return throwError(() => new Error('La etapa no tiene configuración guardada.'));
    const { id: _id, ...payload } = existing;
    return this.save({ ...payload, active });
  }

  private fromApi(dto: ConfigEtapaApiDto): StageConfigurationDto {
    return {
      id: String(dto.idConfigEtapa),
      stageId: String(dto.idEtapa),
      careerIds: (dto.programas ?? []).map(String),
      branchIds: (dto.campus ?? []).map(String),
      programPlanIds: (dto.planes ?? []).map(String),
      profileIds: (dto.roles ?? []).map(profileIdForRoleCode),
      requirements: (dto.requisitos ?? []).map((item) => ({
        requirementId: String(item.idRequisito),
        mandatory: item.obligatorio,
        slaDays: item.sla,
        slaUnit: slaUnitFromApi(item.unidadSla),
        responsibleProfileId: item.rolResponsable ? profileIdForRoleCode(item.rolResponsable) : '',
        notificationIds: (item.notificaciones ?? []).map(notificationId),
      })),
      active: dto.activo,
    };
  }

  private toApi(payload: SaveStageConfigurationDto) {
    return {
      idEtapa: /^\d+$/.test(payload.stageId) ? Number(payload.stageId) : 0,
      programas: numericIds(payload.careerIds),
      campus: numericIds(payload.branchIds),
      planes: numericIds(payload.programPlanIds),
      roles: [...new Set(payload.profileIds.map(roleCodeForProfileId))],
      requisitos: payload.requirements.map((item) => ({
        idRequisito: Number(item.requirementId),
        obligatorio: item.mandatory,
        sla: item.slaDays,
        unidadSla: SLA_UNITS[item.slaUnit],
        rolResponsable: item.responsibleProfileId ? roleCodeForProfileId(item.responsibleProfileId) : null,
        notificaciones: [...new Set(item.notificationIds.map(notificationTipo))],
      })),
      activo: payload.active,
    };
  }

  private unwrap<T>(response: ConfigEtapaApiResponse<T> | null, fallback: string): T {
    if (!response?.success || response.data === undefined || response.data === null) throw new Error(response?.message || fallback);
    return response.data;
  }

  private toError(error: unknown, fallback: string): Error {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<ConfigEtapaApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return new Error(details ? `${body.message} ${details}` : body.message);
      if (error.status === 0) return new Error(`${fallback} Verifica que SATT.API esté en ejecución.`);
    }
    return error instanceof Error && error.message ? error : new Error(fallback);
  }
}

export function provideMockStageConfigurationsRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: STAGE_CONFIGURATIONS_REPOSITORY, useClass: MockStageConfigurationsRepository },
  ]);
}

export function provideHttpStageConfigurationsRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de configuración de etapas.');
  return makeEnvironmentProviders([
    provideHttpClient(),
    { provide: STAGE_CONFIGURATIONS_API_ENDPOINT, useValue: endpoint },
    { provide: STAGE_CONFIGURATIONS_REPOSITORY, useClass: HttpStageConfigurationsRepository },
  ]);
}
