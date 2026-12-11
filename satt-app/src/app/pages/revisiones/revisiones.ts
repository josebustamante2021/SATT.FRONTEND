import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../auth/session.service';
import { Proposal, ProposalReviewService, ReviewDocumentData } from '../../services/proposal-review.service';
import { AccessControlService } from '../../services/access-control.service';

@Component({
  selector: 'app-revisiones-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './revisiones.html',
  styleUrl: './revisiones.scss',
})
export class RevisionesPage {
  private readonly access = inject(AccessControlService);
  private readonly reviewService = inject(ProposalReviewService);
  private readonly sessionService = inject(SessionService);

  readonly searchTerm = signal('');
  readonly statusFilter = signal('todos');
  readonly modalityFilter = signal('todas');

  readonly selectedProposal = signal<Proposal | null>(null);
  readonly evaluationModalOpen = signal(false);
  readonly previewModalOpen = signal(false);

  readonly verdictForm = signal('');
  readonly observationForm = signal('');
  readonly reviewerDegree = signal('Dr.');
  readonly reviewerName = signal('');

  readonly previewData = signal<ReviewDocumentData | null>(null);

  readonly sessionUser = computed(() => this.sessionService.activeSession()?.displayName || 'Dr. Carlos Mendoza Prado');

  readonly proposals = this.reviewService.proposals;

  readonly scopedProposals = computed(() => {
    const session = this.sessionService.activeSession();
    if (!session) return [];
    return this.proposals().filter((proposal) => this.access.canAccessExpediente(session.profile, session.email, proposal, session.displayName));
  });
  readonly totalCount = computed(() => this.scopedProposals().length);
  readonly pendingCount = computed(() => this.scopedProposals().filter((p) => !p.reviewVerdict).length);
  readonly approvedCount = computed(() => this.scopedProposals().filter((p) => p.reviewVerdict === 'Aprobado' || p.reviewVerdict.startsWith('Aprobado')).length);
  readonly observedCount = computed(() => this.scopedProposals().filter((p) => p.reviewVerdict === 'Observado' || p.reviewVerdict === 'Aprobado con observaciones').length);

  readonly filteredProposals = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const status = this.statusFilter();
    const modality = this.modalityFilter();

    return this.scopedProposals().filter((p) => {
      const matchTerm = !term
        || p.title?.toLowerCase().includes(term)
        || p.studentName?.toLowerCase().includes(term)
        || p.id.toLowerCase().includes(term)
        || p.researchFaculty?.toLowerCase().includes(term);

      let matchStatus = true;
      if (status === 'pendiente') matchStatus = !p.reviewVerdict;
      else if (status === 'aprobado') matchStatus = p.reviewVerdict === 'Aprobado' || p.reviewVerdict.startsWith('Aprobado');
      else if (status === 'observado') matchStatus = p.reviewVerdict === 'Observado' || p.reviewVerdict.includes('Observ');
      else if (status === 'rechazado') matchStatus = p.reviewVerdict === 'Rechazado';

      const matchModality = modality === 'todas' || p.modality === modality;

      return matchTerm && matchStatus && matchModality;
    });
  });

  setSearchTerm(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  setStatusFilter(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value);
  }

  setModalityFilter(event: Event): void {
    this.modalityFilter.set((event.target as HTMLSelectElement).value);
  }

  setVerdictForm(event: Event): void {
    this.verdictForm.set((event.target as HTMLSelectElement).value);
  }

  setObservationForm(event: Event): void {
    this.observationForm.set((event.target as HTMLTextAreaElement).value);
  }

  setReviewerDegree(event: Event): void {
    this.reviewerDegree.set((event.target as HTMLInputElement).value);
  }

  setReviewerName(event: Event): void {
    this.reviewerName.set((event.target as HTMLInputElement).value);
  }

  formatSchoolName(faculty = ''): string {
    return faculty.replace(/^facultad[-\s]*/i, '').trim() || 'Ingeniería y Sistemas';
  }

  isTallerModality(proposal: Proposal): boolean {
    return !this.reviewService.isReviewerDocumentApplicable(proposal.modality);
  }

  hasEmittedDocument(proposal: Proposal): boolean {
    const stage = proposal.stages[1] || proposal.stages.find((s) => s.id === 'revision');
    return !!stage?.documents.some((d) => d.id === 'informe-revision' && !!d.fileName);
  }

  statusPillClass(proposal: Proposal): string {
    const verdict = proposal.reviewVerdict;
    if (verdict === 'Aprobado' || verdict.startsWith('Aprobado')) return 'status-pill--success';
    if (verdict === 'Observado' || verdict.includes('Observ')) return 'status-pill--warning';
    if (verdict === 'Rechazado') return 'status-pill--danger';
    return 'status-pill--info';
  }

  verdictOptions(proposal: Proposal): string[] {
    const isResearch = ['Tesis', 'Artículo científico', 'Trabajo académico', 'Trabajo de investigación', 'Proyecto de investigación'].includes(proposal.modality);
    return isResearch
      ? ['Aprobado sin observaciones', 'Aprobado con observaciones', 'Rechazado']
      : ['Aprobado', 'Observado', 'Rechazado'];
  }

  openEvaluation(proposal: Proposal): void {
    this.selectedProposal.set(proposal);
    this.verdictForm.set(proposal.reviewVerdict || '');
    this.observationForm.set(proposal.reviewObservation || '');
    this.reviewerName.set(this.sessionUser());
    this.evaluationModalOpen.set(true);
  }

  closeEvaluation(): void {
    this.evaluationModalOpen.set(false);
  }

  getSnippetPreview(proposal: Proposal): string {
    const docData = this.reviewService.buildDocumentData(proposal, this.reviewerName(), this.reviewerDegree());
    return this.reviewService.generateDocumentPlainText(docData);
  }

  submitEvaluation(proposal: Proposal): void {
    const verdict = this.verdictForm();
    if (!verdict) return;

    this.reviewService.submitReviewEvaluation(
      proposal,
      verdict,
      this.observationForm(),
      this.reviewerDegree(),
      this.reviewerName()
    );

    this.closeEvaluation();
  }

  openPreview(proposal: Proposal): void {
    const data = this.reviewService.buildDocumentData(
      proposal,
      this.reviewerName() || this.sessionUser(),
      this.reviewerDegree()
    );
    this.previewData.set(data);
    this.previewModalOpen.set(true);
  }

  closePreview(): void {
    this.previewModalOpen.set(false);
  }

  printDocument(): void {
    window.print();
  }
}
