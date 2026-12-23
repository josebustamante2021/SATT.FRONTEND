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

export interface OfficialFormatHistoryEntry {
  code: string;
  action: 'Creado' | 'Editado' | 'Anulado';
  date: string;
  detail: string;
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

const initialFormats: OfficialFormatConfig[] = [
  { code: 'GYT-FR-73', name: 'Designación de docente revisor', process: 'Revisión', mandatory: true, issuerRole: 'Escuela Profesional', description: 'Generado al designar revisor técnico.', active: true },
  { code: 'GYT-FR-74', name: 'Informe de docente revisor (Carta de Procedencia)', process: 'Revisión', mandatory: true, issuerRole: 'Docente Revisor', description: 'Emitido cuando la propuesta es aprobada/procedente.', active: true },
  { code: 'GYT-FR-77', name: 'Compromiso de trabajo en conjunto (Coautoría grupal)', process: 'Inscripción', mandatory: true, issuerRole: 'Tesista', description: 'Obligatorio cuando la propuesta es grupal (máx 2).', active: true },
  { code: 'GYT-FR-70', name: 'Declaración jurada de ceder autoría', process: 'Asesoría', mandatory: false, issuerRole: 'Tesista', description: 'Bloquea las actividades del autor solicitante.', active: true },
  { code: 'GYT-FR-55', name: 'Solicitud de asesoría individual', process: 'Asesoría', mandatory: true, issuerRole: 'Tesista', description: 'Requisito para asesoría individual de 12 meses.', active: true },
  { code: 'GYT-FR-31', name: 'Designación de docente asesor', process: 'Asesoría', mandatory: true, issuerRole: 'Escuela Profesional', description: 'Acompañado de la Resolución Directoral.', active: true },
  { code: 'GYT-FR-78', name: 'Nuevo servicio de asesoría', process: 'Asesoría', mandatory: false, issuerRole: 'Escuela Profesional', description: 'Emitido al cambiar asesor a solicitud del tesista.', active: true },
  { code: 'GYT-FR-67', name: 'Cambio de docente asesor institucional', process: 'Asesoría', mandatory: false, issuerRole: 'Escuela Profesional', description: 'Emitido al cambiar asesor por decisión de Escuela.', active: true },
  { code: 'GYT-FR-64', name: 'Informe de verificación de software antiplagio', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Generado tras validar similitud e IA Turnitin.', active: true },
  { code: 'GYT-FR-56', name: 'Resumen de asesoría', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Pre-requisito para el informe final de tesis.', active: true },
  { code: 'GYT-FR-16', name: 'Presentación final y aprobación de tesis', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Informe final de culminación favorable de tesis.', active: true },
  { code: 'GYT-FR-65', name: 'No requerimiento de permiso institucional', process: 'CIEI', mandatory: false, issuerRole: 'Tesista', description: 'Declaración cuando no aplica autorización externa.', active: true },
  { code: 'GYT-FR-32', name: 'Designación de asesor de suficiencia profesional', process: 'Asesoría', mandatory: true, issuerRole: 'Educación Continua', description: 'Designación para taller o modalidad de suficiencia.', active: true },
  { code: 'GYT-FR-21', name: 'Culminación y aprobación de suficiencia', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Informe final de trabajo de suficiencia profesional.', active: true },
  { code: 'INV-FR-17', name: 'Autorización para publicación en el repositorio', process: 'Sustentación', mandatory: true, issuerRole: 'Tesista', description: 'Formulario y constancia para biblioteca institucional.', active: true },
  { code: 'GYT-FR-48', name: 'Designación de ternas de jurados', process: 'Sustentación', mandatory: true, issuerRole: 'Escuela Profesional', description: 'Resolución o formato de designación de 3 jurados.', active: true },
  { code: 'GYT-FR-44', name: 'Acta de reunión previa de jurados', process: 'Sustentación', mandatory: true, issuerRole: 'Terna de Jurados', description: 'Dictamen de reunión previa (Aprobado, Observado o Desaprobado).', active: true },
  { code: 'GYT-FR-46', name: 'Subsanación de observaciones de jurados', process: 'Sustentación', mandatory: false, issuerRole: 'Terna de Jurados', description: 'Conformidad de levantamiento de observaciones de jurado.', active: true },
  { code: 'GYT-FR-13', name: 'Acta de sustentación', process: 'Sustentación', mandatory: true, issuerRole: 'Terna de Jurados', description: 'Acta oficial del acto de defensa y veredicto final.', active: true },
  { code: 'GYT-FR-35', name: 'Solicitud de cambio de tema / título', process: 'Complementario', mandatory: false, issuerRole: 'Tesista', description: 'Conduce a ampliación o enmienda ante CIEI.', active: true },
];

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
  readonly formats = signal<OfficialFormatConfig[]>(this.restore('satt-config-formats', initialFormats));
  readonly formatHistory = signal<OfficialFormatHistoryEntry[]>(this.restore('satt-config-format-history', []));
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
    } catch {
      // Sin acceso al almacenamiento local no hay copia antigua que limpiar.
    }
    void this.loadPolicies();
    void this.loadAdvisingTypes();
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


  saveFormat(format: OfficialFormatConfig, originalCode?: string): boolean {
    const code = format.code.trim().toLocaleUpperCase();
    const name = format.name.trim();
    const duplicate = this.formats().some((item) => item.code.toLocaleUpperCase() === code && item.code !== originalCode);
    if (!code || !name || duplicate) return false;

    const existing = originalCode ? this.formats().find((item) => item.code === originalCode) : undefined;
    const record = { ...format, code, name };
    const list = existing
      ? this.formats().map((item) => item.code === originalCode ? record : item)
      : [...this.formats(), record];
    this.formats.set(list);
    this.persist('satt-config-formats', list);
    if (existing && originalCode !== code) {
      const history = this.formatHistory().map((entry) => entry.code === originalCode ? { ...entry, code } : entry);
      this.formatHistory.set(history);
      this.persist('satt-config-format-history', history);
    }
    this.addFormatHistory(code, existing ? 'Editado' : 'Creado', existing ? `Formato actualizado: ${name}` : `Formato creado: ${name}`);
    return true;
  }

  renameFacultyReferences(previousName: string, nextName: string): void {
    const previous = previousName.trim().toLocaleLowerCase();
    const next = nextName.trim();
    if (!previous || !next) return;
    const formats = this.formats().map((format) => format.faculty?.trim().toLocaleLowerCase() === previous ? { ...format, faculty: next } : format);
    if (formats.some((format, index) => format !== this.formats()[index])) {
      this.formats.set(formats);
      this.persist('satt-config-formats', formats);
    }
  }

  annulFormat(code: string): void {
    const item = this.formats().find((format) => format.code === code);
    if (!item || !item.active) return;
    const list = this.formats().map((format) => format.code === code ? { ...format, active: false } : format);
    this.formats.set(list);
    this.persist('satt-config-formats', list);
    this.addFormatHistory(code, 'Anulado', `Formato anulado: ${item.name}`);
  }

  private addFormatHistory(code: string, action: OfficialFormatHistoryEntry['action'], detail: string): void {
    const entry: OfficialFormatHistoryEntry = { code, action, detail, date: new Date().toISOString() };
    const history = [...this.formatHistory(), entry];
    this.formatHistory.set(history);
    this.persist('satt-config-format-history', history);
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

  private restore<T>(key: string, defaults: T): T {
    try {
      const stored = localStorage.getItem(key);
      if (stored) return JSON.parse(stored) as T;
    } catch {
      // fallback
    }
    return defaults;
  }

  private persist(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // fallback
    }
  }
}
