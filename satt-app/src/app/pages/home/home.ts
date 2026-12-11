import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionService } from '../../auth/session.service';

interface StatItem {
  label: string;
  value: string;
  trend: string;
  tone: 'primary' | 'success' | 'warning' | 'neutral' | 'info';
}

interface ManagedProject {
  id: string;
  title: string;
  modality: string;
  status: string;
  currentStage: number;
  registered: boolean;
  completed: boolean;
  reviewVerdict: string;
  updated: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink
  ],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class HomePage {

  /* =========================================================
     SERVICIOS
     ========================================================= */

  readonly sessionService = inject(SessionService);


  /* =========================================================
     CONFIGURACIÓN DEL PROCESO
     ========================================================= */

  readonly stages = [
    'Inscripción',
    'Revisión',
    'Asesoría',
    'Sustentación',
    'Certificación'
  ];


  /* =========================================================
     INFORMACIÓN GENERAL
     ========================================================= */

  readonly stats: StatItem[] = [
    {
      label: 'Expedientes activos',
      value: '1,284',
      trend: '+12.4%',
      tone: 'primary'
    },
    {
      label: 'Pendientes de revisión',
      value: '236',
      trend: '+8.1%',
      tone: 'warning'
    },
    {
      label: 'Aprobados',
      value: '942',
      trend: '+5.2%',
      tone: 'success'
    },
    {
      label: 'Sin respuesta',
      value: '74',
      trend: '-2.3%',
      tone: 'neutral'
    }
  ];


  /* =========================================================
     BANDEJA DE ACTIVIDADES
     ========================================================= */

  readonly queue = [
    {
      title: 'Solicitud de tesis',
      owner: 'Ana Quispe',
      state: 'Pendiente',
      color: 'warning'
    },
    {
      title: 'Revisión ética',
      owner: 'CIEI',
      state: 'En revisión',
      color: 'info'
    },
    {
      title: 'Sustentación programada',
      owner: 'Dirección de Grados',
      state: 'Programada',
      color: 'success'
    },
    {
      title: 'Enmienda documental',
      owner: 'Jorge Ramos',
      state: 'Observado',
      color: 'danger'
    }
  ];


  /* =========================================================
     RESUMEN DEL CICLO
     ========================================================= */

  readonly cycle = [
    {
      label: 'Propuestas registradas',
      value: '184',
      detail: 'Últimos 30 días'
    },
    {
      label: 'Asesorías atendidas',
      value: '93',
      detail: 'Con respuesta en tiempo'
    },
    {
      label: 'Jurados asignados',
      value: '34',
      detail: 'Próxima sustentación'
    }
  ];


  /* =========================================================
     ACTIVIDAD RECIENTE
     ========================================================= */

  readonly activity = [
    'Se registraron 18 nuevas propuestas esta semana.',
    'El Comité de Ética aprobó 7 proyectos.',
    'Se programaron 5 sustentaciones para el siguiente mes.',
    '3 docentes requieren revisión de observaciones.'
  ];


  /* =========================================================
     PROYECTOS
     ========================================================= */

  readonly projects = this.restoreProjects();


  /* =========================================================
     PERFIL DEL USUARIO
     ========================================================= */

  get isAdministrative(): boolean {

    return (
      this.sessionService.activeSession()?.profile ===
      'administrativo'
    );

  }


  get firstName(): string {

    const displayName =
      this.sessionService
        .activeSession()
        ?.displayName;

    return (
      displayName?.split(' ')[0] ??
      'Administrativo'
    );

  }


  /* =========================================================
     SALUDO
     ========================================================= */

  get greeting(): string {

    const hour = new Date().getHours();

    if (hour < 12) {
      return 'Buenos días';
    }

    if (hour < 19) {
      return 'Buenas tardes';
    }

    return 'Buenas noches';

  }


  /* =========================================================
     MÉTRICAS DE PROYECTOS
     ========================================================= */

  get registeredProjects(): number {

    return this.projects.filter(
      project => project.registered
    ).length;

  }


  get activeProjects(): number {

    return this.projects.filter(
      project =>
        project.registered &&
        !project.completed
    ).length;

  }


  get reviewProjects(): number {

    return this.projects.filter(
      project =>
        project.registered &&
        project.currentStage === 1
    ).length;

  }


  get observedProjects(): number {

    return this.projects.filter(
      project => this.isObserved(project)
    ).length;

  }


  get pendingRegistration(): number {

    return this.projects.filter(
      project => !project.registered
    ).length;

  }


  get attentionCount(): number {

    return (
      this.pendingRegistration +
      this.observedProjects
    );

  }


  get recentProjects(): ManagedProject[] {

    return [
      ...this.projects
    ]
      .reverse()
      .slice(0, 5);

  }


  /* =========================================================
     ETAPAS
     ========================================================= */

  stageCount(index: number): number {

    return this.projects.filter(
      project =>
        project.registered &&
        !project.completed &&
        project.currentStage === index
    ).length;

  }


  stagePercent(index: number): number {

    if (!this.activeProjects) {
      return 0;
    }

    return Math.round(
      (
        this.stageCount(index) /
        this.activeProjects
      ) * 100
    );

  }


  /* =========================================================
     ESTADO VISUAL DEL PROYECTO
     ========================================================= */

  projectTone(
    project: ManagedProject
  ): string {

    if (this.isObserved(project)) {
      return 'warning';
    }

    if (!project.registered) {
      return 'danger';
    }

    if (project.completed) {
      return 'success';
    }

    return 'info';

  }


  /* =========================================================
     VALIDAR OBSERVACIONES
     ========================================================= */

  private isObserved(
    project: ManagedProject
  ): boolean {

    const verdict =
      project.reviewVerdict
        ?.trim()
        .toLocaleLowerCase();

    return [
      'observado',
      'aprobado con observaciones'
    ].includes(verdict);

  }


  /* =========================================================
     RECUPERAR PROYECTOS
     ========================================================= */

  private restoreProjects(): ManagedProject[] {

    try {

      const saved =
        sessionStorage.getItem(
          'satt-proposals'
        );

      if (!saved) {
        return [];
      }

      const projects =
        JSON.parse(saved) as ManagedProject[];

      if (!Array.isArray(projects)) {
        return [];
      }

      return projects
        .filter(
          project =>
            project &&
            typeof project.id === 'string'
        )
        .map(project => ({

          ...project,

          title:
            project.title ||
            'Propuesta sin título',

          modality:
            project.modality ||
            'Modalidad pendiente',

          status:
            project.status ||
            'Borrador',

          currentStage:
            Number.isInteger(
              project.currentStage
            )
              ? project.currentStage
              : 0,

          registered:
            !!project.registered,

          completed:
            !!project.completed,

          reviewVerdict:
            project.reviewVerdict ||
            '',

          updated:
            project.updated ||
            'Sin fecha'

        }));

    } catch {

      return [];

    }

  }

}



