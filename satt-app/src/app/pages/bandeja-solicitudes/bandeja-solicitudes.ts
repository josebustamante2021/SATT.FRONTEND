import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ProposalWorkflowService } from '../../services/proposal-workflow.service';

interface RequestDocument { id: string; title: string; fileName: string; required?: boolean; dataUrl?: string; versions?: Array<{ fileName: string; dataUrl: string }> }
interface RequestStage { id: string; title: string; approved: boolean; documents: RequestDocument[] }
interface ResearchRequest {
  id: string; ownerName?: string; ownerEmail?: string; title: string; modality: string; status: string;
  currentStage: number; registered: boolean; completed: boolean; reviewVerdict: string; reviewObservation: string;
  updated: string; stages: RequestStage[];
}

@Component({
  selector: 'app-bandeja-solicitudes-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './bandeja-solicitudes.html',
  styleUrl: './bandeja-solicitudes.scss',
})
export class BandejaSolicitudesPage {
  readonly workflow = inject(ProposalWorkflowService);
  readonly requests = signal(this.restoreRequests());
  readonly search = signal('');
  readonly stageFilter = signal('todas');
  readonly statusFilter = signal('todas');
  readonly expandedId = signal<string | null>(null);
  readonly filteredRequests = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.requests().filter((item) => {
      if (!item.registered) return false;
      const matchesQuery = !query || [item.ownerName ?? '', item.ownerEmail ?? '', item.title, item.modality].some((value) => value.toLocaleLowerCase().includes(query));
      const matchesStage = this.stageFilter() === 'todas' || item.stages[item.currentStage]?.id === this.stageFilter();
      const matchesStatus = this.statusFilter() === 'todas' || (this.statusFilter() === 'observado' ? this.isObserved(item) : this.statusFilter() === 'revision' ? item.currentStage === 1 && !this.isObserved(item) : this.statusFilter() === 'pendiente' ? !item.completed && item.currentStage !== 1 : item.completed);
      return matchesQuery && matchesStage && matchesStatus;
    });
  });

  ownerName(request: ResearchRequest): string { return request.ownerName || request.ownerEmail || 'Tesista sin identificar'; }
  stageName(request: ResearchRequest): string { return request.completed ? 'Proceso completado' : request.stages[request.currentStage]?.title ?? 'Inscripción'; }
  currentDocuments(request: ResearchRequest): RequestDocument[] { return request.stages[request.currentStage]?.documents ?? []; }
  uploadedCount(request: ResearchRequest): number { return this.currentDocuments(request).filter((document) => !!document.fileName).length; }
  latestVersion(document: RequestDocument): { fileName: string; dataUrl: string } | undefined { return document.versions?.at(-1); }
  isObserved(request: ResearchRequest): boolean { return !!request.reviewObservation || ['observado', 'aprobado con observaciones'].includes((request.reviewVerdict ?? '').toLocaleLowerCase()); }
  canApprove(request: ResearchRequest): boolean { return !request.completed && this.currentDocuments(request).every((document) => document.required === false || !!document.fileName); }
  setSearch(event: Event): void { this.search.set((event.target as HTMLInputElement).value); }
  setStageFilter(event: Event): void { this.stageFilter.set((event.target as HTMLSelectElement).value); }
  setStatusFilter(event: Event): void { this.statusFilter.set((event.target as HTMLSelectElement).value); }
  toggleDetails(id: string): void { this.expandedId.set(this.expandedId() === id ? null : id); }

  approveCurrentStage(request: ResearchRequest): void {
    if (!this.canApprove(request)) return;
    const stage = request.stages[request.currentStage];
    if (!stage) return;
    stage.approved = true;
    if (request.currentStage < request.stages.length - 1) {
      request.currentStage += 1;
      request.status = `En ${request.stages[request.currentStage].title.toLocaleLowerCase()}`;
    } else {
      request.completed = true;
      request.status = 'Proceso completado';
    }
    request.updated = new Date().toLocaleString('es-PE');
    this.saveRequests();
    this.requests.update((items) => [...items]);
  }

  private restoreRequests(): ResearchRequest[] {
    try {
      const saved = sessionStorage.getItem('satt-proposals');
      const proposals: unknown = saved ? JSON.parse(saved) : [];
      return Array.isArray(proposals) ? proposals.filter((item): item is ResearchRequest => !!item && typeof item === 'object' && typeof item.id === 'string') : [];
    } catch { return []; }
  }
  private saveRequests(): void {
    try { sessionStorage.setItem('satt-proposals', JSON.stringify(this.requests())); } catch { /* Keep the updated queue in memory. */ }
  }
}
