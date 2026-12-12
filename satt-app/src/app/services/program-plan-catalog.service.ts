import { Injectable, signal } from '@angular/core';

export interface ProgramPlanCatalogItem {
  id: string;
  planCode: string;
  planDescription: string;
  reasonCode: string;
  reasonDescription: string;
  active: boolean;
}

const initialItems: ProgramPlanCatalogItem[] = [
  {
    id: 'plan-pregrado',
    planCode: 'PP-01',
    planDescription: 'Programa plan de pregrado',
    reasonCode: 'MA-01',
    reasonDescription: 'Cambio de modalidad',
    active: true,
  },
  {
    id: 'plan-posgrado',
    planCode: 'PP-02',
    planDescription: 'Programa plan de posgrado',
    reasonCode: 'MA-02',
    reasonDescription: 'Cambio de tema o título',
    active: true,
  },
];

@Injectable({ providedIn: 'root' })
export class ProgramPlanCatalogService {
  private readonly storageKey = 'satt-programa-plan-motivo-accion';
  readonly items = signal<ProgramPlanCatalogItem[]>(this.restore());

  save(item: ProgramPlanCatalogItem): void {
    const normalized = {
      ...item,
      planCode: item.planCode.trim(),
      planDescription: item.planDescription.trim(),
      reasonCode: item.reasonCode.trim(),
      reasonDescription: item.reasonDescription.trim(),
    };
    this.items.update((items) => [
      normalized,
      ...items.filter((current) => current.id !== normalized.id),
    ]);
    this.persist();
  }

  setActive(id: string, active: boolean): void {
    this.items.update((items) =>
      items.map((item) => item.id === id ? { ...item, active } : item),
    );
    this.persist();
  }

  activeProgramPlans(): Array<{ id: string; code: string; description: string }> {
    return this.items()
      .filter((item) => item.active)
      .map((item) => ({
        id: item.id,
        code: item.planCode,
        description: item.planDescription,
      }));
  }

  activeReasons(): Array<{ id: string; code: string; description: string }> {
    return this.items()
      .filter((item) => item.active)
      .map((item) => ({
        id: item.id,
        code: item.reasonCode,
        description: item.reasonDescription,
      }));
  }

  private restore(): ProgramPlanCatalogItem[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
      if (Array.isArray(saved)) return saved as ProgramPlanCatalogItem[];
    } catch {
      // Usa datos iniciales si el almacenamiento no está disponible.
    }
    return initialItems.map((item) => ({ ...item }));
  }

  private persist(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.items()));
    } catch {
      // Conserva los cambios en memoria.
    }
  }
}
