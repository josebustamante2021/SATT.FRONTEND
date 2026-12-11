import {Component,inject,signal,computed,OnInit,} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { SessionService } from '../../auth/session.service';

type TesistaSection = 'Inicio' | 'Mi progreso' | 'Propuestas';

interface ProposalDocumentVersion {
  id: string;
  fileName: string;
  date: string;
  dataUrl?: string;
  status?: string;
  submittedAt?: string;
}

interface ProposalDocument {
  id: string;
  title: string;
  fileName: string;
  versions: ProposalDocumentVersion[];
  observation: string;
  reviewStatus:
    | 'Pendiente'
    | 'Observado'
    | 'Pendiente de envío'
    | 'Pendiente de revisión'
    | 'Aprobado'
    | 'Rechazado';
}

interface ProposalStage {
  id: string;
  title: string;
  documents: ProposalDocument[];
}

interface ReviewNotificacion {
  id: string;
  title: string;
  date: string;
  observation: string;
}

interface Proposal {
  id: string;
  title: string;
  modality: string;
  status: string;
  tone: 'success' | 'warning' | 'info' | 'danger' | 'neutral';

  registered: boolean;
  completed: boolean;
  currentStage: number;

  reviewVerdict: string;
  reviewObservation: string;
  reviewerAssigned: string;

  reviewNotificaciones: ReviewNotificacion[];

  researchCampus: string;
  researchArea: string;
  researchFaculty: string;
  researchLine: string;
  researchCategory: string;

  isGroup: boolean | null;
  coauthorDni: string;
  coauthorName: string;

  academicLevel: string;
  careerDurationYears: string;
  academicStatus: string;

  advisingType: string;

  updated: string;

  stages: ProposalStage[];
}

interface ResearchCampus {
  id: string;
  branch: string;
  name: string;
}

interface ResearchArea {
  id: string;
  name: string;
  campusId?: string;
}

interface ResearchFaculty {
  id: string;
  name: string;
  areaId: string;
}

interface ResearchLine {
  id: string;
  name: string;
  facultyId: string;
  categories: string[];
}

@Component({
  selector: 'app-tesista',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tesista.html',
  styleUrl: './tesista.scss',
})
export class TesistaPage implements OnInit {
  readonly sessionService = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  proposalPendingDeletion: Proposal | null = null;

  confirmDeleteProposal(proposal: Proposal): void {
    if (!this.canDeleteProposal(proposal)) {
      return;
    }

    this.proposalPendingDeletion = proposal;
  }

  cancelDeleteProposal(): void {
    this.proposalPendingDeletion = null;
  }

  confirmProposalDeletion(): void {
    const proposal = this.proposalPendingDeletion;

    if (!proposal || !this.canDeleteProposal(proposal)) {
      this.proposalPendingDeletion = null;
      return;
    }

    this.proposalPendingDeletion = null;
    this.deleteProposal(proposal);
  }

  /**
   * ============================================================
   * NAVEGACIÓN
   * ============================================================
   */

  readonly activeMenu = signal<TesistaSection>('Inicio');

  /**
   * ============================================================
   * PROPUESTAS
   * ============================================================
   */

  proposals: Proposal[] = [];
  selectedProposal: Proposal | null = null;
  historyDocument: ProposalDocument | null = null;
  observationSentMessage: string | null = null;
  // Mensajes de acciones sobre documentos
  documentActionMessage: string | null = null;

  // Documento y versión seleccionados para revisar
  selectedDocument: ProposalDocument | null = null;
  selectedVersion: ProposalDocumentVersion | null = null;

  // URL para la vista previa del documento
  previewUrl: string | null = null;

  // Respuesta del tesista ante una observación
  studentObservationResponse = '';
  /**
   * ============================================================
   * ETAPAS
   * ============================================================
   */

  readonly stages = [
    {
      id: 'inscripcion',
      name: 'Inscripción',
      note: 'Completa los datos y documentos iniciales.',
      status: 'complete',
    },
    {
      id: 'revision',
      name: 'Revisión',
      note: 'Validación académica de tu propuesta.',
      status: 'active',
    },
    {
      id: 'asesoria',
      name: 'Asesoría',
      note: 'Acompañamiento para desarrollar tu trabajo.',
      status: 'pending',
    },
    {
      id: 'sustentacion',
      name: 'Sustentación',
      note: 'Presentación y evaluación final.',
      status: 'pending',
    },
    {
      id: 'certificacion',
      name: 'Certificación',
      note: 'Cierre y certificación del proceso.',
      status: 'pending',
    },
  ];

  readonly titleModalities = [
    'Tesis',
    'Trabajo de investigación',
    'Trabajo de suficiencia profesional',
  ];

  /**
   * ============================================================
   * INVESTIGACIÓN
   * ============================================================
   */

  readonly activeResearchCampuses: ResearchCampus[] = [
    {
      id: 'lima',
      branch: 'Lima',
      name: 'Campus Lima',
    },
    {
      id: 'arequipa',
      branch: 'Arequipa',
      name: 'Campus Arequipa',
    },
  ];

  readonly researchAreas: ResearchArea[] = [
    {
      id: 'salud',
      name: 'Ciencias de la Salud',
    },
    {
      id: 'educacion',
      name: 'Educación',
    },
    {
      id: 'ingenieria',
      name: 'Ingeniería y Tecnología',
    },
    {
      id: 'gestion',
      name: 'Gestión y Negocios',
    },
  ];

  readonly researchFaculties: ResearchFaculty[] = [
    {
      id: 'medicina',
      name: 'Facultad de Medicina Humana',
      areaId: 'salud',
    },
    {
      id: 'enfermeria',
      name: 'Facultad de Enfermería',
      areaId: 'salud',
    },
    {
      id: 'educacion',
      name: 'Facultad de Educación',
      areaId: 'educacion',
    },
    {
      id: 'ingenieria',
      name: 'Facultad de Ingeniería',
      areaId: 'ingenieria',
    },
    {
      id: 'administracion',
      name: 'Facultad de Administración',
      areaId: 'gestion',
    },
  ];

  readonly researchLines: ResearchLine[] = [
    {
      id: 'salud-publica',
      name: 'Salud pública',
      facultyId: 'medicina',
      categories: [
        'Promoción de la salud',
        'Prevención de enfermedades',
        'Gestión sanitaria',
      ],
    },
    {
      id: 'investigacion-clinica',
      name: 'Investigación clínica',
      facultyId: 'medicina',
      categories: [
        'Enfermedades crónicas',
        'Salud materna',
        'Salud infantil',
      ],
    },
    {
      id: 'cuidado-enfermero',
      name: 'Cuidado y gestión de enfermería',
      facultyId: 'enfermeria',
      categories: [
        'Cuidado integral',
        'Gestión del cuidado',
        'Salud comunitaria',
      ],
    },
    {
      id: 'innovacion-educativa',
      name: 'Innovación educativa',
      facultyId: 'educacion',
      categories: [
        'Tecnología educativa',
        'Didáctica',
        'Evaluación educativa',
      ],
    },
    {
      id: 'tecnologia',
      name: 'Tecnología e innovación',
      facultyId: 'ingenieria',
      categories: [
        'Software',
        'Inteligencia artificial',
        'Transformación digital',
      ],
    },
    {
      id: 'gestion-organizacional',
      name: 'Gestión organizacional',
      facultyId: 'administracion',
      categories: [
        'Gestión empresarial',
        'Marketing',
        'Gestión estratégica',
      ],
    },
  ];

  /**
   * ============================================================
   * ASESORÍAS
   * ============================================================
   */

  readonly advisingTypes = [
    'Gratuita',
    'Regular',
    'Especializada',
  ];

  /**
   * ============================================================
   * CICLO DE VIDA
   * ============================================================
   */

  ngOnInit(): void {
    this.restoreProposals();
    this.readSectionFromUrl();

    this.route.queryParamMap.subscribe((params) => {
      const section = params.get('section');

      if (section === 'propuestas') {
        this.activeMenu.set('Propuestas');
      } else if (section === 'progreso') {
        this.activeMenu.set('Mi progreso');
      } else {
        this.activeMenu.set('Inicio');
        this.selectedProposal = null;
      }
    });
  }

  /**
   * ============================================================
   * NAVEGACIÓN
   * ============================================================
   */

  private readSectionFromUrl(): void {
    const section = this.route.snapshot.queryParamMap.get('section');

    if (section === 'propuestas') {
      this.activeMenu.set('Propuestas');
      return;
    }

    if (section === 'progreso') {
      this.activeMenu.set('Mi progreso');
      return;
    }

    this.activeMenu.set('Inicio');
  }

  goToHome(): void {
    this.selectedProposal = null;
    this.activeMenu.set('Inicio');

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        section: 'home',
      },
      queryParamsHandling: '',
    });
  }

  goToProgress(): void {
    this.selectedProposal = null;
    this.activeMenu.set('Mi progreso');

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        section: 'progreso',
      },
      queryParamsHandling: '',
    });
  }

  goToProposals(): void {
    this.selectedProposal = null;
    this.activeMenu.set('Propuestas');

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        section: 'propuestas',
      },
      queryParamsHandling: '',
    });
  }

  /**
   * ============================================================
   * INDICADORES
   * ============================================================
   */

  get advisingCount(): number {
    return this.proposals.filter(
      (proposal) =>
        proposal.currentStage >= 2 &&
        proposal.advisingType !== ''
    ).length;
  }

  get observationCount(): number {
    return this.proposals.filter((proposal) =>
      ['observado', 'aprobado con observaciones'].includes(
        proposal.reviewVerdict.toLowerCase()
      )
    ).length;
  }

  get documentCount(): number {
    return this.proposals.reduce(
      (total, proposal) =>
        total +
        proposal.stages.reduce(
          (stageTotal, stage) =>
            stageTotal +
            stage.documents.filter((document) => !!document.fileName)
              .length,
          0
        ),
      0
    );
  }

  
  get homeProposal(): Proposal | null {
    if (!this.proposals.length) {
      return null;
    }

    return [...this.proposals]
      .sort(
        (a, b) =>
          Number(b.updated || 0) - Number(a.updated || 0)
      )[0];
  }

  /**
   * ============================================================
   * PROCESO EN INICIO
   * ============================================================
   */

  homeProgress(proposal: Proposal): number {
    if (proposal.completed) {
      return 100;
    }

    const totalStages = proposal.stages.length || 5;

    if (!proposal.registered) {
      return 0;
    }

    return Math.min(
      100,
      Math.round(
        ((proposal.currentStage + 1) / totalStages) * 100
      )
    );
  }

  homeStageStatus(
    proposal: Proposal,
    index: number
  ): string {
    if (proposal.completed || index < proposal.currentStage) {
      return 'complete';
    }

    if (index === proposal.currentStage) {
      return 'active';
    }

    return 'pending';
  }

  homeStageLabel(
    proposal: Proposal,
    index: number
  ): string {
    const status = this.homeStageStatus(proposal, index);

    if (status === 'complete') {
      return 'Completado';
    }

    if (status === 'active') {
      return 'En curso';
    }

    return 'Pendiente';
  }

  homeStageNote(
    proposal: Proposal,
    index: number
  ): string {
    const status = this.homeStageStatus(proposal, index);

    if (status === 'complete') {
      return 'Etapa completada correctamente.';
    }

    if (status === 'active') {
      return proposal.stages[index]?.documents?.length
        ? 'Tienes acciones pendientes en esta etapa.'
        : 'Etapa actualmente en gestión.';
    }

    return 'Esta etapa se habilitará posteriormente.';
  }

  homeNoticeTitle(proposal: Proposal): string {
    if (proposal.reviewVerdict === 'Rechazado') {
      return 'Propuesta rechazada';
    }

    if (
      proposal.reviewVerdict === 'Observado' ||
      proposal.reviewVerdict === 'Aprobado con observaciones'
    ) {
      return 'Tienes observaciones pendientes';
    }

    if (proposal.completed) {
      return 'Proceso completado';
    }

    if (!proposal.registered) {
      return 'Completa tu inscripción';
    }

    return 'Continúa con tu proceso';
  }

  homeNoticeMessage(proposal: Proposal): string {
    if (proposal.reviewVerdict === 'Rechazado') {
      return 'Revisa el resultado y presenta una nueva propuesta.';
    }

    if (
      proposal.reviewVerdict === 'Observado' ||
      proposal.reviewVerdict === 'Aprobado con observaciones'
    ) {
      return 'Ingresa a Tus propuestas para revisar las observaciones.';
    }

    if (proposal.completed) {
      return 'Has completado todas las etapas de tu proceso.';
    }

    if (!proposal.registered) {
      return 'Completa los requisitos para registrar tu propuesta.';
    }

    return 'Ingresa a Tus propuestas para continuar con la siguiente etapa.';
  }

  /**
   * ============================================================
   * PROPUESTAS
   * ============================================================
   */

  createProposal(): void {
    const proposal = this.createEmptyProposal();

    this.proposals = [
      ...this.proposals,
      proposal,
    ];

    this.saveProposals();

    this.openProposal(proposal);
  }

  openProposal(proposal: Proposal): void {
    this.selectedProposal = proposal;
    this.activeMenu.set('Propuestas');

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        section: 'propuestas',
      },
      queryParamsHandling: '',
    });
  }

  closeProposal(): void {
    this.selectedProposal = null;
    this.observationSentMessage = null;

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        section: 'propuestas',
      },
      queryParamsHandling: '',
    });

    
  }


  
  /**
   * ============================================================
   * ELIMINAR PROPUESTAS EN BORRADOR
   * ============================================================
   */

  canDeleteProposal(proposal: Proposal): boolean {
    return (
      !proposal.registered &&
      !proposal.completed &&
      proposal.status.trim().toLowerCase() === 'borrador'
    );
  }

  deleteProposal(proposal: Proposal): void {
    // Solo se pueden eliminar propuestas en borrador.
    if (!this.canDeleteProposal(proposal)) {
      return;
    }

    const confirmed = window.confirm(
      `¿Estás seguro de eliminar la propuesta "${proposal.title || 'Propuesta en borrador'}"? Esta acción no se puede deshacer.`
    );

    if (!confirmed) {
      return;
    }

    this.proposals = this.proposals.filter(
      item => item.id !== proposal.id
    );

    // Limpiar la propuesta seleccionada si corresponde.
    if (this.selectedProposal?.id === proposal.id) {
      this.selectedProposal = null;
    }

    this.saveProposals();
  }


  /**
   * ============================================================
   * CREACIÓN DE PROPUESTA
   * ============================================================
   */

  
  private createEmptyProposal(): Proposal {
    const id = `proposal-${Date.now()}`;

    return {
      id,
      title: '',
      modality: '',
      status: 'Borrador',
      tone: 'info',

      registered: false,
      completed: false,
      currentStage: 0,

      reviewVerdict: '',
      reviewObservation: '',
      reviewerAssigned: '',

      reviewNotificaciones: [],

      researchCampus: '',
      researchArea: '',
      researchFaculty: '',
      researchLine: '',
      researchCategory: '',

      isGroup: null,
      coauthorDni: '',
      coauthorName: '',

      academicLevel: 'Pregrado',
      careerDurationYears: '2',
      academicStatus: 'Estudiante',

      advisingType: '',
      updated: this.currentDate(),

      stages: [
        {
          id: 'inscripcion',
          title: 'Inscripción',
          documents: [
            {
              id: 'documento-identidad',
              title: 'Documento de identidad',
              fileName: '',
              versions: [],
              observation: '',
              reviewStatus: 'Pendiente',
            },
            {
              id: 'propuesta',
              title: 'Documento de propuesta',
              fileName: '',
              versions: [],
              observation: '',
              reviewStatus: 'Pendiente',
            },
          ],
        },
        {
          id: 'revision',
          title: 'Revisión',
          documents: [
            {
              id: 'levantamiento-observaciones',
              title: 'Levantamiento de observaciones',
              fileName: '',
              versions: [],
              observation: '',
              reviewStatus: 'Pendiente',
            },
          ],
        },
        {
          id: 'asesoria',
          title: 'Asesoría',
          documents: [],
        },
        {
          id: 'sustentacion',
          title: 'Sustentación',
          documents: [],
        },
        {
          id: 'certificacion',
          title: 'Certificación',
          documents: [],
        },
      ],
    };
  }


  /**
   * ============================================================
   * MODALIDAD
   * ============================================================
   */

  updateModality(proposal: Proposal,event: Event): void {
    const value = this.getSelectValue(event);

    proposal.modality = value;
    proposal.researchCampus = '';
    proposal.researchArea = '';
    proposal.researchFaculty = '';
    proposal.researchLine = '';
    proposal.researchCategory = '';

    this.touchProposal(proposal);
  }

  isResearchModality(modality: string): boolean {
    return [
      'Tesis',
      'Trabajo de investigación',
    ].includes(modality);
  }

  isSufficiencyModality(proposal: Proposal): boolean {
    return proposal.modality ===
      'Trabajo de suficiencia profesional';
  }

  isGroupEligible(proposal: Proposal): boolean {
    return [
      'Tesis',
      'Trabajo de investigación',
    ].includes(proposal.modality);
  }

  /**
   * ============================================================
   * DATOS DE INVESTIGACIÓN
   * ============================================================
   */

  updateResearchCampus(proposal: Proposal,event: Event): void {
    proposal.researchCampus =
      this.getSelectValue(event);

    proposal.researchArea = '';
    proposal.researchFaculty = '';
    proposal.researchLine = '';
    proposal.researchCategory = '';

    this.touchProposal(proposal);
  }

  updateResearchArea(proposal: Proposal,event: Event): void {
    proposal.researchArea =
      this.getSelectValue(event);

    proposal.researchFaculty = '';
    proposal.researchLine = '';
    proposal.researchCategory = '';

    this.touchProposal(proposal);
  }

  updateResearchFaculty(proposal: Proposal,event: Event): void {
    proposal.researchFaculty =
      this.getSelectValue(event);

    proposal.researchLine = '';
    proposal.researchCategory = '';

    this.touchProposal(proposal);
  }

  updateResearchLine(proposal: Proposal,event: Event): void {
    proposal.researchLine =
      this.getSelectValue(event);

    proposal.researchCategory = '';

    this.touchProposal(proposal);
  }

  updateResearchCategory(proposal: Proposal,event: Event): void {
    proposal.researchCategory =
      this.getSelectValue(event);

    this.touchProposal(proposal);
  }

  researchAreasFor(proposal: Proposal): ResearchArea[] {
    if (!proposal.researchCampus) {
      return this.researchAreas;
    }

    return this.researchAreas;
  }

  researchFacultiesFor(proposal: Proposal): ResearchFaculty[] {
    if (!proposal.researchArea) {
      return [];
    }

    return this.researchFaculties.filter(
      (faculty) =>
        faculty.areaId === proposal.researchArea
    );
  }

  researchLinesFor(proposal: Proposal): ResearchLine[] {
    if (!proposal.researchFaculty) {
      return [];
    }

    return this.researchLines.filter(
      (line) =>
        line.facultyId === proposal.researchFaculty
    );
  }

  researchCategoriesFor(proposal: Proposal): string[] {
    if (!proposal.researchLine) {
      return [];
    }

    return (
      this.researchLines.find(
        (line) =>
          line.id === proposal.researchLine
      )?.categories ?? []
    );
  }

  researchAreaId(proposal: Proposal): string {
    return proposal.researchArea;
  }

  researchFacultyId(
    proposal: Proposal
  ): string {
    return proposal.researchFaculty;
  }

  researchLineId(
    proposal: Proposal
  ): string {
    return proposal.researchLine;
  }

  researchCampusName(
    id: string
  ): string {
    return (
      this.activeResearchCampuses.find(
        (campus) => campus.id === id
      )?.name ?? 'Pendiente'
    );
  }

  researchAreaName(
    id: string
  ): string {
    return (
      this.researchAreas.find(
        (area) => area.id === id
      )?.name ?? 'Pendiente'
    );
  }

  researchFacultyName(
    id: string
  ): string {
    return (
      this.researchFaculties.find(
        (faculty) => faculty.id === id
      )?.name ?? 'Pendiente'
    );
  }

  researchLineName(
    id: string
  ): string {
    return (
      this.researchLines.find(
        (line) => line.id === id
      )?.name ?? 'Pendiente'
    );
  }

  /**
   * ============================================================
   * GRUPO
   * ============================================================
   */

  setGroupProposal(proposal: Proposal,value: boolean): void {
    proposal.isGroup = value;

    if (!value) {
      proposal.coauthorDni = '';
      proposal.coauthorName = '';
    }

    this.touchProposal(proposal);
  }

  updateCoauthorDni(proposal: Proposal,event: Event): void {
    proposal.coauthorDni =
      this.getInputValue(event);

    this.touchProposal(proposal);
  }

  updateCoauthorName(proposal: Proposal,event: Event): void {
    proposal.coauthorName =
      this.getInputValue(event);

    this.touchProposal(proposal);
  }

  /**
   * ============================================================
   * REVISIÓN
   * ============================================================
   */

  reviewVerdictOptions(proposal: Proposal): string[] {
    if (this.isResearchModality(proposal.modality)) {
      return [
        'Aprobado',
        'Observado',
        'Rechazado',
      ];
    }

    return [
      'Aprobado',
      'Observado',
      'Rechazado',
    ];
  }

  reviewerFor(proposal: Proposal): string {
    if (this.isResearchModality(proposal.modality)) {
      return 'Comité / instancia académica de investigación';
    }

    return 'Unidad académica correspondiente';
  }

  updateReviewVerdict(proposal: Proposal,event: Event): void {
    proposal.reviewVerdict =
      this.getSelectValue(event);

    proposal.status =
      proposal.reviewVerdict || 'En revisión';

    proposal.tone =
      proposal.reviewVerdict === 'Aprobado'
        ? 'success'
        : proposal.reviewVerdict === 'Observado'
          ? 'warning'
          : proposal.reviewVerdict === 'Rechazado'
            ? 'danger'
            : 'info';

    this.touchProposal(proposal);
  }

  updateReviewObservation(proposal: Proposal, event: Event): void {
    proposal.reviewObservation =
      this.getInputValue(event);

    this.touchProposal(proposal);
  }

  submitObservationLift(proposal: Proposal): void {
    const document = proposal.stages
      .find(stage => stage.id === 'revision')
      ?.documents.find(
        item => item.id === 'levantamiento-observaciones'
      );

    if (!document || !document.fileName) {
      return;
    }

    document.reviewStatus = 'Pendiente de revisión';

    // Mantener el estado general de la propuesta.
    proposal.status = 'En revisión';
    proposal.tone = 'info';

    proposal.reviewNotificaciones.push({
      id: `notificacion-${Date.now()}`,
      title: 'Levantamiento de observaciones enviado',
      date: this.currentDate(),
      observation:
        'El documento corregido fue enviado para revisión.',
    });

    this.touchProposal(proposal);

    // Mostrar confirmación temporal.
    this.observationSentMessage =
      'Levantamiento enviado correctamente.';
  }

  /**
   * ============================================================
   * ASESORÍA
   * ============================================================
   */

  updateAcademicLevel(proposal: Proposal,event: Event): void {
    proposal.academicLevel =
      this.getSelectValue(event);

    this.touchProposal(proposal);
  }

  updateCareerDuration(proposal: Proposal, event: Event): void {
    proposal.careerDurationYears =
      this.getSelectValue(event);

    this.touchProposal(proposal);
  }

  updateAcademicStatus( proposal: Proposal,event: Event): void {
    proposal.academicStatus =
      this.getSelectValue(event);

    this.touchProposal(proposal);
  }

  canRequestAdvising(proposal: Proposal): boolean {
    return (
      proposal.reviewVerdict === 'Aprobado' &&
      !!proposal.academicLevel
    );
  }

  availableAdvisingTypes(proposal: Proposal): string[] {
    if (!this.canRequestAdvising(proposal)) {
      return [];
    }

    if (
      proposal.academicLevel === 'Pregrado' &&
      proposal.academicStatus === 'Bachiller'
    ) {
      return ['Gratuita', 'Regular'];
    }

    return ['Regular', 'Especializada'];
  }

  updateAdvisingType(proposal: Proposal, event: Event): void {
    proposal.advisingType =
      this.getSelectValue(event);

    this.touchProposal(proposal);
  }

  advisingRequirements(proposal: Proposal): string[] {
    switch (proposal.advisingType) {
      case 'Gratuita':
        return [
          'Condición académica habilitada.',
          'Propuesta aprobada.',
          'Solicitud de asesoría registrada.',
        ];

      case 'Especializada':
        return [
          'Propuesta aprobada.',
          'Solicitud académica.',
          'Disponibilidad de docente especializado.',
        ];

      case 'Regular':
        return [
          'Propuesta aprobada.',
          'Solicitud de asesoría.',
        ];

      default:
        return [];
    }
  }

  hasUsedFreeAdvising(
    proposal: Proposal
  ): boolean {
    return false;
  }

  /**
   * ============================================================
   * DOCUMENTOS
   * ============================================================
   */

  fileCount(proposal: Proposal): number {
    return proposal.stages.reduce(
      (total, stage) =>
        total +
        stage.documents.filter(
          (document) => !!document.fileName
        ).length,
      0
    );
  }

  stageDocumentCount(proposal: Proposal,stageIndex: number): number {
    return (
      proposal.stages[stageIndex]?.documents.filter(
        (document) => !!document.fileName
      ).length ?? 0
    );
  }

  latestVersion(document: ProposalDocument): ProposalDocumentVersion | null {
    if (!document.versions.length) {
      return null;
    }

    return document.versions[
      document.versions.length - 1
    ];
  }

  canUploadWorkflowDocument(documentId: string): boolean {
    return true;
  }

  uploadDocument(proposal: Proposal,document: ProposalDocument,event: Event): void {
    const input =
      event.target as HTMLInputElement;

    const file = input.files?.[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const version: ProposalDocumentVersion = {
        id: `version-${Date.now()}`,
        fileName: file.name,
        date: this.currentDate(),
        dataUrl:
          typeof reader.result === 'string'
            ? reader.result
            : undefined,
      };

      document.fileName = file.name;
      document.versions.push(version);

      this.touchProposal(proposal);
    };

    reader.readAsDataURL(file);
  }

  viewVersion(version: ProposalDocumentVersion): void {
    if (!version.dataUrl) {
      return;
    }

    window.open(
      version.dataUrl,
      '_blank',
      'noopener,noreferrer'
    );
  }

  downloadVersion( version: ProposalDocumentVersion): void {
    if (!version.dataUrl) {return;
        }

    const anchor =
      document.createElement('a');

    anchor.href = version.dataUrl;
    anchor.download = version.fileName;
    anchor.click();
  }
  openDocumentHistory(document: ProposalDocument): void {
    this.historyDocument = document;
  }

  closeDocumentHistory(): void {
    this.historyDocument = null;
  }

  
  versionStatusLabel(version: ProposalDocumentVersion): string {
    return version.status || 'Versión cargada';
  }

 

  /**
   * ============================================================
   * FLUJO
   * ============================================================
   */

  proposalProgress(proposal: Proposal): number {
    if (proposal.completed) {
      return 100;
    }

    if (!proposal.registered) {
      return 0;
    }

    const total =
      proposal.stages.length || 5;

    return Math.min(
      100,
      Math.round(
        ((proposal.currentStage + 1) / total) * 100
      )
    );
  }

  isStageComplete(
    proposal: Proposal,
    index: number
  ): boolean {
    return (
      proposal.completed ||
      index < proposal.currentStage
    );
  }

  isStageEnabled(
    proposal: Proposal,
    index: number
  ): boolean {
    return (
      index <= proposal.currentStage ||
      this.isStageComplete(proposal, index)
    );
  }

  stageState(proposal: Proposal,index: number): string {
    if (this.isStageComplete(proposal, index)) {
      return 'Completado';
    }

    if (index === proposal.currentStage) {
      return 'En curso';
    }

    return 'Pendiente';
  }

  goToStage(proposal: Proposal, index: number): void {
    if (!this.isStageEnabled(proposal, index)) {
      return;
    }

    this.observationSentMessage = null;
    proposal.currentStage = index;

    this.touchProposal(proposal);
  }

  prevStage(proposal: Proposal): void {
    if (proposal.currentStage <= 0) {
      return;
    }

    proposal.currentStage--;

    this.touchProposal(proposal);
  }

  nextStage(proposal: Proposal): void {
    if (
      proposal.currentStage >=
      proposal.stages.length - 1
    ) {
      return;
    }

    if (
      !this.canAdvanceStage(
        proposal,
        proposal.currentStage
      )
    ) {
      return;
    }

    proposal.currentStage++;

    this.touchProposal(proposal);
  }

  canAdvanceStage(
    proposal: Proposal,
    stageIndex: number
  ): boolean {
    if (
      stageIndex < 0 ||
      stageIndex >= proposal.stages.length
    ) {
      return false;
    }

    const stage =
      proposal.stages[stageIndex];

    if (
      stageIndex === 1 &&
      proposal.reviewVerdict !== 'Aprobado'
    ) {
      return false;
    }

    if (
      stage.documents.length === 0
    ) {
      return true;
    }

    return stage.documents.every(
      (document) => !!document.fileName
    );
  }

  /**
   * ============================================================
   * REGISTRO
   * ============================================================
   */

  canRegisterProposal(
    proposal: Proposal
  ): boolean {
    return (
      !!proposal.modality &&
      !!proposal.title.trim() &&
      proposal.stages[0].documents.some(
        (document) => !!document.fileName
      )
    );
  }

  registerProposal(
    proposal: Proposal
  ): void {
    if (!this.canRegisterProposal(proposal)) {
      return;
    }

    proposal.registered = true;
    proposal.status = 'Registrado';
    proposal.tone = 'info';
    proposal.currentStage = 1;

    this.touchProposal(proposal);
  }

  /**
   * ============================================================
   * ACTUALIZACIÓN DE CAMPOS
   * ============================================================
   */

  updateProjectTitle(
    proposal: Proposal,
    event: Event
  ): void {
    proposal.title =
      this.getInputValue(event);

    this.touchProposal(proposal);
  }

  /**
   * ============================================================
   * PERSISTENCIA
   * ============================================================
   */

  private restoreProposals(): void {
    try {
      const saved =
        sessionStorage.getItem(
          'satt-proposals'
        );

      if (!saved) {
        this.proposals = [];
        return;
      }

      const parsed =
        JSON.parse(saved);

      if (!Array.isArray(parsed)) {
        this.proposals = [];
        return;
      }

      this.proposals =
        parsed
          .filter(
            (proposal) =>
              proposal &&
              typeof proposal.id === 'string'
          )
          .map(
            (proposal) =>
              this.normalizeProposal(proposal)
          );
    } catch {
      this.proposals = [];
    }
  }

  private saveProposals(): void {
    try {
      sessionStorage.setItem(
        'satt-proposals',
        JSON.stringify(this.proposals)
      );
    } catch {
      // Evita romper la aplicación si sessionStorage no está disponible.
    }
  }

  private touchProposal( proposal: Proposal): void {
    proposal.updated =
      this.currentDate();

    this.proposals = [
      ...this.proposals,
    ];

    this.saveProposals();

    if (
      this.selectedProposal?.id ===
      proposal.id
    ) {
      this.selectedProposal = proposal;
    }
  }

  
  private normalizeProposal(proposal: Partial<Proposal>): Proposal {
    const base = this.createEmptyProposal();

    return {
      ...base,
      ...proposal,

      id: proposal.id || base.id,
      title: proposal.title || '',
      modality: proposal.modality || '',
      status: proposal.status || 'Borrador',
      tone: proposal.tone || 'info',

      registered: !!proposal.registered,
      completed: !!proposal.completed,

      currentStage:
        Number.isInteger(proposal.currentStage)
          ? proposal.currentStage!
          : 0,

      reviewVerdict: proposal.reviewVerdict || '',
      reviewObservation: proposal.reviewObservation || '',
      reviewerAssigned: proposal.reviewerAssigned || '',

      reviewNotificaciones:
        Array.isArray(proposal.reviewNotificaciones)
          ? proposal.reviewNotificaciones
          : [],

      researchCampus: proposal.researchCampus || '',
      researchArea: proposal.researchArea || '',
      researchFaculty: proposal.researchFaculty || '',
      researchLine: proposal.researchLine || '',
      researchCategory: proposal.researchCategory || '',

      isGroup: proposal.isGroup ?? null,
      coauthorDni: proposal.coauthorDni || '',
      coauthorName: proposal.coauthorName || '',

      academicLevel: proposal.academicLevel || 'Pregrado',
      careerDurationYears: proposal.careerDurationYears || '2',
      academicStatus: proposal.academicStatus || 'Estudiante',

      advisingType: proposal.advisingType || '',
      updated: proposal.updated || base.updated,

      stages: Array.isArray(proposal.stages)
        ? proposal.stages.map((stage, stageIndex) => ({
            ...base.stages[stageIndex],
            ...stage,

            documents: Array.isArray(stage.documents)
              ? stage.documents.map((item) => ({
                  id: item.id || '',
                  title: item.title || '',
                  fileName: item.fileName || '',

                  versions: Array.isArray(item.versions)
                    ? item.versions.map((version) => ({
                        ...version,
                        status: version.status || 'Versión cargada',
                        submittedAt:
                          version.submittedAt || version.date || '',
                      }))
                    : [],

                  observation: item.observation || '',
                  reviewStatus: item.reviewStatus || 'Pendiente',
                }))
              : [],
          }))
        : base.stages,
    };
  } 


  /**
 * ============================================================
 * GESTIÓN DE REQUISITOS Y DOCUMENTOS
 * ============================================================
 */

  selectRequirement(document: ProposalDocument): void {
    this.selectedDocument = document;
    this.selectedVersion = null;
    this.previewUrl = null;
    this.documentActionMessage = null;
    this.studentObservationResponse = '';
  }

  submitRequirement(
    proposal: Proposal,
    document: ProposalDocument
  ): void {
    if (!document.fileName) {
      this.documentActionMessage =
        'Primero debes cargar el documento requerido.';
      return;
    }

    document.reviewStatus = 'Pendiente de revisión';

    this.documentActionMessage =
      `El documento "${document.title}" fue enviado para revisión.`;

    this.touchProposal(proposal);
  }

  selectVersion(document: ProposalDocument,event: Event): void {
    const versionId = this.getSelectValue(event);

    this.selectedVersion =
      document.versions.find(
        version => version.id === versionId
      ) ?? null;

    this.previewUrl =
      this.selectedVersion?.dataUrl ?? null;
  }

  updateStudentResponse(event: Event): void {
    this.studentObservationResponse =
      this.getInputValue(event);
  }

  submitRequirementCorrection(proposal: Proposal,document: ProposalDocument): void {
    if (!document.fileName) {
      this.documentActionMessage =
        'Debes cargar la versión corregida antes de enviarla.';
      return;
    }

    if (!this.studentObservationResponse.trim()) {
      this.documentActionMessage =
        'Escribe una respuesta a la observación antes de enviar.';
      return;
    }

    document.reviewStatus = 'Pendiente de revisión';
    document.observation = this.studentObservationResponse.trim();

    proposal.reviewNotificaciones.push({
      id: `notificacion-${Date.now()}`,
      title: 'Corrección enviada',
      date: this.currentDate(),
      observation: this.studentObservationResponse.trim(),
    });

    proposal.status = 'En revisión';
    proposal.tone = 'info';

    this.documentActionMessage =
      'La corrección fue enviada correctamente para revisión.';

    this.studentObservationResponse = '';

    this.touchProposal(proposal);
  }
  
  /**
   * ============================================================
   * UTILIDADES
   * ============================================================
   */

  private getInputValue(event: Event): string {
    return (
      event.target as HTMLInputElement
    )?.value ?? '';
  }

  private getSelectValue(event: Event): string {
    return (
      event.target as HTMLSelectElement
    )?.value ?? '';
  }

  private currentDate(): string {
    return new Intl.DateTimeFormat(
      'es-PE',
      {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }
    ).format(new Date());
  }

  closeDocumentPreview(): void {
    this.selectedDocument = null;
    this.selectedVersion = null;
    this.previewUrl = null;
    this.documentActionMessage = null;
  }

  
}
