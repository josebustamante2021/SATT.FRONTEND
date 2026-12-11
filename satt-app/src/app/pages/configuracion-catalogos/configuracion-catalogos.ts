import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ModalityStageRecord, ProposalWorkflowService, TitleModalityRecord } from '../../services/proposal-workflow.service';

type CatalogMode = 'modalities' | 'stages';

@Component({
  selector: 'app-configuracion-catalogos-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-catalogos.html',
  styleUrl: './configuracion-catalogos.scss',
})
export class ConfiguracionCatalogosPage {
  readonly workflow = inject(ProposalWorkflowService);
  readonly mode = signal<CatalogMode>('modalities');
  readonly query = signal('');
  readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  readonly selectedModality = signal('all');
  readonly page = signal(1);
  readonly pageSize = 8;
  readonly modalOpen = signal(false);
  readonly editId = signal<string | null>(null);
  readonly name = signal('');
  readonly description = signal('');
  readonly order = signal(1);
  readonly active = signal(true);
  readonly formModalityId = signal('');
  readonly formError = signal('');

  constructor() {
    inject(ActivatedRoute).data.pipe(takeUntilDestroyed()).subscribe((data) => {
      this.mode.set(data['catalogMode'] === 'stages' ? 'stages' : 'modalities');
      this.page.set(1);
    });
  }

  get activeModalities(): TitleModalityRecord[] { return this.workflow.modalities().filter((item) => item.active); }
  get stageFormModalities(): TitleModalityRecord[] {
    const currentStage = this.editId() ? this.workflow.modalityStages().find((item) => item.id === this.editId()) : undefined;
    return this.workflow.modalities().filter((item) => item.active || item.id === currentStage?.modalityId);
  }
  get maxStageOrder(): number {
    return this.workflow.modalityStagesFor(this.formModalityId()).filter((item) => item.id !== this.editId()).length + 1;
  }
  get filteredRows(): Array<TitleModalityRecord | ModalityStageRecord> {
    const query = this.query().trim().toLocaleLowerCase();
    const activeMatch = (active: boolean) => this.statusFilter() === 'all' || (this.statusFilter() === 'active') === active;
    if (this.mode() === 'modalities') return this.workflow.modalities().filter((item) => activeMatch(item.active) && `${item.name} ${item.description}`.toLocaleLowerCase().includes(query));
    return this.workflow.modalityStages().filter((item) => activeMatch(item.active)
      && (this.selectedModality() === 'all' || item.modalityId === this.selectedModality())
      && `${item.name} ${this.modalityName(item.modalityId)}`.toLocaleLowerCase().includes(query))
      .sort((a, b) => this.modalityName(a.modalityId).localeCompare(this.modalityName(b.modalityId)) || a.order - b.order);
  }
  get totalPages(): number { return Math.max(1, Math.ceil(this.filteredRows.length / this.pageSize)); }
  get pagedModalities(): TitleModalityRecord[] { return this.filteredRows.slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize) as TitleModalityRecord[]; }
  get pagedStages(): ModalityStageRecord[] { return this.filteredRows.slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize) as ModalityStageRecord[]; }

  rowNumber(index: number): number { return (this.page() - 1) * this.pageSize + index + 1; }
  activeStageCount(modalityId: string): number { return this.workflow.modalityStagesFor(modalityId).filter((stage) => stage.active).length; }
  modalityName(id: string): string { return this.workflow.modalities().find((item) => item.id === id)?.name ?? 'Modalidad archivada'; }
  setQuery(event: Event): void { this.query.set((event.target as HTMLInputElement).value); this.page.set(1); }
  setStatusFilter(event: Event): void { this.statusFilter.set((event.target as HTMLSelectElement).value as 'all' | 'active' | 'inactive'); this.page.set(1); }
  setSelectedModality(event: Event): void { this.selectedModality.set((event.target as HTMLSelectElement).value); this.page.set(1); }
  changePage(amount: number): void { this.page.set(Math.min(this.totalPages, Math.max(1, this.page() + amount))); }
  setName(event: Event): void { this.name.set((event.target as HTMLInputElement).value); this.formError.set(''); }
  setDescription(event: Event): void { this.description.set((event.target as HTMLTextAreaElement).value); }
  setOrder(event: Event): void { this.order.set(Number((event.target as HTMLInputElement).value)); }
  setActive(event: Event): void { this.active.set((event.target as HTMLInputElement).checked); }
  setFormModality(event: Event): void { this.formModalityId.set((event.target as HTMLSelectElement).value); }

  openCreate(): void {
    if (this.mode() === 'stages' && !this.activeModalities.length) return;
    const modalityId = this.selectedModality() !== 'all' ? this.selectedModality() : this.activeModalities[0]?.id ?? '';
    this.editId.set(null); this.name.set(''); this.description.set(''); this.order.set(this.workflow.modalityStages().filter((stage) => stage.modalityId === modalityId).length + 1);
    this.formModalityId.set(modalityId);
    this.active.set(true); this.formError.set(''); this.modalOpen.set(true);
  }
  openEditModality(record: TitleModalityRecord): void { this.editId.set(record.id); this.name.set(record.name); this.description.set(record.description); this.active.set(record.active); this.formError.set(''); this.modalOpen.set(true); }
  openEditStage(record: ModalityStageRecord): void { this.editId.set(record.id); this.name.set(record.name); this.formModalityId.set(record.modalityId); this.order.set(record.order); this.active.set(record.active); this.formError.set(''); this.modalOpen.set(true); }
  closeModal(): void { this.modalOpen.set(false); }

  save(): void {
    const recordId = this.editId() ?? `${this.mode() === 'modalities' ? 'modality' : 'stage'}-${Date.now().toString(36)}`;
    if (this.mode() === 'stages' && (!this.formModalityId() || this.order() < 1 || this.order() > this.maxStageOrder)) {
      this.formError.set(`Selecciona una modalidad activa e indica un orden entre 1 y ${this.maxStageOrder}.`);
      return;
    }
    const saved = this.mode() === 'modalities'
      ? this.workflow.saveModality({ id: recordId, name: this.name(), description: this.description().trim(), active: this.active() })
      : this.workflow.saveModalityStage({ id: recordId, modalityId: this.formModalityId(), name: this.name(), order: this.order(), active: this.active() });
    if (!saved) { this.formError.set('Revisa los datos: el nombre es obligatorio y único en la modalidad, y el orden debe ser secuencial.'); return; }
    this.closeModal();
    this.clampPage();
  }
  toggleModality(record: TitleModalityRecord): void { this.workflow.setModalityActive(record.id, !record.active); this.clampPage(); }
  toggleStage(record: ModalityStageRecord): void { this.workflow.setModalityStageActive(record.id, !record.active); this.clampPage(); }
  removeModality(record: TitleModalityRecord): void {
    if (globalThis.confirm(`¿Inactivar “${record.name}” y sus etapas asociadas? Se conservará su historial.`)) { this.workflow.removeModality(record.id); this.clampPage(); }
  }
  removeStage(record: ModalityStageRecord): void {
    if (globalThis.confirm(`¿Inactivar la etapa “${record.name}”? Se conservará el registro.`)) { this.workflow.removeModalityStage(record.id); this.clampPage(); }
  }
  private clampPage(): void { this.page.set(Math.min(this.page(), this.totalPages)); }
}
