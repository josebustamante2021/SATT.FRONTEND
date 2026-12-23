import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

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
  /** REQUIERE_SUSTENTACION del diccionario; opcional para conservar registros guardados antes de este campo. */
  sustentation?: boolean;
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

/** Modalidad de titulación de SATT.API (`/api/ModalidadTitulacion`). */
interface ModalidadApiDto { idModalidad: number; codigo: string; nombre: string; descripcion: string | null; requiereSustentacion: boolean; activo: boolean; }
/** Etapa de SATT.API (`/api/Etapa`, tabla `ETAPAS`). */
interface EtapaApiDto { idEtapa: number; nombre: string; estado: string | null; orden: number | null; idModalidad: number | null; activo: boolean; }
interface WorkflowApiResponse<T> { success: boolean; message?: string; data?: T; errors?: string[]; }

const isServerId = (id: string): boolean => /^\d+$/.test(id);
/** Nombre sin el detalle entre paréntesis: «Proyecto de investigación (residentado médico)» → «Proyecto de investigación». */
const baseName = (name: string): string => name.replace(/\s*\(.*\)\s*$/, '');

@Injectable({ providedIn: 'root' })
export class ProposalWorkflowService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = 'http://localhost:5292/api';
  /**
   * Modalidades y etapas de `/configuracion/etapas`, guardadas en SATT.API (`/api/ModalidadTitulacion`, `/api/Etapa`).
   * El id de cada una es su ID de la base como texto. Arrancan vacías y se llenan al llegar la respuesta;
   * cada cambio local se sincroniza enviando solo lo que difiere de lo último leído.
   */
  readonly modalities = signal<TitleModalityRecord[]>([]);
  readonly modalityStages = signal<ModalityStageRecord[]>([]);
  readonly catalogLoading = signal(false);
  readonly catalogError = signal('');
  private serverModalities = new Map<string, string>();
  private serverStages = new Map<string, string>();
  private modalityCodes = new Map<string, string>();
  /** Ids anteriores (prototipo local `tesis-revision` o temporales recién creados) → id de la base. */
  private readonly idAliases = new Map<string, string>();
  private syncRunning = false;
  private syncPending = false;

  constructor() {
    try {
      localStorage.removeItem('satt-title-modalities-v1');
      localStorage.removeItem('satt-modality-stages-v1');
    } catch {
      // Sin almacenamiento local no hay nada que limpiar.
    }
    void this.reloadCatalog();
  }

  /** Id vigente de una etapa: traduce ids anteriores (prototipo local o temporales) al ID_ETAPA. */
  resolveStageId(id: string | undefined | null): string {
    if (!id) return '';
    return this.modalityStages().some((stage) => stage.id === id) ? id : this.idAliases.get(id) ?? id;
  }

  /** Id vigente de una modalidad (traduce ids anteriores al ID_MODALIDAD). */
  resolveModalityId(id: string | undefined | null): string {
    if (!id) return '';
    return this.modalities().some((modality) => modality.id === id) ? id : this.idAliases.get(id) ?? id;
  }

  /** Vuelve a leer modalidades y etapas desde SATT.API. */
  async reloadCatalog(): Promise<void> {
    this.catalogLoading.set(true);
    try {
      const [modalidades, etapas] = await Promise.all([
        this.apiGet<ModalidadApiDto[]>('ModalidadTitulacion'),
        this.apiGet<EtapaApiDto[]>('Etapa'),
      ]);
      const modalities = modalidades.map((dto): TitleModalityRecord => ({
        id: String(dto.idModalidad),
        name: dto.nombre,
        description: dto.descripcion ?? '',
        active: dto.activo,
        sustentation: dto.requiereSustentacion,
      }));
      const stages = etapas
        .filter((dto) => dto.idModalidad !== null)
        .map((dto): ModalityStageRecord => ({
          id: String(dto.idEtapa),
          modalityId: String(dto.idModalidad),
          name: dto.nombre,
          order: dto.orden ?? 0,
          active: dto.activo,
        }));
      this.modalityCodes = new Map(modalidades.map((dto) => [String(dto.idModalidad), dto.codigo]));
      this.serverModalities = new Map(modalities.map((item) => [item.id, this.modalityKey(item)]));
      this.serverStages = new Map(stages.map((item) => [item.id, this.stageKey(item)]));
      // Los ids del prototipo local eran slug(modalidad) y slug(modalidad)-slug(etapa).
      for (const modality of modalities) {
        for (const name of new Set([modality.name, baseName(modality.name)])) {
          const modalitySlug = slug(name);
          if (!this.idAliases.has(modalitySlug)) this.idAliases.set(modalitySlug, modality.id);
          for (const stage of stages.filter((item) => item.modalityId === modality.id && item.active)) {
            const key = `${modalitySlug}-${slug(stage.name)}`;
            if (!this.idAliases.has(key)) this.idAliases.set(key, stage.id);
          }
        }
      }
      this.modalities.set(modalities);
      this.modalityStages.set(stages);
      this.catalogError.set('');
    } catch (error) {
      this.catalogError.set(this.apiErrorMessage(error, 'No se pudieron leer las modalidades y etapas desde SATT.API.'));
    } finally {
      this.catalogLoading.set(false);
    }
  }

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

  /** Antes guardaba en localStorage; ahora sincroniza con SATT.API. */
  private persistModalities(): void { this.queueSync(); }

  private persistModalityStages(): void { this.queueSync(); }

  private queueSync(): void {
    if (this.syncRunning) { this.syncPending = true; return; }
    void this.runSync();
  }

  /** Envía a SATT.API lo que difiere de lo último leído: primero modalidades (POST/PUT) y luego etapas. */
  private async runSync(): Promise<void> {
    this.syncRunning = true;
    try {
      do {
        this.syncPending = false;
        for (const modality of this.modalities()) {
          const body = {
            codigo: this.modalityCodes.get(modality.id) ?? this.newModalityCode(modality.name),
            nombre: modality.name,
            descripcion: modality.description?.trim() || null,
            requiereSustentacion: !!modality.sustentation,
            activo: modality.active,
          };
          if (!isServerId(modality.id)) {
            const created = await this.apiSend<ModalidadApiDto>('POST', 'ModalidadTitulacion', body);
            const id = String(created.idModalidad);
            this.modalityCodes.set(id, created.codigo);
            this.remapModality(modality.id, id);
            this.serverModalities.set(id, this.modalityKey({ ...modality, id }));
          } else if (this.serverModalities.get(modality.id) !== this.modalityKey(modality)) {
            await this.apiSend('PUT', `ModalidadTitulacion/${modality.id}`, body);
            this.serverModalities.set(modality.id, this.modalityKey(modality));
          }
        }
        for (const stage of this.modalityStages()) {
          if (!isServerId(stage.modalityId)) continue;
          const body = { nombre: stage.name, estado: null, orden: stage.order, idModalidad: Number(stage.modalityId), activo: stage.active };
          if (!isServerId(stage.id)) {
            const created = await this.apiSend<EtapaApiDto>('POST', 'Etapa', body);
            const id = String(created.idEtapa);
            this.idAliases.set(stage.id, id);
            this.modalityStages.update((items) => items.map((item) => item.id === stage.id ? { ...item, id } : item));
            this.serverStages.set(id, this.stageKey({ ...stage, id }));
          } else if (this.serverStages.get(stage.id) !== this.stageKey(stage)) {
            await this.apiSend('PUT', `Etapa/${stage.id}`, body);
            this.serverStages.set(stage.id, this.stageKey(stage));
          }
        }
      } while (this.syncPending);
      this.catalogError.set('');
    } catch (error) {
      this.syncPending = false;
      this.catalogError.set(this.apiErrorMessage(error, 'No se pudo guardar el cambio de modalidades o etapas en SATT.API.'));
      const message = this.catalogError();
      await this.reloadCatalog();
      this.catalogError.set(message);
    } finally {
      this.syncRunning = false;
    }
  }

  private remapModality(oldId: string, id: string): void {
    this.idAliases.set(oldId, id);
    this.modalities.update((items) => items.map((item) => item.id === oldId ? { ...item, id } : item));
    this.modalityStages.update((items) => items.map((item) => item.modalityId === oldId ? { ...item, modalityId: id } : item));
  }

  /** CODIGO único (letras, números y `_`, máximo 40) a partir del nombre de la modalidad. */
  private newModalityCode(name: string): string {
    const base = (slug(name).toUpperCase().replace(/-/g, '_') || 'MODALIDAD').slice(0, 36);
    const used = new Set(this.modalityCodes.values());
    let code = base;
    for (let index = 2; used.has(code); index++) code = `${base}_${index}`;
    return code;
  }

  private modalityKey(item: TitleModalityRecord): string {
    return JSON.stringify([item.name, item.description?.trim() ?? '', !!item.sustentation, item.active]);
  }

  private stageKey(item: ModalityStageRecord): string {
    return JSON.stringify([item.name, item.order, item.modalityId, item.active]);
  }

  private async apiGet<T>(resource: string): Promise<T> {
    const response = await firstValueFrom(this.http.get<WorkflowApiResponse<T>>(`${this.apiBase}/${resource}`));
    if (!response?.success) throw new Error(response?.message || `No se pudo leer ${resource} desde SATT.API.`);
    return (response.data ?? []) as T;
  }

  private async apiSend<T = unknown>(method: 'POST' | 'PUT', resource: string, body: unknown): Promise<T> {
    const url = `${this.apiBase}/${resource}`;
    const request = method === 'POST' ? this.http.post<WorkflowApiResponse<T>>(url, body) : this.http.put<WorkflowApiResponse<T>>(url, body);
    const response = await firstValueFrom(request);
    if (!response?.success) throw new Error(response?.message || 'No se pudo guardar el cambio en SATT.API.');
    return response.data as T;
  }

  private apiErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<WorkflowApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return details ? `${body.message} ${details}` : body.message;
      if (error.status === 0) return `${fallback} Verifica que SATT.API esté en ejecución.`;
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }
}
