import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonDto, ButtonsService } from '../../services/buttons.service';
import { ModalityStageRecord, ProposalWorkflowService, TitleModalityRecord } from '../../services/proposal-workflow.service';

type FormKind = 'modality' | 'stage';
type StatusFilter = 'all' | 'active' | 'inactive';
type PendingInactivation = { kind: 'modality'; record: TitleModalityRecord } | { kind: 'stage'; record: ModalityStageRecord };
type Notice = { type: 'success' | 'error'; text: string };
interface FormErrors { name?: string; modalities?: string; order?: string }

const searchKey = (value: string): string => value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase();

/**
 * Mantenimiento unificado de etapas y modalidades (`/configuracion/etapas` y `/configuracion/modalidades-titulacion`).
 * Cada modalidad se lista con sus etapas en la misma tabla. Modalidades y etapas se guardan en SATT.API
 * (`/api/ModalidadTitulacion`, `/api/Etapa`) mediante `ProposalWorkflowService`.
 */
@Component({
  selector: 'app-configuracion-catalogos-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './configuracion-catalogos.html',
  styleUrl: './configuracion-catalogos.scss',
})
export class ConfiguracionCatalogosPage {
  readonly workflow = inject(ProposalWorkflowService);
  readonly query = signal('');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly selectedModality = signal('all');
  readonly page = signal(1);
  readonly pageSizeOptions = [5, 10, 15, 20, 50] as const;
  readonly pageSize = signal<number>(10);
  /** Modalidades con las etapas ocultas; por defecto todas se muestran expandidas. */
  readonly collapsed = signal<ReadonlySet<string>>(new Set());
  readonly pendingInactivation = signal<PendingInactivation | null>(null);
  readonly notice = signal<Notice | null>(null);
  /** Primera etapa recién creada: habilita el acceso directo a su configuración de requisitos y reglas. */
  readonly createdStageId = signal<string | null>(null);
  /** Catálogo centralizado de `/configuracion/botones`: no se duplica, solo se consulta. */
  private readonly buttons = signal<ButtonDto[]>([]);

  // Formulario
  readonly modalOpen = signal(false);
  readonly formKind = signal<FormKind>('stage');
  readonly editId = signal<string | null>(null);
  readonly name = signal('');
  readonly description = signal('');
  readonly requiresDefense = signal(false);
  readonly order = signal(1);
  /** Alta de etapa: N modalidades seleccionadas. Edición de etapa: una sola. */
  readonly formModalityIds = signal<string[]>([]);
  readonly formError = signal('');
  readonly fieldErrors = signal<FormErrors>({});

  readonly activeModalities = computed(() => this.workflow.modalities().filter((item) => item.active));

  /** Modalidades elegibles en el formulario de etapa (en edición se conserva la actual aunque esté inactiva). */
  readonly stageFormModalities = computed(() => {
    const current = this.editId() && this.formKind() === 'stage'
      ? this.workflow.modalityStages().find((item) => item.id === this.editId())
      : undefined;
    return this.workflow.modalities().filter((item) => item.active || item.id === current?.modalityId);
  });

  readonly maxStageOrder = computed(() => {
    const modalityId = this.formModalityIds()[0] ?? '';
    return this.workflow.modalityStagesFor(modalityId).filter((item) => item.id !== this.editId()).length + 1;
  });

  readonly filteredModalities = computed(() => {
    const query = searchKey(this.query());
    const status = this.statusFilter();
    const selected = this.selectedModality();
    return this.workflow.modalities().filter((modality) => {
      if (status !== 'all' && (status === 'active') !== modality.active) return false;
      if (selected !== 'all' && modality.id !== selected) return false;
      if (!query) return true;
      const stageNames = this.workflow.modalityStagesFor(modality.id).map((stage) => stage.name).join(' ');
      return searchKey(`${modality.name} ${modality.description} ${stageNames}`).includes(query);
    });
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredModalities().length / this.pageSize())));
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  readonly pagedModalities = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredModalities().slice(start, start + this.pageSize());
  });
  readonly rangeStart = computed(() => this.filteredModalities().length ? (this.currentPage() - 1) * this.pageSize() + 1 : 0);
  readonly rangeEnd = computed(() => Math.min(this.filteredModalities().length, this.currentPage() * this.pageSize()));

  constructor() {
    inject(ButtonsService).list().pipe(takeUntilDestroyed()).subscribe({
      next: (rows) => this.buttons.set(rows),
      error: () => this.buttons.set([]),
    });
  }

  rowNumber(index: number): number { return (this.currentPage() - 1) * this.pageSize() + index + 1; }
  stagesOf(modalityId: string): ModalityStageRecord[] { return this.workflow.modalityStagesFor(modalityId); }
  activeStageCount(modalityId: string): number { return this.stagesOf(modalityId).filter((stage) => stage.active).length; }
  isExpanded(modalityId: string): boolean { return !this.collapsed().has(modalityId); }
  toggleExpanded(modalityId: string): void {
    this.collapsed.update((current) => {
      const next = new Set(current);
      if (!next.delete(modalityId)) next.add(modalityId);
      return next;
    });
  }
  modalityName(id: string): string { return this.workflow.modalities().find((item) => item.id === id)?.name ?? 'Modalidad archivada'; }

  /** Botón del catálogo `/configuracion/botones` que coincide con la acción; sin coincidencia se usa el texto por defecto. */
  private catalogButton(label: string): ButtonDto | undefined {
    const key = searchKey(label);
    return this.buttons().find((button) => searchKey(button.description) === key);
  }
  buttonLabel(key: string, fallback = key): string { return this.catalogButton(key)?.description ?? fallback; }
  /** Una acción registrada como inactiva en el catálogo de botones deja de mostrarse. */
  buttonAvailable(label: string): boolean { return this.catalogButton(label)?.active ?? true; }
  checked(event: Event): boolean { return (event.target as HTMLInputElement).checked; }
  dismissNotice(): void { this.notice.set(null); this.createdStageId.set(null); }

  // --- Filtros y paginación ---
  setQuery(event: Event): void { this.query.set((event.target as HTMLInputElement).value); this.page.set(1); }
  setStatusFilter(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'all' || value === 'active' || value === 'inactive') { this.statusFilter.set(value); this.page.set(1); }
  }
  setSelectedModality(event: Event): void { this.selectedModality.set((event.target as HTMLSelectElement).value); this.page.set(1); }
  setPageSize(event: Event): void {
    const size = Number((event.target as HTMLSelectElement).value);
    if (!this.pageSizeOptions.some((option) => option === size)) return;
    this.pageSize.set(size);
    this.page.set(1);
  }
  changePage(amount: number): void { this.page.set(Math.min(this.totalPages(), Math.max(1, this.currentPage() + amount))); }

  // --- Formulario ---
  setName(event: Event): void { this.name.set((event.target as HTMLInputElement).value); this.clearErrors(); }
  setOrder(event: Event): void { this.order.set(Number((event.target as HTMLInputElement).value)); this.clearErrors(); }
  setFormModality(event: Event): void { this.formModalityIds.set([(event.target as HTMLSelectElement).value].filter(Boolean)); this.clearErrors(); }
  isModalitySelected(id: string): boolean { return this.formModalityIds().includes(id); }
  toggleFormModality(id: string): void {
    this.formModalityIds.update((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    this.clearErrors();
  }
  private clearErrors(): void { this.formError.set(''); this.fieldErrors.set({}); }

  private resetForm(kind: FormKind): void {
    this.formKind.set(kind);
    this.editId.set(null);
    this.name.set('');
    this.description.set('');
    this.requiresDefense.set(false);
    this.order.set(1);
    this.formModalityIds.set([]);
    this.clearErrors();
  }

  openCreateModality(): void { this.resetForm('modality'); this.modalOpen.set(true); }

  /** Alta de etapa; si se invoca desde una modalidad, esa modalidad llega preseleccionada. */
  openCreateStage(modality?: TitleModalityRecord): void {
    if (!this.activeModalities().length) return;
    this.resetForm('stage');
    if (modality?.active) this.formModalityIds.set([modality.id]);
    this.modalOpen.set(true);
  }

  openEditModality(record: TitleModalityRecord): void {
    this.resetForm('modality');
    this.editId.set(record.id);
    this.name.set(record.name);
    this.description.set(record.description);
    this.requiresDefense.set(record.sustentation === true);
    this.modalOpen.set(true);
  }

  openEditStage(record: ModalityStageRecord): void {
    this.resetForm('stage');
    this.editId.set(record.id);
    this.name.set(record.name);
    this.formModalityIds.set([record.modalityId]);
    this.order.set(record.order);
    this.modalOpen.set(true);
  }

  closeModal(): void { this.modalOpen.set(false); }

  save(): void {
    if (this.formKind() === 'modality') this.saveModality();
    else this.saveStage();
  }

  private saveModality(): void {
    const name = this.name().trim();
    if (!name) { this.fieldErrors.set({ name: 'Ingresa el nombre de la modalidad.' }); return; }
    const recordId = this.editId() ?? `modality-${Date.now().toString(36)}`;
    const current = this.workflow.modalities().find((item) => item.id === recordId);
    const saved = this.workflow.saveModality({
      id: recordId,
      name,
      description: this.description().trim(),
      active: current?.active ?? true,
      sustentation: this.requiresDefense(),
    });
    if (!saved) { this.fieldErrors.set({ name: 'Ya existe una modalidad con ese nombre.' }); return; }
    this.closeModal();
    this.createdStageId.set(null);
    this.notice.set({ type: 'success', text: 'La modalidad se guardó correctamente.' });
  }

  private saveStage(): void {
    const name = this.name().trim();
    const modalityIds = this.formModalityIds();
    const errors: FormErrors = {};
    if (!name) errors.name = 'Ingresa el nombre de la etapa.';
    if (!modalityIds.length) errors.modalities = this.editId() ? 'Selecciona la modalidad.' : 'Selecciona al menos una modalidad.';
    if (this.editId() && modalityIds.length && (!Number.isInteger(this.order()) || this.order() < 1 || this.order() > this.maxStageOrder())) {
      errors.order = `Indica un orden entre 1 y ${this.maxStageOrder()}.`;
    }
    const duplicated = modalityIds.filter((modalityId) => this.stagesOf(modalityId)
      .some((stage) => stage.id !== this.editId() && searchKey(stage.name) === searchKey(name)));
    if (name && duplicated.length) {
      errors.name = `Ya existe una etapa con ese nombre en: ${duplicated.map((id) => this.modalityName(id)).join(', ')}.`;
    }
    if (errors.name || errors.modalities || errors.order) { this.fieldErrors.set(errors); return; }

    const editing = this.editId();
    const base = `stage-${Date.now().toString(36)}`;
    const results = editing
      ? [this.workflow.saveModalityStage({ id: editing, modalityId: modalityIds[0], name, order: this.order(), active: this.workflow.modalityStages().find((item) => item.id === editing)?.active ?? true })]
      : modalityIds.map((modalityId) => this.workflow.saveModalityStage({
        id: `${base}-${modalityId}`,
        modalityId,
        name,
        order: this.stagesOf(modalityId).length + 1,
        active: true,
      }));
    if (results.some((saved) => !saved)) { this.formError.set('No se pudo guardar la etapa. Revisa los datos e inténtalo nuevamente.'); return; }

    this.closeModal();
    this.createdStageId.set(editing ? null : `${base}-${modalityIds[0]}`);
    const count = modalityIds.length;
    this.notice.set({
      type: 'success',
      text: editing ? 'La etapa se guardó correctamente.' : count > 1 ? `La etapa se creó en ${count} modalidades.` : 'La etapa se guardó correctamente.',
    });
  }

  // --- Estado ---
  toggleModality(record: TitleModalityRecord): void {
    if (record.active) { this.pendingInactivation.set({ kind: 'modality', record }); return; }
    this.run(() => this.workflow.setModalityActive(record.id, true), `La modalidad “${record.name}” se activó correctamente.`);
  }
  toggleStage(record: ModalityStageRecord): void {
    if (record.active) { this.pendingInactivation.set({ kind: 'stage', record }); return; }
    this.run(() => this.workflow.setModalityStageActive(record.id, true), `La etapa “${record.name}” se activó correctamente.`);
  }
  cancelInactivation(): void { this.pendingInactivation.set(null); }
  confirmInactivation(): void {
    const pending = this.pendingInactivation();
    if (!pending) return;
    this.pendingInactivation.set(null);
    if (pending.kind === 'modality') this.run(() => this.workflow.removeModality(pending.record.id), `La modalidad “${pending.record.name}” se inactivó correctamente.`);
    else this.run(() => this.workflow.removeModalityStage(pending.record.id), `La etapa “${pending.record.name}” se inactivó correctamente.`);
  }
  private run(operation: () => void, success: string): void {
    try {
      operation();
      this.createdStageId.set(null);
      this.notice.set({ type: 'success', text: success });
    } catch {
      this.createdStageId.set(null);
      this.notice.set({ type: 'error', text: 'No se pudo completar la operación. Inténtalo nuevamente.' });
    }
  }
}
