import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import { TeacherRoleDto, TeacherRolesService } from '../../services/rol-docente.service';

type StatusFilter = 'all' | 'active' | 'inactive';
type PendingOperation = { kind: 'delete' | 'toggle'; role: TeacherRoleDto };

@Component({
  selector: 'app-configuracion-rol-docente',
  standalone: true,
  templateUrl: './configuracion-rol-docente.html',
  styleUrl: './configuracion-rol-docente.scss',
})
export class ConfiguracionRolDocentePage {
  private readonly rolesService = inject(TeacherRolesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly roles = signal<TeacherRoleDto[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly formOpen = signal(false);
  readonly formName = signal('');
  readonly editingId = signal<string | null>(null);
  readonly pendingOperation = signal<PendingOperation | null>(null);

  readonly filteredRoles = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    const status = this.statusFilter();
    return this.roles().filter((role) => {
      const matchesName = !term || role.name.toLocaleLowerCase().includes(term);
      const matchesStatus = status === 'all' || (status === 'active' ? role.active : !role.active);
      return matchesName && matchesStatus;
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredRoles().length / this.pageSize)));
  readonly pagedRoles = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredRoles().slice(start, start + this.pageSize);
  });

  constructor() {
    this.loadRoles();
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
  }

  setStatusFilter(value: string): void {
    if (value !== 'all' && value !== 'active' && value !== 'inactive') return;
    this.statusFilter.set(value);
    this.page.set(1);
  }

  previousPage(): void {
    if (this.page() > 1) this.page.update((current) => current - 1);
  }

  nextPage(): void {
    if (this.page() < this.pageCount()) this.page.update((current) => current + 1);
  }

  rowNumber(index: number): number {
    return (this.page() - 1) * this.pageSize + index + 1;
  }

  openCreateForm(): void {
    this.errorMessage.set('');
    this.editingId.set(null);
    this.formName.set('');
    this.formOpen.set(true);
  }

  openEditForm(role: TeacherRoleDto): void {
    this.errorMessage.set('');
    this.editingId.set(role.id);
    this.formName.set(role.name);
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.editingId.set(null);
  }

  setName(value: string): void {
    this.formName.set(value);
  }

  saveRole(): void {
    const name = this.formName().trim();
    if (!name) {
      this.errorMessage.set('El nombre del rol docente es obligatorio.');
      return;
    }

    this.errorMessage.set('');
    this.saving.set(true);
    const editingId = this.editingId();
    const request = editingId
      ? this.rolesService.update(editingId, {
        name,
        active: this.roles().find((role) => role.id === editingId)?.active ?? true,
      })
      : this.rolesService.create({ name });

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.formOpen.set(false);
        this.editingId.set(null);
        this.loadRoles();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  requestDelete(role: TeacherRoleDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'delete', role });
  }

  requestStatusChange(role: TeacherRoleDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'toggle', role });
  }

  cancelPendingOperation(): void {
    if (!this.saving()) this.pendingOperation.set(null);
  }

  confirmPendingOperation(): void {
    const pending = this.pendingOperation();
    if (!pending || this.saving()) return;

    this.errorMessage.set('');
    this.saving.set(true);
    const request: Observable<unknown> = pending.kind === 'delete'
      ? this.rolesService.delete(pending.role.id)
      : this.rolesService.setActive(pending.role.id, !pending.role.active);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.pendingOperation.set(null);
        this.loadRoles();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  refresh(): void {
    this.loadRoles();
  }

  private loadRoles(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.rolesService.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (roles) => {
        this.roles.set(roles);
        this.page.set(Math.min(this.page(), this.pageCount()));
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  private showError(error: unknown): void {
    this.errorMessage.set(error instanceof Error ? error.message : 'No se pudo completar la operación de roles docentes.');
  }
}
