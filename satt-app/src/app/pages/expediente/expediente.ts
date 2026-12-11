import { CommonModule } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { SessionService } from '../../auth/session.service';
import { AccessControlService } from '../../services/access-control.service';

interface Milestone {
  phase: string;
  date: string;
  status: 'done' | 'active' | 'pending';
  detail: string;
}

interface DocumentItem {
  name: string;
  type: string;
  uploaded: string;
  status: 'ok' | 'warning' | 'pending';
}

@Component({
  selector: 'app-expediente-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './expediente.html',
  styleUrl: './expediente.scss',
})
export class ExpedientePage {
  private readonly session = inject(SessionService);
  private readonly access = inject(AccessControlService);
  readonly canViewExpediente = computed(() => {
    const session = this.session.activeSession();
    return !!session && this.access.canAccessExpediente(session.profile, session.email, {
      advisorAssigned: 'Dr. Pedro Castillo',
      researchFaculty: 'Ingeniería de Sistemas',
      researchCampus: 'Sede Lima - Chorrillos',
    }, session.displayName);
  });

  readonly milestones: Milestone[] = [
    { phase: 'Registro de proyecto', date: '03 sep. 2026', status: 'done', detail: 'Propuesta registrada correctamente en la plataforma.' },
    { phase: 'Asignación de asesor', date: '07 sep. 2026', status: 'done', detail: 'El docente asignado revisó la propuesta y validó el tema.' },
    { phase: 'Revisión documental', date: '14 sep. 2026', status: 'active', detail: 'Se están validando requisitos académicos y de formato.' },
    { phase: 'Aprobación de comité', date: 'Pendiente', status: 'pending', detail: 'Se espera revisión del comité de ética y coordinación institucional.' },
  ];

  readonly documents: DocumentItem[] = [
    { name: 'Propuesta de investigación.pdf', type: 'Archivo', uploaded: '05 sep.', status: 'ok' },
    { name: 'Cronograma de trabajo.docx', type: 'Documento', uploaded: '09 sep.', status: 'ok' },
    { name: 'Constancia de matrícula.pdf', type: 'Archivo', uploaded: '11 sep.', status: 'warning' },
    { name: 'Declaración jurada.pdf', type: 'Archivo', uploaded: 'Pendiente', status: 'pending' },
  ];
}
