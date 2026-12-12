import { Injectable, signal } from '@angular/core';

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
  | 'sla-unlock';

export type NotificationRecipientRole =
  | 'tesista'
  | 'responsible'
  | 'advisor'
  | 'reviewer'
  | 'school'
  | 'ciei'
  | 'grades'
  | 'administrator';

export interface NotificationStatusTemplate {
  id: string;
  name: string;
  enabled: boolean;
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
];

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
  notifications: [
    defaultTemplate('req-generated', 'Requisito generado', 'requirement-generated', 'Pendiente', 'Se generó un nuevo requisito.', ['tesista', 'responsible']),
    defaultTemplate('req-activated', 'Requisito activado', 'requirement-activated', 'En proceso', 'El requisito ya está disponible para atención.', ['tesista', 'responsible']),
    defaultTemplate('req-status', 'Cambio de estado del requisito', 'requirement-status', 'Observado', 'El requisito cambió de estado.', ['tesista', 'responsible', 'school']),
    defaultTemplate('compliance', 'Cumplimiento registrado', 'compliance', 'Cumplido', 'Se registró el cumplimiento de un requisito.', ['tesista', 'responsible', 'administrator']),
    defaultTemplate('sla-expiry', 'SLA vencido', 'sla-expiry', 'Vencido', 'El plazo SLA venció y requiere atención.', ['responsible', 'school', 'administrator']),
    defaultTemplate('sla-unlock', 'SLA desbloqueado', 'sla-unlock', 'Desbloqueado', 'El bloqueo de SLA fue autorizado.', ['tesista', 'responsible', 'administrator']),
  ],
};

@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private readonly storageKey = 'satt-notification-center';
  readonly items = signal<SattNotification[]>(this.restore());
  readonly settings = signal(this.restoreSettings());
  readonly enabled = signal(this.settings().enabled);

  saveSettings(value: SattNotificationSettings): void {
    this.settings.set(value);
    this.enabled.set(value.enabled);
    try {
      localStorage.setItem('satt-notification-settings', JSON.stringify(value));
    } catch {
      // Conserva la configuración en memoria.
    }
  }

  notifyEvent(context: NotificationEventContext): void {
    if (!this.enabled()) return;
    const settings = this.settings();
    const candidates = context.notificationIds?.length
      ? settings.notifications.filter((item) => context.notificationIds?.includes(item.id))
      : settings.notifications;
    const template = candidates.find((item) =>
      item.enabled
      && item.event === context.event
      && (!item.stage || item.stage === context.stage)
      && (!item.status || item.status === context.status),
    ) ?? candidates.find((item) => item.enabled && item.event === context.event);
    if (!template) return;
    const variables: Record<string, string> = {
      nombre: context.nombre ?? 'Usuario',
      expediente: context.expediente ?? '',
      requisito: context.requisito ?? '',
      etapa: context.stage ?? '',
      estado: context.estado ?? context.status ?? '',
      sla: context.sla ?? '',
      fechaBasePago: context.fechaBasePago ?? '',
      autorizador: context.autorizador ?? '',
    };
    const body = this.render(template.template, variables);
    const footer = this.render(template.footer, variables);
    this.add({
      title: this.render(template.subject, variables),
      message: `${this.render(template.banner, variables)} ${body}${footer ? ` ${footer}` : ''}`.trim(),
      type: context.event === 'sla-expiry' ? 'warning' : context.event === 'compliance' ? 'success' : 'info',
    });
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

  private restoreSettings(): SattNotificationSettings {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('satt-notification-settings') ?? 'null');
      if (saved && typeof saved === 'object') {
        const value = saved as Partial<SattNotificationSettings>;
        const notifications = Array.isArray(value.notifications)
          ? value.notifications.map((item, index) => this.normalizeTemplate(item, index))
          : defaultSettings.notifications;
        return {
          ...defaultSettings,
          ...value,
          notifications,
        };
      }
    } catch {
      // Usa la plantilla inicial.
    }
    return {
      ...defaultSettings,
      notifications: defaultSettings.notifications.map((item) => ({ ...item })),
    };
  }

  private normalizeTemplate(value: Partial<NotificationStatusTemplate>, index: number): NotificationStatusTemplate {
    const fallback = defaultSettings.notifications[index] ?? defaultSettings.notifications[0];
    return {
      ...fallback,
      ...value,
      id: value.id || `restored-${index}`,
      name: value.name || value.status || 'Notificación',
      enabled: value.enabled !== false,
      event: value.event ?? 'requirement-status',
      recipientRoles: Array.isArray(value.recipientRoles) ? value.recipientRoles : fallback.recipientRoles,
    };
  }
}
