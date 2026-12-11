import { Injectable, signal } from '@angular/core';

export interface ProposalStageFlow {
  id: string;
  name: string;
  approvers: string[];
  active: boolean;
}

export interface ProposalStageRequirement {
  id: string;
  modality: string;
  stageId: string;
  name: string;
  required: boolean;
  type?: WorkflowRequirement['type'];
  order?: number;
  allowedFileTypes?: string[];
  maxFileSizeMb?: number;
  description?: string;
}

export interface WorkflowApprover {
  profile: string;
  order: number;
  required: boolean;
}

export interface WorkflowRequirement {
  id: string;
  catalogRequirementId?: string;
  name: string;
  required: boolean;
  type: 'document' | 'approval' | 'condition';
  order: number;
  allowedFileTypes?: string[];
  maxFileSizeMb?: number;
  description?: string;
}

export interface WorkflowStage {
  id: string;
  name: string;
  order: number;
  active: boolean;
  approvers: WorkflowApprover[];
  requirements: WorkflowRequirement[];
}

export interface WorkflowFlow {
  id: string;
  modality: string;
  active: boolean;
  stages: WorkflowStage[];
  updatedAt: string;
}

export interface TitleModalityRecord {
  id: string;
  name: string;
  description: string;
  active: boolean;
}

export interface ModalityStageRecord {
  id: string;
  modalityId: string;
  name: string;
  order: number;
  active: boolean;
}

export const proposalStages = [
  { id: 'inscripcion', name: 'Inscripción' },
  { id: 'revision', name: 'Revisión' },
  { id: 'asesoria', name: 'Asesoría' },
  { id: 'sustentacion', name: 'Sustentación' },
  { id: 'certificacion', name: 'Certificación' },
] as const;

export const titleModalities = [
  'Tesis',
  'Trabajo de suficiencia profesional',
  'Artículo científico',
  'Trabajo académico',
  'Trabajo de investigación',
  'Proyecto de investigación',
  'Taller de trabajo de suficiencia profesional',
] as const;

const initialStages: ProposalStageFlow[] = [
  { id: 'inscripcion', name: 'Inscripción', approvers: ['Administrativo'], active: true },
  { id: 'revision', name: 'Revisión', approvers: ['Revisor', 'Comité académico'], active: true },
  { id: 'asesoria', name: 'Asesoría', approvers: ['Asesor'], active: true },
  { id: 'sustentacion', name: 'Sustentación', approvers: ['Jurado', 'Administrativo'], active: true },
  { id: 'certificacion', name: 'Certificación', approvers: ['Administrativo', 'Grados y títulos'], active: true },
];

const slug = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const initialModalities: TitleModalityRecord[] = titleModalities.map((name) => ({ id: slug(name), name, description: '', active: true }));
const initialModalityStages: ModalityStageRecord[] = initialModalities.flatMap((modality) => proposalStages.map((stage, index) => ({
  id: `${modality.id}-${stage.id}`, modalityId: modality.id, name: stage.name, order: index + 1, active: true,
})));

function createDefaultRequirements(): ProposalStageRequirement[] {
  const items: ProposalStageRequirement[] = [];
  const add = (modality: string, stageId: string, entries: Array<[string, string]>): void => {
    for (const [id, name] of entries) items.push({ id: `${modality}-${stageId}-${id}`, modality, stageId, name, required: true });
  };
  const researchModalities = ['Tesis', 'Artículo científico', 'Trabajo académico', 'Trabajo de investigación', 'Proyecto de investigación'];
  for (const modality of researchModalities) add(modality, 'inscripcion', [
    ['thesis-project', 'Propuesta de investigación'], ['enrollment-payment', 'Pago por derecho de inscripción'],
    ['plagiarism-payment', 'Validación de pago antiplagio'], ['authorship-declaration', 'Declaración de autoría'],
  ]);
  add('Trabajo de suficiencia profesional', 'inscripcion', [
    ['bachelor-diploma', 'Diploma de bachiller'], ['sufficiency-work', 'Trabajo de suficiencia'],
    ['plagiarism-payment', 'Validación de pago antiplagio'], ['work-practice-proof', 'Constancia de trabajo o prácticas profesionales'],
    ['issuance-certificate', 'Constancia de expedición'], ['identity-copy', 'Documento de identidad'],
    ['institution-authorization', 'Autorización de la institución'],
  ]);
  add('Taller de trabajo de suficiencia profesional', 'inscripcion', [
    ['bachelor-diploma', 'Diploma de bachiller'], ['work-practice-proof', 'Constancia de trabajo o prácticas profesionales'],
    ['issuance-certificate', 'Constancia de expedición'], ['identity-copy', 'Documento de identidad'],
    ['institution-authorization', 'Autorización de la institución'],
  ]);
  add('Todas las modalidades', 'revision', [['informe-revision', 'Informe de revisión'], ['resolucion-directoral', 'Resolución directoral']]);
  add('Todas las modalidades', 'asesoria', [['plan-asesoria', 'Plan de asesoría'], ['informe-avance', 'Informe de avance']]);
  add('Todas las modalidades', 'sustentacion', [['trabajo-final', 'Trabajo final aprobado'], ['presentacion-sustentacion', 'Presentación de sustentación']]);
  add('Todas las modalidades', 'certificacion', [['autorizacion-repositorio', 'Autorización de repositorio'], ['solicitud-diploma', 'Solicitud de diploma']]);
  return items;
}

@Injectable({ providedIn: 'root' })
export class ProposalWorkflowService {
  readonly modalities = signal(this.restore('satt-title-modalities-v1', initialModalities));
  readonly modalityStages = signal(this.restore('satt-modality-stages-v1', initialModalityStages));
  readonly stages = signal(this.restore('satt-proposal-stages', initialStages));
  readonly requirements = signal(this.restore('satt-stage-requirements', createDefaultRequirements()));
  readonly proposalFlows = signal(this.restoreWorkflowFlows());

  modalityStagesFor(modalityId: string): ModalityStageRecord[] {
    return this.modalityStages().filter((stage) => stage.modalityId === modalityId).sort((a, b) => a.order - b.order);
  }

  saveModality(record: TitleModalityRecord): boolean {
    const name = record.name.trim();
    if (!name || this.modalities().some((item) => item.id !== record.id && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return false;
    const exists = this.modalities().some((item) => item.id === record.id);
    this.modalities.update((items) => exists
      ? items.map((item) => item.id === record.id ? { ...record, name } : item)
      : [...items, { ...record, name }]);
    if (!exists) {
      const modalityId = record.id || `${slug(name)}-${Date.now().toString(36)}`;
      this.modalities.update((items) => items.map((item) => item.id === record.id ? { ...item, id: modalityId } : item));
      this.persistModalities();
      return true;
    }
    this.persistModalities();
    return true;
  }

  setModalityActive(id: string, active: boolean): void {
    this.modalities.update((items) => items.map((item) => item.id === id ? { ...item, active } : item));
    if (!active) {
      this.modalityStages.update((items) => items.map((item) => item.modalityId === id ? { ...item, active: false } : item));
      this.persistModalityStages();
    }
    this.persistModalities();
  }

  saveModalityStage(record: ModalityStageRecord): boolean {
    const name = record.name.trim();
    const destination = this.modalities().find((item) => item.id === record.modalityId);
    const existing = this.modalityStages().find((item) => item.id === record.id);
    const destinationStages = this.modalityStagesFor(record.modalityId).filter((item) => item.id !== record.id);
    if (!name || !destination || (!destination.active && existing?.modalityId !== record.modalityId)
      || !Number.isInteger(record.order) || record.order < 1 || record.order > destinationStages.length + 1
      || this.modalityStages().some((item) => item.id !== record.id && item.modalityId === record.modalityId && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return false;

    destinationStages.splice(record.order - 1, 0, { ...record, name });
    const oldModalityId = existing?.modalityId;
    this.modalityStages.update((items) => {
      const affectedModalities = new Set([record.modalityId, ...(oldModalityId ? [oldModalityId] : [])]);
      const unaffected = items.filter((item) => !affectedModalities.has(item.modalityId));
      const reorderedDestination = destinationStages.map((item, index) => ({ ...item, order: index + 1 }));
      if (!oldModalityId || oldModalityId === record.modalityId) return [...unaffected, ...reorderedDestination];
      const reorderedOld = items
        .filter((item) => item.modalityId === oldModalityId && item.id !== record.id)
        .sort((a, b) => a.order - b.order)
        .map((item, index) => ({ ...item, order: index + 1 }));
      return [...unaffected, ...reorderedOld, ...reorderedDestination];
    });
    this.persistModalityStages();
    return true;
  }

  setModalityStageActive(id: string, active: boolean): void {
    this.modalityStages.update((items) => items.map((item) => item.id === id ? { ...item, active } : item));
    this.persistModalityStages();
  }

  removeModalityStage(id: string): void { this.setModalityStageActive(id, false); }

  removeModality(id: string): void {
    this.setModalityActive(id, false);
  }

  saveProposalFlow(flow: WorkflowFlow): boolean {
    const modality = flow.modality.trim();
    const stages = [...flow.stages].sort((a, b) => a.order - b.order);
    if (!modality || !stages.length || stages.some((stage, index) => !stage.name.trim() || !Number.isInteger(stage.order) || stage.order !== index + 1)) return false;
    const stageIds = new Set(stages.map((stage) => stage.id));
    if (stageIds.size !== stages.length) return false;
    for (const stage of stages) {
      const profiles = stage.approvers.map((approver) => approver.profile.trim().toLocaleLowerCase());
      const requirements = stage.requirements.map((requirement) => requirement.name.trim().toLocaleLowerCase());
      if (stage.approvers.some((approver, index) => !profiles[index] || approver.order !== index + 1) || new Set(profiles).size !== profiles.length) return false;
      if (stage.requirements.some((requirement, index) => !requirements[index] || requirement.order !== index + 1) || new Set(requirements).size !== requirements.length) return false;
    }
    const configuration: WorkflowFlow = {
      ...flow,
      id: flow.id || this.proposalFlows().find((item) => item.modality === modality)?.id || `flow-${Date.now().toString(36)}`,
      modality,
      active: flow.active,
      stages: stages.map((stage, stageIndex) => ({
        ...stage,
        name: stage.name.trim(),
        order: stageIndex + 1,
        approvers: stage.approvers.map((approver, index) => ({ ...approver, profile: approver.profile.trim(), order: index + 1 })),
        requirements: stage.requirements.map((requirement, index) => ({ ...requirement, name: requirement.name.trim(), order: index + 1 })),
      })),
      updatedAt: new Date().toLocaleDateString('es-PE'),
    };
    this.proposalFlows.update((items) => [configuration, ...items.filter((item) => item.modality !== modality)]);
    this.persistProposalFlows();
    return true;
  }

  removeProposalFlow(id: string): void {
    this.proposalFlows.update((items) => items.filter((flow) => flow.id !== id));
    this.persistProposalFlows();
  }

  addStage(name: string, approvers: string[]): boolean {
    const value = name.trim();
    if (!value || this.stages().some((stage) => stage.name.toLocaleLowerCase() === value.toLocaleLowerCase())) return false;
    const id = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    this.stages.update((items) => [...items, { id: `${id}-${Date.now().toString(36)}`, name: value, approvers: this.clean(approvers), active: true }]);
    this.persistStages();
    return true;
  }

  updateStage(id: string, name: string, approvers: string[], active: boolean): boolean {
    const value = name.trim();
    if (!value || this.stages().some((stage) => stage.id !== id && stage.name.toLocaleLowerCase() === value.toLocaleLowerCase())) return false;
    this.stages.update((items) => items.map((stage) => stage.id === id ? { ...stage, name: value, approvers: this.clean(approvers), active } : stage));
    this.persistStages();
    return true;
  }

  removeStage(id: string): void {
    if (this.stages().length < 2) return;
    this.stages.update((items) => items.filter((stage) => stage.id !== id));
    this.requirements.update((items) => items.filter((requirement) => requirement.stageId !== id));
    this.persistStages(); this.persistRequirements();
  }

  requirementsFor(modality: string, stageId: string): ProposalStageRequirement[] {
    return this.requirements().filter((item) => item.stageId === stageId && (item.modality === modality || item.modality === 'Todas las modalidades'));
  }

  addRequirement(
    modality: string,
    stageId: string,
    name: string,
    required: boolean,
    details: Pick<ProposalStageRequirement, 'type' | 'allowedFileTypes' | 'maxFileSizeMb' | 'description'> = {},
  ): boolean {
    const value = name.trim();
    if (!value || this.requirements().some((item) => item.modality === modality && item.stageId === stageId && item.name.toLocaleLowerCase() === value.toLocaleLowerCase())) return false;
    const id = `${stageId}-${Date.now().toString(36)}`;
    const order = this.requirementsFor(modality, stageId).length + 1;
    this.requirements.update((items) => [...items, {
      id, modality, stageId, name: value, required, order,
      type: details.type ?? 'document',
      allowedFileTypes: details.type === 'document' ? [...(details.allowedFileTypes ?? [])] : [],
      maxFileSizeMb: details.type === 'document' ? details.maxFileSizeMb : undefined,
      description: details.description?.trim() || undefined,
    }]);
    this.persistRequirements();
    return true;
  }

  updateRequirement(
    id: string,
    name: string,
    required: boolean,
    details: Partial<Pick<ProposalStageRequirement, 'type' | 'allowedFileTypes' | 'maxFileSizeMb' | 'description'>> = {},
  ): boolean {
    const value = name.trim();
    if (!value) return false;
    this.requirements.update((items) => items.map((item) => item.id === id ? {
      ...item, name: value, required, ...details,
      allowedFileTypes: (details.type ?? item.type ?? 'document') === 'document'
        ? [...(details.allowedFileTypes ?? item.allowedFileTypes ?? [])]
        : [],
      maxFileSizeMb: (details.type ?? item.type ?? 'document') === 'document'
        ? Object.prototype.hasOwnProperty.call(details, 'maxFileSizeMb') ? details.maxFileSizeMb : item.maxFileSizeMb
        : undefined,
      description: details.description === undefined ? item.description : details.description.trim() || undefined,
    } : item));
    this.persistRequirements();
    return true;
  }

  removeRequirement(id: string): void {
    this.requirements.update((items) => items.filter((item) => item.id !== id));
    this.persistRequirements();
  }

  private clean(values: string[]): string[] {
    return [...new Set(values.map((item) => item.trim()).filter(Boolean))];
  }

  private restore<T>(key: string, defaults: T): T {
    try {
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved) as T;
    } catch { /* Use the built-in workflow when storage is unavailable. */ }
    return defaults;
  }

  private restoreWorkflowFlows(): WorkflowFlow[] {
    try {
      const saved = localStorage.getItem('satt-proposal-flows');
      if (!saved) return [];
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((raw, flowIndex) => {
        type RestoredStage = Omit<Partial<WorkflowStage>, 'approvers'> & { stageId?: string; approvers?: unknown[] };
        const flow = raw as Omit<Partial<WorkflowFlow>, 'stages'> & { stages?: RestoredStage[] };
        const stages = Array.isArray(flow.stages) ? flow.stages : [];
        return {
          id: flow.id || `flow-restored-${flowIndex + 1}`,
          modality: typeof flow.modality === 'string' ? flow.modality : '',
          active: typeof flow.active === 'boolean' ? flow.active : true,
          updatedAt: flow.updatedAt || '',
          stages: stages.map((stage, stageIndex) => {
            const savedId = stage.id || stage.stageId || `stage-restored-${stageIndex + 1}`;
            const isLegacyRegistration = savedId === 'inscripcion';
            return {
            id: isLegacyRegistration ? 'registro' : savedId,
            name: isLegacyRegistration && (!stage.name || stage.name === 'Inscripción') ? 'Registro' : stage.name || `Etapa ${stageIndex + 1}`,
            order: Number.isInteger(stage.order) ? stage.order! : stageIndex + 1,
            active: typeof stage.active === 'boolean' ? stage.active : true,
            approvers: (stage.approvers ?? []).map((item, index) => typeof item === 'string'
              ? { profile: item, order: index + 1, required: true }
              : {
                profile: typeof item === 'object' && item && 'profile' in item ? String(item.profile) : '',
                order: typeof item === 'object' && item && 'order' in item ? Number(item.order) : index + 1,
                required: typeof item === 'object' && item && 'required' in item ? Boolean(item.required) : true,
              }).map((approver) => ({
                ...approver,
                profile: approver.profile === 'Asesoría' ? 'Asesor' : approver.profile === 'Revisión' ? 'Docente CIEI' : approver.profile,
              })),
            requirements: Array.isArray(stage.requirements) ? stage.requirements.map((item, index) => ({
              id: item.id || `requirement-restored-${stageIndex + 1}-${index + 1}`,
              name: item.name || '',
              required: Boolean(item.required),
              type: item.type === 'approval' || item.type === 'condition' ? item.type as WorkflowRequirement['type'] : 'document',
              order: Number.isInteger(item.order) ? item.order! : index + 1,
              allowedFileTypes: Array.isArray(item.allowedFileTypes) ? item.allowedFileTypes.map(String) : [],
              maxFileSizeMb: Number.isFinite(item.maxFileSizeMb) && Number(item.maxFileSizeMb) > 0 ? Number(item.maxFileSizeMb) : undefined,
              description: typeof item.description === 'string' ? item.description : undefined,
            })) : [],
          }; }).sort((a, b) => a.order - b.order).map((stage, index) => ({ ...stage, order: index + 1 })),
        };
      }).filter((flow) => !!flow.modality);
    } catch {
      return [];
    }
  }

  private persistStages(): void {
    try { localStorage.setItem('satt-proposal-stages', JSON.stringify(this.stages())); } catch { /* Keep the current configuration in memory. */ }
  }

  private persistRequirements(): void {
    try { localStorage.setItem('satt-stage-requirements', JSON.stringify(this.requirements())); } catch { /* Keep the current configuration in memory. */ }
  }

  private persistProposalFlows(): void {
    try { localStorage.setItem('satt-proposal-flows', JSON.stringify(this.proposalFlows())); } catch { /* Keep the current configuration in memory. */ }
  }

  private persistModalities(): void {
    try { localStorage.setItem('satt-title-modalities-v1', JSON.stringify(this.modalities())); } catch { /* Keep the current configuration in memory. */ }
  }

  private persistModalityStages(): void {
    try { localStorage.setItem('satt-modality-stages-v1', JSON.stringify(this.modalityStages())); } catch { /* Keep the current configuration in memory. */ }
  }
}
