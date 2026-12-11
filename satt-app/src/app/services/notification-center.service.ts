import { Injectable, signal } from '@angular/core';

export interface SattNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type: 'info' | 'warning' | 'success';
}
export interface NotificationStatusTemplate { id: string; status: string; banner: string; subject: string; template: string; sender: string; }
export interface SattNotificationSettings { enabled: boolean; banner: string; subject: string; template: string; sender: string; notifications: NotificationStatusTemplate[]; }

const defaultSettings: SattNotificationSettings = {
  enabled: true,
  banner: 'Tienes una actualización pendiente en tu expediente.',
  subject: 'Actualización de tu expediente SATT',
  template: 'Hola {{nombre}}, tienes una tarea pendiente para el expediente {{expediente}}. Ingresa al SATT para revisar los detalles.',
  sender: 'notificaciones@satt.upsjb.edu.pe',
  notifications: [{ id: 'pendiente', status: 'Pendiente', banner: 'Tienes una actualización pendiente.', subject: 'Actualización de tu expediente SATT', template: 'Hola {{nombre}}, revisa el expediente {{expediente}}.', sender: 'notificaciones@satt.upsjb.edu.pe' }],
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
    try { localStorage.setItem('satt-notification-settings', JSON.stringify(value)); } catch { /* Mantén la configuración en memoria. */ }
  }
  notifyExpediente(title: string, expediente: string, owner: string): void {
    if (!this.enabled()) return;
    const settings = this.settings();
    const template = settings.notifications.find((item) => item.status.toLocaleLowerCase() === title.toLocaleLowerCase()) ?? settings.notifications[0];
    const bodyTemplate = template?.template || settings.template;
    const body = bodyTemplate.replace(/\{\{nombre\}\}/g, owner).replace(/\{\{expediente\}\}/g, expediente);
    this.add({ title: template?.subject || settings.subject || title, message: `${template?.banner || settings.banner} ${body}`.trim(), type: 'warning' });
  }
  updateNotificationTemplate(id: string, field: keyof Omit<NotificationStatusTemplate, 'id'>, value: string): void { this.settings.update((current) => ({ ...current, notifications: current.notifications.map((item) => item.id === id ? { ...item, [field]: value } : item) })); }
  addNotificationTemplate(): void { this.settings.update((current) => ({ ...current, notifications: [...current.notifications, { id: `status-${Date.now()}`, status: '', banner: '', subject: '', template: '', sender: current.sender }] })); }
  removeNotificationTemplate(id: string): void { this.settings.update((current) => ({ ...current, notifications: current.notifications.filter((item) => item.id !== id) })); }

  add(notification: Omit<SattNotification, 'id' | 'time' | 'read'>): void {
    const time = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' }).format(new Date());
    this.items.update((items) => [{ ...notification, id: `n-${Date.now()}`, time: `Hoy · ${time}`, read: false }, ...items]);
    this.persist();
  }
  markRead(id: string): void { this.items.update((items) => items.map((item) => item.id === id ? { ...item, read: true } : item)); this.persist(); }
  toggleRead(id: string): void { this.items.update((items) => items.map((item) => item.id === id ? { ...item, read: !item.read } : item)); this.persist(); }
  markAllRead(): void { this.items.update((items) => items.map((item) => ({ ...item, read: true }))); this.persist(); }

  private restore(): SattNotification[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
      if (Array.isArray(saved)) return saved as SattNotification[];
    } catch { /* Usa avisos locales de muestra. */ }
    return [
      { id: 'seed-1', title: 'Expediente pendiente', message: 'Hay un expediente que requiere tu atención.', time: 'Hoy', read: false, type: 'warning' },
      { id: 'seed-2', title: 'Revisión académica', message: 'Tienes una revisión pendiente de seguimiento.', time: 'Hoy', read: false, type: 'info' },
      { id: 'seed-3', title: 'Proceso actualizado', message: 'Se ha actualizado el estado de un proceso.', time: 'Ayer', read: true, type: 'success' },
    ];
  }
  private persist(): void { try { localStorage.setItem(this.storageKey, JSON.stringify(this.items())); } catch { /* Mantiene el estado en memoria. */ } }
  private restoreSettings(): SattNotificationSettings {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('satt-notification-settings') ?? 'null');
      if (saved && typeof saved === 'object') return { ...defaultSettings, ...saved as Partial<SattNotificationSettings>, notifications: Array.isArray((saved as Partial<SattNotificationSettings>).notifications) ? (saved as Partial<SattNotificationSettings>).notifications! : defaultSettings.notifications };
    } catch { /* Usa la plantilla inicial. */ }
    return { ...defaultSettings };
  }
}
