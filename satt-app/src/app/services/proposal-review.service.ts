import { Injectable, inject, signal } from '@angular/core';
import { SessionService } from '../auth/session.service';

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
  /** Etapa vigente según `/configuracion/etapas` (id de `ModalityStageRecord`); la fija la bandeja y es opcional en datos previos. */
  workflowStageId?: string;
  /** Etapa (`workflowStageId`) en la que el coordinador asignó al revisor; el revisor solo la ve mientras siga en ella. */
  reviewerStageId?: string;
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

@Injectable({ providedIn: 'root' })
export class ProposalReviewService {
  private readonly sessionService = inject(SessionService);
  readonly proposals = signal<Proposal[]>(this.loadProposals());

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

  saveProposals(items: Proposal[]): void {
    this.proposals.set(items);
    try {
      sessionStorage.setItem('satt-proposals', JSON.stringify(items, (key, value) => key === 'file' ? undefined : value));
    } catch {
      // In-memory fallback
    }
  }

  updateProposal(updated: Proposal): void {
    const list = this.proposals().map((p) => p.id === updated.id ? updated : p);
    this.saveProposals(list);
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
   * Emite el veredicto del revisor y, si aplica, adjunta el documento oficial en la etapa de Revisión.
   */
  submitReviewEvaluation(
    proposal: Proposal,
    verdict: string,
    observation: string,
    reviewerDegree = 'Dr.',
    reviewerName?: string
  ): { success: boolean; documentEmitted: boolean; message: string } {
    proposal.reviewVerdict = verdict;
    proposal.reviewObservation = observation;
    proposal.status = verdict;
    proposal.tone = verdict === 'Rechazado'
      ? 'danger'
      : verdict === 'Observado'
        ? 'warning'
        : 'success';

    let documentEmitted = false;
    const isApplicable = this.isReviewerDocumentApplicable(proposal.modality);
    const isFavorable = verdict === 'Aprobado' || verdict.startsWith('Aprobado');

    if (isApplicable && isFavorable) {
      const docData = this.buildDocumentData(proposal, reviewerName, reviewerDegree);
      const plainText = this.generateDocumentPlainText(docData);
      const dataUrl = 'data:text/plain;charset=utf-8;base64,' + btoa(unescape(encodeURIComponent(plainText)));

      const reviewStage = proposal.stages[1] || proposal.stages.find((s) => s.id === 'revision');
      if (reviewStage) {
        let doc = reviewStage.documents.find((d) => d.id === 'informe-revision');
        if (!doc) {
          doc = { id: 'informe-revision', title: 'Informe de revisión', fileName: '', versions: [] };
          reviewStage.documents.unshift(doc);
        }

        const fileName = `Informe_Revision_${proposal.id.slice(0, 10)}.pdf`;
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
    }

    proposal.reviewNotificaciones.unshift({
      id: `rev-notif-${Date.now()}`,
      title: `Veredicto de revisión: ${verdict}`,
      date: new Date().toLocaleString('es-PE'),
      observation: observation || (documentEmitted ? 'Carta de Procedencia del Revisor emitida y registrada.' : 'Evaluación registrada.'),
    });

    this.updateProposal(proposal);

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

  private loadProposals(): Proposal[] {
    try {
      const stored = sessionStorage.getItem('satt-proposals');
      if (stored) {
        const parsed = JSON.parse(stored) as Proposal[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // In-memory fallback
    }

    const defaultProposals = this.createDefaultSeedProposals();
    try {
      sessionStorage.setItem('satt-proposals', JSON.stringify(defaultProposals));
    } catch {
      // Ignore
    }
    return defaultProposals;
  }

  private createDefaultSeedProposals(): Proposal[] {
    const today = new Date().toLocaleDateString('es-PE');
    return [
      {
        id: 'prop-tesis-01',
        title: 'Implementación de arquitectura basada en microservicios para optimizar la trazabilidad hospitalaria',
        studentName: 'Ana Lucía Quispe Morales',
        modality: 'Tesis',
        researchCampus: 'Sede Lima - Chorrillos',
        researchArea: 'Ingeniería, Tecnología y Ciencias Agrícolas',
        researchFaculty: 'Ingeniería de Computación y Sistemas',
        researchLine: 'Tecnologías de la Información y la comunicación',
        researchCategory: 'Desarrollo de Software',
        status: 'En revisión',
        updated: today,
        tone: 'warning',
        advisingType: 'Individual',
        academicLevel: 'Pregrado',
        academicStatus: 'Bachiller',
        careerDurationYears: 5,
        currentStage: 1,
        registered: true,
        completed: false,
        isGroup: false,
        coauthorDni: '',
        coauthorName: '',
        reviewerAssigned: 'Dr. Carlos Mendoza Prado',
        reviewVerdict: '',
        reviewObservation: '',
        resolutionIssued: false,
        reviewNotificaciones: [
          {
            id: 'notificacion-1',
            title: 'Propuesta asignada al docente revisor',
            date: today,
            observation: 'Expediente apto para evaluación metodológica y temática.',
          },
        ],
        stages: [
          {
            id: 'inscripcion',
            title: 'Inscripción',
            approved: true,
            documents: [
              { id: 'thesis-project', title: 'Propuesta de proyecto de tesis', fileName: 'Plan_Tesis_Quispe.pdf', versions: [{ id: 'v1', fileName: 'Plan_Tesis_Quispe.pdf', date: today, observation: 'Versión inicial', dataUrl: '' }] },
              { id: 'enrollment-payment', title: 'Validación de pago por derecho de inscripción', fileName: 'Recibo_Inscripcion.pdf', versions: [{ id: 'v1', fileName: 'Recibo_Inscripcion.pdf', date: today, observation: '', dataUrl: '' }] },
              { id: 'plagiarism-payment', title: 'Validación de pago por software antiplagio', fileName: 'Reporte_Turnitin_14pct.pdf', versions: [{ id: 'v1', fileName: 'Reporte_Turnitin_14pct.pdf', date: today, observation: 'Similitud 14%', dataUrl: '' }] },
              { id: 'authorship-declaration', title: 'Declaración de autoría', fileName: 'Declaracion_Autoria.pdf', versions: [{ id: 'v1', fileName: 'Declaracion_Autoria.pdf', date: today, observation: '', dataUrl: '' }] },
            ],
          },
          {
            id: 'revision',
            title: 'Revisión',
            approved: false,
            documents: [
              { id: 'informe-revision', title: 'Informe de revisión', fileName: '', versions: [] },
              { id: 'resolucion-directoral', title: 'Resolución directoral', fileName: '', versions: [] },
            ],
          },
          { id: 'asesoria', title: 'Asesoría', approved: false, documents: [{ id: 'plan-asesoria', title: 'Plan de asesoría', fileName: '', versions: [] }, { id: 'informe-avance', title: 'Informe de avance', fileName: '', versions: [] }] },
          { id: 'sustentacion', title: 'Sustentación', approved: false, documents: [{ id: 'trabajo-final', title: 'Trabajo final aprobado', fileName: '', versions: [] }] },
          { id: 'certificacion', title: 'Certificación', approved: false, documents: [{ id: 'solicitud-diploma', title: 'Solicitud de diploma', fileName: '', versions: [] }] },
        ],
      },
      {
        id: 'prop-art-02',
        title: 'Eficacia de marcadores biomoleculares en diagnóstico temprano de síndrome metabólico',
        studentName: 'Luis Fernando Peña Paredes',
        modality: 'Artículo científico',
        researchCampus: 'Filial Ica',
        researchArea: 'Ciencias Biológicas y Médicas',
        researchFaculty: 'Medicina Humana',
        researchLine: 'Salud global',
        researchCategory: 'Epidemiología',
        status: 'En revisión',
        updated: today,
        tone: 'warning',
        advisingType: 'Temprana',
        academicLevel: 'Pregrado',
        academicStatus: 'Egresado',
        careerDurationYears: 7,
        currentStage: 1,
        registered: true,
        completed: false,
        isGroup: false,
        coauthorDni: '',
        coauthorName: '',
        reviewerAssigned: 'Dr. Carlos Mendoza Prado',
        reviewVerdict: '',
        reviewObservation: '',
        resolutionIssued: false,
        reviewNotificaciones: [
          {
            id: 'notificacion-2',
            title: 'Asignación de revisión',
            date: today,
            observation: 'Revisión de rigor metodológico y comité ético.',
          },
        ],
        stages: [
          {
            id: 'inscripcion',
            title: 'Inscripción',
            approved: true,
            documents: [
              { id: 'thesis-project', title: 'Artículo de investigación', fileName: 'Articulo_Pena.pdf', versions: [{ id: 'v1', fileName: 'Articulo_Pena.pdf', date: today, observation: '', dataUrl: '' }] },
              { id: 'plagiarism-payment', title: 'Validación de pago antiplagio', fileName: 'Turnitin_Pena_11pct.pdf', versions: [{ id: 'v1', fileName: 'Turnitin_Pena_11pct.pdf', date: today, observation: 'Similitud 11%', dataUrl: '' }] },
            ],
          },
          {
            id: 'revision',
            title: 'Revisión',
            approved: false,
            documents: [
              { id: 'informe-revision', title: 'Informe de revisión', fileName: '', versions: [] },
              { id: 'resolucion-directoral', title: 'Resolución directoral', fileName: '', versions: [] },
            ],
          },
          { id: 'asesoria', title: 'Asesoría', approved: false, documents: [] },
          { id: 'sustentacion', title: 'Sustentación', approved: false, documents: [] },
          { id: 'certificacion', title: 'Certificación', approved: false, documents: [] },
        ],
      },
      {
        id: 'prop-taller-03',
        title: 'Propuesta de optimización logística para distribuidoras regionales',
        studentName: 'Carla Sofía Soto Rojas',
        modality: 'Taller de trabajo de suficiencia profesional',
        researchCampus: 'Filial Chincha',
        researchArea: 'Ciencias Sociales',
        researchFaculty: 'Administración de Negocios',
        researchLine: 'Gestión empresarial y emprendedurismo',
        researchCategory: 'Logística',
        status: 'En revisión',
        updated: today,
        tone: 'info',
        advisingType: 'Taller de tesis',
        academicLevel: 'Pregrado',
        academicStatus: 'Bachiller',
        careerDurationYears: 5,
        currentStage: 1,
        registered: true,
        completed: false,
        isGroup: false,
        coauthorDni: '',
        coauthorName: '',
        reviewerAssigned: 'Dirección de Educación Continua',
        reviewVerdict: '',
        reviewObservation: '',
        resolutionIssued: false,
        reviewNotificaciones: [
          {
            id: 'notif-3',
            title: 'Inscrito en Taller de Suficiencia Profesional',
            date: today,
            observation: 'Gestión académica por Educación Continua.',
          },
        ],
        stages: [
          {
            id: 'inscripcion',
            title: 'Inscripción',
            approved: true,
            documents: [
              { id: 'bachelor-diploma', title: 'Diploma de bachiller', fileName: 'Bachiller_Soto.pdf', versions: [{ id: 'v1', fileName: 'Bachiller_Soto.pdf', date: today, observation: '', dataUrl: '' }] },
              { id: 'work-practice-proof', title: 'Constancia de trabajo', fileName: 'Constancia_Laboral.pdf', versions: [{ id: 'v1', fileName: 'Constancia_Laboral.pdf', date: today, observation: '', dataUrl: '' }] },
            ],
          },
          {
            id: 'revision',
            title: 'Revisión',
            approved: false,
            documents: [
              { id: 'informe-revision', title: 'Informe de revisión', fileName: '', versions: [] },
            ],
          },
          { id: 'asesoria', title: 'Asesoría', approved: false, documents: [] },
          { id: 'sustentacion', title: 'Sustentación', approved: false, documents: [] },
          { id: 'certificacion', title: 'Certificación', approved: false, documents: [] },
        ],
      },
    ];
  }
}
