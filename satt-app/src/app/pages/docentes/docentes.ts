import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-docentes-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './docentes.html',
  styleUrl: './docentes.scss',
})
export class DocentesPage {
  proposals: any[] = this.loadProposals();

  private loadProposals(): any[] {
    try { return JSON.parse(sessionStorage.getItem('satt-proposals') ?? '[]'); } catch { return []; }
  }

  private save(): void { sessionStorage.setItem('satt-proposals', JSON.stringify(this.proposals)); }

  private getDocument(proposal: any, id: string): any {
    const stage = proposal.stages?.[1];
    let document = stage?.documents?.find((item: any) => item.id === id);
    if (!document && stage) { document = { id, title: id === 'informe-revision' ? 'Informe de revisión' : 'Resolución directoral', fileName: '', versions: [] }; stage.documents.push(document); }
    return document;
  }

  documentName(proposal: any, id: string): string { return this.getDocument(proposal, id)?.fileName ?? ''; }
  isApproved(proposal: any): boolean { return String(proposal.reviewVerdict ?? '').startsWith('Aprobado'); }

  uploadReport(proposal: any, event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const document = this.getDocument(proposal, 'informe-revision');
      const version = { id: `teacher-${Date.now()}`, fileName: file.name, date: new Date().toLocaleDateString('es-PE'), observation: '', dataUrl: String(reader.result ?? '') };
      document.fileName = file.name;
      document.versions = [...(document.versions ?? []), version];
      this.save();
    };
    reader.readAsDataURL(file);
  }

  generateResolution(proposal: any): void {
    const fileName = `resolucion-directoral-${proposal.id}.txt`;
    const content = `RESOLUCIÓN DIRECTORAL\n\nPropuesta: ${proposal.title}\nModalidad: ${proposal.modality}\nVeredicto: ${proposal.reviewVerdict}\nFecha: ${new Date().toLocaleDateString('es-PE')}`;
    const dataUrl = `data:text/plain;base64,${btoa(unescape(encodeURIComponent(content)))}`;
    const document = this.getDocument(proposal, 'resolucion-directoral');
    document.fileName = fileName;
    document.versions = [...(document.versions ?? []), { id: `resolution-${Date.now()}`, fileName, date: new Date().toLocaleDateString('es-PE'), observation: '', dataUrl }];
    proposal.resolutionIssued = true;
    this.save();
  }
  readonly metrics: MetricCard[] = [
    { label: 'Docentes activos', value: '86', trend: '+3.0%', tone: 'primary' },
    { label: 'Asesorías pendientes', value: '22', trend: '+4.5%', tone: 'warning' },
    { label: 'Veredictos emitidos', value: '138', trend: '+11.9%', tone: 'success' },
    { label: 'Jurados asignados', value: '34', trend: '+5.3%', tone: 'info' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Dr. Pedro Castillo', detail: 'Asesor de dos propuestas', status: 'Disponible', tone: 'success' },
    { name: 'Mg. Lucia Pérez', detail: 'Revisión de tesis', status: 'En revisión', tone: 'info' },
    { name: 'Dr. Fernando Díaz', detail: 'Jurado en sustentación', status: 'Programado', tone: 'warning' },
    { name: 'Mg. Elena Quinto', detail: 'Observaciones de versión final', status: 'Pendiente', tone: 'neutral' },
  ];
}
