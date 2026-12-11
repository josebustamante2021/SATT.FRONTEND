import {
  Component,
  EventEmitter,
  HostListener,
  Output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { inject } from '@angular/core';
import { NotificationCenterService } from '../services/notification-center.service';
import { SessionService } from '../auth/session.service';

@Component({
  selector: 'app-notificacion',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './app-notificacion.html',
  styleUrl: './app-notificacion.scss'
})
export class AppNotificacionesComponent {
  private readonly router = inject(Router);
  private readonly notificationCenter = inject(NotificationCenterService);
  private readonly session = inject(SessionService);

  @Output() notificacionesClick = new EventEmitter<void>();

  readonly isOpen = signal(false);
  readonly notificacionesEnabled = this.notificationCenter.enabled;
  readonly notificaciones = this.notificationCenter.items;

  readonly showSettings = () => this.session.activeSession()?.profile !== 'tesista';
  readonly unreadCount = () =>
    this.notificaciones().filter(item => !item.read).length;

  togglePanel(): void {
    this.isOpen.update(value => !value);
  }

  closePanel(): void {
    this.isOpen.set(false);
  }

  markAsRead(id: string): void {
    this.notificationCenter.markRead(id);
  }

  toggleRead(id: string): void { this.notificationCenter.toggleRead(id); }

  markAllAsRead(): void {
    this.notificationCenter.markAllRead();
  }

  openSettings(): void {
    this.closePanel();
    void this.router.navigate(['/configuracion/notificaciones']);
  }

  viewAll(): void {
    this.closePanel();
    void this.router.navigate(['/alertas']);
    this.notificacionesClick.emit();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closePanel();
  }

}
