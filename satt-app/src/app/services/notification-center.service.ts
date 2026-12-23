import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { profileIdForRoleCode } from './profile-role-codes';

export interface SattNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type: 'info' | 'warning' | 'success';
}

export type NotificationEvent =
  | 'requirement-generated'
  | 'requirement-activated'
  | 'requirement-status'
  | 'expediente-status'
  | 'compliance'
  | 'alert'
  | 'sla-expiry'
  | 'sla-unlock'
  | 'designation-assigned';

export type NotificationRecipientRole =
  | 'tesista'
  | 'responsible'
  | 'advisor'
  | 'reviewer'
  | 'school'
  | 'ciei'
  | 'grades'
  | 'administrator';

/** Canales permitidos: únicamente correo y aplicativo. */
export type NotificationChannel = 'EMAIL' | 'APP';

export type NotificationModule =
  | 'expedientes'
  | 'requisitos'
  | 'pagos'
  | 'asesorias'
  | 'designaciones'
  | 'resoluciones'
  | 'sustentaciones'
  | 'usuarios'
  | 'administracion';

export type NotificationKind = 'informativa' | 'recordatorio' | 'alerta' | 'aprobacion';
export type NotificationLogic = 'AND' | 'OR';
export type NotificationRuleOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains';
export type NotificationTimeUnit = 'minutes' | 'hours' | 'days';

export interface NotificationRule {
  id: string;
  field: string;
  operator: NotificationRuleOperator;
  value: string;
}

export interface NotificationRuleGroup {
  id: string;
  logic: NotificationLogic;
  rules: NotificationRule[];
}

/** Programación configurable; la ejecución real corresponde al backend, nunca a temporizadores del navegador. */
export interface NotificationSchedule {
  mode: 'immediate' | 'scheduled';
  leadValue: number;
  leadUnit: NotificationTimeUnit;
  reminderEvery: number;
  reminderUnit: NotificationTimeUnit;
  maxReminders: number;
  sendTime: string;
  sendDays: number[];
  maxAttempts: number;
}

export interface NotificationStatusTemplate {
  id: string;
  name: string;
  /** Configuración activa. Anular una notificación la deja inactiva sin eliminarla. */
  enabled: boolean;
  module: NotificationModule;
  kind: NotificationKind;
  description: string;
  emailEnabled: boolean;
  appEnabled: boolean;
  /** Perfiles reales (ids de AccessControlService) que reciben la notificación como principales, CC y BCC. */
  recipientProfiles: string[];
  ccProfiles: string[];
  bccProfiles: string[];
  ruleLogic: NotificationLogic;
  ruleGroups: NotificationRuleGroup[];
  schedule: NotificationSchedule;
  event: NotificationEvent;
  stage: string;
  status: string;
  banner: string;
  subject: string;
  template: string;
  sender: string;
  senderName: string;
  replyTo: string;
  footer: string;
  recipientRoles: NotificationRecipientRole[];
  additionalRecipients: string;
}

export interface SattNotificationSettings {
  enabled: boolean;
  banner: string;
  subject: string;
  template: string;
  sender: string;
  senderName: string;
  replyTo: string;
  footer: string;
  /** Zona horaria (IANA) con la que el backend interpreta la hora de envío programado. */
  timezone: string;
  notifications: NotificationStatusTemplate[];
}

export interface NotificationEventContext {
  event: NotificationEvent;
  stage?: string;
  status?: string;
  nombre?: string;
  expediente?: string;
  requisito?: string;
  estado?: string;
  sla?: string;
  fechaBasePago?: string;
  autorizador?: string;
  responsables?: string[];
  notificationIds?: string[];
  docente?: string;
  rol?: string;
  resolucion?: string;
  fecha?: string;
  responsable?: string;
}

/** Resultado de un envío simulado: alerta interna y correo (sin servicio real conectado). */
export interface NotificationDispatch {
  subject: string;
  body: string;
  recipients: string[];
  alertCreated: boolean;
  emailSimulated: boolean;
}

export const notificationEventOptions: Array<{ value: NotificationEvent; label: string }> = [
  { value: 'requirement-generated', label: 'Generación de requisito' },
  { value: 'requirement-activated', label: 'Activación de requisito' },
  { value: 'requirement-status', label: 'Cambio de estado del requisito' },
  { value: 'expediente-status', label: 'Cambio de estado del expediente' },
  { value: 'compliance', label: 'Cumplimiento' },
  { value: 'alert', label: 'Alerta' },
  { value: 'sla-expiry', label: 'Vencimiento de SLA' },
  { value: 'sla-unlock', label: 'Desbloqueo de SLA' },
  { value: 'designation-assigned', label: 'Designación de docente' },
];

export const notificationModuleOptions: Array<{ value: NotificationModule; label: string }> = [
  { value: 'expedientes', label: 'Expedientes' },
  { value: 'requisitos', label: 'Requisitos' },
  { value: 'pagos', label: 'Pagos' },
  { value: 'asesorias', label: 'Asesorías' },
  { value: 'designaciones', label: 'Designaciones' },
  { value: 'resoluciones', label: 'Resoluciones' },
  { value: 'sustentaciones', label: 'Sustentaciones' },
  { value: 'usuarios', label: 'Usuarios' },
  { value: 'administracion', label: 'Administración' },
];

export const notificationKindOptions: Array<{ value: NotificationKind; label: string }> = [
  { value: 'informativa', label: 'Informativa' },
  { value: 'recordatorio', label: 'Recordatorio' },
  { value: 'alerta', label: 'Alerta' },
  { value: 'aprobacion', label: 'Aprobación' },
];

export const notificationRuleOperatorOptions: Array<{ value: NotificationRuleOperator; label: string }> = [
  { value: 'eq', label: 'Es igual a' },
  { value: 'neq', label: 'Es distinto de' },
  { value: 'gt', label: 'Mayor que' },
  { value: 'gte', label: 'Mayor o igual que' },
  { value: 'lt', label: 'Menor que' },
  { value: 'lte', label: 'Menor o igual que' },
  { value: 'contains', label: 'Contiene' },
];

export const notificationRuleFieldOptions: Array<{ value: string; label: string; numeric?: boolean }> = [
  { value: 'stage', label: 'Etapa' },
  { value: 'status', label: 'Estado' },
  { value: 'requirement', label: 'Requisito' },
  { value: 'modality', label: 'Modalidad' },
  { value: 'sla', label: 'SLA (días hábiles)', numeric: true },
  { value: 'daysToExpiry', label: 'Días para vencer', numeric: true },
];

export const notificationTimeUnitOptions: Array<{ value: NotificationTimeUnit; label: string }> = [
  { value: 'minutes', label: 'Minutos' },
  { value: 'hours', label: 'Horas' },
  { value: 'days', label: 'Días' },
];

export const notificationTimezoneOptions: Array<{ value: string; label: string }> = [
  { value: 'America/Lima', label: 'Perú (America/Lima, UTC−5)' },
  { value: 'America/Bogota', label: 'Colombia (America/Bogota, UTC−5)' },
  { value: 'America/Guayaquil', label: 'Ecuador (America/Guayaquil, UTC−5)' },
  { value: 'America/Santiago', label: 'Chile (America/Santiago)' },
  { value: 'America/Argentina/Buenos_Aires', label: 'Argentina (America/Argentina/Buenos_Aires, UTC−3)' },
  { value: 'America/Mexico_City', label: 'México (America/Mexico_City)' },
  { value: 'UTC', label: 'UTC' },
];

const commonVariables = ['nombre', 'expediente', 'etapa', 'estado', 'fecha'];

/** Variables dinámicas permitidas por evento (se validan al guardar la plantilla). */
export const notificationVariablesByEvent: Record<NotificationEvent, string[]> = {
  'requirement-generated': [...commonVariables, 'requisito', 'responsable', 'sla', 'fechaBasePago'],
  'requirement-activated': [...commonVariables, 'requisito', 'responsable', 'sla', 'fechaBasePago'],
  'requirement-status': [...commonVariables, 'requisito', 'responsable', 'sla', 'fechaBasePago'],
  'expediente-status': [...commonVariables, 'requisito', 'responsable'],
  compliance: [...commonVariables, 'requisito', 'responsable', 'fechaBasePago'],
  alert: [...commonVariables, 'requisito', 'responsable'],
  'sla-expiry': [...commonVariables, 'requisito', 'responsable', 'sla', 'fechaBasePago'],
  'sla-unlock': [...commonVariables, 'requisito', 'responsable', 'sla', 'autorizador'],
  'designation-assigned': [...commonVariables, 'docente', 'rol', 'resolucion'],
};

const moduleForEvent = (event: NotificationEvent): NotificationModule => ({
  'requirement-generated': 'requisitos',
  'requirement-activated': 'requisitos',
  'requirement-status': 'requisitos',
  'expediente-status': 'expedientes',
  compliance: 'requisitos',
  alert: 'administracion',
  'sla-expiry': 'requisitos',
  'sla-unlock': 'requisitos',
  'designation-assigned': 'designaciones',
} as const)[event];

const kindForEvent = (event: NotificationEvent): NotificationKind =>
  event === 'sla-expiry' || event === 'alert' ? 'alerta' : event === 'compliance' ? 'aprobacion' : 'informativa';

export const defaultNotificationSchedule = (): NotificationSchedule => ({
  mode: 'immediate',
  leadValue: 0,
  leadUnit: 'days',
  reminderEvery: 1,
  reminderUnit: 'days',
  maxReminders: 0,
  sendTime: '08:00',
  sendDays: [1, 2, 3, 4, 5],
  maxAttempts: 3,
});

export const notificationRecipientOptions: Array<{ value: NotificationRecipientRole; label: string }> = [
  { value: 'tesista', label: 'Tesista' },
  { value: 'responsible', label: 'Responsable del requisito' },
  { value: 'advisor', label: 'Docente asesor' },
  { value: 'reviewer', label: 'Docente revisor' },
  { value: 'school', label: 'Escuela Profesional' },
  { value: 'ciei', label: 'CIEI' },
  { value: 'grades', label: 'Grados y Títulos' },
  { value: 'administrator', label: 'Administrador' },
];

const defaultTemplate = (
  id: string,
  name: string,
  event: NotificationEvent,
  status: string,
  banner: string,
  recipientRoles: NotificationRecipientRole[],
): NotificationStatusTemplate => ({
  id,
  name,
  enabled: true,
  event,
  stage: '',
  status,
  banner,
  subject: name,
  template: 'Hola {{nombre}}, el expediente {{expediente}} tiene una actualización en {{requisito}}: {{estado}}.',
  sender: 'notificaciones@satt.upsjb.edu.pe',
  senderName: 'SATT - Universidad Privada San Juan Bautista',
  replyTo: 'soporte-satt@upsjb.edu.pe',
  footer: 'Este mensaje fue generado por SATT. No responda a este correo.',
  recipientRoles,
  additionalRecipients: '',
  module: moduleForEvent(event),
  kind: kindForEvent(event),
  description: '',
  emailEnabled: true,
  appEnabled: true,
  recipientProfiles: [],
  ccProfiles: [],
  bccProfiles: [],
  ruleLogic: 'AND',
  ruleGroups: [],
  schedule: defaultNotificationSchedule(),
});

const designationTemplate = (): NotificationStatusTemplate => ({
  ...defaultTemplate(
    'designation-assigned',
    'Designación de docente',
    'designation-assigned',
    'Asignado',
    'Se registró la designación de un docente para tu expediente.',
    ['tesista'],
  ),
  subject: 'Designación de {{rol}} para tu expediente {{expediente}}',
  template: 'Hola {{nombre}}, se designó al docente {{docente}} como {{rol}} en tu expediente {{expediente}} mediante la resolución directoral {{resolucion}}. Los documentos de asignación ya figuran como aprobados en tu expediente.',
});

const defaultSettings: SattNotificationSettings = {
  enabled: true,
  banner: 'Tienes una actualización pendiente en tu expediente.',
  subject: 'Actualización de tu expediente SATT',
  template: 'Hola {{nombre}}, tienes una tarea pendiente para el expediente {{expediente}}. Ingresa al SATT para revisar los detalles.',
  sender: 'notificaciones@satt.upsjb.edu.pe',
  senderName: 'SATT - Universidad Privada San Juan Bautista',
  replyTo: 'soporte-satt@upsjb.edu.pe',
  footer: 'Este mensaje fue generado por SATT. No responda a este correo.',
  timezone: 'America/Lima',
  notifications: [
    defaultTemplate('req-generated', 'Requisito generado', 'requirement-generated', 'Pendiente', 'Se generó un nuevo requisito.', ['tesista', 'responsible']),
    defaultTemplate('req-activated', 'Requisito activado', 'requirement-activated', 'En proceso', 'El requisito ya está disponible para atención.', ['tesista', 'responsible']),
    defaultTemplate('req-status', 'Cambio de estado del requisito', 'requirement-status', 'Observado', 'El requisito cambió de estado.', ['tesista', 'responsible', 'school']),
    defaultTemplate('compliance', 'Cumplimiento registrado', 'compliance', 'Cumplido', 'Se registró el cumplimiento de un requisito.', ['tesista', 'responsible', 'administrator']),
    defaultTemplate('sla-expiry', 'SLA vencido', 'sla-expiry', 'Vencido', 'El plazo SLA venció y requiere atención.', ['responsible', 'school', 'administrator']),
    defaultTemplate('sla-unlock', 'SLA desbloqueado', 'sla-unlock', 'Desbloqueado', 'El bloqueo de SLA fue autorizado.', ['tesista', 'responsible', 'administrator']),
    designationTemplate(),
  ],
};

/** Configuración de notificaciones en SATT.API (tablas CONFIG_NOTIFICACION, CONFIG_NOTIF_DEST, CONFIG_NOTIF_REGLA, CONFIG_NOTIF_PROGRAM y CONFIG_GENERAL_NOTIF). */
interface NotifApiResponse<T> { success: boolean; message: string; data: T | null; errors: string[]; }
interface ConfigNotifApiDto {
  idConfigNotif: number; tipo: string; asunto: string; plantilla: string; enviaCorreo: boolean;
  nombreInterno: string | null; evento: string | null; estadoCondicion: string | null; enviaNotifApp: boolean;
  banner: string | null; remitenteCorreo: string | null; remitenteNombre: string | null; correoRespuesta: string | null;
  pieMensaje: string | null; evitarDuplicados: boolean; cancelarAlCumplir: boolean; modulo: string | null;
  tipoNotificacion: string | null; descripcion: string | null; etapa: string | null; logicaGrupos: string; activo: boolean;
}
type ConfigNotifSaveApiDto = Omit<ConfigNotifApiDto, 'idConfigNotif' | 'tipo'> & { tipo?: string; idEtapa: number | null };
interface ConfigNotifDestApiDto { idDestinatario: number; idConfigNotif: number; tipoDestinatario: string; idPerfil: number | null; correo: string | null; tipoCopia: string; activo: boolean; }
interface ConfigNotifReglaApiDto { idRegla: number; idConfigNotif: number; campoCondicion: string; operador: string; valorCondicion: string; grupoCondicion: number; operadorGrupo: string | null; activo: boolean; }
interface ConfigNotifProgramApiDto {
  idProgramacion: number; idConfigNotif: number; tipoEnvio: string; anticipacion: number | null; unidadAnticipacion: string | null;
  frecuencia: number | null; unidadFrecuencia: string | null; maxRecordatorios: number | null; horaEnvio: string | null;
  diasEnvio: string | null; zonaHoraria: string | null; maxIntentosEnvio: number; activo: boolean;
}
interface ConfigGeneralApiDto {
  idConfigGeneral: number; notificacionesHabilitadas: boolean; correoRemitente: string; nombreRemitente: string;
  correoRespuesta: string | null; pieGeneral: string | null; bannerGeneral: string | null; zonaHoraria: string; activo: boolean;
}
interface RolLiteApiDto { idRol: number; codigo: string; }
/** Filas guardadas de una notificación; `snapshot` es la última versión enviada o leída. */
interface ServerTemplate { configId: number; dest: ConfigNotifDestApiDto[]; rules: ConfigNotifReglaApiDto[]; program: ConfigNotifProgramApiDto | null; snapshot: string; }
interface DestDraft { tipoDestinatario: string; idPerfil: number | null; correo: string | null; tipoCopia: 'PARA' | 'CC' | 'CCO'; }
interface RuleDraft { campoCondicion: string; operador: string; valorCondicion: string; grupoCondicion: number; operadorGrupo: string; }

const API_DAYS = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];
const API_UNITS: Record<NotificationTimeUnit, string> = { minutes: 'MINUTOS', hours: 'HORAS', days: 'DIAS' };
const RULE_OPERATOR_ALIASES: Record<string, NotificationRuleOperator> = {
  IGUAL: 'eq', DISTINTO: 'neq', MAYOR: 'gt', MAYOR_IGUAL: 'gte', MENOR: 'lt', MENOR_IGUAL: 'lte', CONTIENE: 'contains',
};
/** Id de notificación del frontend ↔ TIPO en la base (req-generated ↔ REQ_GENERATED). */
const tipoForTemplateId = (id: string): string => id.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 40);
const templateIdForTipo = (tipo: string): string => tipo.toLowerCase().replace(/_/g, '-');
/** El frontend usa {{variable}}; la API valida marcadores {variable}. */
const toApiText = (text: string): string => text.replace(/\{\{(\w+)\}\}/g, '{$1}');
const fromApiText = (text: string | null): string => (text ?? '').replace(/\{(\w+)\}/g, '{{$1}}');
const unitFromApi = (value: string | null): NotificationTimeUnit => {
  const unit = (value ?? '').toUpperCase();
  return unit.startsWith('MIN') ? 'minutes' : unit.startsWith('HORA') ? 'hours' : 'days';
};

@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = 'http://localhost:5292/api';
  private readonly storageKey = 'satt-notification-center';
  readonly items = signal<SattNotification[]>(this.restore());
  readonly settings = signal<SattNotificationSettings>({
    ...defaultSettings,
    notifications: defaultSettings.notifications.map((item) => ({ ...item })),
  });
  readonly enabled = signal(this.settings().enabled);
  /** Estado de la carga y del guardado en SATT.API. */
  readonly configLoading = signal(true);
  readonly configError = signal('');

  private serverTemplates = new Map<string, ServerTemplate>();
  private roleIds = new Map<string, number>();
  private generalId: number | null = null;
  private generalSnapshot = '';
  private configReady = false;
  private syncRunning = false;
  private syncPending = false;

  constructor() {
    try {
      localStorage.removeItem('satt-notification-settings');
    } catch {
      // Sin almacenamiento local disponible.
    }
    void this.reloadConfig();
  }

  /** Guarda la configuración y la sincroniza con SATT.API (solo se envía lo que cambió). */
  saveSettings(value: SattNotificationSettings): void {
    this.settings.set(value);
    this.enabled.set(value.enabled);
    this.queueSync();
  }

  notifyEvent(context: NotificationEventContext): NotificationDispatch | null {
    if (!this.enabled()) return null;
    const settings = this.settings();
    const candidates = context.notificationIds?.length
      ? settings.notifications.filter((item) => context.notificationIds?.includes(item.id))
      : settings.notifications;
    const template = candidates.find((item) =>
      item.enabled
      && item.event === context.event
      && (!item.stage || item.stage === context.stage)
      && (!item.status || item.status.toLocaleLowerCase() === (context.status ?? '').toLocaleLowerCase()),
    ) ?? candidates.find((item) => item.enabled && item.event === context.event);
    if (!template) return null;
    const variables: Record<string, string> = {
      nombre: context.nombre ?? 'Usuario',
      expediente: context.expediente ?? '',
      requisito: context.requisito ?? '',
      etapa: context.stage ?? '',
      estado: context.estado ?? context.status ?? '',
      sla: context.sla ?? '',
      fechaBasePago: context.fechaBasePago ?? '',
      autorizador: context.autorizador ?? '',
      docente: context.docente ?? '',
      rol: context.rol ?? '',
      resolucion: context.resolucion ?? '',
      fecha: context.fecha ?? new Intl.DateTimeFormat('es-PE').format(new Date()),
      responsable: context.responsable ?? context.responsables?.join(', ') ?? '',
    };
    const body = this.render(template.template, variables);
    const footer = this.render(template.footer, variables);
    const subject = this.render(template.subject, variables);
    const message = `${this.render(template.banner, variables)} ${body}${footer ? ` ${footer}` : ''}`.trim();
    // Cada canal es independiente: la alerta del aplicativo no depende del correo.
    if (template.appEnabled) {
      this.add({
        title: subject,
        message,
        type: context.event === 'sla-expiry' ? 'warning' : context.event === 'compliance' || context.event === 'designation-assigned' ? 'success' : 'info',
      });
    }
    return {
      subject,
      body: message,
      recipients: this.notificationRecipients(template),
      alertCreated: template.appEnabled,
      emailSimulated: template.emailEnabled,
    };
  }

  notifyExpediente(title: string, expediente: string, owner: string): void {
    this.notifyEvent({
      event: 'requirement-status',
      status: title,
      estado: title,
      nombre: owner,
      expediente,
      requisito: 'Tarea por expediente',
    });
  }

  notificationRecipients(template: NotificationStatusTemplate): string[] {
    const roles = template.recipientRoles.map((role) => notificationRecipientOptions.find((option) => option.value === role)?.label ?? role);
    const additional = template.additionalRecipients
      .split(/[,;\n]/)
      .map((email) => email.trim())
      .filter(Boolean);
    return [...new Set([...roles, ...additional])];
  }

  updateNotificationTemplate(
    id: string,
    field: keyof Omit<NotificationStatusTemplate, 'id'>,
    value: string | boolean | NotificationRecipientRole[],
  ): void {
    this.settings.update((current) => ({
      ...current,
      notifications: current.notifications.map((item) => item.id === id ? { ...item, [field]: value } : item),
    }));
  }

  /** Crea o reemplaza una configuración completa y la persiste de inmediato. */
  saveNotificationTemplate(template: NotificationStatusTemplate): void {
    const current = this.settings();
    const exists = current.notifications.some((item) => item.id === template.id);
    this.saveSettings({
      ...current,
      notifications: exists
        ? current.notifications.map((item) => item.id === template.id ? template : item)
        : [...current.notifications, template],
    });
  }

  /** Anular (false) o reactivar (true) sin eliminar la configuración. */
  setNotificationTemplateEnabled(id: string, enabled: boolean): void {
    const current = this.settings();
    this.saveSettings({
      ...current,
      notifications: current.notifications.map((item) => item.id === id ? { ...item, enabled } : item),
    });
  }

  addNotificationTemplate(): void {
    this.settings.update((current) => ({
      ...current,
      notifications: [
        ...current.notifications,
        defaultTemplate(
          `status-${Date.now()}`,
          'Nueva notificación',
          'requirement-status',
          '',
          '',
          ['tesista', 'responsible'],
        ),
      ],
    }));
  }

  removeNotificationTemplate(id: string): void {
    this.settings.update((current) => ({
      ...current,
      notifications: current.notifications.filter((item) => item.id !== id),
    }));
  }

  add(notification: Omit<SattNotification, 'id' | 'time' | 'read'>): void {
    const time = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' }).format(new Date());
    this.items.update((items) => [{ ...notification, id: `n-${Date.now()}`, time: `Hoy · ${time}`, read: false }, ...items]);
    this.persist();
  }

  markRead(id: string): void {
    this.items.update((items) => items.map((item) => item.id === id ? { ...item, read: true } : item));
    this.persist();
  }

  toggleRead(id: string): void {
    this.items.update((items) => items.map((item) => item.id === id ? { ...item, read: !item.read } : item));
    this.persist();
  }

  markAllRead(): void {
    this.items.update((items) => items.map((item) => ({ ...item, read: true })));
    this.persist();
  }

  private render(template: string, variables: Record<string, string>): string {
    return Object.entries(variables).reduce(
      (result, [key, value]) => result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value),
      template,
    );
  }

  private restore(): SattNotification[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
      if (Array.isArray(saved)) return saved as SattNotification[];
    } catch {
      // Usa avisos locales de muestra.
    }
    return [
      { id: 'seed-1', title: 'Expediente pendiente', message: 'Hay un expediente que requiere tu atención.', time: 'Hoy', read: false, type: 'warning' },
      { id: 'seed-2', title: 'Revisión académica', message: 'Tienes una revisión pendiente de seguimiento.', time: 'Hoy', read: false, type: 'info' },
      { id: 'seed-3', title: 'Proceso actualizado', message: 'Se ha actualizado el estado de un proceso.', time: 'Ayer', read: true, type: 'success' },
    ];
  }

  private persist(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.items()));
    } catch {
      // Mantiene el estado en memoria.
    }
  }

  // --- SATT.API ---------------------------------------------------------------

  /** Lee notificaciones, destinatarios, reglas, programación y cuenta de salida desde SATT.API. */
  async reloadConfig(): Promise<void> {
    this.configLoading.set(true);
    try {
      const [configs, dest, rules, programs, generals, roles] = await Promise.all([
        this.apiGet<ConfigNotifApiDto[]>('ConfigNotificacion'),
        this.apiGet<ConfigNotifDestApiDto[]>('config-notif-dest'),
        this.apiGet<ConfigNotifReglaApiDto[]>('config-notif-regla'),
        this.apiGet<ConfigNotifProgramApiDto[]>('config-notif-program'),
        this.apiGet<ConfigGeneralApiDto[]>('config-general-notif'),
        this.apiGet<RolLiteApiDto[]>('Rol'),
      ]);
      this.roleIds = new Map(roles.map((role) => [profileIdForRoleCode(role.codigo), role.idRol]));
      const profileByRole = new Map(roles.map((role) => [role.idRol, profileIdForRoleCode(role.codigo)]));
      const general = generals.find((item) => item.activo) ?? null;
      this.generalId = general?.idConfigGeneral ?? null;
      const current = this.settings();
      const timezone = general && notificationTimezoneOptions.some((option) => option.value === general.zonaHoraria)
        ? general.zonaHoraria
        : defaultSettings.timezone;
      const serverTemplates = new Map<string, ServerTemplate>();
      const notifications = configs.map((config) => {
        const ownDest = dest.filter((item) => item.idConfigNotif === config.idConfigNotif);
        const ownRules = rules.filter((item) => item.idConfigNotif === config.idConfigNotif);
        const ownPrograms = programs.filter((item) => item.idConfigNotif === config.idConfigNotif);
        const program = ownPrograms.find((item) => item.activo) ?? ownPrograms[0] ?? null;
        const template = this.templateFromApi(config, ownDest, ownRules, program, profileByRole);
        serverTemplates.set(template.id, {
          configId: config.idConfigNotif, dest: ownDest, rules: ownRules, program, snapshot: JSON.stringify(template),
        });
        return template;
      });
      this.serverTemplates = serverTemplates;
      const next: SattNotificationSettings = {
        ...current,
        enabled: general?.notificacionesHabilitadas ?? current.enabled,
        banner: general?.bannerGeneral ?? '',
        sender: general?.correoRemitente ?? current.sender,
        senderName: general?.nombreRemitente ?? current.senderName,
        replyTo: general?.correoRespuesta ?? '',
        footer: general?.pieGeneral ?? '',
        timezone,
        notifications,
      };
      this.generalSnapshot = this.generalKey(next);
      this.settings.set(next);
      this.enabled.set(next.enabled);
      this.configReady = true;
      this.configError.set('');
    } catch (error) {
      this.configError.set(this.apiErrorMessage(error, 'No se pudo cargar la configuración de notificaciones desde SATT.API.'));
    } finally {
      this.configLoading.set(false);
    }
  }

  private queueSync(): void {
    if (!this.configReady) return;
    if (this.syncRunning) {
      this.syncPending = true;
      return;
    }
    void this.runSync();
  }

  private async runSync(): Promise<void> {
    this.syncRunning = true;
    let failed = false;
    try {
      this.syncPending = false;
      const settings = this.settings();
      if (this.generalKey(settings) !== this.generalSnapshot) await this.syncGeneral(settings);
      for (const template of settings.notifications) {
        const server = this.serverTemplates.get(template.id);
        if (!server || server.snapshot !== JSON.stringify(template)) await this.syncTemplate(template, server);
      }
      // Una notificación quitada de la lista se inactiva (la API no borra).
      const ids = new Set(settings.notifications.map((item) => item.id));
      for (const [id, server] of this.serverTemplates) {
        if (ids.has(id)) continue;
        const removed = JSON.parse(server.snapshot) as NotificationStatusTemplate;
        if (removed.enabled) await this.syncTemplate({ ...removed, enabled: false }, server);
        this.serverTemplates.delete(id);
      }
    } catch (error) {
      failed = true;
      this.syncPending = false;
      this.configError.set(this.apiErrorMessage(error, 'No se pudo guardar la configuración de notificaciones en SATT.API.'));
    }
    // Releer deja ids, valores normalizados y filas nuevas tal como quedaron en la base.
    const pending = this.syncPending ? this.settings() : null;
    const failure = this.configError();
    await this.reloadConfig();
    this.syncRunning = false;
    if (failed) {
      this.configError.set(failure);
      return;
    }
    if (pending) {
      // Cambios hechos mientras se guardaba: se envían ahora contra las filas recién leídas.
      this.settings.set(pending);
      this.enabled.set(pending.enabled);
      this.queueSync();
    }
  }

  private async syncGeneral(settings: SattNotificationSettings): Promise<void> {
    const body = {
      notificacionesHabilitadas: settings.enabled,
      correoRemitente: settings.sender.trim(),
      nombreRemitente: settings.senderName.trim(),
      correoRespuesta: settings.replyTo.trim() || null,
      pieGeneral: settings.footer.trim() || null,
      bannerGeneral: settings.banner.trim() || null,
      zonaHoraria: settings.timezone,
      activo: true,
    };
    if (this.generalId === null) {
      const created = await this.apiSend<ConfigGeneralApiDto>('POST', 'config-general-notif', body);
      this.generalId = created.idConfigGeneral;
    } else {
      await this.apiSend<ConfigGeneralApiDto>('PUT', `config-general-notif/${this.generalId}`, body);
    }
    this.generalSnapshot = this.generalKey(settings);
  }

  private async syncTemplate(template: NotificationStatusTemplate, server: ServerTemplate | undefined): Promise<void> {
    const body = this.toConfigDto(template);
    let configId = server?.configId;
    if (configId === undefined) {
      const created = await this.apiSend<ConfigNotifApiDto>('POST', 'ConfigNotificacion', { ...body, tipo: tipoForTemplateId(template.id) });
      configId = created.idConfigNotif;
    } else {
      await this.apiSend<ConfigNotifApiDto>('PUT', `ConfigNotificacion/${configId}`, body);
    }
    const id = configId;
    await this.syncRows(
      server?.dest ?? [],
      this.desiredDest(template),
      (row) => `${row.tipoDestinatario}|${row.idPerfil ?? ''}|${row.correo ?? ''}|${row.tipoCopia}`,
      (row) => row.idDestinatario,
      'config-notif-dest',
      (draft, activo) => ({ idConfigNotif: id, ...draft, activo }),
    );
    await this.syncRows(
      server?.rules ?? [],
      this.desiredRules(template),
      (row) => `${row.campoCondicion}|${row.operador.toUpperCase()}|${row.valorCondicion}|${row.grupoCondicion}|${(row.operadorGrupo ?? 'AND').toUpperCase()}`,
      (row) => row.idRegla,
      'config-notif-regla',
      (draft, activo) => ({ idConfigNotif: id, ...draft, activo }),
    );
    const program = this.toProgramDto(template, id);
    if (server?.program) await this.apiSend('PUT', `config-notif-program/${server.program.idProgramacion}`, program);
    else await this.apiSend('POST', 'config-notif-program', program);
    this.serverTemplates.set(template.id, {
      configId: id, dest: server?.dest ?? [], rules: server?.rules ?? [], program: server?.program ?? null, snapshot: JSON.stringify(template),
    });
  }

  /** Compara filas guardadas y deseadas por clave: reactiva, crea o inactiva solo lo necesario. */
  private async syncRows<Row extends { activo: boolean }, Draft>(
    existing: Row[],
    desired: Draft[],
    key: (row: Row | Draft) => string,
    rowId: (row: Row) => number,
    resource: string,
    toBody: (draft: Draft, activo: boolean) => unknown,
  ): Promise<void> {
    const pending = [...existing];
    for (const draft of desired) {
      const index = pending.findIndex((row) => key(row) === key(draft));
      if (index < 0) {
        await this.apiSend('POST', resource, toBody(draft, true));
        continue;
      }
      const [row] = pending.splice(index, 1);
      if (!row.activo) await this.apiSend('PUT', `${resource}/${rowId(row)}`, toBody(draft, true));
    }
    for (const row of pending) {
      if (row.activo) await this.apiSend('DELETE', `${resource}/${rowId(row)}`);
    }
  }

  private toConfigDto(template: NotificationStatusTemplate): ConfigNotifSaveApiDto {
    const text = (value: string): string | null => value.trim() ? toApiText(value.trim()) : null;
    return {
      asunto: toApiText(template.subject.trim() || template.name.trim()),
      plantilla: toApiText(template.template.trim()),
      enviaCorreo: template.emailEnabled,
      nombreInterno: template.name.trim() || null,
      evento: template.event,
      idEtapa: null,
      estadoCondicion: template.status.trim() || null,
      enviaNotifApp: template.appEnabled,
      banner: text(template.banner),
      remitenteCorreo: template.sender.trim() || null,
      remitenteNombre: template.senderName.trim() || null,
      correoRespuesta: template.replyTo.trim() || null,
      pieMensaje: text(template.footer),
      evitarDuplicados: true,
      cancelarAlCumplir: true,
      modulo: template.module,
      tipoNotificacion: template.kind,
      descripcion: template.description.trim() || null,
      etapa: template.stage || null,
      logicaGrupos: template.ruleLogic,
      activo: template.enabled,
    };
  }

  private desiredDest(template: NotificationStatusTemplate): DestDraft[] {
    const rows: DestDraft[] = template.recipientRoles.map((role) => ({
      tipoDestinatario: `ROL_${role.toUpperCase()}`, idPerfil: null, correo: null, tipoCopia: 'PARA',
    }));
    const profiles: Array<[string[], DestDraft['tipoCopia']]> = [
      [template.recipientProfiles, 'PARA'], [template.ccProfiles, 'CC'], [template.bccProfiles, 'CCO'],
    ];
    for (const [ids, tipoCopia] of profiles) {
      for (const profileId of ids) {
        const idPerfil = this.roleIds.get(profileId);
        if (idPerfil !== undefined) rows.push({ tipoDestinatario: 'PERFIL', idPerfil, correo: null, tipoCopia });
      }
    }
    const emails = [...new Set(template.additionalRecipients.split(/[,;\n]/).map((email) => email.trim().toLowerCase()).filter(Boolean))];
    for (const correo of emails) rows.push({ tipoDestinatario: 'CORREO', idPerfil: null, correo, tipoCopia: 'PARA' });
    return rows;
  }

  private desiredRules(template: NotificationStatusTemplate): RuleDraft[] {
    return template.ruleGroups.flatMap((group, index) => group.rules.map((rule) => ({
      campoCondicion: rule.field,
      operador: rule.operator.toUpperCase(),
      valorCondicion: rule.value.trim(),
      grupoCondicion: index + 1,
      operadorGrupo: group.logic,
    })));
  }

  private toProgramDto(template: NotificationStatusTemplate, idConfigNotif: number): Omit<ConfigNotifProgramApiDto, 'idProgramacion'> {
    const schedule = template.schedule;
    const scheduled = schedule.mode === 'scheduled';
    return {
      idConfigNotif,
      tipoEnvio: !scheduled ? 'INMEDIATO' : schedule.maxReminders > 0 ? 'RECORDATORIO' : 'PROGRAMADO',
      anticipacion: schedule.leadValue,
      unidadAnticipacion: API_UNITS[schedule.leadUnit],
      frecuencia: Math.max(1, schedule.reminderEvery),
      unidadFrecuencia: API_UNITS[schedule.reminderUnit],
      maxRecordatorios: schedule.maxReminders,
      horaEnvio: schedule.sendTime || null,
      diasEnvio: [...schedule.sendDays].sort((a, b) => a - b).map((day) => API_DAYS[day]).filter(Boolean).join(',') || null,
      zonaHoraria: this.settings().timezone,
      maxIntentosEnvio: schedule.maxAttempts,
      activo: true,
    };
  }

  private templateFromApi(
    config: ConfigNotifApiDto,
    dest: ConfigNotifDestApiDto[],
    rules: ConfigNotifReglaApiDto[],
    program: ConfigNotifProgramApiDto | null,
    profileByRole: Map<number, string>,
  ): NotificationStatusTemplate {
    const eventValue = (config.evento ?? '').toLowerCase();
    const event = notificationEventOptions.find((option) => option.value === eventValue)?.value ?? 'requirement-status';
    const activeDest = dest.filter((item) => item.activo);
    const profilesFor = (copy: string): string[] => activeDest
      .filter((item) => item.tipoDestinatario === 'PERFIL' && item.tipoCopia === copy && item.idPerfil !== null)
      .map((item) => profileByRole.get(item.idPerfil as number))
      .filter((id): id is string => !!id);
    const roles = activeDest
      .filter((item) => item.tipoDestinatario.startsWith('ROL_'))
      .map((item) => item.tipoDestinatario.slice(4).toLowerCase())
      .filter((role): role is NotificationRecipientRole => notificationRecipientOptions.some((option) => option.value === role));
    const groups = new Map<number, NotificationRuleGroup>();
    for (const rule of rules.filter((item) => item.activo).sort((a, b) => a.grupoCondicion - b.grupoCondicion || a.idRegla - b.idRegla)) {
      const group = groups.get(rule.grupoCondicion) ?? {
        id: `g-${config.idConfigNotif}-${rule.grupoCondicion}`,
        logic: (rule.operadorGrupo ?? '').toUpperCase() === 'OR' ? 'OR' : 'AND',
        rules: [],
      };
      const operator = rule.operador.toLowerCase();
      group.rules.push({
        id: `r-${rule.idRegla}`,
        field: rule.campoCondicion,
        operator: notificationRuleOperatorOptions.some((option) => option.value === operator)
          ? operator as NotificationRuleOperator
          : RULE_OPERATOR_ALIASES[rule.operador.toUpperCase()] ?? 'eq',
        value: rule.valorCondicion,
      });
      groups.set(rule.grupoCondicion, group);
    }
    const defaults = defaultNotificationSchedule();
    const days = (program?.diasEnvio ?? '').split(',').map((day) => API_DAYS.indexOf(day.trim().toUpperCase())).filter((day) => day >= 0);
    const module = notificationModuleOptions.find((option) => option.value === config.modulo)?.value ?? moduleForEvent(event);
    const kind = notificationKindOptions.find((option) => option.value === config.tipoNotificacion)?.value ?? kindForEvent(event);
    return {
      id: templateIdForTipo(config.tipo),
      name: config.nombreInterno || config.asunto || config.tipo,
      enabled: config.activo,
      module,
      kind,
      description: config.descripcion ?? '',
      emailEnabled: config.enviaCorreo,
      appEnabled: config.enviaNotifApp,
      recipientProfiles: profilesFor('PARA'),
      ccProfiles: profilesFor('CC'),
      bccProfiles: profilesFor('CCO'),
      ruleLogic: config.logicaGrupos === 'OR' ? 'OR' : 'AND',
      ruleGroups: [...groups.values()],
      schedule: program ? {
        mode: program.tipoEnvio === 'INMEDIATO' ? 'immediate' : 'scheduled',
        leadValue: program.anticipacion ?? defaults.leadValue,
        leadUnit: program.unidadAnticipacion ? unitFromApi(program.unidadAnticipacion) : defaults.leadUnit,
        reminderEvery: program.frecuencia ?? defaults.reminderEvery,
        reminderUnit: program.unidadFrecuencia ? unitFromApi(program.unidadFrecuencia) : defaults.reminderUnit,
        maxReminders: program.maxRecordatorios ?? defaults.maxReminders,
        sendTime: program.horaEnvio ? program.horaEnvio.slice(0, 5) : defaults.sendTime,
        sendDays: days.length ? days : defaults.sendDays,
        maxAttempts: program.maxIntentosEnvio || defaults.maxAttempts,
      } : defaults,
      event,
      stage: config.etapa ?? '',
      status: config.estadoCondicion ?? '',
      banner: fromApiText(config.banner),
      subject: fromApiText(config.asunto),
      template: fromApiText(config.plantilla),
      sender: config.remitenteCorreo ?? '',
      senderName: config.remitenteNombre ?? '',
      replyTo: config.correoRespuesta ?? '',
      footer: fromApiText(config.pieMensaje),
      recipientRoles: roles,
      additionalRecipients: activeDest
        .filter((item) => item.tipoDestinatario === 'CORREO' && item.correo)
        .map((item) => item.correo as string)
        .join(', '),
    };
  }

  private generalKey(settings: SattNotificationSettings): string {
    const { enabled, banner, sender, senderName, replyTo, footer, timezone } = settings;
    return JSON.stringify({ enabled, banner, sender, senderName, replyTo, footer, timezone });
  }

  private async apiGet<T>(resource: string): Promise<T> {
    const response = await firstValueFrom(this.http.get<NotifApiResponse<T>>(`${this.apiBase}/${resource}`));
    if (!response?.success) throw new Error(response?.message || `No se pudo leer ${resource} desde SATT.API.`);
    return (response.data ?? []) as T;
  }

  private async apiSend<T = unknown>(method: 'POST' | 'PUT' | 'DELETE', resource: string, body?: unknown): Promise<T> {
    const url = `${this.apiBase}/${resource}`;
    const request = method === 'POST'
      ? this.http.post<NotifApiResponse<T>>(url, body)
      : method === 'PUT' ? this.http.put<NotifApiResponse<T>>(url, body) : this.http.delete<NotifApiResponse<T>>(url);
    const response = await firstValueFrom(request);
    if (!response?.success) throw new Error(response?.message || 'No se pudo guardar el cambio en SATT.API.');
    return response.data as T;
  }

  private apiErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<NotifApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return details ? `${body.message} ${details}` : body.message;
      if (error.status === 0) return `${fallback} Verifica que SATT.API esté en ejecución.`;
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }
}
