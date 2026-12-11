import { CommonModule } from '@angular/common';
import { Component, signal } from '@angular/core';

interface PlanReason { id: string; planCode: string; planDescription: string; reasonCode: string; reasonDescription: string; active: boolean; }

@Component({ selector: 'app-configuracion-programa-plan', standalone: true, imports: [CommonModule], templateUrl: './configuracion-programa-plan.html', styleUrl: './configuracion-programa-plan.scss' })
export class ConfiguracionProgramaPlanPage {
  private readonly storageKey = 'satt-programa-plan-motivo-accion';
  readonly items = signal<PlanReason[]>(this.restore());
  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly draft = signal<PlanReason>({ id: '', planCode: '', planDescription: '', reasonCode: '', reasonDescription: '', active: true });
  readonly error = signal('');
  openCreate(): void { this.editingId.set(null); this.draft.set({ id: '', planCode: '', planDescription: '', reasonCode: '', reasonDescription: '', active: true }); this.formOpen.set(true); }
  edit(item: PlanReason): void { this.editingId.set(item.id); this.draft.set({ ...item }); this.formOpen.set(true); }
  setField(field: 'planCode' | 'planDescription' | 'reasonCode' | 'reasonDescription', event: Event): void { this.draft.update((item) => ({ ...item, [field]: (event.target as HTMLInputElement).value })); }
  save(event: Event): void { event.preventDefault(); const value = this.draft(); if (!value.planCode.trim() || !value.planDescription.trim() || !value.reasonCode.trim() || !value.reasonDescription.trim()) { this.error.set('Completa los cuatro campos.'); return; } const id = this.editingId() ?? `plan-${Date.now()}`; const list = this.items().filter((item) => item.id !== id); this.items.set([{ ...value, id }, ...list]); this.persist(); this.formOpen.set(false); this.error.set(''); }
  toggle(item: PlanReason): void { this.items.update((list) => list.map((entry) => entry.id === item.id ? { ...entry, active: !entry.active } : entry)); this.persist(); }
  private restore(): PlanReason[] { try { const value: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? '[]'); if (Array.isArray(value)) return value as PlanReason[]; } catch { /* Inicia sin registros. */ } return []; }
  private persist(): void { try { localStorage.setItem(this.storageKey, JSON.stringify(this.items())); } catch { /* Mantiene cambios en memoria. */ } }
}
