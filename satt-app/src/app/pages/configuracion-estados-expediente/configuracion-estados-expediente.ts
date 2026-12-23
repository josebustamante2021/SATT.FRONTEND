import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import { ExpedienteStageOption, ExpedienteStatusDto, ExpedienteStatusesService } from '../../services/expediente-status.service';

type StatusFilter = 'all' | 'active' | 'inactive' | 'voided';
type PendingOperation = { kind: 'void' | 'toggle'; status: ExpedienteStatusDto };
type FieldKey = 'description' | 'modalities' | 'stages' | 'order';
type FieldErrors = Partial<Record<FieldKey, string>>;

interface StageGroup {
  modalityId: string;
  modalityName: string;
  stages: ExpedienteStageOption[];
}

@Component({
  selector: 'app-configuracion-estados-expediente',
  standalone: true,
  templateUrl: './configuracion-estados-expediente.html',
  styleUrl: './configuracion-estados-expediente.scss',
})
export class ConfiguracionEstadosExpedientePage {
  private readonly statusesService = inject(ExpedienteStatusesService);
  private readonly destroyRef = inject(DestroyRef);

  readonly statuses = signal<ExpedienteStatusDto[]>([]);
  readonly search = signal('');
  readonly modalityFilter = signal('all');
  readonly stageFilter = signal('all');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly fieldErrors = signal<FieldErrors>({});
  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly formDescription = signal('');
  /** Modalidades y etapas seleccionadas (1 o N de cada una). */
  readonly formModalityIds = signal<string[]>([]);
  readonly formStageIds = signal<string[]>([]);
  readonly formOrder = signal(1);
  /** Orden precargado al editar: sirve para saber si el usuario lo modificó. */
  private readonly initialOrder = signal(1);
  readonly pendingOperation = signal<PendingOperation | null>(null);

  private readonly stageMap = computed(() => new Map(this.statusesService.stages().map((stage) => [stage.id, stage])));
  readonly stages = this.statusesService.stages;

  /** Modalidades con etapas activas, más las que ya tiene asociadas el registro en edición. */
  readonly modalityOptions = computed(() => {
    const keep = new Set(this.formStageIds().map((id) => this.stageMap().get(id)?.modalityId));
    const seen = new Map<string, string>();
    for (const stage of this.stages()) {
      if ((stage.active || keep.has(stage.modalityId)) && !seen.has(stage.modalityId)) seen.set(stage.modalityId, stage.modalityName);
    }
    return [...seen].map(([id, name]) => ({ id, name }));
  });

  /** Etapas elegibles agrupadas por las modalidades seleccionadas (se conservan las ya asociadas aunque estén inactivas). */
  readonly stageGroups = computed<StageGroup[]>(() => {
    const selected = new Set(this.formStageIds());
    return this.modalityOptions()
      .filter((modality) => this.formModalityIds().includes(modality.id))
      .map((modality) => ({
        modalityId: modality.id,
        modalityName: modality.name,
        stages: this.stages().filter((stage) => stage.modalityId === modality.id && (stage.active || selected.has(stage.id))),
      }));
  });

  /** Etapas del filtro: acotadas a la modalidad filtrada si hay una. */
  readonly stageFilterOptions = computed(() => {
    const modality = this.modalityFilter();
    return this.stages().filter((stage) => modality === 'all' || stage.modalityId === modality);
  });

  /** Posición máxima admitida: la mayor entre las etapas seleccionadas (estados vigentes de la etapa + 1, sin contar el que se edita). */
  readonly maxOrder = computed(() => {
    const editingId = this.editingId();
    const counts = this.formStageIds().map((stageId) =>
      this.statuses().filter((item) => !item.voided && item.id !== editingId && item.stageIds.includes(stageId)).length + 1);
    return Math.max(1, ...counts);
  });

  readonly filteredStatuses = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    const modality = this.modalityFilter();
    const stage = this.stageFilter();
    const status = this.statusFilter();
    const stages = this.stageMap();
    return this.statuses()
      .filter((item) => {
        const matchesText = !term || item.description.toLocaleLowerCase().includes(term);
        const matchesModality = modality === 'all' || item.stageIds.some((id) => stages.get(id)?.modalityId === modality);
        const matchesStage = stage === 'all' || item.stageIds.includes(stage);
        const matchesStatus = status === 'all'
          || (status === 'voided' ? item.voided : status === 'active' ? item.active && !item.voided : !item.active && !item.voided);
        return matchesText && matchesModality && matchesStage && matchesStatus;
      })
      .sort((a, b) => this.firstModality(a).localeCompare(this.firstModality(b))
        || Number(a.voided) - Number(b.voided)
        || a.description.localeCompare(b.description));
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredStatuses().length / this.pageSize)));
  readonly pagedStatuses = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredStatuses().slice(start, start + this.pageSize);
  });

  constructor() {
    this.loadStatuses();
  }

  private firstModality(status: ExpedienteStatusDto): string {
    return this.stageMap().get(status.stageIds[0])?.modalityName ?? '';
  }

  /** Etapas del estado agrupadas por modalidad, con su posición en cada una (para la tabla). */
  stageGroupsOf(status: ExpedienteStatusDto): Array<{ modalityName: string; items: Array<{ id: string; name: string; order: number }> }> {
    const groups = new Map<string, { modalityName: string; items: Array<{ id: string; name: string; order: number }> }>();
    for (const stageId of status.stageIds) {
      const stage = this.stageMap().get(stageId);
      if (!stage) continue;
      const group = groups.get(stage.modalityId) ?? { modalityName: stage.modalityName, items: [] };
      group.items.push({ id: stage.id, name: stage.name, order: status.orders[stageId] ?? 0 });
      groups.set(stage.modalityId, group);
    }
    return [...groups.values()].sort((a, b) => a.modalityName.localeCompare(b.modalityName));
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
  }

  setModalityFilter(value: string): void {
    this.modalityFilter.set(value);
    this.stageFilter.set('all');
    this.page.set(1);
  }

  setStageFilter(value: string): void {
    this.stageFilter.set(value);
    this.page.set(1);
  }

  setStatusFilter(value: string): void {
    if (value !== 'all' && value !== 'active' && value !== 'inactive' && value !== 'voided') return;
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

  // --- Formulario (creación y edición en la misma pantalla) ---
  openCreateForm(): void {
    this.resetFeedback();
    this.editingId.set(null);
    this.formDescription.set('');
    this.formModalityIds.set([]);
    this.formStageIds.set([]);
    this.formOrder.set(1);
    this.initialOrder.set(1);
    this.formOpen.set(true);
  }

  openEditForm(status: ExpedienteStatusDto): void {
    this.resetFeedback();
    this.editingId.set(status.id);
    this.formDescription.set(status.description);
    // Precarga las modalidades y etapas ya asociadas.
    const modalityIds = status.stageIds.flatMap((id) => this.stageMap().get(id)?.modalityId ?? []);
    this.formModalityIds.set([...new Set(modalityIds)]);
    this.formStageIds.set([...status.stageIds]);
    const order = status.orders[status.stageIds[0]] ?? 1;
    this.formOrder.set(order);
    this.initialOrder.set(order);
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.editingId.set(null);
  }

  private resetFeedback(): void {
    this.errorMessage.set('');
    this.fieldErrors.set({});
  }

  private clearFieldError(key: FieldKey): void {
    if (this.fieldErrors()[key]) this.fieldErrors.update((current) => ({ ...current, [key]: undefined }));
  }

  setDescription(value: string): void {
    this.formDescription.set(value);
    this.clearFieldError('description');
  }

  isModalitySelected(id: string): boolean { return this.formModalityIds().includes(id); }
  isStageSelected(id: string): boolean { return this.formStageIds().includes(id); }

  toggleModality(id: string): void {
    const selected = this.isModalitySelected(id);
    this.formModalityIds.update((current) => selected ? current.filter((item) => item !== id) : [...current, id]);
    // Al quitar una modalidad se descartan sus etapas.
    if (selected) this.formStageIds.update((current) => current.filter((stageId) => this.stageMap().get(stageId)?.modalityId !== id));
    this.clearFieldError('modalities');
  }

  toggleStage(id: string): void {
    this.formStageIds.update((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    this.clearFieldError('stages');
  }

  allStagesSelected(group: StageGroup): boolean { return group.stages.length > 0 && group.stages.every((stage) => this.isStageSelected(stage.id)); }

  toggleGroup(group: StageGroup): void {
    const ids = group.stages.map((stage) => stage.id);
    this.formStageIds.update((current) => this.allStagesSelected(group)
      ? current.filter((id) => !ids.includes(id))
      : [...new Set([...current, ...ids])]);
    this.clearFieldError('stages');
  }

  setOrder(value: string): void {
    this.formOrder.set(value === '' ? Number.NaN : Number(value));
    this.clearFieldError('order');
  }

  saveStatus(): void {
    const description = this.formDescription().trim();
    const errors: FieldErrors = {};
    if (!description) errors.description = 'La descripción del estado de expediente es obligatoria.';
    if (!this.formModalityIds().length) errors.modalities = 'Selecciona al menos una modalidad.';
    else if (!this.formStageIds().length) errors.stages = 'Selecciona al menos una etapa.';
    const order = this.formOrder();
    if (!Number.isInteger(order) || order < 1 || order > this.maxOrder()) {
      errors.order = `El orden debe ser un número entero entre 1 y ${this.maxOrder()}.`;
    }
    this.fieldErrors.set(errors);
    if (Object.keys(errors).length) return;

    this.errorMessage.set('');
    this.saving.set(true);
    const editingId = this.editingId();
    const current = this.statuses().find((item) => item.id === editingId);
    const stageIds = [...this.formStageIds()];
    // Al editar, las etapas ya asociadas conservan su posición salvo que se modifique el campo Orden.
    const orderChanged = order !== this.initialOrder();
    const orders = Object.fromEntries(stageIds.map((stageId) => {
      const existing = current?.orders[stageId];
      return [stageId, existing !== undefined && !orderChanged ? existing : order];
    }));
    const request = editingId && current
      ? this.statusesService.update(editingId, { description, stageIds, orders, active: current.active }, current.stageIds)
      : this.statusesService.create({ description, stageIds, orders });

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.formOpen.set(false);
        this.editingId.set(null);
        this.loadStatuses();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  requestVoid(status: ExpedienteStatusDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'void', status });
  }

  requestStatusChange(status: ExpedienteStatusDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'toggle', status });
  }

  cancelPendingOperation(): void {
    if (!this.saving()) this.pendingOperation.set(null);
  }

  confirmPendingOperation(): void {
    const pending = this.pendingOperation();
    if (!pending || this.saving()) return;

    this.errorMessage.set('');
    this.saving.set(true);
    const request: Observable<unknown> = pending.kind === 'void'
      ? this.statusesService.void(pending.status.id)
      : this.statusesService.setActive(pending.status.id, !pending.status.active);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.pendingOperation.set(null);
        this.loadStatuses();
      },
      error: (error: unknown) => {
        this.pendingOperation.set(null);
        this.showError(error);
      },
    });
  }

  refresh(): void {
    this.loadStatuses();
  }

  private loadStatuses(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.statusesService.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (statuses) => {
        this.statuses.set(statuses);
        this.page.set(Math.min(this.page(), this.pageCount()));
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  private showError(error: unknown): void {
    this.errorMessage.set(error instanceof Error ? error.message : 'No se pudo completar la operación de estados de expediente.');
  }
}
