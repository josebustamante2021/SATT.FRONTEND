import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { SessionService } from '../auth/session.service';
import { AccessControlService } from './access-control.service';
import { DesignationDto, DesignationsService } from './designation.service';
import { ExpedienteApi, ExpedienteApiService, RevisionApi, TesistaApi } from './expediente-api.service';
import { ProposalWorkflowService, TitleModalityRecord } from './proposal-workflow.service';
import { ResearchLineService } from './research-line.service';

export interface DocumentVersion {
  id: string;
  fileName: string;
  date: string;
  observation: string;
  dataUrl: string;
  file?: File | null;
}

export interface ProposalDocument {
  id: string;
  title: string;
  fileName: string;
  versions: DocumentVersion[];
}

export interface ProposalWorkflowStage {
  id: string;
  title: string;
  documents: ProposalDocument[];
  approved: boolean;
}

export interface ReviewNotificacion {
  id: string;
  title: string;
  date: string;
  observation: string;
}

export interface Proposal {
  id: string;
  title: string;
  studentName?: string;
  modality: string;
  researchCampus: string;
  researchArea: string;
  researchFaculty: string;
  researchLine: string;
  researchCategory: string;
  status: string;
  updated: string;
  tone: 'success' | 'warning' | 'info' | 'danger';
  advisingType: string;
  academicLevel: string;
  academicStatus: string;
  careerDurationYears: number;
  currentStage: number;
  registered: boolean;
  completed: boolean;
  isGroup: boolean | null;
  coauthorDni: string;
  coauthorName: string;
  reviewerAssigned: string;
  reviewVerdict: string;
  reviewObservation: string;
  resolutionIssued: boolean;
  reviewNotificaciones: ReviewNotificacion[];
  stages: ProposalWorkflowStage[];
  /** Etapa vigente según `/configuracion/etapas` (ID_ETAPA del expediente, como texto). */
  workflowStageId?: string;
  /** Etapa (`workflowStageId`) en la que el coordinador asignó al revisor; el revisor solo la ve mientras siga en ella. */
  reviewerStageId?: string;
  /** ID_EXPEDIENTE de SATT.API; el `id` de una propuesta registrada es el CODIGO del expediente. */
  expedienteId?: number;
  /** Correo del usuario del tesista (alcance por expediente). */
  ownerEmail?: string;
  /** Carrera del tesista (`ID_PROGRAMA`) y local de la línea (`IDCAMPUS`), como texto, para el alcance por carrera y local. */
  programId?: string;
  campusId?: string;
}

/** Datos de inscripción que SATT.API exige al crear el expediente. */
export interface ProposalInscriptionData {
  odsId: string;
  fundingSourceId: string;
  /** Fechas `AAAA-MM-DD`. */
  executionStart: string;
  executionEnd: string;
  /** Presupuesto en soles. */
  budget: number;
}

/** Datos de la propuesta en borrador que se registran como expediente. */
export interface ProposalRegistrationDraft {
  title: string;
  modality: string;
  /** ID_LINEA de `/api/LineaInvestigacion`, como texto; vacío si la modalidad no la pide. */
  researchLine: string;
  isGroup: boolean | null;
  academicStatus: string;
  academicLevel: string;
}

export interface ReviewDocumentData {
  school: string;
  campus: string;
  city: string;
  dateText: string;
  directorDegree: string;
  directorName: string;
  proposalTitle: string;
  studentCondition: string;
  studentName: string;
  reviewerDegree: string;
  reviewerName: string;
}

/** Veredicto de REVISION ↔ texto que usan la bandeja y la pantalla del tesista. */
const VERDICT_LABELS: Record<string, string> = {
  APROBADO_SIN_OBS: 'Aprobado sin observaciones',
  APROBADO_CON_OBS: 'Aprobado con observaciones',
  RECHAZADO: 'Rechazado',
  APROBADO: 'Aprobado',
  OBSERVADO: 'Observado',
};
const VERDICT_CODES: Record<string, string> = Object.fromEntries(Object.entries(VERDICT_LABELS).map(([code, label]) => [label, code]));
const ACADEMIC_CONDITIONS = ['ESTUDIANTE', 'EGRESADO', 'BACHILLER', 'TITULADO', 'MAESTRO', 'DOCTOR'];
const STORAGE_KEY = 'satt-proposals';

/**
 * Fuente única de las propuestas.
 * - Registradas: expedientes de SATT.API (`/api/Expediente`), con su etapa vigente, etapa del revisor y fin del proceso;
 *   el veredicto sale de `/api/Revision` y el revisor de las designaciones (`DESIGNACION_ASIGNACION`).
 * - Copia local (`sessionStorage` `satt-proposals`): borradores del tesista y lo que la base aún no guarda
 *   (documentos cargados, avisos, categorización y coautor), enlazado por el CODIGO del expediente.
 */
@Injectable({ providedIn: 'root' })
export class ProposalReviewService {
  private readonly sessionService = inject(SessionService);
  private readonly api = inject(ExpedienteApiService);
  private readonly access = inject(AccessControlService);
  private readonly designations = inject(DesignationsService);
  private readonly workflow = inject(ProposalWorkflowService);
  private readonly researchLines = inject(ResearchLineService);

  private readonly local = signal<Proposal[]>(this.readStorage());
  private readonly expedientes = signal<ExpedienteApi[]>([]);
  private readonly revisiones = signal<RevisionApi[]>([]);
  private readonly tesistas = signal<TesistaApi[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');

  /** Propuestas registradas: expedientes activos de SATT.API completados con su copia local. */
  readonly proposals = computed<Proposal[]>(() => this.expedientes().filter((item) => item.activo).map((item) => this.merge(item)));

  /**
   * Determina si a la propuesta le corresponde la emisión del oficio/informe de revisión del docente revisor.
   * Regla de negocio: Aplica para todas las modalidades EXCEPTO 'Taller de trabajo de suficiencia profesional'.
   */
  isReviewerDocumentApplicable(modality: string): boolean {
    if (!modality) return false;
    const normalized = modality.trim().toLowerCase();
    return normalized !== 'taller de trabajo de suficiencia profesional';
  }

  getProposals(): Proposal[] {
    return this.proposals();
  }

  getProposalById(id: string): Proposal | undefined {
    return this.proposals().find((p) => p.id === id);
  }

  /** Carga expedientes, revisiones y tesistas de SATT.API y relee la copia local. */
  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    this.local.set(this.readStorage());
    try {
      const { expedientes, revisiones, tesistas } = await firstValueFrom(forkJoin({
        expedientes: this.api.listExpedientes(),
        revisiones: this.api.listRevisiones(),
        tesistas: this.api.listTesistas(),
      }));
      this.expedientes.set(expedientes);
      this.revisiones.set(revisiones);
      this.tesistas.set(tesistas);
    } catch (error) {
      this.loadError.set(error instanceof Error ? error.message : 'No se pudieron cargar los expedientes.');
    } finally {
      this.loading.set(false);
    }
  }

  /** Guarda en la copia local los datos que la base aún no guarda (documentos, avisos). */
  updateProposal(updated: Proposal): void {
    const list = this.readStorage();
    const index = list.findIndex((item) => item.id === updated.id);
    this.writeStorage(index >= 0 ? list.map((item, position) => position === index ? updated : item) : [...list, updated]);
  }

  /** Copia local completa (borradores y datos locales de las registradas), para la pantalla del tesista. */
  readStoredProposals(): unknown[] {
    try {
      const parsed: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveStoredProposals(items: object[]): void {
    this.writeStorage(items as Proposal[]);
  }

  /**
   * Cambia la etapa vigente, la etapa del revisor o el fin del proceso del expediente (`PUT /api/Expediente/{id}/etapa`).
   * Lo que no se indica se conserva.
   */
  async setStage(proposal: Proposal, change: { stageId?: string | null; reviewerStageId?: string | null; completed?: boolean }): Promise<void> {
    const expediente = this.expedienteOf(proposal);
    const toId = (value: string | null): number | null => (value ? Number(this.workflow.resolveStageId(value)) || null : null);
    const updated = await firstValueFrom(this.api.updateEtapa(expediente.idExpediente, {
      idEtapa: change.stageId !== undefined ? toId(change.stageId) : expediente.idEtapa,
      idEtapaRevisor: change.reviewerStageId !== undefined ? toId(change.reviewerStageId) : expediente.idEtapaRevisor,
      completado: change.completed ?? expediente.completado,
    }));
    this.replaceExpediente(updated);
  }

  /**
   * Designación activa de motivo Revisor que tiene asignado el expediente (por su CODIGO).
   * Con `dni` se prefiere la del docente con ese DNI.
   */
  reviewerDesignation(code: string, dni?: string): DesignationDto | undefined {
    const candidates = this.designations.activeDesignations().filter((item) =>
      item.active && this.normalize(item.roleName).includes('revisor') && item.assignments.some((assignment) => assignment.expedienteId === code));
    return (dni ? candidates.find((item) => item.dni === dni) : undefined) ?? candidates[0];
  }

  /**
   * Registra la propuesta en borrador como expediente de SATT.API. Identifica al tesista por el correo de la sesión
   * (USUARIO → TESISTA) y, si no tiene TESISTA, lo crea con el DNI y la primera carrera de su usuario. El expediente
   * nace en el estado REGISTRADO y en la segunda etapa de su modalidad (Revisión), como la pantalla del tesista.
   */
  async registerProposal(draft: ProposalRegistrationDraft, data: ProposalInscriptionData): Promise<Proposal> {
    const session = this.sessionService.activeSession();
    if (!session) throw new Error('Inicia sesión para registrar la propuesta.');
    const user = this.access.users().find((item) => item.active && item.email.toLocaleLowerCase() === session.email.toLocaleLowerCase());
    if (!user || !Number(user.id)) {
      throw new Error(`El correo ${session.email} no está registrado como usuario activo en Usuarios y perfiles. Pide al administrador que lo registre.`);
    }
    const modality = this.findModality(draft.modality);
    if (!modality) throw new Error(`La modalidad «${draft.modality}» no está activa en SATT.API.`);

    const { tesistas, estados, expedientes } = await firstValueFrom(forkJoin({
      tesistas: this.api.listTesistas(),
      estados: this.api.listEstados(),
      expedientes: this.api.listExpedientes(),
    }));
    const userId = Number(user.id);
    let tesista = tesistas.find((item) => item.idUsuario === userId && item.activo);
    if (!tesista) {
      if (tesistas.some((item) => item.idUsuario === userId)) throw new Error('Tu registro de tesista está inactivo. Comunícate con el administrador.');
      const programId = Number(user.programIds[0]);
      if (!user.dni || !programId) {
        throw new Error('Para registrar la propuesta, tu usuario debe tener DNI y al menos una carrera en Usuarios y perfiles. Pide al administrador que los complete.');
      }
      tesista = await firstValueFrom(this.api.createTesista({
        idUsuario: userId,
        idPrograma: programId,
        dni: user.dni,
        apellidosNombres: user.name,
        condicionAcademica: this.academicCondition(draft.academicStatus),
        nivelGradoAcademico: draft.academicLevel ? this.plain(draft.academicLevel).toUpperCase() : null,
        activo: true,
      }));
    }
    const activeStates = estados.filter((item) => item.activo);
    const initialState = activeStates.find((item) => item.codigo === 'REGISTRADO') ?? [...activeStates].sort((a, b) => a.orden - b.orden)[0];
    if (!initialState) throw new Error('No hay estados de expediente activos en SATT.API.');

    const created = await firstValueFrom(this.api.createExpediente({
      codigo: this.nextCode(expedientes),
      titulo: draft.title.trim(),
      idTesista: tesista.idTesista,
      idModalidad: Number(modality.id),
      idEstado: initialState.idEstado,
      esGrupal: draft.isGroup === true,
      idUsuario: userId,
      idLinea: Number(draft.researchLine) || null,
      idOds: Number(data.odsId),
      fechaInicioEjecucion: data.executionStart,
      fechaFinEjecucion: data.executionEnd,
      idFuenteFinanciamiento: Number(data.fundingSourceId),
      presupuesto: data.budget,
      activo: true,
    }));
    this.tesistas.update((list) => [tesista!, ...list.filter((item) => item.idTesista !== tesista!.idTesista)]);
    this.replaceExpediente(created);

    // Si fijar la etapa falla, el expediente ya existe: queda en la primera etapa de su modalidad.
    const stages = this.workflow.modalityStagesFor(modality.id).filter((stage) => stage.active);
    const target = stages[1] ?? stages[0];
    if (target) {
      try {
        this.replaceExpediente(await firstValueFrom(this.api.updateEtapa(created.idExpediente, { idEtapa: Number(target.id), idEtapaRevisor: null, completado: false })));
      } catch {
        // Se conserva el expediente sin etapa.
      }
    }
    return this.proposals().find((item) => item.id === created.codigo) ?? this.merge(created);
  }

  /**
   * Extrae los datos para completar la plantilla oficial del documento.
   */
  buildDocumentData(proposal: Proposal, reviewerNameOverride?: string, reviewerDegreeOverride?: string): ReviewDocumentData {
    const campusRaw = proposal.researchCampus || 'Sede Lima - Chorrillos';
    let city = 'Lima';
    if (campusRaw.toLowerCase().includes('ica')) {
      city = 'Ica';
    } else if (campusRaw.toLowerCase().includes('chincha')) {
      city = 'Chincha';
    }

    const today = new Date();
    const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const dateText = `${today.getDate()} de ${months[today.getMonth()]} de ${today.getFullYear()}`;

    const faculty = proposal.researchFaculty || 'Ingeniería de Computación y Sistemas';
    const school = faculty.replace(/^facultad[-\s]*/i, '').trim().toUpperCase();

    const studentFullName = proposal.studentName?.trim() || 'Ana Lucía Quispe Morales';
    const coauthor = proposal.coauthorName?.trim();
    const studentName = coauthor ? `${studentFullName} y ${coauthor}` : studentFullName;

    const session = this.sessionService.activeSession();
    const reviewerName = reviewerNameOverride || session?.displayName || proposal.reviewerAssigned || 'Carlos Alberto Mendoza';
    const reviewerDegree = reviewerDegreeOverride || 'Dr.';

    const conditionMap: Record<string, string> = {
      egresado: 'egresado',
      bachiller: 'Bachiller',
      estudiante: 'estudiante',
    };
    const studentCondition = conditionMap[proposal.academicStatus?.toLowerCase() || ''] || 'Bachiller';

    return {
      school: school || 'INGENIERÍA DE COMPUTACIÓN Y SISTEMAS',
      campus: campusRaw.toUpperCase(),
      city,
      dateText,
      directorDegree: 'Dr.',
      directorName: 'Carlos Enrique Alberto Ramos',
      proposalTitle: proposal.title || 'Propuesta de proyecto de investigación',
      studentCondition,
      studentName,
      reviewerDegree,
      reviewerName,
    };
  }

  /**
   * Genera el texto plano en base a la plantilla solicitada:
   */
  generateDocumentPlainText(data: ReviewDocumentData): string {
    return `ESCUELA PROFESIONAL DE ${data.school}
SEDE / FILIAL ${data.campus}



${data.city}, ${data.dateText}




${data.directorDegree} (grado académico alcanzado)
${data.directorName}
Director(a) 
Universidad Privada San Juan Bautista

Presente.- 


De mi especial consideración:

Tengo a bien dirigirme a usted con la finalidad de saludarlo cordialmente y manifestarle que se revisó y evaluó los criterios metodológicos de la propuesta de proyecto de tesis titulada “${data.proposalTitle}”, del (la) ${data.studentCondition} de la escuela profesional de ${data.school}, don(ña) ${data.studentName}, por lo cual se informa que es procedente para continuar la investigación.


Sin otro particular, quedo de Usted.
	   


Cordialmente,





_____________________

${data.reviewerDegree} ${data.reviewerName}
Docente Revisor`;
  }

  /**
   * Genera la representación HTML para previsualización e impresión formal con membrete institucional.
   */
  generateDocumentHtml(data: ReviewDocumentData): string {
    return `
      <div class="official-letter">
        <header class="letter-header">
          <div class="letter-brand">UNIVERSIDAD PRIVADA SAN JUAN BAUTISTA</div>
          <div class="letter-unit">ESCUELA PROFESIONAL DE ${data.school}</div>
          <div class="letter-subunit">SEDE / FILIAL ${data.campus}</div>
        </header>

        <div class="letter-date">
          ${data.city}, ${data.dateText}
        </div>

        <div class="letter-addressee">
          <p><strong>${data.directorDegree} ${data.directorName}</strong></p>
          <p>Director(a) de Escuela Profesional</p>
          <p>Universidad Privada San Juan Bautista</p>
          <p><em>Presente.-</em></p>
        </div>

        <div class="letter-salutation">
          De mi especial consideración:
        </div>

        <div class="letter-body">
          <p>
            Tengo a bien dirigirme a usted con la finalidad de saludarlo cordialmente y manifestarle
            que se revisó y evaluó los criterios metodológicos de la propuesta de proyecto de tesis titulada
            <strong>“${data.proposalTitle}”</strong>, del (la) <strong>${data.studentCondition}</strong>
            de la escuela profesional de <strong>${data.school}</strong>,
            don(ña) <strong>${data.studentName}</strong>, por lo cual se informa que es
            <span class="verdict-highlight">procedente para continuar la investigación</span>.
          </p>
          <p>
            Sin otro particular, quedo de Usted.
          </p>
        </div>

        <div class="letter-farewell">
          Cordialmente,
        </div>

        <div class="letter-signature">
          <div class="signature-line">__________________________________________</div>
          <div class="signature-name">${data.reviewerDegree} ${data.reviewerName}</div>
          <div class="signature-role">Docente Revisor</div>
          <div class="signature-institution">Universidad Privada San Juan Bautista</div>
        </div>
      </div>
    `;
  }


  /**
   * Registra el veredicto del revisor en SATT.API (`REVISION` de su designación y del expediente: la crea si no existe)
   * y, si aplica, adjunta en la copia local el documento oficial de la etapa de Revisión.
   * `reviewerDni` elige la designación del docente que revisa; el perfil maestro usa la del revisor asignado.
   */
  async submitReviewEvaluation(
    proposal: Proposal,
    verdict: string,
    observation: string,
    reviewerDegree = 'Dr.',
    reviewerName?: string,
    reviewerDni?: string
  ): Promise<{ success: boolean; documentEmitted: boolean; message: string }> {
    const expediente = this.expedienteOf(proposal);
    const designation = this.reviewerDesignation(proposal.id, reviewerDni);
    if (!designation) throw new Error('El expediente no tiene un docente revisor designado; asígnalo antes de registrar la evaluación.');
    const code = VERDICT_CODES[verdict];
    if (!code) throw new Error(`El veredicto «${verdict}» no es válido.`);
    const note = observation.trim() || null;
    if (note && note.length > 500) throw new Error('La observación admite como máximo 500 caracteres.');

    const today = new Date().toISOString().slice(0, 10);
    let revision = this.revisiones().find((item) =>
      item.activo && item.idDesignacion === Number(designation.id) && item.idExpediente === expediente.idExpediente);
    if (!revision) {
      const deadline = expediente.fechaLimiteRevision?.slice(0, 10);
      revision = await firstValueFrom(this.api.createRevision({
        idDesignacion: Number(designation.id),
        idExpediente: expediente.idExpediente,
        fechaLimite: deadline && deadline >= today ? deadline : today,
        observacion: null,
      }));
    }
    const saved = await firstValueFrom(this.api.updateRevision(revision.idRevision, {
      fechaLimite: revision.fechaLimite.slice(0, 10),
      veredicto: code,
      idInformeDoc: revision.idInformeDoc,
      observacion: note,
      activo: true,
    }));
    this.revisiones.update((list) => [saved, ...list.filter((item) => item.idRevision !== saved.idRevision)]);

    const local: Proposal = structuredClone({ ...proposal, reviewVerdict: verdict, reviewObservation: observation });
    let documentEmitted = false;
    const isApplicable = this.isReviewerDocumentApplicable(proposal.modality);
    const isFavorable = verdict === 'Aprobado' || verdict.startsWith('Aprobado');

    if (isApplicable && isFavorable) {
      const docData = this.buildDocumentData(local, reviewerName, reviewerDegree);
      const plainText = this.generateDocumentPlainText(docData);
      const dataUrl = 'data:text/plain;charset=utf-8;base64,' + btoa(unescape(encodeURIComponent(plainText)));

      let reviewStage = local.stages.find((s) => s.id === 'revision') ?? local.stages[1];
      if (!reviewStage) {
        reviewStage = { id: 'revision', title: 'Revisión', approved: false, documents: [] };
        local.stages.push(reviewStage);
      }
      let doc = reviewStage.documents.find((d) => d.id === 'informe-revision');
      if (!doc) {
        doc = { id: 'informe-revision', title: 'Informe de revisión', fileName: '', versions: [] };
        reviewStage.documents.unshift(doc);
      }
      const fileName = `Informe_Revision_${proposal.id.slice(0, 15)}.pdf`;
      doc.fileName = fileName;
      doc.versions.unshift({
        id: `rev-doc-${Date.now()}`,
        fileName,
        date: new Date().toLocaleDateString('es-PE'),
        observation: observation || 'Carta de Procedencia emitida por Docente Revisor.',
        dataUrl,
      });
      documentEmitted = true;
    }

    local.reviewNotificaciones = [{
      id: `rev-notif-${Date.now()}`,
      title: `Veredicto de revisión: ${verdict}`,
      date: new Date().toLocaleString('es-PE'),
      observation: observation || (documentEmitted ? 'Carta de Procedencia del Revisor emitida y registrada.' : 'Evaluación registrada.'),
    }, ...local.reviewNotificaciones];
    this.updateProposal(local);

    return {
      success: true,
      documentEmitted,
      message: documentEmitted
        ? 'Evaluación registrada y Carta de Procedencia / Informe de Revisión emitido con éxito.'
        : isApplicable
          ? 'Evaluación registrada correctamente.'
          : 'Evaluación registrada. Para Taller de Suficiencia Profesional no corresponde carta de procedencia.',
    };
  }

  /** Une el expediente de SATT.API con su copia local; los datos de la base prevalecen. */
  private merge(expediente: ExpedienteApi): Proposal {
    const overlay = this.local().find((item) => item.id === expediente.codigo);
    const line = expediente.idLinea ? this.researchLines.lines().find((item) => item.id === String(expediente.idLinea)) : undefined;
    const tesista = this.tesistas().find((item) => item.idTesista === expediente.idTesista);
    const owner = tesista ? this.access.users().find((user) => user.id === String(tesista.idUsuario)) : undefined;
    const revision = this.revisiones().find((item) => item.activo && item.idExpediente === expediente.idExpediente);
    const verdict = revision?.veredicto ? VERDICT_LABELS[revision.veredicto] ?? revision.veredicto : '';
    const stages = this.workflow.modalityStagesFor(String(expediente.idModalidad)).filter((stage) => stage.active);
    const stageIndex = expediente.idEtapa ? stages.findIndex((stage) => stage.id === String(expediente.idEtapa)) : -1;
    const condition = tesista?.condicionAcademica ? this.capitalize(tesista.condicionAcademica) : '';
    return {
      ...this.emptyProposal(),
      ...overlay,
      id: expediente.codigo,
      expedienteId: expediente.idExpediente,
      title: expediente.titulo,
      studentName: expediente.nombreTesista ?? overlay?.studentName,
      ownerEmail: owner?.email ?? overlay?.ownerEmail,
      modality: expediente.nombreModalidad ?? overlay?.modality ?? '',
      researchCampus: line?.campusName ?? '',
      researchArea: line?.areaName ?? '',
      researchFaculty: line?.facultyName ?? '',
      researchLine: line?.name ?? expediente.nombreLinea ?? '',
      researchCategory: overlay?.researchCategory ?? '',
      programId: tesista ? String(tesista.idPrograma) : undefined,
      campusId: line?.campusId,
      academicStatus: condition || overlay?.academicStatus || '',
      status: expediente.completado ? 'Proceso completado' : verdict || expediente.nombreEstado || 'Registrado',
      tone: expediente.completado ? 'success' : verdict === 'Rechazado' ? 'danger' : verdict === 'Observado' || verdict === 'Aprobado con observaciones' ? 'warning' : verdict ? 'success' : 'info',
      updated: new Date(expediente.fechaModificacion ?? expediente.fechaRegistro).toLocaleString('es-PE'),
      registered: true,
      completed: expediente.completado,
      isGroup: expediente.esGrupal,
      reviewerAssigned: this.reviewerDesignation(expediente.codigo)?.fullName ?? revision?.nombreDocente ?? '',
      reviewVerdict: verdict,
      reviewObservation: revision?.observacion ?? '',
      workflowStageId: expediente.idEtapa ? String(expediente.idEtapa) : undefined,
      reviewerStageId: expediente.idEtapaRevisor ? String(expediente.idEtapaRevisor) : undefined,
      currentStage: stageIndex >= 0 ? stageIndex : overlay?.currentStage ?? 0,
      stages: overlay?.stages ?? [],
      reviewNotificaciones: overlay?.reviewNotificaciones ?? [],
    };
  }

  private expedienteOf(proposal: Proposal): ExpedienteApi {
    const expediente = this.expedientes().find((item) => item.codigo === proposal.id);
    if (!expediente) throw new Error(`El expediente ${proposal.id} no existe en SATT.API.`);
    return expediente;
  }

  private replaceExpediente(updated: ExpedienteApi): void {
    this.expedientes.update((list) => [updated, ...list.filter((item) => item.idExpediente !== updated.idExpediente)]
      .sort((a, b) => b.fechaRegistro.localeCompare(a.fechaRegistro) || b.idExpediente - a.idExpediente));
  }

  /** Modalidad activa por nombre; ignora el detalle entre paréntesis del nombre de la base. */
  private findModality(name: string): TitleModalityRecord | undefined {
    const wanted = this.normalize(name);
    const active = this.workflow.modalities().filter((item) => item.active);
    return active.find((item) => this.normalize(item.name) === wanted)
      ?? active.find((item) => this.normalize(item.name.replace(/\s*\(.*\)\s*$/, '')) === wanted);
  }

  /** Siguiente CODIGO `EXP-AAAA-NNN` del año en curso. */
  private nextCode(expedientes: ExpedienteApi[]): string {
    const prefix = `EXP-${new Date().getFullYear()}-`;
    const last = expedientes
      .map((item) => item.codigo.toUpperCase())
      .filter((code) => code.startsWith(prefix))
      .map((code) => Number(code.slice(prefix.length)) || 0)
      .reduce((max, value) => Math.max(max, value), 0);
    return `${prefix}${String(last + 1).padStart(3, '0')}`;
  }

  private academicCondition(value: string): string {
    const code = this.plain(value).toUpperCase();
    return ACADEMIC_CONDITIONS.includes(code) ? code : 'ESTUDIANTE';
  }

  private emptyProposal(): Proposal {
    return {
      id: '', title: '', modality: '', researchCampus: '', researchArea: '', researchFaculty: '', researchLine: '', researchCategory: '',
      status: '', updated: '', tone: 'info', advisingType: '', academicLevel: '', academicStatus: '', careerDurationYears: 0,
      currentStage: 0, registered: false, completed: false, isGroup: null, coauthorDni: '', coauthorName: '',
      reviewerAssigned: '', reviewVerdict: '', reviewObservation: '', resolutionIssued: false, reviewNotificaciones: [], stages: [],
    };
  }

  private capitalize(value: string): string {
    const lower = value.toLocaleLowerCase();
    return lower.charAt(0).toLocaleUpperCase() + lower.slice(1);
  }

  private plain(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  private normalize(value: string): string {
    return this.plain(value ?? '').toLocaleLowerCase();
  }

  private readStorage(): Proposal[] {
    return this.readStoredProposals().filter((item): item is Proposal =>
      !!item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string');
  }

  private writeStorage(items: Proposal[]): void {
    this.local.set(items);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items, (key, value) => key === 'file' ? undefined : value));
    } catch {
      // Sin sessionStorage la copia queda solo en memoria.
    }
  }
}
