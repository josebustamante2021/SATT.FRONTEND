import { inject } from '@angular/core';
import {
  CanActivateFn,
  CanActivateChildFn,
  Router,
  Routes
} from '@angular/router';

import { SessionService } from './auth/session.service';
import { AccessControlService } from './services/access-control.service';

const requireSession: CanActivateChildFn = () => {
  const sessionService = inject(SessionService);

  return sessionService.activeSession()
    ? true
    : inject(Router).parseUrl('/login');
};

const assignedToProfile: CanActivateChildFn = (route, state) => {
  const sessionService = inject(SessionService);
  const session = sessionService.activeSession();
  if (!session) return inject(Router).parseUrl('/login');
  const access = inject(AccessControlService);
  if (access.isMasterProfile(session.profile)) return true;
  if (access.isProfileUsable(session.profile) && access.canAccessPath(session.profile, state.url)) return true;
  const fallback = access.firstAccessiblePath(session.profile);
  if (fallback) return inject(Router).parseUrl(fallback);
  sessionService.endSession();
  return inject(Router).parseUrl('/login');
};

const guestsOnly: CanActivateFn = () => {
  const sessionService = inject(SessionService);
  const session = sessionService.activeSession();
  if (!session) return true;
  const access = inject(AccessControlService);
  const fallback = access.firstAccessiblePath(session.profile);
  if (fallback) return inject(Router).parseUrl(fallback);
  sessionService.endSession();
  return true;
};

export const routes: Routes = [
  {
    path: 'login', loadComponent: () =>import('./pages/login/login').then((page) => page.LoginPage),canActivate: [guestsOnly],
  },

  {
    path: '',
    canActivateChild: [requireSession, assignedToProfile],
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full',},
      {path: 'home', loadComponent: () => import('./pages/home/home').then( (page) => page.HomePage),},
      {path: 'inicio', loadComponent: () => import('./pages/home/home').then((page) => page.HomePage),},
      {path: 'tesista',loadComponent: () =>import('./pages/tesista/tesista').then((page) => page.TesistaPage),},
      {path: 'docentes',loadComponent: () => import('./pages/docentes/docentes').then((page) => page.DocentesPage),},
      {path: 'escuela',loadComponent: () =>import('./pages/escuela/escuela').then((page) => page.EscuelaPage), },
      {path: 'ciei',loadComponent: () =>import('./pages/ciei/ciei').then((page) => page.CieiPage),},
      {path: 'grados',loadComponent: () =>import('./pages/grados/grados').then((page) => page.GradosPage),},

      {
        path: 'perfil',
        loadComponent: () =>
          import('./pages/tesista-detalle/tesista-detalle').then(
            (page) => page.TesistaDetallePage
          ),
      },

      {
        path: 'tesista-detalle',
        loadComponent: () =>
          import('./pages/tesista-detalle/tesista-detalle').then(
            (page) => page.TesistaDetallePage
          ),
      },

      {
        path: 'expediente',
        loadComponent: () =>
          import('./pages/expediente/expediente').then(
            (page) => page.ExpedientePage
          ),
      },

      {
        path: 'administrativo',
        redirectTo: 'home',
        pathMatch: 'full',
      },

      {
        path: 'configuracion',
        redirectTo: 'configuracion/lineas-investigacion',
        pathMatch: 'full',
      },
      {
        path: 'configuracion/academico',
        redirectTo: 'configuracion/sedes-locales',
        pathMatch: 'full',
      },

      {
        path: 'configuracion/lineas-investigacion',
        loadComponent: () =>
          import('./pages/configuracion-lineas/configuracion-lineas').then(
            (page) => page.ConfiguracionLineasPage
          ),
        data: { catalogMode: 'lines' },
      },

      {
        path: 'configuracion/areas-investigacion',
        loadComponent: () =>
          import('./pages/configuracion-lineas/configuracion-lineas').then(
            (page) => page.ConfiguracionLineasPage
          ),
        data: { catalogMode: 'areas' },
      },

      {
        path: 'configuracion/sedes-filiales',
        redirectTo: 'configuracion/areas-investigacion',
        pathMatch: 'full',
      },

      {
        path: 'configuracion/sedes-locales',
        loadComponent: () =>
          import('./pages/configuracion-sedes-locales/configuracion-sedes-locales').then(
            (page) => page.ConfiguracionSedesLocalesPage
          ),
      },

      {
        path: 'configuracion/facultades',
        loadComponent: () =>
          import('./pages/configuracion-facultades/configuracion-facultades').then(
            (page) => page.ConfiguracionFacultadesPage
          ),
      },

      {
        path: 'configuracion/flujos-propuesta',
        loadComponent: () =>
          import('./pages/configuracion-flujo/configuracion-flujo').then(
            (page) => page.ConfiguracionFlujoPage
          ),
        data: { workflowMode: 'stages' },
      },

      {
        path: 'configuracion/requisitos',
        loadComponent: () =>
          import('./pages/configuracion-requisitos/configuracion-requisitos').then(
            (page) => page.ConfiguracionRequisitosPage
          ),
      },
      {
        path: 'configuracion/requisitos-etapa',
        redirectTo: 'configuracion/requisitos',
        pathMatch: 'full',
      },



      
      {
        path: 'configuracion/modalidades-titulacion',
        loadComponent: () =>
          import('./pages/configuracion-catalogos/configuracion-catalogos').then(
            (page) => page.ConfiguracionCatalogosPage
          ),
        data: { catalogMode: 'modalities' },
      },

      {
        path: 'configuracion/grados-programas',
        loadComponent: () =>
          import('./pages/configuracion-reglas/configuracion-reglas').then(
            (page) => page.ConfiguracionReglasPage
          ),
        data: { ruleMode: 'degrees' },
      },

      {
        path: 'configuracion/tipos-asesoria',
        loadComponent: () =>
          import('./pages/configuracion-reglas/configuracion-reglas').then(
            (page) => page.ConfiguracionReglasPage
          ),
        data: { ruleMode: 'advising' },
      },

      {
        path: 'configuracion/programa-plan-motivo-accion',
        loadComponent: () => import('./pages/configuracion-programa-plan/configuracion-programa-plan').then((page) => page.ConfiguracionProgramaPlanPage),
      },
      {
        path: 'configuracion/plazos-sla',
        loadComponent: () =>
          import('./pages/configuracion-reglas/configuracion-reglas').then(
            (page) => page.ConfiguracionReglasPage
          ),
        data: { ruleMode: 'slas' },
      },

      {
        path: 'configuracion/formatos-oficiales',
        redirectTo: 'configuracion/requisitos',
        pathMatch: 'full',
      },

      {
        path: 'configuracion/reglas-negocio',
        loadComponent: () =>
          import('./pages/configuracion-reglas/configuracion-reglas').then(
            (page) => page.ConfiguracionReglasPage
          ),
        data: { ruleMode: 'policies' },
      },

      {
        path: 'configuracion/etapas',
        loadComponent: () =>
          import('./pages/configuracion-catalogos/configuracion-catalogos').then(
            (page) => page.ConfiguracionCatalogosPage
          ),
        data: { catalogMode: 'stages' },
      },

      {
        path: 'configuracion/menu',
        loadComponent: () =>
          import('./pages/configuracion-menu/configuracion-menu').then(
            (page) => page.ConfiguracionMenuPage
          ),
      },
      {
        path: 'configuracion/menu-perfiles',
        redirectTo: '/configuracion/menu',
        pathMatch: 'full',
      },

      {
        path: 'configuracion/usuarios-perfiles',
        loadComponent: () =>
          import('./pages/configuracion-usuarios-perfiles/configuracion-usuarios-perfiles').then(
            (page) => page.ConfiguracionUsuariosPerfilesPage
          ),
        data: { accessMode: 'identity' },
      },

      {
        path: 'bandeja-solicitudes',
        loadComponent: () =>
          import('./pages/bandeja-solicitudes/bandeja-solicitudes').then(
            (page) => page.BandejaSolicitudesPage
          ),
      },

      {
        path: 'revisiones',
        loadComponent: () =>
          import('./pages/revisiones/revisiones').then(
            (page) => page.RevisionesPage
          ),
      },

      {
        path: 'actas',
        loadComponent: () =>
          import('./pages/actas/actas').then(
            (page) => page.ActasPage
          ),
      },

      {
        path: 'defensa',
        loadComponent: () =>
          import('./pages/defensa/defensa').then(
            (page) => page.DefensaPage
          ),
      },

      {
        path: 'documentos',
        loadComponent: () =>
          import('./pages/documentos/documentos').then(
            (page) => page.DocumentosPage
          ),
      },

      {
        path: 'graduacion', loadComponent: () => import('./pages/graduacion/graduacion').then((page) => page.GraduacionPage),
      },

      {
        path: 'alertas', loadComponent: () => import('./pages/alertas/alertas').then((page) => page.AlertasPage ),
      },

      {
        path: 'configuracion/notificaciones',
        loadComponent: () =>
          import('./pages/configuracion-notificaciones/configuracion-notificaciones')
            .then(page => page.ConfiguracionNotificacionesPage),
      },

      {
        path: '**',
        redirectTo: 'home',
      },


    ],
  },
];
