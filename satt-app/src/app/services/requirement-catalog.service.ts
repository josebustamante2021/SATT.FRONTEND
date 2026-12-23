import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type RequirementStage = 'Inscripción' | 'Revisión' | 'Asesoría' | 'Sustentación' | 'Certificación';
export type RequirementComplianceType = 'automatic' | 'payment' | 'document';
export type RequirementSlaUnit = 'hours' | 'days' | 'business-days';
export type PaymentBaseDate = 'none' | 'requirement' | 'stage-start' | 'manual';

/** Campo del formato que se completa automáticamente con un dato del sistema (token `{{...}}`). */
export interface RequirementFormatField {
  id: string;
  label: string;
  token: string;
}

/** Datos del sistema disponibles para completar un campo del formato, con un valor de ejemplo para la vista previa. */
export const requirementFormatDataSources: ReadonlyArray<{ token: string; label: string; sample: string }> = [
  { token: '{{expediente}}', label: 'Expediente', sample: 'EXP-2026-001' },
  { token: '{{nombre}}', label: 'Tesista', sample: 'Ana Pérez Ramos' },
  { token: '{{etapa}}', label: 'Etapa', sample: 'Inscripción' },
  { token: '{{requisito}}', label: 'Requisito', sample: 'Requisito' },
  { token: '{{responsable}}', label: 'Responsable', sample: 'Responsable' },
  { token: '{{autorizador}}', label: 'Autorizador de desbloqueo', sample: 'Autorizador' },
  { token: '{{estado}}', label: 'Estado', sample: 'Activo' },
  { token: '{{sla}}', label: 'SLA', sample: '10 días hábiles' },
  { token: '{{fecha}}', label: 'Fecha actual', sample: '17/12/2026' },
];

export interface RequirementCatalogItem {
  id: string;
  itemNumber: number;
  name: string;
  /** Ya no se captura en el formulario; se conserva solo en registros guardados antes del cambio. */
  description?: string;
  stage: RequirementStage;
  responsible: string;
  mandatory: boolean;
  complianceType: RequirementComplianceType;
  isFormat: boolean;
  /** Legado: el formato oficial se resuelve ahora en el mapeo de datos; no se edita desde el formulario. */
  formatCode?: string;
  formatName?: string;
  formatInstructions?: string;
  formatFileName?: string;
  /** Campos del formato que se completan automáticamente (mapeo de datos). */
  formatFields: RequirementFormatField[];
  advisingTypeId?: string;
  /** Código del concepto de pago; solo aplica con cumplimiento Pago y tipo de asesoría asociado. */
  conceptCode?: string;
  slaDays: number;
  slaUnit: RequirementSlaUnit;
  /** Legado: la fecha base del control ya no se captura en el formulario. */
  paymentBaseDate?: PaymentBaseDate;
  paymentRequirementId?: string;
  unlockRole: string;
  unlockUserId?: string;
  notificationIds: string[];
  /** Ids de `/configuracion/botones` asociados al requisito. */
  buttonIds: string[];
  active: boolean;
}

export const requirementStages: RequirementStage[] = [
  'Inscripción',
  'Revisión',
  'Asesoría',
  'Sustentación',
  'Certificación',
];

export const defaultFormatFields = (): RequirementFormatField[] => [
  { id: 'expediente', label: 'Expediente', token: '{{expediente}}' },
  { id: 'tesista', label: 'Tesista', token: '{{nombre}}' },
  { id: 'etapa', label: 'Etapa', token: '{{etapa}}' },
  { id: 'requisito', label: 'Requisito', token: '{{requisito}}' },
  { id: 'responsable', label: 'Responsable', token: '{{responsable}}' },
  { id: 'fecha', label: 'Fecha', token: '{{fecha}}' },
];

/** Requisito tal como lo devuelve SATT.API (`/api/Requisito`, tabla `IDO_SATT.REQUISITO`). */
interface RequisitoApiDto {
  idRequisito: number;
  numeroItem: number;
  nombre: string;
  etapa: string;
  responsable: string;
  obligatorio: boolean;
  tipoCumplimiento: string;
  esFormato: boolean;
  archivoFormato: string | null;
  tipoAsesoria: string | null;
  codigoConcepto: string | null;
  sla: number;
  unidadSla: string;
  autorizador: string | null;
  idUsuarioDesbloqueo: number | null;
  botones: number[];
  notificaciones: string[];
  camposFormato: Array<{ dato: string; etiqueta: string }>;
  activo: boolean;
}

interface RequisitoApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: string[];
}

const COMPLIANCE_TO_API: Record<RequirementComplianceType, string> = { automatic: 'AUTOMATICO', payment: 'PAGO', document: 'DOCUMENTO' };
const SLA_UNIT_TO_API: Record<RequirementSlaUnit, string> = { hours: 'HORAS', days: 'DIAS', 'business-days': 'DIAS_HABILES' };
const fromApiValue = <T extends string>(map: Record<T, string>, value: string, fallback: T): T =>
  (Object.keys(map) as T[]).find((key) => map[key] === (value ?? '').toUpperCase()) ?? fallback;
/** Los ids de notificación del frontend (`req-generated`) son el TIPO de `/api/ConfigNotificacion` (`REQ_GENERATED`). */
const notificationTipo = (id: string): string => id.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 40);
const notificationId = (tipo: string): string => tipo.toLowerCase().replace(/_/g, '-');
const numericId = (value?: string): number | null => (value && /^\d+$/.test(value) ? Number(value) : null);

/**
 * Catálogo de requisitos de `/configuracion/requisitos`, guardado en SATT.API (`/api/Requisito`).
 * El id de cada requisito es `ID_REQUISITO` como texto. Arranca vacío y se llena al llegar la respuesta.
 */
@Injectable({ providedIn: 'root' })
export class RequirementCatalogService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = 'http://localhost:5292/api/Requisito';
  /** Clave del prototipo local; ya no se usa y se borra al cargar. */
  private readonly legacyStorageKey = 'satt-requirements-catalog';

  readonly items = signal<RequirementCatalogItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    try {
      localStorage.removeItem(this.legacyStorageKey);
    } catch {
      // Sin almacenamiento local no hay nada que limpiar.
    }
    void this.reload();
  }

  /** Vuelve a leer el catálogo desde SATT.API. */
  async reload(): Promise<void> {
    this.loading.set(true);
    try {
      const response = await firstValueFrom(this.http.get<RequisitoApiResponse<RequisitoApiDto[]>>(this.endpoint));
      if (!response?.success) throw new Error(response?.message || 'No se pudieron leer los requisitos desde SATT.API.');
      this.items.set((response.data ?? []).map((dto) => this.fromApi(dto)));
      this.error.set('');
    } catch (error) {
      this.error.set(this.errorMessage(error, 'No se pudieron leer los requisitos desde SATT.API.'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Crea (POST) o actualiza (PUT) el requisito y devuelve lo guardado (id y N°/Ítem de la base); null si la API lo rechaza (el motivo queda en `error`). */
  async save(item: RequirementCatalogItem): Promise<RequirementCatalogItem | null> {
    const id = numericId(item.id);
    try {
      const request = id === null
        ? this.http.post<RequisitoApiResponse<RequisitoApiDto>>(this.endpoint, this.toApi(item, null))
        : this.http.put<RequisitoApiResponse<RequisitoApiDto>>(`${this.endpoint}/${id}`, this.toApi(item, item.itemNumber));
      const response = await firstValueFrom(request);
      if (!response?.success || !response.data) throw new Error(response?.message || 'No se pudo guardar el requisito en SATT.API.');
      const saved = this.fromApi(response.data);
      this.items.update((items) => [saved, ...items.filter((current) => current.id !== saved.id)]);
      this.error.set('');
      return saved;
    } catch (error) {
      this.error.set(this.errorMessage(error, 'No se pudo guardar el requisito en SATT.API.'));
      return null;
    }
  }

  /** Activa o anula el requisito (la API no borra: anular es `ACTIVO = 0`). */
  async setActive(id: string, active: boolean): Promise<boolean> {
    const item = this.items().find((current) => current.id === id);
    return item ? !!(await this.save({ ...item, active })) : false;
  }

  nextItemNumber(): number {
    return Math.max(0, ...this.items().map((item) => item.itemNumber)) + 1;
  }

  private fromApi(dto: RequisitoApiDto): RequirementCatalogItem {
    const stage = requirementStages.find((value) => value === dto.etapa) ?? requirementStages[0];
    return {
      id: String(dto.idRequisito),
      itemNumber: dto.numeroItem,
      name: dto.nombre,
      stage,
      responsible: dto.responsable,
      mandatory: dto.obligatorio,
      complianceType: fromApiValue(COMPLIANCE_TO_API, dto.tipoCumplimiento, 'document'),
      isFormat: dto.esFormato,
      formatFileName: dto.archivoFormato ?? undefined,
      formatFields: (dto.camposFormato ?? []).map((field, index) => ({
        id: `field-${dto.idRequisito}-${index}`,
        label: field.etiqueta,
        token: field.dato,
      })),
      advisingTypeId: dto.tipoAsesoria ?? undefined,
      conceptCode: dto.codigoConcepto ?? undefined,
      slaDays: dto.sla,
      slaUnit: fromApiValue(SLA_UNIT_TO_API, dto.unidadSla, 'business-days'),
      unlockRole: dto.autorizador ?? '',
      unlockUserId: dto.idUsuarioDesbloqueo ? String(dto.idUsuarioDesbloqueo) : undefined,
      notificationIds: (dto.notificaciones ?? []).map(notificationId),
      buttonIds: (dto.botones ?? []).map(String),
      active: dto.activo,
    };
  }

  private toApi(item: RequirementCatalogItem, itemNumber: number | null) {
    return {
      numeroItem: itemNumber,
      nombre: item.name.trim(),
      etapa: item.stage,
      responsable: item.responsible.trim(),
      obligatorio: item.mandatory,
      tipoCumplimiento: COMPLIANCE_TO_API[item.complianceType],
      esFormato: item.isFormat,
      archivoFormato: item.isFormat ? item.formatFileName ?? null : null,
      tipoAsesoria: item.advisingTypeId ?? null,
      codigoConcepto: item.conceptCode?.trim() || null,
      sla: Math.max(1, Math.trunc(item.slaDays)),
      unidadSla: SLA_UNIT_TO_API[item.slaUnit],
      autorizador: item.unlockRole.trim() || null,
      idUsuarioDesbloqueo: numericId(item.unlockUserId),
      botones: [...new Set(item.buttonIds.map((id) => numericId(id)).filter((id): id is number => id !== null))],
      notificaciones: [...new Set(item.notificationIds.map(notificationTipo))],
      camposFormato: item.isFormat
        ? item.formatFields.map((field) => ({ dato: field.token, etiqueta: field.label.trim() }))
        : [],
      activo: item.active,
    };
  }

  private errorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<RequisitoApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return details ? `${body.message} ${details}` : body.message;
      if (error.status === 0) return `${fallback} Verifica que SATT.API esté en ejecución.`;
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }
}
