import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Tipo de asesoría de SATT.API (`/api/TipoAsesoria`); el id es `ID_TIPO_ASESORIA` como texto. */
export interface AdvisingTypeConfig {
  id: string;
  name: string;
  durationMonths: number;
  conditionRequired: string;
  singleUseOnly: boolean;
  requiresPayment: boolean;
  requiredFormatCode?: string;
  description: string;
  active: boolean;
  itemCode?: number;
  programPlans?: string[];
  programPlanIds?: string[];
  reasonActionIds?: string[];
}

export interface OfficialFormatConfig {
  code: string;
  name: string;
  process: string;
  faculty?: string;
  mandatory: boolean;
  requiredness?: 'Obligatorio' | 'Opcional' | 'Condicional';
  issuerRole: string;
  description: string;
  autoEmission?: boolean;
  templateFileName?: string;
  templateDataUrl?: string;
  templateInstructions?: string;
  active: boolean;
}

/** Política docente de SATT.API (`/api/PoliticaDocente`, tabla `POLITICA_DOCENTE`); el id es `ID_POLITICA` como texto. */
export interface TeacherPolicyConfig {
  id: string;
  ruleTitle: string;
  allowed: boolean;
  ruleDescription: string;
}

/** Tipo de asesoría tal como lo expone SATT.API (`/api/TipoAsesoria`, tabla `TIPO_ASESORIA`). */
interface TipoAsesoriaApi {
  idTipoAsesoria: number;
  codigo: string;
  nombre: string;
  vigenciaMeses: number | null;
  unicaVez: boolean;
  codigoItemPago: string | null;
  generaPago: boolean;
  condicionRequerida: string | null;
  descripcion: string | null;
  codigoFormato: string | null;
  planes: number[];
  motivos: number[];
  activo: boolean;
}

const ADVISING_TYPES_API_ENDPOINT = 'http://localhost:5292/api/TipoAsesoria';

/** Tipo de documento de SATT.API (`/api/TipoDocumento`, tabla TIPO_DOCUMENTO): catálogo de formatos oficiales. */
interface TipoDocumentoApi {
  idTipoDoc: number;
  codigo: string;
  nombre: string;
  origen: 'ADJUNTO' | 'GENERADO' | 'AMBOS' | string;
  activo: boolean;
}

const DOCUMENT_TYPES_API_ENDPOINT = 'http://localhost:5292/api/TipoDocumento';
const DOCUMENT_ORIGINS: Record<string, string> = { ADJUNTO: 'Adjunto', GENERADO: 'Generado por el sistema', AMBOS: 'Adjunto o generado' };

/** Política docente tal como la expone SATT.API. */
interface PoliticaDocenteApi {
  idPolitica: number;
  codigo: string;
  titulo: string;
  descripcion: string | null;
  permitido: boolean;
  orden: number;
  activo: boolean;
}

interface PoliticaDocenteApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: string[];
}

const POLICIES_API_ENDPOINT = 'http://localhost:5292/api/PoliticaDocente';

@Injectable({ providedIn: 'root' })
export class SystemRulesConfigService {
  /** Tipos de asesoría de SATT.API; arranca vacío y se llena al llegar la respuesta. */
  readonly advisingTypes = signal<AdvisingTypeConfig[]>([]);
  readonly advisingLoading = signal(false);
  readonly advisingError = signal('');
  private readonly advisingRows = new Map<string, TipoAsesoriaApi>();
  /** Formatos oficiales: tipos de documento de SATT.API (solo lectura; se administran en la base). */
  readonly formats = signal<OfficialFormatConfig[]>([]);
  readonly formatsError = signal('');
  private readonly http = inject(HttpClient);
  /** Políticas activas de SATT.API; arranca vacío y se llena al llegar la respuesta. */
  readonly policies = signal<TeacherPolicyConfig[]>([]);
  readonly policiesLoading = signal(false);
  readonly policiesError = signal('');
  private readonly policyRows = new Map<string, PoliticaDocenteApi>();

  constructor() {
    try {
      localStorage.removeItem('satt-config-policies');
      localStorage.removeItem('satt-config-advising-types');
      localStorage.removeItem('satt-config-formats');
      localStorage.removeItem('satt-config-format-history');
    } catch {
      // Sin acceso al almacenamiento local no hay copia antigua que limpiar.
    }
    void this.loadPolicies();
    void this.loadAdvisingTypes();
    void this.loadFormats();
  }

  /** Recarga el catálogo de formatos oficiales desde `/api/TipoDocumento` (activos e inactivos). */
  async loadFormats(): Promise<void> {
    try {
      const response = await firstValueFrom(this.http.get<PoliticaDocenteApiResponse<TipoDocumentoApi[]>>(DOCUMENT_TYPES_API_ENDPOINT));
      this.formats.set((response.data ?? []).map((row) => ({
        code: row.codigo,
        name: row.nombre,
        process: '',
        mandatory: false,
        issuerRole: '',
        description: DOCUMENT_ORIGINS[row.origen] ?? row.origen,
        autoEmission: row.origen === 'GENERADO' || row.origen === 'AMBOS',
        active: row.activo,
      })).sort((a, b) => a.code.localeCompare(b.code, 'es', { numeric: true })));
      this.formatsError.set('');
    } catch (error) {
      this.formatsError.set(this.apiError(error, 'No se pudo cargar el catálogo de formatos oficiales.'));
    }
  }

  /** Recarga las políticas desde SATT.API (solo las activas). */
  async loadPolicies(): Promise<void> {
    this.policiesLoading.set(true);
    try {
      const response = await firstValueFrom(this.http.get<PoliticaDocenteApiResponse<PoliticaDocenteApi[]>>(POLICIES_API_ENDPOINT));
      this.policyRows.clear();
      for (const row of response.data ?? []) this.policyRows.set(String(row.idPolitica), row);
      this.policies.set((response.data ?? []).filter((row) => row.activo).map((row) => this.toPolicy(row)));
      this.policiesError.set('');
    } catch (error) {
      this.policiesError.set(this.apiError(error, 'No se pudieron cargar las políticas docentes.'));
    } finally {
      this.policiesLoading.set(false);
    }
  }

  /** Recarga los tipos de asesoría desde SATT.API (activos e inactivos). */
  async loadAdvisingTypes(): Promise<void> {
    this.advisingLoading.set(true);
    try {
      const response = await firstValueFrom(this.http.get<PoliticaDocenteApiResponse<TipoAsesoriaApi[]>>(ADVISING_TYPES_API_ENDPOINT));
      this.advisingRows.clear();
      for (const row of response.data ?? []) this.advisingRows.set(String(row.idTipoAsesoria), row);
      this.advisingTypes.set((response.data ?? []).map((row) => this.toAdvisingType(row)));
      this.advisingError.set('');
    } catch (error) {
      this.advisingError.set(this.apiError(error, 'No se pudieron cargar los tipos de asesoría.'));
    } finally {
      this.advisingLoading.set(false);
    }
  }

  /**
   * Crea (POST) o actualiza (PUT) el tipo de asesoría en SATT.API. Un tipo nuevo recibe un CODIGO generado desde el nombre;
   * «única vez», pago y formato requerido se conservan porque el formulario no los edita. Devuelve false si la API lo rechaza.
   */
  async saveAdvisingType(item: AdvisingTypeConfig): Promise<boolean> {
    const current = this.advisingRows.get(item.id);
    const name = item.name.trim().replace(/\s+/g, ' ');
    const itemCode = item.itemCode === undefined || item.itemCode === null || Number.isNaN(item.itemCode) ? null : String(item.itemCode);
    if (name.length > 60) {
      this.advisingError.set('El nombre del tipo de asesoría no puede superar los 60 caracteres.');
      return false;
    }
    if (itemCode && itemCode.length > 10) {
      this.advisingError.set('El código de ítem admite como máximo 10 dígitos.');
      return false;
    }
    const body = {
      codigo: current?.codigo ?? this.newAdvisingCode(name),
      nombre: name,
      vigenciaMeses: item.durationMonths > 0 ? item.durationMonths : null,
      unicaVez: item.singleUseOnly,
      codigoItemPago: itemCode,
      generaPago: item.requiresPayment,
      condicionRequerida: item.conditionRequired.trim() || null,
      descripcion: item.description.trim() || null,
      codigoFormato: item.requiredFormatCode?.trim() || null,
      planes: (item.programPlanIds ?? []).map(Number).filter((id) => Number.isInteger(id) && id > 0),
      motivos: (item.reasonActionIds ?? []).map(Number).filter((id) => Number.isInteger(id) && id > 0),
      activo: item.active,
    };
    try {
      const response = current
        ? await firstValueFrom(this.http.put<PoliticaDocenteApiResponse<TipoAsesoriaApi>>(`${ADVISING_TYPES_API_ENDPOINT}/${current.idTipoAsesoria}`, body))
        : await firstValueFrom(this.http.post<PoliticaDocenteApiResponse<TipoAsesoriaApi>>(ADVISING_TYPES_API_ENDPOINT, body));
      this.rememberAdvisingType(response.data);
      this.advisingError.set('');
      return true;
    } catch (error) {
      this.advisingError.set(this.apiError(error, 'No se pudo guardar el tipo de asesoría.'));
      return false;
    }
  }

  /** Activa o anula (ACTIVO = 0) el tipo de asesoría en SATT.API. */
  async setAdvisingTypeActive(id: string, active: boolean): Promise<boolean> {
    const item = this.advisingTypes().find((type) => type.id === id);
    if (!item || !this.advisingRows.has(id)) return false;
    return this.saveAdvisingType({ ...item, active });
  }

  private rememberAdvisingType(row: TipoAsesoriaApi): void {
    const id = String(row.idTipoAsesoria);
    this.advisingRows.set(id, row);
    const item = this.toAdvisingType(row);
    this.advisingTypes.update((list) => list.some((type) => type.id === id) ? list.map((type) => type.id === id ? item : type) : [...list, item]);
  }

  private toAdvisingType(row: TipoAsesoriaApi): AdvisingTypeConfig {
    const itemCode = row.codigoItemPago !== null && /^\d+$/.test(row.codigoItemPago) ? Number(row.codigoItemPago) : undefined;
    return {
      id: String(row.idTipoAsesoria),
      name: row.nombre,
      durationMonths: row.vigenciaMeses ?? 0,
      conditionRequired: row.condicionRequerida ?? '',
      singleUseOnly: row.unicaVez,
      requiresPayment: row.generaPago,
      requiredFormatCode: row.codigoFormato ?? undefined,
      description: row.descripcion ?? '',
      active: row.activo,
      itemCode,
      programPlanIds: (row.planes ?? []).map(String),
      reasonActionIds: (row.motivos ?? []).map(String),
    };
  }

  /** CODIGO único (letras, números y `_`, máximo 20) desde el nombre: «Asesoría grupal» → `ASESORIA_GRUPAL`. */
  private newAdvisingCode(name: string): string {
    const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20) || 'ASESORIA';
    const used = new Set([...this.advisingRows.values()].map((row) => row.codigo.toUpperCase()));
    let code = base;
    for (let suffix = 2; used.has(code); suffix++) code = `${base.slice(0, 20 - String(suffix).length - 1)}_${suffix}`;
    return code;
  }


  /** Cambia Permitido/Prohibido en SATT.API; si la API falla, muestra el error y recarga las políticas. */
  async togglePolicy(policyId: string): Promise<void> {
    const row = this.policyRows.get(policyId);
    if (!row) return;
    const allowed = !row.permitido;
    this.policies.update((list) => list.map((item) => (item.id === policyId ? { ...item, allowed } : item)));
    try {
      const response = await firstValueFrom(this.http.put<PoliticaDocenteApiResponse<PoliticaDocenteApi>>(`${POLICIES_API_ENDPOINT}/${row.idPolitica}`, {
        codigo: row.codigo,
        titulo: row.titulo,
        descripcion: row.descripcion,
        permitido: allowed,
        orden: row.orden,
        activo: row.activo,
      }));
      this.policyRows.set(policyId, response.data);
      this.policiesError.set('');
    } catch (error) {
      this.policiesError.set(this.apiError(error, 'No se pudo cambiar la política docente.'));
      await this.loadPolicies();
    }
  }

  private toPolicy(row: PoliticaDocenteApi): TeacherPolicyConfig {
    return { id: String(row.idPolitica), ruleTitle: row.titulo, allowed: row.permitido, ruleDescription: row.descripcion ?? '' };
  }

  private apiError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<PoliticaDocenteApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return details ? `${body.message} ${details}` : body.message;
      if (error.status === 0) return `${fallback} Verifica que SATT.API esté en ejecución.`;
    }
    return fallback;
  }


}
