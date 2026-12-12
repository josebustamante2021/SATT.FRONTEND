import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  NotificationEvent,
  NotificationRecipientRole,
  NotificationStatusTemplate,
  NotificationCenterService,
  notificationEventOptions,
  notificationRecipientOptions,
  SattNotificationSettings,
} from '../../services/notification-center.service';
import { RequirementCatalogService, requirementStages } from '../../services/requirement-catalog.service';
import { AccessControlService } from '../../services/access-control.service';

type NotificationTemplateField =
  | 'name'
  | 'event'
  | 'stage'
  | 'status'
  | 'banner'
  | 'subject'
  | 'template'
  | 'sender'
  | 'senderName'
  | 'replyTo'
  | 'footer'
  | 'additionalRecipients';

@Component({
  selector: 'app-configuracion-notificaciones',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-notificaciones.html',
  styleUrl: './configuracion-notificaciones.scss',
})
export class ConfiguracionNotificacionesPage {
  private readonly notificationCenter = inject(NotificationCenterService);
  private readonly requirements = inject(RequirementCatalogService);
  readonly access = inject(AccessControlService);

  readonly eventOptions = notificationEventOptions;
  readonly recipientOptions = notificationRecipientOptions;
  readonly stages = requirementStages;
  readonly settings = this.notificationCenter.settings;
  readonly notifications = computed(() => this.settings().notifications);
  readonly selectedNotificationId = signal('');
  readonly saved = signal(false);
  readonly error = signal('');

  readonly selectedNotification = computed(() =>
    this.notifications().find((item) => item.id === this.selectedNotificationId())
      ?? this.notifications()[0],
  );

  readonly preview = computed(() => {
    const item = this.selectedNotification();
    if (!item) return '';
    const variables: Record<string, string> = {
      nombre: 'María Torres',
      expediente: 'EXP-2026-018',
      requisito: 'Informe de docente revisor',
      etapa: item.stage || 'Revisión',
      estado: item.status || 'Pendiente',
      sla: '10 días hábiles',
      fechaBasePago: '15/12/2026',
      autorizador: 'Director de Escuela',
    };
    return Object.entries(variables).reduce(
      (text, [key, value]) => text.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value),
      `${item.banner}\n\n${item.template}\n\n${item.footer}`,
    );
  });

  readonly associatedRequirementCount = computed(() =>
    this.requirements.items().filter((item) =>
      item.notificationIds.some((id) =>
        this.notifications().some((notification) => notification.id === id),
      ),
    ).length,
  );

  selectNotification(id: string): void {
    this.selectedNotificationId.set(id);
  }

  setEnabled(event: Event): void {
    this.update('enabled', (event.target as HTMLInputElement).checked);
  }

  setField(
    field: 'banner' | 'subject' | 'template' | 'sender' | 'senderName' | 'replyTo' | 'footer',
    event: Event,
  ): void {
    this.update(field, (event.target as HTMLInputElement | HTMLTextAreaElement).value);
  }

  setNotificationField(id: string, field: NotificationTemplateField, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const value = field === 'event' ? target.value as NotificationEvent : target.value;
    this.notificationCenter.updateNotificationTemplate(id, field, value);
    this.saved.set(false);
  }

  setNotificationEnabled(id: string, event: Event): void {
    this.notificationCenter.updateNotificationTemplate(
      id,
      'enabled',
      (event.target as HTMLInputElement).checked,
    );
    this.saved.set(false);
  }

  toggleRecipient(id: string, role: NotificationRecipientRole, event: Event): void {
    const notification = this.notifications().find((item) => item.id === id);
    if (!notification) return;
    const checked = (event.target as HTMLInputElement).checked;
    const roles = checked
      ? [...new Set([...notification.recipientRoles, role])]
      : notification.recipientRoles.filter((current) => current !== role);
    this.notificationCenter.updateNotificationTemplate(id, 'recipientRoles', roles);
    this.saved.set(false);
  }

  addNotification(): void {
    this.notificationCenter.addNotificationTemplate();
    const created = this.notifications().at(-1);
    if (created) this.selectedNotificationId.set(created.id);
    this.saved.set(false);
  }

  removeNotification(id: string): void {
    this.notificationCenter.removeNotificationTemplate(id);
    if (this.selectedNotificationId() === id) {
      this.selectedNotificationId.set(this.notifications()[0]?.id ?? '');
    }
    this.saved.set(false);
  }

  save(): void {
    const value = this.settings();
    if (!value.sender.trim() || !value.senderName.trim() || !value.replyTo.trim()) {
      this.error.set('Completa cuenta de salida, nombre visible y respuesta.');
      return;
    }
    if (value.notifications.some((item) =>
      !item.name.trim() || !item.subject.trim() || !item.template.trim()
      || !item.sender.trim() || !item.senderName.trim() || !item.replyTo.trim(),
    )) {
      this.error.set('Completa los datos obligatorios de cada notificación.');
      return;
    }
    this.notificationCenter.saveSettings(value);
    this.error.set('');
    this.saved.set(true);
  }

  eventLabel(event: NotificationEvent): string {
    return this.eventOptions.find((item) => item.value === event)?.label ?? event;
  }

  recipientLabel(role: NotificationRecipientRole): string {
    return this.recipientOptions.find((item) => item.value === role)?.label ?? role;
  }

  recipients(notification: NotificationStatusTemplate): string {
    return this.notificationCenter.notificationRecipients(notification).join(', ') || 'Sin destinatarios';
  }

  canNotify(profileId: string): boolean {
    return this.access.menuActions(profileId, '/alertas').find((action) => action.id === 'notificar')?.enabled ?? false;
  }

  setNotifyPermission(profileId: string, event: Event): void {
    if (profileId === 'tesista' || this.access.isMasterProfile(profileId)) return;
    this.access.setMenuAction({
      profileId,
      menuPath: '/alertas',
      actionId: 'notificar',
      enabled: (event.target as HTMLInputElement).checked,
    });
  }

  private update(field: keyof SattNotificationSettings, value: string | boolean): void {
    this.settings.update((current) => ({ ...current, [field]: value }));
    this.saved.set(false);
  }
}
