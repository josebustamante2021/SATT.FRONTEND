import {Component, computed, effect, inject, signal, DestroyRef, OnDestroy} from '@angular/core';
import { CommonModule } from '@angular/common';
import {Router, RouterOutlet, NavigationEnd} from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionService } from './auth/session.service';
import { AppHeaderComponent } from './layout/app-header';
import {AppSidebarComponent, type NavSection} from './layout/app-sidebar';
import { AccessControlService } from './services/access-control.service';



@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    AppHeaderComponent,
    AppSidebarComponent
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class AppComponent implements OnDestroy {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sessionService = inject(SessionService);
  private readonly accessControl = inject(AccessControlService);

  readonly sidebarCollapsed = signal(false);

  readonly activeSession = this.sessionService.activeSession;

  readonly isLoggedIn = computed(
    () => this.activeSession() !== null
  );

  readonly userName = computed(
    () => this.activeSession()?.displayName ?? ''
  );

  readonly currentProfile = computed(
    () => this.activeSession()?.profile
      ?.trim()
      .toLowerCase() ?? ''
  );

  // Router.url no es una señal.
  // Actualizamos este valor en cada navegación.
  readonly isLoginPage = signal(
  this.router.url.split('?')[0] === '/login'
  );

  // Menú basado en las rutas iniciales conocidas
  // de profileOptions en SessionService.
  readonly sidebarSections = computed<NavSection[]>(() => {
  this.accessControl.revision();
  const profile = this.activeSession()?.profile
    ?.trim()
    .toLowerCase();

  if (!profile) {
    return [];
  }

  const item = (
    label: string,
    icon: string,
    path: string,
    queryParams?: Record<string, string>
  ) => ({
    label,
    icon,
    path,
    ...(queryParams ? { queryParams } : {})
  });

  const section = (
    title: string,
    items: NavSection['items']
  ): NavSection => ({ title, items });

  const inicio = (path = '/home', queryParams?: Record<string, string>) =>
    ({ ...item('Inicio', 'dashboard', path, queryParams), isMain: true });

  const menuPorPerfil: Record<string, NavSection[]> = {
    tesista: [
      section('MI TITULACIÓN', [
        {
          ...inicio('/tesista', { section: 'home' }),
          children: [
            item('Mis propuestas', 'book', '/tesista', { section: 'propuestas' })
          ]
        },
        item('Mi perfil', 'users', '/perfil'),
        item('Alertas', 'bell', '/alertas')
      ])
    ],

    asesor: [
      section('Asesoría', [
        inicio(),
        item('Tesistas', 'users', '/tesistas'),
        item('Expedientes', 'book', '/expediente'),
        item('Documentos', 'book', '/documentos'),
        item('Alertas', 'bell', '/alertas')
      ])
    ],

    revisor: [
      section('Revisión', [
        inicio('/revisiones'),
        item('Revisiones', 'book', '/revisiones'),
        item('Documentos', 'book', '/documentos'),
        item('Alertas', 'bell', '/alertas')
      ])
    ],

    jurado: [
      section('Sustentación', [
        inicio('/defensa'),
        item('Defensas', 'book', '/defensa'),
        item('Actas', 'book', '/actas'),
        item('Documentos', 'book', '/documentos'),
        item('Alertas', 'bell', '/alertas')
      ])
    ],

    coordinador: [
      section('Coordinación', [
        inicio(),
        item('Tesistas', 'users', '/tesistas'),
        item('Docentes', 'users', '/docentes'),
        item('Escuela', 'book', '/escuela'),
        item('Revisiones', 'book', '/revisiones'),
        item('Actas', 'book', '/actas'),
        item('Grados y Títulos', 'book', '/grados'),
        item('Graduación', 'book', '/graduacion'),
        item('Alertas', 'bell', '/alertas')
      ])
    ],

    ciei: [
      section('Comité de Ética', [
        inicio('/ciei'),
        item('Gestión CIEI', 'book', '/ciei'),
        item('Documentos', 'book', '/documentos'),
        item('Alertas', 'bell', '/alertas')
      ])
    ],

    grados: [
      section('Grados y Títulos', [
        inicio('/grados'),
        item('Gestión de grados', 'book', '/grados'),
        item('Graduación', 'book', '/graduacion'),
        item('Actas', 'book', '/actas'),
        item('Documentos', 'book', '/documentos'),
        item('Alertas', 'bell', '/alertas')
      ])
    ],

    administrativo: [
      section('Principal', [
        inicio()
      ]),
      section('Gestión académica', [
        item('Tesistas', 'users', '/tesistas'),
        item('Docentes', 'users', '/docentes'),
        item('Escuela', 'book', '/escuela'),
        item('Expedientes', 'book', '/expediente'),
        item('Revisiones', 'book', '/revisiones'),
        item('Defensas', 'book', '/defensa'),
        item('Actas', 'book', '/actas'),
        item('Grados y Títulos', 'book', '/grados'),
        item('Graduación', 'book', '/graduacion'),
        item('Documentos', 'book', '/documentos'),
        item('Alertas', 'bell', '/alertas')
      ]),
      section('Configuraci\u00f3n', [
        {
          label: 'Configuraci\u00f3n',
          icon: 'settings',
          path: '/configuracion',
          children: [
            item('L\u00edneas de investigaci\u00f3n', 'research', '/configuracion/lineas-investigacion'),
            item('\u00c1reas de investigaci\u00f3n', 'research', '/configuracion/areas-investigacion'),
            {
              label: 'Académico',
              icon: 'school',
              path: '/configuracion/academico',
              children: [
                item('Sede y locales', 'campus', '/configuracion/sedes-locales'),
                item('Facultades y carreras', 'settings', '/configuracion/facultades')
              ]
            },
            item('Flujos de propuesta', 'settings', '/configuracion/flujos-propuesta'),
            item('Requisitos', 'settings', '/configuracion/requisitos'),
            item('Modalidades de titulaci\u00f3n', 'settings', '/configuracion/modalidades-titulacion'),
            item('Grados por programa', 'settings', '/configuracion/grados-programas'),
            item('Tipos de asesor\u00eda', 'settings', '/configuracion/tipos-asesoria'),
            item('Programa plan / Motivo acci\u00f3n', 'settings', '/configuracion/programa-plan-motivo-accion'),
            item('Plazos SLA', 'settings', '/configuracion/plazos-sla'),
            item('Reglas de negocio', 'settings', '/configuracion/reglas-negocio'),
            item('Etapas', 'settings', '/configuracion/etapas'),
            item('Men\u00fas', 'settings', '/configuracion/menu'),
            item('Usuarios y perfiles', 'users', '/configuracion/usuarios-perfiles'),
            item('Notificaciones', 'bell', '/configuracion/notificaciones')
          ]
        }
      ])
    ],

    'workflow-docente-ciei': [
      section('Docencia CIEI', [
        inicio(),
        item('Gestión CIEI', 'book', '/ciei'),
        item('Documentos', 'book', '/documentos'),
        item('Alertas', 'bell', '/alertas')
      ])
    ]
  };
  // Comprueba que el identificador siga existiendo
  // en el catálogo de perfiles de la sesión.
  this.accessControl.registerNavigationDefaults(menuPorPerfil);
  const perfilValido = this.accessControl.isProfileUsable(profile);

  if (!perfilValido) {
    return [];
  }

  return this.accessControl.navigationFor(profile, menuPorPerfil[profile] ?? []);
});

  private readonly actionClickHandler = (event: MouseEvent) => this.guardButtonAction(event, false);
  private readonly actionSubmitHandler = (event: SubmitEvent) => this.guardButtonAction(event, true);
  private actionObserver?: MutationObserver;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('click', this.actionClickHandler, true);
      document.addEventListener('submit', this.actionSubmitHandler, true);
      this.actionObserver = new MutationObserver(() => this.syncButtonPermissions());
      this.actionObserver.observe(document.documentElement, { childList: true, subtree: true });
      effect(() => {
        this.accessControl.revision();
        this.activeSession();
        queueMicrotask(() => this.syncButtonPermissions());
      });
    }
    this.router.events
      .pipe(
        filter(
          (event): event is NavigationEnd =>
            event instanceof NavigationEnd
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(event => {
        const url = event.urlAfterRedirects;

        this.isLoginPage.set(
          url.split('?')[0].split('#')[0] === '/login'
        );

        // Al entrar o salir del Login, restablece
        // el estado visual del menú.
        if (this.isLoginPage()) {
          this.sidebarCollapsed.set(false);
        }
      });
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('click', this.actionClickHandler, true);
      document.removeEventListener('submit', this.actionSubmitHandler, true);
      this.actionObserver?.disconnect();
    }
  }

  private guardButtonAction(event: Event, submitting: boolean): void {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = submitting
      ? ((event as SubmitEvent).submitter as HTMLElement | null) ?? (target as HTMLFormElement).querySelector<HTMLElement>('button[type="submit"],input[type="submit"]')
      : target.closest<HTMLElement>('button');
    if (!button || button.closest('app-sidebar, app-header, .sidebar, .app-header')) return;
    const session = this.activeSession();
    if (!session || this.accessControl.isMasterProfile(session.profile)) return;
    const action = this.actionForButton(button);
    if (!action) return;
    const path = this.router.url.split('#', 1)[0];
    if (this.accessControl.canPerform(session.profile, path, action)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  private actionForButton(button: HTMLElement): string | null {
    const explicit = button.dataset['accessAction'];
    if (explicit) return explicit;
    const label = `${button.innerText ?? ''} ${button.getAttribute('aria-label') ?? ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    if (/eliminar|borrar|anular|inactivar|desactivar/.test(label)) return 'inactivar';
    if (/editar|modificar|actualizar|aprobar|rechazar|revisar/.test(label)) return 'editar';
    if (/crear|agregar|nuevo|nueva|registrar|emitir|subir archivo/.test(label)) return 'crear';
    if (/consultar|buscar|ver detalles|ver documento|descargar|visualizar/.test(label)) return 'consultar';
    if (/guardar|guardar cambios|aceptar|confirmar/.test(label)) {
      const form = button.closest('form');
      const heading = form?.closest('[role="dialog"],.modal,.form-modal')?.textContent?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase() ?? '';
      return /editar|modificar/.test(heading) ? 'editar' : 'crear';
    }
    return null;
  }

  private syncButtonPermissions(): void {
    if (typeof document === 'undefined') return;
    const session = this.activeSession();
    const path = this.router.url.split('#', 1)[0];
    for (const element of document.querySelectorAll<HTMLElement>('button,input[type="submit"]')) {
      const button = element as HTMLButtonElement;
      const action = this.actionForButton(element);
      const excluded = element.closest('app-sidebar, app-header, .sidebar, .app-header');
      if (!action || excluded || !session) {
        this.restoreButtonState(button);
        continue;
      }
      if (!button.dataset['accessManaged']) {
        button.dataset['accessManaged'] = 'true';
        button.dataset['accessInitialAriaDisabled'] = button.getAttribute('aria-disabled') ?? '';
        button.dataset['accessInitialOpacity'] = button.style.opacity;
        button.dataset['accessInitialCursor'] = button.style.cursor;
      }
      const allowed = this.accessControl.canPerform(session.profile, path, action);
      if (!allowed) {
        button.setAttribute('aria-disabled', 'true');
        button.style.opacity = '0.55';
        button.style.cursor = 'not-allowed';
        button.title = 'Acción no habilitada para este perfil.';
      } else {
        const priorAria = button.dataset['accessInitialAriaDisabled'];
        if (priorAria) button.setAttribute('aria-disabled', priorAria);
        else button.removeAttribute('aria-disabled');
        button.style.opacity = button.dataset['accessInitialOpacity'] ?? '';
        button.style.cursor = button.dataset['accessInitialCursor'] ?? '';
        if (button.title === 'Acción no habilitada para este perfil.') button.removeAttribute('title');
      }
    }
  }

  private restoreButtonState(button: HTMLButtonElement): void {
    if (!button.dataset['accessManaged']) return;
    const priorAria = button.dataset['accessInitialAriaDisabled'];
    if (priorAria) button.setAttribute('aria-disabled', priorAria);
    else button.removeAttribute('aria-disabled');
    button.style.opacity = button.dataset['accessInitialOpacity'] ?? '';
    button.style.cursor = button.dataset['accessInitialCursor'] ?? '';
    if (button.title === 'Acción no habilitada para este perfil.') button.removeAttribute('title');
    delete button.dataset['accessManaged'];
    delete button.dataset['accessInitialAriaDisabled'];
    delete button.dataset['accessInitialOpacity'];
    delete button.dataset['accessInitialCursor'];
  }

  toggleSidebar(): void {
    this.sidebarCollapsed.update(value => !value);
  }

  onNotificacionesClick(): void {
    // Conectar con el servicio de notificaciones.
  }

  endSession(): void {
    this.sessionService.endSession();
    this.sidebarCollapsed.set(false);

    void this.router.navigateByUrl('/login');
  }
}

export { AppComponent as App };
