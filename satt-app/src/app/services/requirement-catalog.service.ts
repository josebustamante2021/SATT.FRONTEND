import { Injectable, signal } from '@angular/core';

export type RequirementStage = 'Inscripción' | 'Revisión' | 'Asesoría' | 'Sustentación' | 'Certificación';
export type RequirementComplianceType = 'automatic' | 'payment' | 'document';
export type RequirementSlaUnit = 'hours' | 'days' | 'business-days';
export type PaymentBaseDate = 'none' | 'requirement' | 'stage-start' | 'manual';

export interface RequirementCatalogItem {
  id: string;
  itemNumber: number;
  name: string;
  description: string;
  stage: RequirementStage;
  responsible: string;
  mandatory: boolean;
  complianceType: RequirementComplianceType;
  formatCode?: string;
  advisingTypeId?: string;
  slaDays: number;
  slaUnit: RequirementSlaUnit;
  paymentBaseDate: PaymentBaseDate;
  paymentRequirementId?: string;
  unlockRole: string;
  notificationIds: string[];
  active: boolean;
}

export const requirementStages: RequirementStage[] = [
  'Inscripción',
  'Revisión',
  'Asesoría',
  'Sustentación',
  'Certificación',
];

const initialRequirements: RequirementCatalogItem[] = [
  {
    id: 'req-designacion-revisor',
    itemNumber: 1,
    name: 'Designación de docente revisor',
    description: 'Genera la resolución de designación cuando el expediente inicia revisión.',
    stage: 'Revisión',
    responsible: 'Escuela Profesional',
    mandatory: true,
    complianceType: 'automatic',
    formatCode: 'GYT-FR-73',
    slaDays: 10,
    slaUnit: 'business-days',
    paymentBaseDate: 'none',
    unlockRole: 'Director de Escuela',
    notificationIds: ['req-generated', 'req-status', 'sla-expiry'],
    active: true,
  },
  {
    id: 'req-pago-asesoria',
    itemNumber: 2,
    name: 'Pago de asesoría temprana',
    description: 'Valida el pago asociado al tipo de asesoría seleccionado.',
    stage: 'Asesoría',
    responsible: 'Tesista',
    mandatory: true,
    complianceType: 'payment',
    advisingTypeId: 'temprana',
    slaDays: 5,
    slaUnit: 'business-days',
    paymentBaseDate: 'manual',
    unlockRole: 'Administración',
    notificationIds: ['req-generated', 'compliance', 'sla-expiry'],
    active: true,
  },
  {
    id: 'req-informe-revisor',
    itemNumber: 3,
    name: 'Informe de docente revisor',
    description: 'Adjunta el informe técnico emitido por el docente revisor.',
    stage: 'Revisión',
    responsible: 'Docente Revisor',
    mandatory: true,
    complianceType: 'document',
    formatCode: 'GYT-FR-74',
    slaDays: 10,
    slaUnit: 'business-days',
    paymentBaseDate: 'requirement',
    paymentRequirementId: 'req-pago-asesoria',
    unlockRole: 'Director de Escuela',
    notificationIds: ['req-activated', 'req-status', 'sla-expiry', 'sla-unlock'],
    active: true,
  },
];

@Injectable({ providedIn: 'root' })
export class RequirementCatalogService {
  private readonly storageKey = 'satt-requirements-catalog';
  readonly items = signal<RequirementCatalogItem[]>(this.restore());

  save(item: RequirementCatalogItem): void {
    const normalized = {
      ...item,
      itemNumber: Math.max(1, Math.trunc(item.itemNumber)),
      name: item.name.trim(),
      description: item.description.trim(),
      responsible: item.responsible.trim(),
      unlockRole: item.unlockRole.trim(),
      slaDays: Math.max(1, Math.trunc(item.slaDays)),
      notificationIds: [...new Set(item.notificationIds)],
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

  nextItemNumber(): number {
    return Math.max(0, ...this.items().map((item) => item.itemNumber)) + 1;
  }

  private restore(): RequirementCatalogItem[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
      if (Array.isArray(saved)) return saved as RequirementCatalogItem[];
    } catch {
      // Usa el catálogo inicial si el almacenamiento no está disponible.
    }
    return initialRequirements.map((item) => ({ ...item, notificationIds: [...item.notificationIds] }));
  }

  private persist(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.items()));
    } catch {
      // Conserva los cambios en memoria.
    }
  }
}
