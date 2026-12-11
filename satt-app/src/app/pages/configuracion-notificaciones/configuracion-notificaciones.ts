import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { NotificationCenterService, SattNotificationSettings } from '../../services/notification-center.service';
import { AccessControlService } from '../../services/access-control.service';

@Component({ selector: 'app-configuracion-notificaciones', standalone: true, imports: [CommonModule], templateUrl: './configuracion-notificaciones.html', styleUrl: './configuracion-notificaciones.scss' })
export class ConfiguracionNotificacionesPage {
  private readonly notificationCenter = inject(NotificationCenterService);
  readonly access = inject(AccessControlService);
  readonly settings = this.notificationCenter.settings;
  readonly saved = signal(false);
  setEnabled(event: Event): void { this.update('enabled', (event.target as HTMLInputElement).checked); }
  setField(field: 'banner' | 'subject' | 'template' | 'sender', event: Event): void { this.update(field, (event.target as HTMLInputElement | HTMLTextAreaElement).value); }
  setNotificationField(id: string, field: 'status' | 'banner' | 'subject' | 'template' | 'sender', event: Event): void { this.notificationCenter.updateNotificationTemplate(id, field, (event.target as HTMLInputElement | HTMLTextAreaElement).value); this.saved.set(false); }
  addNotification(): void { this.notificationCenter.addNotificationTemplate(); this.saved.set(false); }
  removeNotification(id: string): void { this.notificationCenter.removeNotificationTemplate(id); this.saved.set(false); }
  save(): void { this.notificationCenter.saveSettings(this.settings()); this.saved.set(true); }
  canNotify(profileId: string): boolean { return this.access.menuActions(profileId, '/alertas').find((action) => action.id === 'notificar')?.enabled ?? false; }
  setNotifyPermission(profileId: string, event: Event): void {
    if (profileId === 'tesista' || this.access.isMasterProfile(profileId)) return;
    this.access.setMenuAction({ profileId, menuPath: '/alertas', actionId: 'notificar', enabled: (event.target as HTMLInputElement).checked });
  }
  private update(field: keyof SattNotificationSettings, value: string | boolean): void { this.settings.update((current) => ({ ...current, [field]: value })); this.saved.set(false); }
}
