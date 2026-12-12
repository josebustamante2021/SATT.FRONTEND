import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  ProgramPlanCatalogItem,
  ProgramPlanCatalogService,
} from '../../services/program-plan-catalog.service';

@Component({ selector: 'app-configuracion-programa-plan', standalone: true, imports: [CommonModule], templateUrl: './configuracion-programa-plan.html', styleUrl: './configuracion-programa-plan.scss' })
export class ConfiguracionProgramaPlanPage {
  private readonly catalog = inject(ProgramPlanCatalogService);
  readonly items = this.catalog.items;
  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly draft = signal<ProgramPlanCatalogItem>({ id: '', planCode: '', planDescription: '', reasonCode: '', reasonDescription: '', active: true });
  readonly error = signal('');
  openCreate(): void { this.editingId.set(null); this.draft.set({ id: '', planCode: '', planDescription: '', reasonCode: '', reasonDescription: '', active: true }); this.formOpen.set(true); }
  edit(item: ProgramPlanCatalogItem): void { this.editingId.set(item.id); this.draft.set({ ...item }); this.formOpen.set(true); }
  setField(field: 'planCode' | 'planDescription' | 'reasonCode' | 'reasonDescription', event: Event): void { this.draft.update((item) => ({ ...item, [field]: (event.target as HTMLInputElement).value })); }
  save(event: Event): void {
    event.preventDefault();
    const value = this.draft();
    if (!value.planCode.trim() || !value.planDescription.trim() || !value.reasonCode.trim() || !value.reasonDescription.trim()) {
      this.error.set('Completa los cuatro campos.');
      return;
    }
    const duplicate = this.items().some((item) =>
      item.id !== this.editingId()
      && (item.planCode.toLocaleLowerCase() === value.planCode.trim().toLocaleLowerCase()
        || item.reasonCode.toLocaleLowerCase() === value.reasonCode.trim().toLocaleLowerCase()),
    );
    if (duplicate) {
      this.error.set('El código de programa plan o motivo acción ya existe.');
      return;
    }
    this.catalog.save({ ...value, id: this.editingId() ?? `plan-${Date.now()}` });
    this.formOpen.set(false);
    this.error.set('');
  }
  toggle(item: ProgramPlanCatalogItem): void { this.catalog.setActive(item.id, !item.active); }
}
