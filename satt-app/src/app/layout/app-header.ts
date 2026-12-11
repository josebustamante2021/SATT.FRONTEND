import {
  Component,
  EventEmitter,
  Input,
  Output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppNotificacionesComponent } from './app-notificacion';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [
    CommonModule,
    AppNotificacionesComponent
  ],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss'
})
export class AppHeaderComponent {
  @Input() userName = '';
  @Input() notificacionCount = 0;

  @Output() toggleSidebar = new EventEmitter<void>();
  @Output() notificacionesClick = new EventEmitter<void>();

  onToggleClick(): void {
    this.toggleSidebar.emit();
  }

  onNotificacionesClick(): void {
    this.notificacionesClick.emit();
  }

  get userInitial(): string {
    const name = this.userName?.trim();
    return name ? name.charAt(0).toUpperCase() : 'U';
  }
}