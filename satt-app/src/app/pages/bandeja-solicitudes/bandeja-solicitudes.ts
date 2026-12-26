import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionService } from '../../auth/session.service';
import { AccessControlService } from '../../services/access-control.service';
import { ButtonDto, ButtonsService } from '../../services/buttons.service';
import { DesignationDto, DesignationsService } from '../../services/designation.service';
import { Proposal, ProposalDocument, ProposalReviewService } from '../../services/proposal-review.service';
import { ModalityStageRecord, ProposalWorkflowService } from '../../services/proposal-workflow.service';
import { RequirementCatalogService } from '../../services/requirement-catalog.service';
import { TeacherRolesService } from '../../services/rol-docente.service';
import { StageConfigurationsService } from '../../services/stage-configuration.service';

type RequestDocument = ProposalDocument & { required?: boolean; dataUrl?: string };
type ResearchRequest = Proposal & { ownerName?: string; ownerEmail?: string };
/** Requisito configurado en `/configuracion/etapas-reglas`, resuelto contra los catálogos vigentes. */
interface ConfiguredRequirement { id: string; name: string; mandatory: boolean; sla: string; responsible: string }

/** Bandeja única compartida por los roles: el coordinador asigna revisor y el docente revisor evalúa lo que se le designó. */
@Component({
  selector: 'app-bandeja-solicitudes-page',
  standalone: true,
  templateUrl: './bandeja-solicitudes.html',
  styleUrl: './bandeja-solicitudes.scss',
})
export class BandejaSolicitudesPage {
  readonly workflow = inject(ProposalWorkflowService);
  private readonly reviewService = inject(ProposalReviewService);
  private readonly access = inject(AccessControlService);
  private readonly session = inject(SessionService);
  private readonly buttonsService = inject(ButtonsService);
  private readonly stageConfigs = inject(StageConfigurationsService);
  private readonly requirementCatalog = inject(RequirementCatalogService);
  private readonly designations = inject(DesignationsService);
  private readonly rolesService = inject(TeacherRolesService);
  private readonly destroyRef = inject(DestroyRef);

  /** Catálogo de `/configuracion/botones`: solo se consulta; sin coincidencia se usa el texto por defecto. */
  private readonly buttons = signal<ButtonDto[]>([]);

  readonly pageSizeOptions = [5, 10, 15, 20, 50];
  readonly pageSize = signal(10);
  readonly page = signal(1);
  readonly search = signal('');
  readonly stageFilter = signal('todas');
  readonly statusFilter = signal('todas');
  readonly expandedId = signal<string | null>(null);
  readonly notice = signal('');
  /** Carga de expedientes desde SATT.API (`ProposalReviewService`). */
  readonly loading = this.reviewService.loading;
  readonly loadError = this.reviewService.loadError;
  /** Se está guardando la etapa de un expediente en SATT.API. */
  readonly saving = signal(false);
  readonly reviewing = signal(false);

  // Asignación de revisor (coordinador).
  readonly assignTarget = signal<ResearchRequest | null>(null);
  readonly assignQuery = signal('');
  readonly assignSelectedDni = signal('');
  readonly assignError = signal('');
  readonly assigning = signal(false);

  // Evaluación (docente revisor).
  readonly reviewTarget = signal<ResearchRequest | null>(null);
  readonly verdictForm = signal('');
  readonly observationForm = signal('');
  readonly reviewerDegree = signal('Dr.');
  readonly reviewerName = signal('');
  readonly reviewError = signal('');

  readonly profileId = computed(() => this.session.activeSession()?.profile ?? '');
  /** Vista de coordinación: perfil maestro o con "Asignar revisor" habilitada en el menú de acciones. */
  readonly canAssign = computed(() => this.access.canAssignReviewer(this.profileId()));

  /** Docentes con designación activa y vigente con motivo Revisor registrada en `/configuracion/designacion`. */
  readonly reviewerCandidates = computed<DesignationDto[]>(() => {
    const today = new Date().toISOString().slice(0, 10);
    const found = new Map<string, DesignationDto>();
    for (const item of this.designations.activeDesignations()) {
      const current = item.active && item.startDate <= today && (!item.endDate || item.endDate >= today);
      if (current && this.normalize(item.roleName).includes('revisor') && !found.has(item.dni)) found.set(item.dni, item);
    }
    const query = this.normalize(this.assignQuery());
    return [...found.values()].filter((item) => !query || this.normalize(`${item.fullName} ${item.dni}`).includes(query));
  });

  /** Etapas activas definidas en `/configuracion/etapas` (sin repetir nombres entre modalidades), en su orden. */
  readonly stageOptions = computed(() => {
    const seen = new Map<string, { key: string; name: string; order: number }>();
    for (const stage of this.workflow.modalityStages().filter((item) => item.active)) {
      const key = this.normalize(stage.name);
      const known = seen.get(key);
      if (!known || stage.order < known.order) seen.set(key, { key, name: stage.name, order: stage.order });
    }
    return [...seen.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  });

  /**
   * Visibilidad por rol:
   * - Perfil maestro: todo lo registrado.
   * - Coordinación (con "Asignar revisor"): lo de su alcance y, si la etapa tiene configuración, solo si su perfil está incluido.
   * - Docente revisor: únicamente los expedientes donde tiene designación activa (motivo = perfil) en la etapa donde se le asignó.
   * - Otros perfiles: su alcance de expedientes, como antes.
   */
  readonly requests = computed<ResearchRequest[]>(() => {
    const session = this.session.activeSession();
    if (!session) return [];
    const profile = session.profile;
    return this.reviewService.proposals().filter((proposal) => {
      if (!proposal.registered) return false;
      if (this.access.isMasterProfile(profile)) return true;
      if (this.canAssign()) return this.access.canAccessExpediente(profile, session.email, proposal, session.displayName) && this.inStageScope(profile, proposal);
      if (this.access.isReviewerProfile(profile)) {
        return this.access.isDesignatedReviewer(profile, session.email, proposal)
          && (!proposal.reviewerStageId || this.workflow.resolveStageId(proposal.reviewerStageId) === this.currentFlowStage(proposal)?.id);
      }
      return this.access.canAccessExpediente(profile, session.email, proposal, session.displayName);
    });
  });

  readonly filteredRequests = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.requests().filter((item) => {
      const matchesQuery = !query || [item.ownerName ?? '', item.ownerEmail ?? '', item.studentName ?? '', item.title, item.modality].some((value) => value.toLocaleLowerCase().includes(query));
      const matchesStage = this.stageFilter() === 'todas' || this.normalize(this.stageName(item)) === this.stageFilter();
      const matchesStatus = this.statusFilter() === 'todas' || (this.statusFilter() === 'sin-revisor' ? this.needsReviewer(item) : this.statusFilter() === 'observado' ? this.isObserved(item) : this.statusFilter() === 'revision' ? item.currentStage === 1 && !this.isObserved(item) : this.statusFilter() === 'pendiente' ? !item.completed && item.currentStage !== 1 : item.completed);
      return matchesQuery && matchesStage && matchesStatus;
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredRequests().length / this.pageSize())));
  readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));
  readonly pagedRequests = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filteredRequests().slice(start, start + this.pageSize());
  });
  readonly rangeStart = computed(() => this.filteredRequests().length ? (this.currentPage() - 1) * this.pageSize() + 1 : 0);
  readonly rangeEnd = computed(() => Math.min(this.currentPage() * this.pageSize(), this.filteredRequests().length));

  constructor() {
    void this.reviewService.load();
    this.buttonsService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.buttons.set(rows),
      error: () => this.buttons.set([]),
    });
    this.stageConfigs.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
    this.rolesService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
    // Al cambiar búsqueda, filtros o tamaño de página se vuelve a la primera página.
    effect(() => { this.search(); this.stageFilter(); this.statusFilter(); this.pageSize(); this.page.set(1); });
  }

  private catalogButton(key: string): ButtonDto | undefined {
    const normalize = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase();
    return this.buttons().find((button) => normalize(button.description) === normalize(key));
  }
  buttonLabel(key: string, fallback = key): string { return this.catalogButton(key)?.description ?? fallback; }
  buttonAvailable(key: string): boolean { return this.catalogButton(key)?.active ?? true; }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase();
  }

  /**
   * Requisitos de la etapa actual según la configuración unificada (`satt-stage-configurations`).
   * Se enlaza por nombre de modalidad y de etapa (las propuestas no guardan el id de la etapa configurada).
   * Solo los ve el perfil maestro, un perfil incluido en la configuración o quien revisa el expediente por designación.
   */
  configuredRequirements(request: ResearchRequest): ConfiguredRequirement[] {
    const session = this.session.activeSession();
    const stage = this.currentFlowStage(request);
    if (!session || !stage || request.completed) return [];
    const config = this.stageConfigs.find(stage.id);
    if (!config || !config.active) return [];
    const allowed = this.access.isMasterProfile(session.profile) || config.profileIds.includes(session.profile) || this.access.isDesignatedReviewer(session.profile, session.email, request);
    if (!allowed) return [];
    const profiles = this.access.activeProfiles();
    return config.requirements.flatMap((entry) => {
      const item = this.requirementCatalog.items().find((candidate) => candidate.id === entry.requirementId && candidate.active);
      if (!item) return [];
      const responsible = profiles.find((profile) => profile.id === entry.responsibleProfileId)?.name ?? item.responsible;
      return [{ id: item.id, name: item.name, mandatory: entry.mandatory, sla: `${entry.slaDays} ${{ hours: 'horas', days: 'días', 'business-days': 'días hábiles' }[entry.slaUnit] ?? entry.slaUnit}`, responsible }];
    });
  }

  /** Si la etapa vigente tiene configuración activa con perfiles, el perfil debe estar incluido (regla de `/configuracion/etapas-reglas`). */
  private inStageScope(profileId: string, request: ResearchRequest): boolean {
    const stage = this.currentFlowStage(request);
    const config = stage && this.stageConfigs.find(stage.id);
    return !config || !config.active || !config.profileIds.length || config.profileIds.includes(profileId);
  }

  /** Pendiente de asignación: no hay revisor designado para la etapa vigente. */
  needsReviewer(request: ResearchRequest): boolean {
    return !request.completed && (!request.reviewerAssigned || this.workflow.resolveStageId(request.reviewerStageId) !== this.currentFlowStage(request)?.id);
  }
  canAssignReviewerTo(request: ResearchRequest): boolean { return this.canAssign() && this.needsReviewer(request); }
  canReview(request: ResearchRequest): boolean {
    const session = this.session.activeSession();
    return !!session && !request.completed && this.access.canReviewProposal(session.profile, session.email, request);
  }

  ownerName(request: ResearchRequest): string { return request.ownerName || request.studentName || request.ownerEmail || 'Tesista sin identificar'; }
  /** Etapas activas de la modalidad de la solicitud, tal como se configuran en `/configuracion/etapas`. */
  flowStages(request: ResearchRequest): ModalityStageRecord[] {
    // En SATT.API algunas modalidades llevan un detalle entre paréntesis («Proyecto de investigación (residentado médico)»).
    const wanted = this.normalize(request.modality ?? '');
    const modality = this.workflow.modalities().find((item) => this.normalize(item.name) === wanted)
      ?? this.workflow.modalities().find((item) => this.normalize(item.name.replace(/\s*\(.*\)\s*$/, '')) === wanted);
    return modality ? this.workflow.modalityStagesFor(modality.id).filter((stage) => stage.active) : [];
  }
  /** Etapa vigente: la guardada en la solicitud si sigue activa; si no, la primera de la modalidad (ingreso al flujo). */
  currentFlowStage(request: ResearchRequest): ModalityStageRecord | undefined {
    const stages = this.flowStages(request);
    // Las propuestas guardadas antes de conectar las etapas a SATT.API traen el id del prototipo local.
    const stageId = this.workflow.resolveStageId(request.workflowStageId);
    return stages.find((stage) => stage.id === stageId) ?? stages[0];
  }
  stageName(request: ResearchRequest): string {
    if (request.completed) return 'Proceso completado';
    return this.currentFlowStage(request)?.name ?? request.stages[request.currentStage]?.title ?? 'Inscripción';
  }
  /** Posición de la etapa vigente dentro del flujo de la modalidad (p. ej. "Etapa 2 de 5"). */
  stageProgress(request: ResearchRequest): string {
    const stages = this.flowStages(request);
    const current = this.currentFlowStage(request);
    return current && !request.completed ? `Etapa ${stages.indexOf(current) + 1} de ${stages.length}` : '';
  }
  /** Documentos cargados por el tesista para la etapa vigente (se enlazan por nombre de etapa). */
  currentDocuments(request: ResearchRequest): RequestDocument[] {
    const flow = this.currentFlowStage(request);
    if (!flow) return request.stages[request.currentStage]?.documents ?? [];
    return request.stages.find((stage) => this.normalize(stage.title) === this.normalize(flow.name))?.documents ?? [];
  }
  uploadedCount(request: ResearchRequest): number { return this.currentDocuments(request).filter((document) => !!document.fileName).length; }
  latestVersion(document: RequestDocument): { fileName: string; dataUrl: string } | undefined { return document.versions?.at(-1); }
  isObserved(request: ResearchRequest): boolean { return !!request.reviewObservation || ['observado', 'aprobado con observaciones'].includes((request.reviewVerdict ?? '').toLocaleLowerCase()); }
  canApprove(request: ResearchRequest): boolean { return !request.completed && this.currentDocuments(request).every((document) => document.required === false || !!document.fileName); }
  setSearch(event: Event): void { this.search.set((event.target as HTMLInputElement).value); }
  setStageFilter(event: Event): void { this.stageFilter.set((event.target as HTMLSelectElement).value); }
  setStatusFilter(event: Event): void { this.statusFilter.set((event.target as HTMLSelectElement).value); }
  setPageSize(event: Event): void { this.pageSize.set(Number((event.target as HTMLSelectElement).value)); }
  changePage(amount: number): void { this.page.set(Math.min(this.pageCount(), Math.max(1, this.currentPage() + amount))); }
  toggleDetails(id: string): void { this.expandedId.set(this.expandedId() === id ? null : id); }

  /** Avanza por las etapas de `/configuracion/etapas` y guarda la etapa en SATT.API; aprobar la última completa el proceso. */
  async approveCurrentStage(request: ResearchRequest): Promise<void> {
    if (!this.canApprove(request) || this.saving()) return;
    const flow = this.flowStages(request);
    const current = this.currentFlowStage(request);
    if (!current) {
      this.notice.set(`La modalidad «${request.modality}» no tiene etapas activas en /configuracion/etapas.`);
      return;
    }
    const index = flow.indexOf(current);
    const next = flow[index + 1];
    this.saving.set(true);
    try {
      await this.reviewService.setStage(request, next ? { stageId: next.id, completed: false } : { stageId: current.id, completed: true });
      this.notice.set(next ? `El expediente ${request.id} pasó a la etapa ${next.name}.` : `El expediente ${request.id} completó su proceso.`);
    } catch (error) {
      this.notice.set(error instanceof Error ? error.message : 'No se pudo guardar la etapa del expediente.');
    } finally {
      this.saving.set(false);
    }
  }

  reload(): void { void this.reviewService.load(); }

  // ── Asignar revisor ───────────────────────────────────────────────────────────
  openAssign(request: ResearchRequest): void {
    this.assignTarget.set(request);
    this.assignQuery.set('');
    this.assignSelectedDni.set('');
    this.assignError.set('');
  }
  closeAssign(): void { this.assignTarget.set(null); }
  setAssignQuery(event: Event): void {
    this.assignQuery.set((event.target as HTMLInputElement).value);
  }
  setAssignSelected(event: Event): void { this.assignSelectedDni.set((event.target as HTMLSelectElement).value); }

  /**
   * Asigna la propuesta a un docente ya registrado en `/configuracion/designacion` (motivo Revisor): se agrega a sus
   * propuestas asignadas, se habilita su acceso al expediente y se notifica al tesista con la plantilla `designation-assigned`.
   */
  confirmAssign(): void {
    const request = this.assignTarget();
    if (!request || this.assigning()) return;
    const designation = this.reviewerCandidates().find((item) => item.dni === this.assignSelectedDni());
    if (!designation) { this.assignError.set('Selecciona un docente revisor.'); return; }
    this.assignError.set('');
    this.assigning.set(true);
    this.designations.assignExpediente(designation.id, {
      expedienteId: request.id,
      expedienteLabel: `${request.id} · ${this.ownerName(request)}`,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ designation: assigned, notification }) => {
        const message = `Revisor asignado: ${assigned.fullName}. ` + (notification
          ? 'Se notificó al tesista (alerta y correo simulado).'
          : 'La notificación al tesista no se emitió porque las notificaciones están desactivadas.');
        // La etapa en la que se asignó al revisor se guarda en el expediente (ID_ETAPA_REVISOR).
        this.reviewService.setStage(request, { reviewerStageId: this.currentFlowStage(request)?.id ?? null })
          .then(() => this.notice.set(message))
          .catch((error: unknown) => this.notice.set(`${message} No se pudo guardar la etapa del revisor: ${error instanceof Error ? error.message : 'error de SATT.API'}.`))
          .finally(() => {
            this.assigning.set(false);
            this.assignTarget.set(null);
          });
      },
      error: (error: unknown) => {
        this.assigning.set(false);
        this.assignError.set(error instanceof Error ? error.message : 'No se pudo asignar el revisor.');
      },
    });
  }

  // ── Revisar (evaluación del docente revisor) ───────────────────────────────────
  verdictOptions(request: ResearchRequest): string[] {
    const research = ['Tesis', 'Artículo científico', 'Trabajo académico', 'Trabajo de investigación', 'Proyecto de investigación'].includes(request.modality);
    return research ? ['Aprobado sin observaciones', 'Aprobado con observaciones', 'Rechazado'] : ['Aprobado', 'Observado', 'Rechazado'];
  }
  openReview(request: ResearchRequest): void {
    this.reviewTarget.set(request);
    this.verdictForm.set(request.reviewVerdict || '');
    this.observationForm.set(request.reviewObservation || '');
    this.reviewerName.set(this.session.activeSession()?.displayName ?? '');
    this.reviewError.set('');
  }
  closeReview(): void { this.reviewTarget.set(null); }
  setVerdict(event: Event): void { this.verdictForm.set((event.target as HTMLSelectElement).value); }
  setObservation(event: Event): void { this.observationForm.set((event.target as HTMLTextAreaElement).value); }
  setReviewerDegree(event: Event): void { this.reviewerDegree.set((event.target as HTMLInputElement).value); }
  setReviewerName(event: Event): void { this.reviewerName.set((event.target as HTMLInputElement).value); }
  /** Guarda el veredicto en SATT.API (`REVISION`) con la designación del docente que revisa. */
  async submitReview(): Promise<void> {
    const request = this.reviewTarget();
    if (!request || this.reviewing()) return;
    if (!this.verdictForm()) { this.reviewError.set('Selecciona un veredicto.'); return; }
    if (this.observationForm().trim().length > 500) { this.reviewError.set('Las observaciones admiten como máximo 500 caracteres.'); return; }
    const session = this.session.activeSession();
    const dni = session ? this.access.users().find((user) => user.active && user.email.toLocaleLowerCase() === session.email.toLocaleLowerCase())?.dni : undefined;
    this.reviewError.set('');
    this.reviewing.set(true);
    try {
      const result = await this.reviewService.submitReviewEvaluation({ ...request }, this.verdictForm(), this.observationForm(), this.reviewerDegree(), this.reviewerName(), dni);
      this.reviewTarget.set(null);
      this.notice.set(result.message);
    } catch (error) {
      this.reviewError.set(error instanceof Error ? error.message : 'No se pudo registrar la evaluación.');
    } finally {
      this.reviewing.set(false);
    }
  }
  dismissNotice(): void { this.notice.set(''); }
}
