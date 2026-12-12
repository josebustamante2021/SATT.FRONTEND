import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AccessControlService } from '../../services/access-control.service';
import { NotificationCenterService } from '../../services/notification-center.service';
import { SessionService } from '../../auth/session.service';

type AlertStatus = 'Urgente' | 'Pendiente' | 'Revisión' | 'Completado';
type AlertFilter = 'all' | 'urgent' | 'today';
interface AlertTask { id: string; title: string; owner: string; due: string; dueDate: string; status: AlertStatus; expediente: string; }

const todayKey = (): string => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

@Component({ selector: 'app-alertas-page', standalone: true, imports: [CommonModule], templateUrl: './alertas.html', styleUrl: './alertas.scss' })
export class AlertasPage {
  private readonly access = inject(AccessControlService);
  private readonly notificationCenter = inject(NotificationCenterService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly storageKey = 'satt-operational-alerts';
  readonly filter = signal<AlertFilter>('all');
  readonly search = signal('');
  readonly page = signal(1);
  readonly pageSize = 4;
  readonly formOpen = signal(false);
  readonly feedback = signal('');
  readonly newTask = signal({ title: '', expediente: '', dueDate: todayKey() });
  readonly tasks = signal<AlertTask[]>(this.restoreTasks());
  readonly canCreateTask = computed(() => {
    const profile = this.session.activeSession()?.profile;
    return !!profile && this.access.canPerform(profile, '/alertas', 'notificar');
  });
  readonly canConfigureNotifications = computed(() =>
    this.session.activeSession()?.profile !== 'tesista',
  );
  readonly filteredTasks = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.tasks().filter((task) => {
      const matchesFilter = this.filter() === 'all' || (this.filter() === 'urgent' ? task.status === 'Urgente' : task.dueDate === todayKey());
      const matchesSearch = !query || [task.title, task.owner, task.expediente, task.status].some((value) => value.toLocaleLowerCase().includes(query));
      return matchesFilter && matchesSearch;
    });
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredTasks().length / this.pageSize)));
  readonly paginatedTasks = computed(() => this.filteredTasks().slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize));
  readonly todayCount = computed(() => this.tasks().filter((task) => task.dueDate === todayKey()).length);
  readonly urgentCount = computed(() => this.tasks().filter((task) => task.status === 'Urgente').length);
  readonly completedCount = computed(() => this.tasks().filter((task) => task.status === 'Completado').length);

  setFilter(filter: AlertFilter): void { this.filter.set(filter); this.page.set(1); }
  setSearch(event: Event): void { this.search.set((event.target as HTMLInputElement).value); this.page.set(1); }
  openNotificationSettings(): void {
    if (this.canConfigureNotifications()) {
      void this.router.navigate(['/configuracion/notificaciones']);
    }
  }
  setTaskField(field: 'title' | 'expediente' | 'dueDate', event: Event): void { this.newTask.update((task) => ({ ...task, [field]: (event.target as HTMLInputElement).value })); }
  openTaskForm(): void { this.newTask.set({ title: '', expediente: '', dueDate: todayKey() }); this.feedback.set(''); this.formOpen.set(true); }
  closeTaskForm(): void { this.formOpen.set(false); }
  saveTask(event: Event): void {
    event.preventDefault();
    if (!this.canCreateTask()) return;
    const draft = this.newTask();
    const title = draft.title.trim();
    const expediente = draft.expediente.trim();
    if (!title || !expediente || !draft.dueDate) return;
    const task: AlertTask = { id: `alert-${Date.now()}`, title, expediente, owner: this.session.activeSession()?.displayName ?? 'Equipo SATT', dueDate: draft.dueDate, due: draft.dueDate === todayKey() ? 'Hoy' : draft.dueDate, status: 'Pendiente' };
    this.tasks.update((items) => [task, ...items]);
    this.persistTasks();
    this.notificationCenter.notifyExpediente(title, expediente, this.session.activeSession()?.displayName ?? 'Equipo SATT');
    this.formOpen.set(false);
    this.feedback.set(`Tarea registrada y notificación preparada para el expediente ${expediente}.`);
    this.setFilter('all');
  }
  previousPage(): void { this.page.update((value) => Math.max(1, value - 1)); }
  nextPage(): void { this.page.update((value) => Math.min(this.totalPages(), value + 1)); }
  statusTone(status: AlertStatus): string { return status === 'Urgente' ? 'danger' : status === 'Completado' ? 'success' : status === 'Revisión' ? 'info' : 'warning'; }

  private restoreTasks(): AlertTask[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
      if (Array.isArray(saved)) return saved as AlertTask[];
    } catch { /* Usa la muestra inicial si el almacenamiento no está disponible. */ }
    return [
      { id: 'a-1', title: 'Revisión de expediente de Ana Quispe', owner: 'Coordinación académica', due: 'Hoy 17:30', dueDate: todayKey(), status: 'Urgente', expediente: 'EXP-2026-018' },
      { id: 'a-2', title: 'Validar firma de acta de Luis Peña', owner: 'Dirección de escuela', due: 'Mañana', dueDate: this.offsetDate(1), status: 'Pendiente', expediente: 'EXP-2026-021' },
      { id: 'a-3', title: 'Subsanar observaciones de Carla Soto', owner: 'Comité de revisión', due: 'Jueves', dueDate: this.offsetDate(2), status: 'Revisión', expediente: 'EXP-2026-023' },
      { id: 'a-4', title: 'Entrega de certificado a José Vega', owner: 'Secretaría', due: 'Completado', dueDate: this.offsetDate(-1), status: 'Completado', expediente: 'EXP-2026-011' },
      { id: 'a-5', title: 'Revisar solicitud de asesoría', owner: 'Escuela Profesional', due: 'Hoy', dueDate: todayKey(), status: 'Pendiente', expediente: 'EXP-2026-026' },
      { id: 'a-6', title: 'Confirmar aprobación de tema', owner: 'Coordinación académica', due: 'Hoy', dueDate: todayKey(), status: 'Urgente', expediente: 'EXP-2026-029' },
    ];
  }
  private offsetDate(days: number): string { const date = new Date(); date.setDate(date.getDate() + days); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
  private persistTasks(): void { try { localStorage.setItem(this.storageKey, JSON.stringify(this.tasks())); } catch { /* Mantén la tarea disponible en memoria. */ } }
}
