import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, distinctUntilChanged, finalize, of, switchMap } from 'rxjs';
import {
  DesignationDto,
  DesignationsService,
  TeacherDirectoryEntry,
  normalizeSearchText,
  teacherDedicationLabels,
} from '../../services/designation.service';
import { TeacherRolesService } from '../../services/rol-docente.service';

export interface DesignationDetailView {
  fullName: string;
  assignments: DesignationDto['assignments'];
  documents: DesignationDto['documents'];
}

type StatusFilter = 'all' | 'active' | 'inactive';
type PendingStatusChange = { designation: DesignationDto };

const todayIso = (): string => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

@Component({
  selector: 'app-configuracion-designacion',
  standalone: true,
  templateUrl: './configuracion-designacion.html',
  styleUrl: './configuracion-designacion.scss',
})
export class ConfiguracionDesignacionPage {
  private readonly designationsService = inject(DesignationsService);
  private readonly rolesService = inject(TeacherRolesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly teacherQueries = new Subject<string>();

  readonly designations = signal<DesignationDto[]>([]);
  readonly roles = this.rolesService.roles;
  readonly activeRoles = this.rolesService.activeRoles;

  readonly searchDraft = signal('');
  readonly searchTerm = signal('');
  readonly roleFilter = signal('all');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly page = signal(1);
  readonly pageSize = 8;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly notice = signal('');

  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly formError = signal('');
  readonly teacherQuery = signal('');
  readonly teacherResults = signal<TeacherDirectoryEntry[]>([]);
  readonly teacherSearched = signal(false);
  readonly selectedTeacher = signal<TeacherDirectoryEntry | null>(null);
  readonly formRoleId = signal('');
  readonly formStartDate = signal(todayIso());
  readonly formEndDate = signal('');

  readonly detail = signal<DesignationDto | null>(null);
  readonly detailView = computed<DesignationDetailView | null>(() => {
    const item = this.detail();
    return item ? { fullName: item.fullName, assignments: item.assignments, documents: item.documents } : null;
  });
  readonly pendingStatusChange = signal<PendingStatusChange | null>(null);

  readonly dedicationLabels = teacherDedicationLabels;

  readonly filteredDesignations = computed(() => {
    const term = normalizeSearchText(this.searchTerm());
    const role = this.roleFilter();
    const status = this.statusFilter();
    return this.designations().filter((item) => {
      const matchesTerm = !term || normalizeSearchText(`${item.dni} ${item.fullName}`).includes(term);
      const matchesRole = role === 'all' || item.roleId === role;
      const matchesStatus = status === 'all' || (status === 'active' ? item.active : !item.active);
      return matchesTerm && matchesRole && matchesStatus;
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredDesignations().length / this.pageSize)));
  readonly pagedDesignations = computed(() => {
    const start = (Math.min(this.page(), this.pageCount()) - 1) * this.pageSize;
    return this.filteredDesignations().slice(start, start + this.pageSize);
  });

  constructor() {
    this.teacherQueries.pipe(
      debounceTime(200),
      distinctUntilChanged(),
      switchMap((term) => (term.trim().length >= 2 ? this.designationsService.searchTeachers(term) : of(null))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (results) => {
        this.teacherSearched.set(results !== null);
        this.teacherResults.set(results ?? []);
      },
      error: () => this.formError.set('No se pudo consultar el directorio de docentes.'),
    });
    this.load();
  }

  // --- Filtros y paginación ---
  setSearchDraft(value: string): void {
    this.searchDraft.set(value);
  }

  applySearch(): void {
    this.searchTerm.set(this.searchDraft());
    this.page.set(1);
  }

  clearFilters(): void {
    this.searchDraft.set('');
    this.searchTerm.set('');
    this.roleFilter.set('all');
    this.statusFilter.set('all');
    this.page.set(1);
  }

  setRoleFilter(value: string): void {
    if (value !== 'all' && !this.roles().some((role) => role.id === value)) return;
    this.roleFilter.set(value);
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

  formatDate(value: string | null): string {
    if (!value) return '—';
    const [year, month, day] = value.split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
  }

  // --- Formulario ---
  openCreateForm(): void {
    this.resetForm();
    this.editingId.set(null);
    this.notice.set('');
    this.formOpen.set(true);
  }

  openEditForm(item: DesignationDto): void {
    this.resetForm();
    this.editingId.set(item.id);
    this.selectedTeacher.set({ dni: item.dni, fullName: item.fullName, dedication: item.dedication, ciieMember: item.ciieMember });
    this.teacherQuery.set(item.fullName);
    this.formRoleId.set(item.roleId);
    this.formStartDate.set(item.startDate);
    this.formEndDate.set(item.endDate ?? '');
    this.notice.set('');
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.editingId.set(null);
  }

  onTeacherQuery(value: string): void {
    this.teacherQuery.set(value);
    this.selectedTeacher.set(null);
    this.teacherSearched.set(false);
    if (value.trim().length < 2) this.teacherResults.set([]);
    this.teacherQueries.next(value);
  }

  pickTeacher(teacher: TeacherDirectoryEntry): void {
    this.selectedTeacher.set(teacher);
    this.teacherQuery.set(teacher.fullName);
    this.teacherResults.set([]);
    this.teacherSearched.set(false);
    if (!this.formRoleId() && teacher.suggestedRoleName) {
      const suggested = normalizeSearchText(teacher.suggestedRoleName);
      const role = this.activeRoles().find((item) => normalizeSearchText(item.name) === suggested);
      if (role) this.formRoleId.set(role.id);
    }
  }

  setFormRole(value: string): void { this.formRoleId.set(value); }
  setFormStartDate(value: string): void { this.formStartDate.set(value); }
  setFormEndDate(value: string): void { this.formEndDate.set(value); }

  /** Roles activos más el rol actual de la designación en edición (aunque se haya inactivado). */
  roleOptionsForForm(): Array<{ id: string; name: string }> {
    const options = this.activeRoles().map((role) => ({ id: role.id, name: role.name }));
    const editing = this.editingId() ? this.designations().find((item) => item.id === this.editingId()) : undefined;
    if (editing && !options.some((option) => option.id === editing.roleId)) {
      options.push({ id: editing.roleId, name: editing.roleName });
    }
    return options;
  }

  save(): void {
    const teacher = this.selectedTeacher();
    const role = this.roleOptionsForForm().find((option) => option.id === this.formRoleId());
    const startDate = this.formStartDate();
    const endDate = this.formEndDate() || null;

    if (!teacher) { this.formError.set('Busca y selecciona un docente.'); return; }
    if (!role) { this.formError.set('Selecciona el motivo de la designación.'); return; }
    if (!startDate) { this.formError.set('La fecha de inicio es obligatoria.'); return; }
    if (endDate && endDate < startDate) { this.formError.set('La fecha de fin no puede ser anterior a la fecha de inicio.'); return; }

    this.formError.set('');
    this.saving.set(true);
    const editingId = this.editingId();

    if (editingId) {
      this.designationsService.update(editingId, {
        roleId: role.id,
        roleName: role.name,
        startDate,
        endDate,
      }).pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      ).subscribe({
        next: () => {
          this.formOpen.set(false);
          this.editingId.set(null);
          this.notice.set('Designación actualizada.');
          this.load();
        },
        error: (error: unknown) => this.formError.set(this.messageOf(error)),
      });
      return;
    }

    this.designationsService.create({
      dni: teacher.dni,
      fullName: teacher.fullName,
      dedication: teacher.dedication,
      ciieMember: teacher.ciieMember,
      roleId: role.id,
      roleName: role.name,
      startDate,
      endDate,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: (designation) => {
        this.formOpen.set(false);
        const documents = designation.documents.map((document) => document.title).join(', ');
        this.notice.set(`Designación registrada. Documentos generados y aprobados por el tesista: ${documents}.`);
        this.load();
      },
      error: (error: unknown) => this.formError.set(this.messageOf(error)),
    });
  }

  // --- Detalle y estado ---
  openDetail(item: DesignationDto): void { this.detail.set(item); }
  closeDetail(): void { this.detail.set(null); }

  requestStatusChange(designation: DesignationDto): void {
    this.errorMessage.set('');
    this.pendingStatusChange.set({ designation });
  }

  cancelStatusChange(): void {
    if (!this.saving()) this.pendingStatusChange.set(null);
  }

  confirmStatusChange(): void {
    const pending = this.pendingStatusChange();
    if (!pending || this.saving()) return;
    this.saving.set(true);
    this.designationsService.setActive(pending.designation.id, !pending.designation.active).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.pendingStatusChange.set(null);
        this.notice.set(pending.designation.active ? 'Designación anulada.' : 'Designación activada.');
        this.load();
      },
      error: (error: unknown) => {
        this.pendingStatusChange.set(null);
        this.errorMessage.set(this.messageOf(error));
      },
    });
  }

  refresh(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.rolesService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: (error: unknown) => this.errorMessage.set(this.messageOf(error)),
    });
    this.designationsService.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (rows) => {
        this.designations.set(rows);
        this.page.set(Math.min(this.page(), this.pageCount()));
      },
      error: (error: unknown) => this.errorMessage.set(this.messageOf(error)),
    });
  }

  private resetForm(): void {
    this.formError.set('');
    this.teacherQuery.set('');
    this.teacherResults.set([]);
    this.teacherSearched.set(false);
    this.selectedTeacher.set(null);
    this.formRoleId.set('');
    this.formStartDate.set(todayIso());
    this.formEndDate.set('');
  }

  private messageOf(error: unknown): string {
    return error instanceof Error ? error.message : 'No se pudo completar la operación de designaciones.';
  }
}
