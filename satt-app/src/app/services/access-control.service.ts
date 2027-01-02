import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { profileIdForRoleCode, roleCodeForProfileId } from './profile-role-codes';
import { profileOptions, ProfileKey } from '../auth/profile-options';
import { NavItem, NavSection } from '../layout/app-sidebar';
import { defaultProfileMenus } from '../shared/profile-navigation';
import { ButtonsService } from './buttons.service';
import { DesignationsService } from './designation.service';

export interface ExpedienteAccessRecord {
  /** Id del expediente/propuesta; permite emparejar designaciones activas. */
  id?: string;
  ownerEmail?: string;
  assignedEmails?: string[];
  advisorAssigned?: string;
  reviewerAssigned?: string;
  juryAssigned?: string[] | string;
  programId?: string;
  careerId?: string;
  campusId?: string;
  localId?: string;
  researchFaculty?: string;
  researchCampus?: string;
}

export type AssignmentScope = 'per-expediente' | 'school-program-local';
export type AccessState = 'activo' | 'inactivo';

export interface AccessProfile {
  id: ProfileKey | string;
  name: string;
  description: string;
  active: boolean;
  identifierAd: string;
  excludeProgramAndLocal: boolean;
  assignmentScope: AssignmentScope;
  system?: boolean;
}

export type CreateProfilePayload = Omit<AccessProfile, 'system'>;
export type UpdateProfilePayload = Pick<AccessProfile, 'id'> & Partial<Omit<AccessProfile, 'id' | 'system'>>;
export interface ChangeProfileStatePayload { active: boolean; }

export interface AccessUser {
  id: string;
  name: string;
  email: string;
  /** DNI del docente (8 dígitos); vincula al usuario con sus designaciones. Opcional. */
  dni?: string;
  profileId: string;
  programIds: string[];
  campusIds: string[];
  /** @deprecated Single-location compatibility field for the existing access editor. */
  campusId: string;
  active: boolean;
}

type StoredAccessUser = Partial<AccessUser> & Pick<AccessUser, 'id' | 'name' | 'email' | 'profileId' | 'active'> & { campusId?: string };

export type SaveUserPayload = Omit<AccessUser, 'id' | 'campusId'> & { campusId?: string };
export type CreateUserPayload = SaveUserPayload;
export type UpdateUserPayload = SaveUserPayload & { id: string };
export interface SetUserStatePayload { active: boolean; }
export interface AssignProfileMenuPayload { profileId: string; sections: NavSection[]; }
export interface AccessActionPermission { id: string; label: string; enabled: boolean; }
export interface SetMenuActionPayload { profileId: string; menuPath: string; actionId: string; enabled: boolean; }
export type MenuLocation = 'SUPERIOR' | 'LATERAL';
export type MenuRecordType = 'PRINCIPAL' | 'SUBMENU' | 'OPCION';
export interface MenuCatalogEntry {
  id: string;
  sectionTitle: string;
  item: NavSection['items'][number];
  parentPath?: string;
  parentId?: string;
  menuType: MenuRecordType;
  expandable: boolean;
  location: MenuLocation;
  order: number;
  createdAt: string | null;
  createdBy: string | null;
  modifiedAt: string | null;
  modifiedBy: string | null;
  aliases: string[];
  effectiveActive?: boolean;
}
export interface MenuDatabaseRecord {
  idMenu: string;
  idMenuPadre: string | null;
  descripcion: string;
  tipoMenu: MenuRecordType;
  ubicacion: MenuLocation;
  ruta: string;
  icono: string;
  orden: number;
  esExpandible: boolean;
  visible: boolean;
  activo: boolean;
  fechaCreacion: string | null;
  usuarioCreacion: string | null;
  fechaModificacion: string | null;
  usuarioModificacion: string | null;
}
/** Menú tal como lo devuelve SATT.API (GET /api/Menu). */
interface MenuApiDto {
  idMenu: number;
  descripcion: string;
  idMenuPadre: number | null;
  tipoMenu: MenuRecordType;
  ubicacion: MenuLocation;
  icono: string | null;
  orden: number;
  esExpandible: boolean;
  visible: boolean;
  ruta: string | null;
  activo: boolean;
  fechaCreacion: string | null;
  fechaModificacion: string | null;
}
/** Cuerpo de POST/PUT /api/Menu (MenuSaveDto). */
interface MenuSaveApiDto {
  descripcion: string;
  idMenuPadre: number | null;
  tipoMenu: MenuRecordType;
  ubicacion: MenuLocation;
  icono: string | null;
  orden: number;
  esExpandible: boolean;
  visible: boolean;
  ruta: string | null;
  activo: boolean;
}
interface MenuApiResponse<T> { success: boolean; message: string; data: T | null; errors: string[]; }
/** Datos del frontend que la tabla MENU no guarda (sección, acceso principal y alias de rutas anteriores). */
interface MenuLocalMeta { sectionTitle: string; isMain?: boolean; aliases: string[]; }
/** Perfiles, usuarios y permisos en SATT.API (tablas ROL, USUARIO, USUARIO_ROL, USUARIO_CAMPUS, MENU_ROL y ROL_BOTON). */
interface RolApiDto { idRol: number; codigo: string; nombre: string; descripcion: string | null; identificadorAd: string | null; excluyeProgramaLocal: boolean; alcanceAsignacion: string; activo: boolean; }
interface RolSaveApiDto { codigo: string; nombre: string; descripcion: string | null; identificadorAd: string | null; excluyeProgramaLocal: boolean; alcanceAsignacion: 'POR_EXPEDIENTE' | 'ESCUELA_PROGRAMA_LOCAL'; activo: boolean; }
interface UsuarioApiDto { idUsuario: number; correoO365: string; nombreCompleto: string; dni: string | null; activo: boolean; }
interface UsuarioSaveApiDto { correoO365: string; nombreCompleto: string; dni: string | null; activo: boolean; }
interface UsuarioRolApiDto { idUsuario: number; idRol: number; activo: boolean; }
interface UsuarioCampusApiDto { idUsuarioCampus: number; idUsuario: number; idPrograma: number; idCampus: number; activo: boolean; }
interface MenuRolApiDto { idMenuRol: number; idRol: number; idMenu: number; activo: boolean; }
interface RolBotonApiDto { idRolBoton: number; idRol: number; idBoton: number; idMenu: number | null; activo: boolean; }
interface BotonApiDto { idBoton: number; descripcion: string; activo: boolean; }
interface ProgramaApiDto { idPrograma: number; nombre: string; nombreFacultad: string | null; activo: boolean; }
interface SedeCampusApiDto { idCampus: number; nombre: string; filial: string | null; activo: boolean; }
interface AccessApiData {
  roles: RolApiDto[]; users: UsuarioApiDto[]; userRoles: UsuarioRolApiDto[]; userCampus: UsuarioCampusApiDto[];
  menuRoles: MenuRolApiDto[]; roleButtons: RolBotonApiDto[]; buttons: BotonApiDto[]; programs: ProgramaApiDto[]; campuses: SedeCampusApiDto[];
}
/** Fila de asignación ya guardada en SATT.API (id del registro y estado). */
interface ApiRow { id: number; activo: boolean; }
/** Carrera/programa de SATT.API (`/api/Programa`) que se asigna a los usuarios. */
export interface AccessProgramOption { id: string; name: string; facultyName: string; active: boolean; }
/** Local/campus de SATT.API (`/api/SedeCampus`) que se asigna a los usuarios. */
export interface AccessCampusOption { id: string; name: string; branch: string; active: boolean; }
/** Resultado de eliminar: los menús ya guardados en SATT.API no se borran, se inactivan. */
export type DeleteMenuCatalogResult = 'deleted' | 'deactivated' | 'has-children' | 'assigned' | 'missing';
export type SaveMenuCatalogPayload = Omit<MenuCatalogEntry, 'id' | 'aliases' | 'effectiveActive' | 'createdAt' | 'createdBy' | 'modifiedAt' | 'modifiedBy'> & { id?: string };

const MENU_ACTIONS: ReadonlyArray<Omit<AccessActionPermission, 'enabled'>> = [
  { id: 'consultar', label: 'Consultar' },
  { id: 'crear', label: 'Crear' },
  { id: 'editar', label: 'Editar' },
  { id: 'eliminar', label: 'Eliminar' },
  { id: 'inactivar', label: 'Inactivar' },
  { id: 'notificar', label: 'Enviar notificaciones por expediente' },
  { id: 'asignar-revisor', label: 'Asignar revisor' },
  { id: 'revisar', label: 'Revisar / evaluar' },
];

/** Descripciones del catálogo `/configuracion/botones` que habilitan cada acción de permisos (sin tildes ni mayúsculas al comparar). */
const ACTION_BUTTONS: Readonly<Record<string, readonly string[]>> = {
  consultar: ['Consultar'],
  crear: ['Crear'],
  editar: ['Editar', 'Modificar'],
  eliminar: ['Eliminar'],
  inactivar: ['Inactivar', 'Anular'],
  notificar: ['Enviar notificaciones por expediente', 'Notificar'],
  'asignar-revisor': ['Asignar revisor'],
  revisar: ['Revisar', 'Revisar / evaluar', 'Evaluar'],
};

/** Acciones propias de la bandeja de solicitudes y los perfiles que las tienen habilitadas por defecto. */
const INBOX_ACTION_DEFAULTS: Readonly<Record<string, readonly string[]>> = {
  'asignar-revisor': ['coordinador', 'escuela'],
  revisar: ['revisor'],
};


@Injectable({ providedIn: 'root' })
export class AccessControlService {
  private readonly buttons = inject(ButtonsService);
  private readonly designations = inject(DesignationsService);
  private readonly http = inject(HttpClient);
  /** Catálogo de menús: fuente de verdad en SATT.API (tabla IDO_SATT.MENU). */
  private readonly menuEndpoint = 'http://localhost:5292/api/Menu';
  private readonly menuMetaStorageKey = 'satt-menu-catalog-meta';
  private readonly menuStorageKey = 'satt-access-menus';
  private readonly profileStorageKey = 'satt-access-profiles';
  private readonly userStorageKey = 'satt-access-users';
  private readonly menuActionStorageKey = 'satt-access-menu-actions';
  private readonly menuCatalogStorageKey = 'satt-menu-catalog';
  private readonly adminConfigHierarchyKey = 'satt-admin-config-hierarchy-v1';
  private runtimeDefaultMenus: Record<string, NavSection[]> = {};
  readonly revision = signal(0);

  private customMenus = this.readStorage<Record<string, NavSection[]>>(this.menuStorageKey, {});
  private customProfiles = this.readStorage<Array<Partial<AccessProfile> & Pick<AccessProfile, 'id' | 'name' | 'active'>>>(this.profileStorageKey, []);
  private customUsers = this.readStorage<StoredAccessUser[]>(this.userStorageKey, []);
  private customMenuActions = this.readStorage<Record<string, Record<string, Record<string, boolean>>>>(this.menuActionStorageKey, {});
  readonly menuCatalogRevision = signal(0);
  readonly menuCatalogLoading = signal(true);
  /** Último error al cargar o guardar el catálogo de menús en SATT.API. */
  readonly menuCatalogError = signal('');
  /** true cuando el catálogo ya se cargó de SATT.API; antes de eso no se sincroniza nada. */
  private menuCatalogReady = false;
  /** Último estado conocido en SATT.API por id de menú (cuerpo PUT serializado). */
  private serverMenus = new Map<string, string>();
  private menuSyncQueued = false;
  private menuSyncRunning = false;
  private menuSyncPending = false;
  private menuSyncFailures = 0;
  // Mientras se carga SATT.API se usa el catálogo por defecto (no se lee el catálogo antiguo de localStorage).
  private customMenuCatalog = this.migrateMenuCatalog();
  /** Catálogo por defecto: recupera sección, acceso principal y alias de los menús que llegan de la API. */
  private menuDefaults: MenuCatalogEntry[] = [];

  /** Perfiles, usuarios, menús por perfil y acciones: fuente de verdad en SATT.API. */
  private readonly apiBase = 'http://localhost:5292/api';
  readonly accessLoading = signal(true);
  /** Último error al cargar o guardar perfiles, usuarios o permisos en SATT.API. */
  readonly accessError = signal('');
  readonly programCatalog = signal<AccessProgramOption[]>([]);
  readonly campusCatalog = signal<AccessCampusOption[]>([]);
  private accessReady = false;
  private accessLoadRunning = false;
  private accessSyncQueued = false;
  private accessSyncRunning = false;
  private accessSyncPending = false;
  private accessSyncFailures = 0;
  /** id de perfil → ID_ROL. */
  private roleIds = new Map<string, number>();
  /** Descripción normalizada de botón activo → IDBOTON, y IDBOTON → descripción. */
  private buttonIds = new Map<string, number>();
  private buttonDescriptions = new Map<number, string>();
  /** Último estado guardado en SATT.API de cada perfil, usuario, menús por perfil y acciones por perfil. */
  private syncedRoles = new Map<string, string>();
  private syncedUsers = new Map<string, string>();
  private syncedMenus = new Map<string, string>();
  private syncedActions = new Map<string, string>();
  /** Filas existentes en SATT.API: usuario → rol → activo; usuario → "programa|campus"; rol → menú; "rol|menú|botón". */
  private serverUserRoles = new Map<string, Map<number, boolean>>();
  private serverUserCampus = new Map<string, Map<string, ApiRow>>();
  private serverMenuRoles = new Map<number, Map<number, ApiRow>>();
  private serverRoleButtons = new Map<string, ApiRow>();

  constructor() {
    this.customMenuCatalog = this.normalizeMenuCatalog(this.customMenuCatalog);
    this.menuDefaults = this.clone(this.customMenuCatalog);
    this.reloadMenuCatalog();
  }

  /** Vuelve a leer el catálogo de menús desde SATT.API y descarta los cambios locales sin guardar. */
  reloadMenuCatalog(): void {
    this.menuCatalogLoading.set(true);
    this.http.get<MenuApiResponse<MenuApiDto[]>>(this.menuEndpoint).subscribe({
      next: (response) => {
        if (!response.success || !response.data) {
          this.failMenuCatalogLoad(new Error(response.message || 'No se pudo cargar el catálogo de menús.'));
          return;
        }
        this.applyServerMenus(response.data);
      },
      error: (error: unknown) => this.failMenuCatalogLoad(error),
    });
  }

  profiles(): AccessProfile[] {
    this.revision();
    const configured = profileOptions.map((item) => ({
      id: item.key,
      name: item.label,
      description: item.description,
      active: true,
      identifierAd: this.defaultAdIdentifier(item.key),
      excludeProgramAndLocal: this.isExpedienteAssigned(item.key),
      assignmentScope: this.defaultAssignmentScope(item.key),
      system: true,
    } satisfies AccessProfile));

    const merged = configured.map((base) => {
      const saved = this.customProfiles.find((item) => item.id === base.id);
      return saved ? { ...base, ...saved, active: base.id === 'administrativo' ? true : saved.active, system: true } as AccessProfile : base;
    });
    const additional = this.customProfiles
      .filter((saved) => !configured.some((item) => item.id === saved.id))
      .map((saved) => this.normalizeProfile(saved));
    return [...merged, ...additional];
  }

  activeProfiles(): AccessProfile[] { return this.profiles().filter((item) => item.active); }
  getProfileById(id: string): AccessProfile | undefined { return this.profiles().find((item) => String(item.id) === id); }
  hasProfile(id: string): boolean { return this.profiles().some((item) => String(item.id) === id); }
  isProfileActive(id: string): boolean { return this.profiles().some((item) => String(item.id) === id && item.active); }

  saveProfile(profile: CreateProfilePayload | (Pick<AccessProfile, 'id' | 'name' | 'active'> & UpdateProfilePayload), existingId?: string): boolean {
    this.accessSyncFailures = 0;
    const id = String(existingId ?? profile.id).trim();
    const name = profile.name.trim();
    if (!id || !name) return false;

    const current = this.getProfileById(id);
    if (!existingId && current) return false;
    const index = this.customProfiles.findIndex((item) => String(item.id) === id);
    const defaults = current ?? this.profileDefaults(id, name);
    const saved: AccessProfile = {
      ...defaults,
      ...profile,
      id,
      name,
      description: profile.description ?? defaults.description,
      active: id === 'administrativo' ? true : profile.active,
      identifierAd: profile.identifierAd?.trim() || defaults.identifierAd,
      excludeProgramAndLocal: profile.excludeProgramAndLocal ?? defaults.excludeProgramAndLocal,
      assignmentScope: profile.assignmentScope ?? defaults.assignmentScope,
      system: defaults.system ?? false,
    };
    if (index >= 0) this.customProfiles[index] = saved;
    else this.customProfiles.push(saved);
    this.writeStorage(this.profileStorageKey, this.customProfiles);
    this.revision.update((revision) => revision + 1);
    return true;
  }

  setProfileState(id: string, payload: ChangeProfileStatePayload): void {
    const profile = this.getProfileById(id);
    if (profile) this.saveProfile({ ...profile, active: payload.active }, id);
  }

  deleteProfile(id: string): void {
    this.accessSyncFailures = 0;
    const profile = this.getProfileById(id);
    if (!profile || profile.system) return;
    this.customProfiles = this.customProfiles.filter((item) => String(item.id) !== id);
    this.customUsers = this.customUsers.filter((item) => item.profileId !== id);
    delete this.customMenuActions[id];
    delete this.customMenus[id];
    this.writeStorage(this.profileStorageKey, this.customProfiles);
    this.writeStorage(this.userStorageKey, this.customUsers);
    this.writeStorage(this.menuActionStorageKey, this.customMenuActions);
    this.writeStorage(this.menuStorageKey, this.customMenus);
    this.revision.update((revision) => revision + 1);
  }

  users(): AccessUser[] {
    this.revision();
    return this.customUsers.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      dni: user.dni ?? '',
      profileId: user.profileId,
      programIds: user.programIds ?? [],
      campusIds: user.campusIds ?? (user.campusId ? [user.campusId] : []),
      campusId: user.campusIds?.[0] ?? user.campusId ?? '',
      active: user.active,
    }));
  }

  saveUser(user: SaveUserPayload, existingId?: string): boolean {
    this.accessSyncFailures = 0;
    const name = user.name.trim();
    const email = user.email.trim().toLocaleLowerCase();
    const profile = this.getProfileById(user.profileId);
    if (!name || !email || !profile) return false;
    const programIds = profile.excludeProgramAndLocal ? [] : [...new Set(user.programIds.filter(Boolean))];
    const campusIds = profile.excludeProgramAndLocal ? [] : [...new Set(user.campusIds.filter(Boolean))];
    if (!profile.excludeProgramAndLocal && (!programIds.length || !campusIds.length)) return false;
    const duplicate = this.users().some((item) => item.email.toLocaleLowerCase() === email && item.id !== existingId);
    if (duplicate) return false;
    const dni = (user.dni ?? '').trim();
    if (dni && (!/^\d{8}$/.test(dni) || this.users().some((item) => item.dni === dni && item.id !== existingId))) return false;

    const id = existingId ?? this.createId('user');
    const saved: AccessUser = { id, name, email, dni, profileId: String(user.profileId), programIds, campusIds, campusId: campusIds[0] ?? '', active: user.active };
    const index = this.customUsers.findIndex((item) => item.id === id);
    if (index >= 0) this.customUsers[index] = saved;
    else this.customUsers.push(saved);
    this.writeStorage(this.userStorageKey, this.customUsers);
    this.revision.update((revision) => revision + 1);
    return true;
  }

  setUserState(id: string, payload: SetUserStatePayload): void {
    this.accessSyncFailures = 0;
    if (!this.customUsers.some((item) => item.id === id)) return;
    this.customUsers = this.customUsers.map((item) => item.id === id ? { ...item, active: payload.active } : item);
    this.writeStorage(this.userStorageKey, this.customUsers);
    this.revision.update((revision) => revision + 1);
  }

  deleteUser(id: string): void {
    this.accessSyncFailures = 0;
    this.customUsers = this.customUsers.filter((item) => item.id !== id);
    this.writeStorage(this.userStorageKey, this.customUsers);
    this.revision.update((revision) => revision + 1);
  }

  menuFor(profile: string, defaultMenu: NavSection[]): NavSection[] {
    this.revision();
    if (this.isMasterProfile(profile)) return this.dedupeSections(this.fullAccessMenu(true));
    this.ensureCatalogSections(defaultMenu);
    const menuProfile = profile === 'coordinador' || profile === 'escuela' ? 'escuela' : profile;
    const menu = this.customMenus[profile] ?? this.customMenus[menuProfile] ?? this.runtimeDefaultMenus[profile] ?? this.runtimeDefaultMenus[menuProfile] ?? defaultProfileMenus[menuProfile] ?? defaultMenu;
    this.ensureCatalogSections(menu);
    return this.dedupeSections(this.synchronizeMenu(menu));
  }

  navigationFor(profile: string, defaultMenu: NavSection[]): NavSection[] {
    this.revision();
    if (this.isMasterProfile(profile)) return this.dedupeSections(this.fullAccessMenu(true));
    this.ensureCatalogSections(defaultMenu);
    const menuProfile = profile === 'coordinador' || profile === 'escuela' ? 'escuela' : profile;
    const menu = this.customMenus[profile] ?? this.customMenus[menuProfile] ?? defaultMenu;
    return this.dedupeSections(this.synchronizeMenu(menu));
  }

  registerNavigationDefaults(menus: Record<string, NavSection[]>): void {
    this.runtimeDefaultMenus = { ...this.runtimeDefaultMenus, ...this.clone(menus) };
    this.migrateRequirementRoutes();
    this.removeRetiredMaintenanceRoutes();
    this.migrateLegacyRevisionsRoute();
    this.unifyManagementSection();
    for (const sections of Object.values(menus)) this.ensureCatalogSections(sections);
    this.synchronizeTesistaCatalogSection();
    this.ensureTesistaProposalAssignment();
    this.ensureTesistaCatalogHierarchy();
    this.ensureAcademicConfigurationHierarchy();
    this.ensureAdministratorAssignments();
    this.ensureAlertMenuAssignments(menus);
    this.migrateAdminConfigurationHierarchy(menus);
  }

  isMasterProfile(profileId: string | null | undefined): boolean {
    if (!profileId) return false;
    const id = profileId.trim().toLocaleLowerCase();
    if (id === 'administrativo') return true;
    return profileOptions.some((profile) => profile.key === id && this.normalize(profile.label) === 'administrador maestro');
  }

  hasFullAccess(profileId: string | null | undefined): boolean { return this.isMasterProfile(profileId); }
  isProfileUsable(profileId: string): boolean { return this.isMasterProfile(profileId) || this.isProfileActive(profileId); }

  canAccessPath(profileId: string, path: string): boolean {
    if (this.isMasterProfile(profileId)) return true;
    if (!this.isProfileActive(profileId)) return false;
    const normalized = this.normalizeRoutePath(path);
    const expectedPath = normalized === '/configuracion/menu-perfiles' ? '/configuracion/menu' : normalized;
    const defaults = this.runtimeDefaultMenus[profileId] ?? defaultProfileMenus[profileId] ?? [];
    const paths = this.flattenMenu(this.menuFor(profileId, defaults)).map((item) => this.normalizeRoutePath(item.path));
    // Dato heredado: quien aún tenga /revisiones en su menú accede a la bandeja única.
    if (expectedPath === '/bandeja-solicitudes' && paths.includes('/revisiones')) return true;
    return paths.includes(expectedPath);
  }

  /** Perfil con la acción "Asignar revisor" habilitada en la bandeja (coordinación); el maestro siempre puede. */
  canAssignReviewer(profileId: string): boolean {
    return this.canPerform(profileId, '/bandeja-solicitudes', 'asignar-revisor');
  }

  /** Perfil de docente revisor: solo ve en la bandeja los expedientes donde está designado. */
  isReviewerProfile(profileId: string): boolean {
    if (this.isMasterProfile(profileId)) return false;
    return profileId === 'revisor' || this.normalize(this.getProfileById(profileId)?.name ?? '').includes('revisor');
  }

  /** Designación activa y vigente como revisor del expediente, con motivo igual al nombre del perfil. */
  isDesignatedReviewer(profileId: string, email: string, record: ExpedienteAccessRecord): boolean {
    const profile = this.getProfileById(profileId);
    if (!profile?.active || !this.normalize(profile.name).includes('revisor')) return false;
    const user = this.users().find((item) => item.active && item.profileId === profileId && item.email.toLocaleLowerCase() === email.trim().toLocaleLowerCase());
    return this.hasDesignationAccess(profile, user, record);
  }

  /** Habilita "Revisar": perfil maestro, o revisor designado en el expediente con la acción habilitada para su perfil. */
  canReviewProposal(profileId: string, email: string, record: ExpedienteAccessRecord): boolean {
    if (this.isMasterProfile(profileId)) return true;
    return this.isDesignatedReviewer(profileId, email, record) && this.canPerform(profileId, '/bandeja-solicitudes', 'revisar');
  }

  firstAccessiblePath(profileId: string): string | null {
    if (this.isMasterProfile(profileId)) return '/home';
    const defaults = this.runtimeDefaultMenus[profileId] ?? defaultProfileMenus[profileId] ?? [];
    return this.flattenMenu(this.menuFor(profileId, defaults)).find((item) => item.active !== false)?.path ?? null;
  }

  canPerform(profileId: string, path: string, actionId: string): boolean {
    if (this.isMasterProfile(profileId)) return true;
    if (!this.canAccessPath(profileId, path)) return false;
    const normalizedPath = this.normalizeRoutePath(path);
    const actionPaths = path.includes('?') ? [path.split('#', 1)[0], normalizedPath] : [normalizedPath];
    return actionPaths.some((actionPath) => this.menuActions(profileId, actionPath).some((permission) => permission.id === actionId && permission.enabled));
  }

  directoryGroups(profileId: string): string[] {
    return (this.getProfileById(profileId)?.identifierAd ?? '').split(/[;,]/).map((value) => value.trim().toLocaleLowerCase()).filter(Boolean);
  }

  matchesDirectoryGroups(profileId: string, groups: string[]): boolean {
    const canonical = (value: string) => {
      const group = this.normalize(value);
      if (['estudiantes-upsjb', 'estudiantes-uspjsb'].includes(group)) return 'estudiantes-upsjb';
      if (['docentes-upsjb', 'docentes-upsajb'].includes(group)) return 'docentes-upsjb';
      return group;
    };
    const required = this.directoryGroups(profileId).map(canonical);
    const actual = groups.map(canonical);
    return required.length > 0 && actual.some((group) => required.includes(group));
  }

  /**
   * Permiso por designación: solo se habilita si la designación está activa, vigente, es del expediente
   * y su motivo (rol docente) coincide con la descripción del perfil del usuario (comparación normalizada).
   * Los usuarios sin designación se rigen únicamente por el mantenimiento de usuarios.
   */
  designationMatchesProfile(motive: string, profile: Pick<AccessProfile, 'name'>): boolean {
    const normalized = this.normalize(motive);
    const name = this.normalize(profile.name);
    // Los roles de SATT.API se llaman "Docente revisor"/"Docente asesor"; el motivo de la designación, "Revisor"/"Asesor".
    return !!normalized && (normalized === name || `docente ${normalized}` === name);
  }

  private hasDesignationAccess(profile: AccessProfile, user: AccessUser | undefined, record: ExpedienteAccessRecord): boolean {
    const dni = user?.dni?.trim();
    if (!dni || !record.id) return false;
    const today = new Date().toISOString().slice(0, 10);
    return this.designations.activeDesignations().some((item) =>
      item.active && item.dni === dni && item.assignments.some((assignment) => assignment.expedienteId === record.id)
      && item.startDate <= today && (!item.endDate || item.endDate >= today)
      && this.designationMatchesProfile(item.roleName, profile));
  }

  canAccessExpediente(profileId: string, email: string, record: ExpedienteAccessRecord, displayName = ''): boolean {
    if (this.isMasterProfile(profileId)) return true;
    const profile = this.getProfileById(profileId);
    if (!profile?.active) return false;
    const normalizedEmail = email.trim().toLocaleLowerCase();
    const user = this.users().find((item) => item.active && item.profileId === profileId && item.email.toLocaleLowerCase() === normalizedEmail);
    if (this.hasDesignationAccess(profile, user, record)) return true;
    if (profile.assignmentScope === 'per-expediente') {
      const assignedNames = [
        ...(record.assignedEmails ?? []), record.ownerEmail ?? '', record.advisorAssigned ?? '',
        record.reviewerAssigned ?? '', ...(Array.isArray(record.juryAssigned) ? record.juryAssigned : [record.juryAssigned ?? '']),
      ].map((value) => this.normalize(value).replace(/^(dr|dra|mg|ing|lic|msc|phd)\.?\s+/, ''));
      const normalizedEmail = this.normalize(email).replace(/^(dr|dra|mg|ing|lic|msc|phd)\.?\s+/, '');
      return assignedNames.includes(this.normalize(email))
        || assignedNames.includes(normalizedEmail)
        || (!!displayName && assignedNames.includes(this.normalize(displayName).replace(/^(dr|dra|mg|ing|lic|msc|phd)\.?\s+/, '')))
        || (!!user && assignedNames.includes(this.normalize(user.name).replace(/^(dr|dra|mg|ing|lic|msc|phd)\.?\s+/, '')));
    }
    if (profile.excludeProgramAndLocal) return true;
    if (!user) return false;
    const career = this.programCatalog().find((item) => user.programIds.includes(item.id));
    const campus = this.campusCatalog().find((item) => user.campusIds.includes(item.id));
    const programMatches = [record.programId, record.careerId].some((id) => !!id && user.programIds.includes(id))
      || (!!career && !!record.researchFaculty && this.normalize(career.facultyName) === this.normalize(record.researchFaculty));
    const localMatches = (!!record.campusId && user.campusIds.includes(record.campusId))
      || (!!record.localId && user.campusIds.includes(record.localId))
      || (!!campus && !!record.researchCampus && [campus.name, campus.branch].some((name) => !!name && this.normalize(name) === this.normalize(record.researchCampus!)));
    return programMatches && localMatches;
  }

  menuCatalog(): MenuCatalogEntry[] {
    this.revision();
    return this.customMenuCatalog.map((entry) => {
      let active = entry.item.active !== false;
      let parent = this.menuParent(entry);
      const visited = new Set<string>();
      while (parent && !visited.has(parent.id)) {
        visited.add(parent.id);
        if (!parent || parent.item.active === false) { active = false; break; }
        parent = this.menuParent(parent);
      }
      return { ...entry, effectiveActive: active };
    });
  }

  menuDatabaseRecord(id: string): MenuDatabaseRecord | undefined {
    const entry = this.customMenuCatalog.find((item) => item.id === id);
    if (!entry) return undefined;
    const parent = this.menuParent(entry);
    const query = new URLSearchParams(Object.entries(entry.item.queryParams ?? {}).sort(([left], [right]) => left.localeCompare(right))).toString();
    return {
      idMenu: entry.id,
      idMenuPadre: parent?.id ?? null,
      descripcion: entry.item.label,
      tipoMenu: entry.menuType,
      ubicacion: entry.location,
      ruta: query ? `${entry.item.path}?${query}` : entry.item.path,
      icono: entry.item.icon,
      orden: entry.order,
      esExpandible: entry.expandable,
      visible: entry.item.visible !== false,
      activo: entry.item.active !== false,
      fechaCreacion: entry.createdAt,
      usuarioCreacion: entry.createdBy,
      fechaModificacion: entry.modifiedAt,
      usuarioModificacion: entry.modifiedBy,
    };
  }

  saveMenuCatalogEntry(payload: SaveMenuCatalogPayload): boolean {
    const label = payload.item.label.trim();
    const path = this.normalizeMenuPath(payload.item.path);
    const icon = payload.item.icon.trim();
    if (!label || !icon || !path || !Number.isFinite(payload.order)) return false;
    const query = new URLSearchParams(Object.entries(payload.item.queryParams ?? {}).sort(([left], [right]) => left.localeCompare(right))).toString();
    if ((query ? `${path}?${query}` : path).length > 100) return false;
    this.menuSyncFailures = 0;
    const identity = this.menuIdentity({ ...payload.item, path });
    if (this.customMenuCatalog.some((entry) => entry.id !== payload.id && this.menuIdentity(entry.item) === identity)) return false;
    const parent = payload.parentId
      ? this.customMenuCatalog.find((entry) => entry.id === payload.parentId)
      : payload.parentPath
        ? this.customMenuCatalog.find((entry) => entry.item.path === payload.parentPath)
      : undefined;
    if ((payload.parentPath || payload.parentId) && (!parent || parent.id === payload.id)) return false;
    if (payload.menuType === 'PRINCIPAL' ? !!parent : !parent) return false;
    if (parent && parent.location !== payload.location) return false;
    if (parent && (parent.menuType === 'OPCION' || !parent.expandable)) return false;

    const prior = payload.id ? this.customMenuCatalog.find((entry) => entry.id === payload.id) : undefined;
    if (payload.id && !prior) return false;
    if (parent && this.catalogDepth(parent) >= 5) return false;
    if (prior && parent && this.catalogDescendsFrom(parent, prior.id)) return false;
    const hasChildren = !!prior && this.customMenuCatalog.some((entry) => this.menuParent(entry)?.id === prior.id);
    if (hasChildren && this.customMenuCatalog.some((entry) => this.menuParent(entry)?.id === prior?.id && entry.location !== payload.location)) return false;
    if ((payload.menuType === 'OPCION' || !payload.expandable) && hasChildren) return false;
    if (payload.menuType === 'OPCION' && payload.expandable) return false;
    const entry: MenuCatalogEntry = {
      id: prior?.id ?? this.createMenuId(),
      sectionTitle: payload.sectionTitle.trim() || 'NAVEGACIÓN',
      item: { ...(prior?.item ?? {}), ...payload.item, label, icon, path, active: payload.item.active !== false, visible: payload.item.visible !== false, children: undefined },
      ...(payload.parentPath ? { parentPath: payload.parentPath } : {}),
      ...(parent ? { parentPath: parent.item.path, parentId: parent.id } : {}),
      menuType: payload.menuType,
      expandable: payload.expandable,
      location: payload.location,
      order: Math.max(0, Math.trunc(payload.order)),
      createdAt: prior ? prior.createdAt : new Date().toISOString(),
      createdBy: prior ? prior.createdBy : null,
      modifiedAt: prior ? new Date().toISOString() : null,
      modifiedBy: null,
      aliases: [...new Set([...(prior?.aliases ?? []), ...(prior ? [prior.item.path] : []), path])],
    };
    if (prior) this.customMenuCatalog = this.customMenuCatalog.map((value) => value.id === prior.id ? entry : value);
    else this.customMenuCatalog = [...this.customMenuCatalog, entry];
    if (prior && prior.item.path !== path) {
      this.customMenuCatalog = this.customMenuCatalog.map((value) => value.parentPath === prior.item.path ? { ...value, parentPath: path } : value);
      this.migrateAssignedPath(prior.item.path, path);
    }
    this.persistMenuCatalog();
    return true;
  }

  setMenuCatalogState(id: string, active: boolean): void {
    this.menuSyncFailures = 0;
    this.customMenuCatalog = this.customMenuCatalog.map((entry) => entry.id === id
      ? { ...entry, item: { ...entry.item, active }, modifiedAt: new Date().toISOString(), modifiedBy: null }
      : entry);
    this.persistMenuCatalog();
  }

  deleteMenuCatalogEntry(id: string): DeleteMenuCatalogResult {
    const entry = this.customMenuCatalog.find((value) => value.id === id);
    if (!entry) return 'missing';
    if (this.customMenuCatalog.some((value) => value.id !== entry.id && this.menuParent(value)?.id === entry.id)) return 'has-children';
    const assigned = [
      ...Object.values(this.customMenus),
      ...Object.values(defaultProfileMenus),
    ].some((sections) => this.containsMenuPath(sections, entry.item.path));
    if (assigned) return 'assigned';
    // SATT.API no borra menús (DELETE = ACTIVO 0): un menú ya guardado se inactiva y conserva su registro.
    if (this.serverMenus.has(id)) {
      this.setMenuCatalogState(id, false);
      return 'deactivated';
    }
    this.customMenuCatalog = this.customMenuCatalog.filter((value) => value.id !== id);
    this.persistMenuCatalog();
    return 'deleted';
  }

  saveMenu(profile: string, sections: NavSection[]): void {
    this.accessSyncFailures = 0;
    this.customMenus[profile] = JSON.parse(JSON.stringify(sections)) as NavSection[];
    this.writeStorage(this.menuStorageKey, this.customMenus);
    this.revision.update((revision) => revision + 1);
  }

  assignProfileMenu(payload: AssignProfileMenuPayload): void { this.saveMenu(payload.profileId, payload.sections); }

  resetMenu(profile: string): void {
    this.accessSyncFailures = 0;
    if (this.isMasterProfile(profile)) return;
    delete this.customMenus[profile];
    if (profile === 'coordinador' || profile === 'escuela') delete this.customMenus[profile === 'coordinador' ? 'escuela' : 'coordinador'];
    this.writeStorage(this.menuStorageKey, this.customMenus);
    this.revision.update((revision) => revision + 1);
  }

  menuActions(profileId: string, menuPath: string): AccessActionPermission[] {
    this.revision();
    const isAlertMenu = this.normalizeRoutePath(menuPath) === '/alertas';
    const isInboxMenu = this.normalizeRoutePath(menuPath) === '/bandeja-solicitudes';
    const catalog = this.buttons.items();
    const actions = MENU_ACTIONS.filter((action) => action.id === 'notificar'
      ? isAlertMenu
      : action.id in INBOX_ACTION_DEFAULTS ? isInboxMenu : true)
      // Solo se ofrecen acciones cuyo botón existe y está activo en `/configuracion/botones`; el rótulo es el del catálogo.
      .flatMap((action) => {
        if (!catalog) return [action];
        const names = (ACTION_BUTTONS[action.id] ?? [action.label]).map((name) => this.normalize(name));
        const button = catalog.find((entry) => entry.active && names.includes(this.normalize(entry.description)));
        return button ? [{ ...action, label: button.description }] : [];
      });
    if (this.isMasterProfile(profileId) && profileId !== 'administrativo') {
      return actions.map((action) => ({ ...action, enabled: true }));
    }
    const saved = this.customMenuActions[profileId]?.[menuPath] ?? {};
    return actions.map((action) => ({
      ...action,
      enabled: action.id === 'notificar' && profileId === 'tesista'
        ? false
        : saved[action.id] ?? this.defaultActionEnabled(profileId, action.id),
    }));
  }

  /** Valor de una acción sin registro en ROL_BOTON: notificar para todos salvo Tesista, bandeja según perfil, todo para el administrador. */
  private defaultActionEnabled(profileId: string, actionId: string): boolean {
    if (actionId === 'notificar') return profileId !== 'tesista';
    if (profileId === 'administrativo') return true;
    return INBOX_ACTION_DEFAULTS[actionId]?.includes(profileId) ?? false;
  }

  setMenuAction(payload: SetMenuActionPayload): void {
    this.accessSyncFailures = 0;
    const profile = this.customMenuActions[payload.profileId] ?? {};
    profile[payload.menuPath] = { ...(profile[payload.menuPath] ?? {}), [payload.actionId]: payload.enabled };
    this.customMenuActions[payload.profileId] = profile;
    this.writeStorage(this.menuActionStorageKey, this.customMenuActions);
    this.revision.update((revision) => revision + 1);
  }

  private normalizeProfile(value: Partial<AccessProfile> & Pick<AccessProfile, 'id' | 'name' | 'active'>): AccessProfile {
    return { ...this.profileDefaults(String(value.id), value.name), ...value, id: String(value.id), name: value.name, description: value.description ?? '', identifierAd: value.identifierAd ?? this.defaultAdIdentifier(String(value.id)), excludeProgramAndLocal: value.excludeProgramAndLocal ?? this.isExpedienteAssigned(String(value.id)), assignmentScope: value.assignmentScope ?? this.defaultAssignmentScope(String(value.id)), active: value.active, system: false };
  }

  private migrateMenuCatalog(): MenuCatalogEntry[] {
    const entries = new Map<string, MenuCatalogEntry>();
    const allMenus = [...Object.values(this.customMenus), ...Object.values(defaultProfileMenus)];
    const add = (section: NavSection, value: NavItem, parent?: NavItem): void => {
      const legacyPath = value.path === '/configuracion/menu-perfiles' ? value.path : undefined;
      const path = legacyPath ? '/configuracion/menu' : value.path;
      const normalized = legacyPath ? { ...value, label: 'Menús', path } : value;
      const identity = this.menuIdentity(normalized);
      const existing = entries.get(identity);
      if (!existing) {
        const parentIdentity = parent ? this.menuIdentity(parent) : undefined;
        entries.set(identity, {
          id: `menu:${identity}`,
          sectionTitle: section.title,
          item: { ...normalized, children: undefined },
          ...(parent ? { parentPath: parent.path === '/configuracion/menu-perfiles' ? '/configuracion/menu' : parent.path, parentId: parentIdentity ? `menu:${parentIdentity}` : undefined } : {}),
          menuType: !parent ? 'PRINCIPAL' : value.children?.length ? 'SUBMENU' : 'OPCION',
          expandable: !parent || !!value.children?.length,
          location: 'LATERAL',
          order: entries.size,
          createdAt: null,
          createdBy: null,
          modifiedAt: null,
          modifiedBy: null,
          aliases: legacyPath ? [legacyPath, path] : [path],
        });
      } else if (legacyPath) existing.aliases = [...new Set([...existing.aliases, legacyPath])];
      for (const child of value.children ?? []) add(section, child, value);
    };
    for (const sections of allMenus) for (const section of sections) for (const item of section.items) add(section, item);
    const migrated = [...entries.values()];
    this.customMenuCatalog = migrated;
    this.persistMenuCatalog();
    return migrated;
  }
  /** activeOnly: para la navegación se omiten los menús inactivos (y, con ellos, sus submenús). */
  private fullAccessMenu(activeOnly = false): NavSection[] {
    const groups = new Map<string, NavSection['items']>();
    const roots = this.customMenuCatalog.filter((entry) => !entry.parentId && !entry.parentPath && (!activeOnly || entry.item.active !== false))
      .sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label));
    const buildItem = (entry: MenuCatalogEntry, depth: number): NavSection['items'][number] => ({
      ...entry.item,
      active: entry.item.active !== false,
      visible: entry.item.visible !== false,
      children: depth < 5 && entry.expandable ? this.customMenuCatalog.filter((child) => child.id !== entry.id && this.isDirectChild(child, entry))
        .filter((child) => child.item.visible !== false && child.location === 'LATERAL' && (!activeOnly || child.item.active !== false))
        .sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label))
        .map((child) => buildItem(child, depth + 1)) : [],
    });
    for (const entry of roots.filter((item) => item.location === 'LATERAL' && item.item.visible !== false)) {
      const items = groups.get(entry.sectionTitle) ?? [];
      items.push(buildItem(entry, 1));
      groups.set(entry.sectionTitle, items);
    }
    return [...groups].map(([title, items]) => ({ title, items }));
  }

  private migrateAdminConfigurationHierarchy(menus: Record<string, NavSection[]>): void {
    if (this.readStorage<boolean>(this.adminConfigHierarchyKey, false)) return;
    const adminSections = menus['administrativo'] ?? [];
    const parentSection = adminSections.find((section) => section.items.some((item) => item.path === '/configuracion'));
    const parent = parentSection?.items.find((item) => item.path === '/configuracion');
    if (parentSection && parent?.children?.length) {
      const childPaths = new Set(parent.children.map((item) => item.path));
      this.customMenuCatalog = this.customMenuCatalog.map((entry) => childPaths.has(entry.item.path)
        ? { ...entry, parentPath: parent.path, sectionTitle: parentSection.title }
        : entry);
      this.persistMenuCatalog();
    }
    this.writeStorage(this.adminConfigHierarchyKey, true);
  }

  private flattenMenu(sections: NavSection[]): NavSection['items'] {
    const flatten = (items: NavSection['items'][number][]): NavSection['items'] => items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
    return sections.flatMap((section) => flatten(section.items));
  }

  private catalogDepth(entry: MenuCatalogEntry, visited = new Set<string>()): number {
    if ((!entry.parentId && !entry.parentPath) || visited.has(entry.id)) return 1;
    visited.add(entry.id);
    const parent = this.menuParent(entry);
    return parent ? 1 + this.catalogDepth(parent, visited) : 1;
  }

  private catalogDescendsFrom(entry: MenuCatalogEntry, ancestorId: string, visited = new Set<string>()): boolean {
    if ((!entry.parentId && !entry.parentPath) || visited.has(entry.id)) return false;
    visited.add(entry.id);
    const parent = this.menuParent(entry);
    return parent ? parent.id === ancestorId || this.catalogDescendsFrom(parent, ancestorId, visited) : false;
  }

  private menuParent(entry: MenuCatalogEntry): MenuCatalogEntry | undefined {
    return entry.parentId ? this.customMenuCatalog.find((candidate) => candidate.id === entry.parentId)
      : entry.parentPath ? this.customMenuCatalog.find((candidate) => candidate.item.path === entry.parentPath) : undefined;
  }
  private isDirectChild(entry: MenuCatalogEntry, parent: MenuCatalogEntry): boolean {
    return entry.parentId ? entry.parentId === parent.id : !parent.parentId && entry.parentPath === parent.item.path;
  }

  private normalizeRoutePath(value: string): string {
    const path = value.split(/[?#]/, 1)[0].trim();
    return `/${path.replace(/^\/+/, '').replace(/\/{2,}/g, '/')}`.replace(/\/$/, '') || '/';
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim().replace(/\s+/g, ' ');
  }

  private clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }

  private synchronizeMenu(sections: NavSection[]): NavSection[] {
    const catalog = this.customMenuCatalog;
    const byIdentity = new Map<string, MenuCatalogEntry>();
    for (const entry of catalog) byIdentity.set(this.menuIdentity(entry.item), entry);
    const selected = new Map<string, NavSection['items'][number]>();
    const addAssigned = (item: NavSection['items'][number]): void => {
      const identity = this.menuIdentity(item);
      const entry = byIdentity.get(identity);
      if (!entry || entry.item.active === false || entry.item.visible === false || entry.location !== 'LATERAL') return;
      if (entry.parentPath || entry.parentId) {
        const parent = entry.parentId ? catalog.find((candidate) => candidate.id === entry.parentId) : catalog.find((candidate) => !candidate.parentPath && candidate.item.path === entry.parentPath);
        if (!parent || parent.item.active === false) return;
        const parentIdentity = this.menuIdentity(parent.item);
        if (!selected.has(parentIdentity)) addAssigned(parent.item);
      }
      selected.set(identity, { ...item, ...entry.item, path: entry.item.path, children: undefined });
    };
    const addTree = (item: NavSection['items'][number]): void => {
      addAssigned(item);
      for (const child of item.children ?? []) addTree(child);
    };
    for (const section of sections) for (const item of section.items) addTree(item);

    const groups = new Map<string, NavSection['items']>();
    const buildChildren = (entry: MenuCatalogEntry): NavSection['items'] => entry.expandable ? catalog
      .filter((child) => child.id !== entry.id && child.location === 'LATERAL' && child.item.visible !== false && this.isDirectChild(child, entry) && selected.has(this.menuIdentity(child.item)) && child.item.active !== false)
      .sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label))
      .map((child) => ({ ...selected.get(this.menuIdentity(child.item))!, children: buildChildren(child) })) : [];
    const roots = catalog.filter((entry) => !entry.parentId && !entry.parentPath && entry.location === 'LATERAL' && entry.item.visible !== false && selected.has(this.menuIdentity(entry.item)) && entry.item.active !== false)
      .sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label));
    for (const entry of roots) {
      const saved = selected.get(this.menuIdentity(entry.item))!;
      const children = buildChildren(entry);
      const items = groups.get(entry.sectionTitle) ?? [];
      items.push({ ...saved, children });
      groups.set(entry.sectionTitle, items);
    }
    const result = [...groups].map(([title, items]) => ({ title, items }));
    return result.sort((a, b) => {
      const firstA = Math.min(...a.items.map((item) => byIdentity.get(this.menuIdentity(item))?.order ?? Number.MAX_SAFE_INTEGER));
      const firstB = Math.min(...b.items.map((item) => byIdentity.get(this.menuIdentity(item))?.order ?? Number.MAX_SAFE_INTEGER));
      return firstA - firstB || a.title.localeCompare(b.title);
    });
  }

  private migrateAssignedPath(oldPath: string, newPath: string): void {
    const replaceItem = (item: NavItem): NavItem => ({
      ...item,
      path: item.path === oldPath ? newPath : item.path,
      children: item.children?.map(replaceItem),
    });
    const replace = (sections: NavSection[]) => sections.map((section) => ({
      ...section,
      items: section.items.map(replaceItem),
    }));
    for (const [profile, sections] of Object.entries(this.customMenus)) this.customMenus[profile] = replace(sections);
    const actions: typeof this.customMenuActions = {};
    for (const [profileId, byPath] of Object.entries(this.customMenuActions)) {
      actions[profileId] = { ...byPath };
      if (byPath[oldPath]) {
        actions[profileId][newPath] = { ...byPath[newPath], ...byPath[oldPath] };
        delete actions[profileId][oldPath];
      }
    }
    this.customMenuActions = actions;
    this.writeStorage(this.menuStorageKey, this.customMenus);
    this.writeStorage(this.menuActionStorageKey, this.customMenuActions);
  }

  /** Quita de la barra lateral opciones repetidas (misma ruta o misma etiqueta en el mismo nivel) y secciones vacías o con el mismo título. */
  private dedupeSections(sections: NavSection[]): NavSection[] {
    const seen = new Set<string>();
    const identityOf = (item: NavItem): string => this.menuIdentity({ ...item, path: item.path === '/inicio' ? '/home' : item.path });
    const clean = (items: NavItem[]): NavItem[] => {
      const labels = new Set<string>();
      return items.flatMap((item) => {
        const identity = identityOf(item);
        const label = this.normalize(item.label);
        if (seen.has(identity) || labels.has(label)) return [];
        seen.add(identity);
        labels.add(label);
        return [item.children ? { ...item, children: clean(item.children) } : item];
      });
    };
    const bySection = new Map<string, NavSection>();
    for (const section of sections) {
      const key = this.normalize(section.title);
      const items = clean(section.items);
      const known = bySection.get(key);
      if (known) known.items = [...known.items, ...items];
      else bySection.set(key, { ...section, items });
    }
    return [...bySection.values()].filter((section) => section.items.length > 0);
  }

  /**
   * Unifica en "GESTIÓN" las secciones por rol (Asesoría, Revisión, Coordinación, Escuela Profesional, etc.) y deduplica
   * `/inicio` con `/home`, en menús, acciones y catálogo guardados. Idempotente: corre en cada carga y escribe solo si cambia algo.
   */
  private unifyManagementSection(): void {
    const title = 'GESTIÓN';
    const legacyTitles = new Set(['asesoria', 'revision', 'sustentacion', 'grados y titulos', 'coordinacion', 'principal', 'gestion academica', 'revision academica', 'evaluacion', 'escuela profesional', 'direccion de grados y titulos', 'administracion y control master']);
    const isLegacyTitle = (value: string): boolean => legacyTitles.has(this.normalize(value));
    const homePath = '/home';
    const required: NavItem[] = [
      { label: 'Mi panel', icon: 'dashboard', path: homePath, isMain: true },
      { label: 'Bandeja de solicitudes', icon: 'inbox', path: '/bandeja-solicitudes' },
      { label: 'Documentos', icon: 'file', path: '/documentos' },
    ];
    const managementProfiles = ['asesor', 'revisor', 'jurado', 'grados', 'coordinador', 'escuela'];
    const fixItem = (item: NavItem): NavItem => {
      const path = item.path === '/inicio' ? homePath : item.path;
      return { ...item, path, label: path === homePath ? 'Mi panel' : item.label, children: item.children?.map(fixItem) };
    };
    let menusChanged = false;
    for (const [profile, sections] of Object.entries(this.customMenus)) {
      const merged: NavSection[] = [];
      for (const section of sections) {
        const sectionTitle = isLegacyTitle(section.title) ? title : section.title;
        const items = section.items.map(fixItem);
        const known = merged.find((candidate) => this.normalize(candidate.title) === this.normalize(sectionTitle));
        if (known) known.items = [...known.items, ...items]; else merged.push({ ...section, title: sectionTitle, items });
      }
      if (managementProfiles.includes(profile)) {
        const present = new Set(this.flattenMenu(merged).map((item) => this.menuIdentity(item)));
        const management = merged.find((section) => section.title === title) ?? (() => { const created: NavSection = { title, items: [] }; merged.unshift(created); return created; })();
        for (const item of required) if (!present.has(this.menuIdentity(item))) management.items.push({ ...item });
      }
      const next = this.dedupeSections(merged);
      if (JSON.stringify(next) !== JSON.stringify(sections)) { this.customMenus[profile] = next; menusChanged = true; }
    }
    for (const byPath of Object.values(this.customMenuActions)) {
      if (!byPath['/inicio']) continue;
      byPath[homePath] = { ...byPath['/inicio'], ...byPath[homePath] };
      delete byPath['/inicio'];
      menusChanged = true;
    }
    // Catálogo: mismo título de sección, '/inicio' como '/home' y sin entradas repetidas por ruta.
    const remap = new Map<string, string>();
    const kept = new Map<string, MenuCatalogEntry>();
    const catalog: MenuCatalogEntry[] = [];
    let catalogChanged = false;
    for (const entry of this.customMenuCatalog) {
      const path = entry.item.path === '/inicio' ? homePath : entry.item.path;
      const sectionTitle = isLegacyTitle(entry.sectionTitle) ? title : entry.sectionTitle;
      const item = path === homePath ? { ...entry.item, path, label: 'Mi panel' } : entry.item;
      const next: MenuCatalogEntry = { ...entry, sectionTitle, item, aliases: path !== entry.item.path ? [...new Set([...entry.aliases, entry.item.path, path])] : entry.aliases };
      const identity = this.menuIdentity(next.item);
      const existing = kept.get(identity);
      if (existing) { remap.set(entry.id, existing.id); existing.aliases = [...new Set([...existing.aliases, ...next.aliases])]; catalogChanged = true; continue; }
      kept.set(identity, next);
      catalog.push(next);
      if (sectionTitle !== entry.sectionTitle || path !== entry.item.path || item.label !== entry.item.label) catalogChanged = true;
    }
    if (catalogChanged) {
      this.customMenuCatalog = catalog.map((entry) => entry.parentId && remap.has(entry.parentId) ? { ...entry, parentId: remap.get(entry.parentId) } : entry);
      this.persistMenuCatalog();
    }
    if (menusChanged) {
      this.writeStorage(this.menuStorageKey, this.customMenus);
      this.writeStorage(this.menuActionStorageKey, this.customMenuActions);
    }
  }

  /** Unifica `/revisiones` (y la pestaña `?tab=revisiones` de una versión previa) en la bandeja única, sin duplicar entradas. */
  private migrateLegacyRevisionsRoute(): void {
    const oldPath = '/revisiones';
    const newPath = '/bandeja-solicitudes';
    const isLegacy = (item: NavItem): boolean => item.path === oldPath || (item.path === newPath && item.queryParams?.['tab'] === 'revisiones');
    const unify = (items: NavItem[]): NavItem[] => {
      const result: NavItem[] = [];
      let hasInbox = items.some((item) => item.path === newPath && !isLegacy(item));
      for (const item of items) {
        const children = item.children ? unify(item.children) : undefined;
        if (!isLegacy(item)) { result.push({ ...item, children }); continue; }
        if (hasInbox) continue;
        hasInbox = true;
        const { queryParams: _omit, ...rest } = item;
        result.push({ ...rest, label: 'Bandeja de solicitudes', icon: 'inbox', path: newPath, children });
      }
      return result;
    };
    let changed = false;
    for (const [profile, sections] of Object.entries(this.customMenus)) {
      const next = sections.map((section) => ({ ...section, items: unify(section.items) }));
      if (JSON.stringify(next) !== JSON.stringify(sections)) { this.customMenus[profile] = next; changed = true; }
    }
    for (const byPath of Object.values(this.customMenuActions)) {
      if (!byPath[oldPath]) continue;
      byPath[newPath] = { ...byPath[oldPath], ...byPath[newPath] };
      delete byPath[oldPath];
      changed = true;
    }
    const keep = this.customMenuCatalog.find((entry) => entry.item.path === newPath && !isLegacy(entry.item));
    const catalog: typeof this.customMenuCatalog = [];
    let catalogChanged = false;
    for (const entry of this.customMenuCatalog) {
      if (!isLegacy(entry.item)) { catalog.push(entry); continue; }
      catalogChanged = true;
      if (keep || catalog.some((item) => item.item.path === newPath)) continue;
      const { queryParams: _omit, ...rest } = entry.item;
      catalog.push({ ...entry, item: { ...rest, label: 'Bandeja de solicitudes', icon: 'inbox', path: newPath }, aliases: [...new Set([...entry.aliases, oldPath])] });
    }
    if (keep && catalogChanged) keep.aliases = [...new Set([...keep.aliases, oldPath])];
    if (catalogChanged) this.customMenuCatalog = catalog;
    if (changed) {
      this.writeStorage(this.menuStorageKey, this.customMenus);
      this.writeStorage(this.menuActionStorageKey, this.customMenuActions);
    }
    if (catalogChanged) this.persistMenuCatalog();
  }

  private migrateRequirementRoutes(): void {
    const mappings: Array<[string, string, string, string]> = [
      ['/configuracion/requisitos-etapa', '/configuracion/requisitos', 'Requisitos', 'clipboard'],
      ['/configuracion/formatos-oficiales', '/configuracion/requisitos', 'Requisitos', 'clipboard'],
    ];
    let catalogChanged = false;
    for (const [oldPath, newPath, label, icon] of mappings) {
      this.migrateAssignedPath(oldPath, newPath);
      const oldEntry = this.customMenuCatalog.find((entry) => entry.item.path === oldPath);
      const newEntry = this.customMenuCatalog.find((entry) => entry.item.path === newPath);
      if (oldEntry && !newEntry) {
        this.customMenuCatalog = this.customMenuCatalog.map((entry) =>
          entry.id === oldEntry.id
            ? {
                ...entry,
                item: {
                  ...entry.item,
                  label,
                  path: newPath,
                  icon,
                  children: undefined,
                },
                aliases: [...new Set([...entry.aliases, oldPath, newPath])],
              }
            : entry,
        );
        catalogChanged = true;
      } else if (oldEntry && newEntry) {
        newEntry.aliases = [...new Set([...newEntry.aliases, ...oldEntry.aliases, oldPath])];
        this.customMenuCatalog = this.customMenuCatalog
          .filter((entry) => entry.id !== oldEntry.id)
          .map((entry) => entry.parentPath === oldPath
            ? { ...entry, parentPath: newPath }
            : entry);
        catalogChanged = true;
      }
    }
    if (catalogChanged) this.persistMenuCatalog();
  }

  private removeRetiredMaintenanceRoutes(): void {
    // Mantenimientos y pantallas retirados: se purgan de menús, catálogo y acciones guardados en el navegador.
    const retiredPaths = new Set([
      '/configuracion/grados-programas',
      '/configuracion/plazos-sla',
      '/configuracion/flujos-propuesta',
      '/configuracion/etapas',
      '/tesistas', '/docentes', '/escuela', '/grados', '/graduacion', '/expediente', '/ciei', '/actas', '/defensa',
    ]);
    const knownActions = new Set(MENU_ACTIONS.map((action) => action.id));
    let changed = false;

    const removeFromItems = (items: NavItem[]): NavItem[] =>
      items
        .filter((item) => !retiredPaths.has(item.path))
        .map((item) => ({
          ...item,
          children: item.children ? removeFromItems(item.children) : undefined,
        }));

    for (const [profileId, sections] of Object.entries(this.customMenus)) {
      const normalized = sections.map((section) => ({
        ...section,
        items: removeFromItems(section.items),
      }));
      if (JSON.stringify(normalized) !== JSON.stringify(sections)) {
        this.customMenus[profileId] = normalized;
        changed = true;
      }
      const actions = this.customMenuActions[profileId];
      if (actions) {
        for (const path of retiredPaths) if (path in actions) { delete actions[path]; changed = true; }
        // Acciones guardadas que ya no existen en el catálogo de acciones.
        for (const [path, saved] of Object.entries(actions)) {
          for (const actionId of Object.keys(saved)) {
            if (!knownActions.has(actionId)) { delete saved[actionId]; changed = true; }
          }
          if (!Object.keys(saved).length) delete actions[path];
        }
      }
    }

    const catalogEntries = this.customMenuCatalog.filter((entry) => !retiredPaths.has(entry.item.path));
    if (catalogEntries.length !== this.customMenuCatalog.length) {
      this.customMenuCatalog = catalogEntries;
      changed = true;
    }

    if (changed) {
      this.writeStorage(this.menuStorageKey, this.customMenus);
      this.writeStorage(this.menuActionStorageKey, this.customMenuActions);
      this.persistMenuCatalog();
    }
  }

  private containsMenuPath(sections: NavSection[], path: string): boolean {
    const contains = (items: NavItem[]): boolean => items.some((item) => item.path === path || contains(item.children ?? []));
    return sections.some((section) => contains(section.items));
  }

  private normalizeMenuPath(value: string): string {
    const trimmed = value.trim();
    if (!trimmed || /[?#\\]/.test(trimmed)) return '';
    return `/${trimmed.replace(/^\/+/, '').replace(/\/{2,}/g, '/')}`.replace(/\/$/, '') || '/';
  }

  /** Ordena el catálogo, avisa a la interfaz y, si ya se cargó de SATT.API, programa la sincronización. */
  private persistMenuCatalog(): void {
    this.customMenuCatalog.sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label));
    this.menuCatalogRevision.update((revision) => revision + 1);
    this.revision.update((revision) => revision + 1);
    this.queueMenuSync();
  }

  private applyServerMenus(rows: MenuApiDto[]): void {
    const meta = this.readStorage<Record<string, MenuLocalMeta>>(this.menuMetaStorageKey, {});
    const defaults = new Map(this.menuDefaults.map((entry) => [this.menuIdentity(entry.item), entry]));
    const entries = rows.map((row): MenuCatalogEntry => {
      const id = String(row.idMenu);
      const { path, queryParams } = this.parseMenuRoute(row.ruta ?? '');
      const item: NavItem = { label: row.descripcion, icon: row.icono || 'file', path, ...(queryParams ? { queryParams } : {}), active: row.activo, visible: row.visible };
      const local = meta[id];
      const fallback = defaults.get(this.menuIdentity(item));
      const isMain = local ? local.isMain === true : fallback?.item.isMain === true;
      return {
        id,
        sectionTitle: local?.sectionTitle ?? fallback?.sectionTitle ?? 'NAVEGACIÓN',
        item: { ...item, ...(isMain ? { isMain: true } : {}) },
        ...(row.idMenuPadre !== null ? { parentId: String(row.idMenuPadre) } : {}),
        menuType: row.tipoMenu,
        expandable: row.esExpandible,
        location: row.ubicacion,
        order: row.orden,
        createdAt: row.fechaCreacion,
        createdBy: null,
        modifiedAt: row.fechaModificacion,
        modifiedBy: null,
        aliases: [...new Set([...(local?.aliases ?? fallback?.aliases ?? []), path])],
      };
    });
    for (const entry of entries) {
      const parent = entry.parentId ? entries.find((candidate) => candidate.id === entry.parentId) : undefined;
      if (parent) entry.parentPath = parent.item.path;
    }
    this.customMenuCatalog = entries;
    this.serverMenus = new Map(entries.map((entry) => [entry.id, JSON.stringify(this.toMenuSaveDto(entry))]));
    this.menuCatalogReady = true;
    this.menuCatalogLoading.set(false);
    this.menuCatalogError.set('');
    try { localStorage.removeItem(this.menuCatalogStorageKey); } catch { /* catálogo antiguo: ya no se usa */ }
    this.persistMenuCatalog();
    // Los menús por perfil y las acciones se enlazan por ID_MENU: se cargan cuando ya existe el catálogo.
    if (!this.accessReady) this.reloadAccessData();
  }

  private failMenuCatalogLoad(error: unknown): void {
    this.menuCatalogLoading.set(false);
    this.menuCatalogError.set(this.menuApiError(error, 'No se pudo cargar el catálogo de menús desde SATT.API.'));
    if (!this.accessReady) {
      this.accessLoading.set(false);
      this.accessError.set(this.menuApiError(error, 'No se pudieron cargar perfiles y usuarios desde SATT.API.'));
    }
  }

  /** Vuelve a leer perfiles, usuarios, menús y acciones por perfil desde SATT.API y descarta los cambios sin guardar. */
  reloadAccessData(): void {
    if (this.accessLoadRunning) return;
    this.accessLoadRunning = true;
    this.accessReady = false;
    this.accessLoading.set(true);
    const get = async <T>(resource: string): Promise<T> => {
      const response = await firstValueFrom(this.http.get<MenuApiResponse<T>>(`${this.apiBase}/${resource}`));
      if (!response.success || response.data === null) throw new Error(response.message || `No se pudo consultar ${resource}.`);
      return response.data;
    };
    Promise.all([
      get<RolApiDto[]>('Rol'), get<UsuarioApiDto[]>('Usuario'), get<UsuarioRolApiDto[]>('UsuarioRol'),
      get<UsuarioCampusApiDto[]>('UsuarioCampus'), get<MenuRolApiDto[]>('MenuRol'), get<RolBotonApiDto[]>('RolBoton'),
      get<BotonApiDto[]>('Boton'), get<ProgramaApiDto[]>('Programa'), get<SedeCampusApiDto[]>('SedeCampus'),
    ]).then(([roles, users, userRoles, userCampus, menuRoles, roleButtons, buttons, programs, campuses]) => {
      this.accessLoadRunning = false;
      this.applyServerAccess({ roles, users, userRoles, userCampus, menuRoles, roleButtons, buttons, programs, campuses });
    }).catch((error: unknown) => {
      this.accessLoadRunning = false;
      this.accessLoading.set(false);
      this.accessError.set(this.menuApiError(error, 'No se pudieron cargar perfiles y usuarios desde SATT.API.'));
    });
  }

  /** Reemplaza perfiles, usuarios, menús por perfil y acciones en memoria por lo guardado en SATT.API. */
  private applyServerAccess(data: AccessApiData): void {
    this.programCatalog.set(data.programs
      .map((item): AccessProgramOption => ({ id: String(item.idPrograma), name: item.nombre, facultyName: item.nombreFacultad ?? '', active: item.activo }))
      .sort((a, b) => a.name.localeCompare(b.name)));
    this.campusCatalog.set(data.campuses.map((item): AccessCampusOption => ({ id: String(item.idCampus), name: item.nombre, branch: item.filial ?? '', active: item.activo })));
    this.buttonIds = new Map();
    this.buttonDescriptions = new Map();
    for (const button of data.buttons) {
      this.buttonDescriptions.set(button.idBoton, button.descripcion);
      const key = this.normalize(button.descripcion);
      if (button.activo && !this.buttonIds.has(key)) this.buttonIds.set(key, button.idBoton);
    }

    // Perfiles = roles.
    const profileByRole = new Map(data.roles.map((role) => [role.idRol, this.profileIdForRole(role.codigo)]));
    this.roleIds = new Map(data.roles.map((role) => [this.profileIdForRole(role.codigo), role.idRol]));
    this.customProfiles = data.roles.map((role): AccessProfile => {
      const id = this.profileIdForRole(role.codigo);
      return {
        id,
        name: role.nombre,
        description: role.descripcion ?? '',
        active: role.activo,
        identifierAd: role.identificadorAd ?? this.defaultAdIdentifier(id),
        excludeProgramAndLocal: role.excluyeProgramaLocal,
        assignmentScope: role.alcanceAsignacion === 'POR_EXPEDIENTE' ? 'per-expediente' : 'school-program-local',
      };
    });

    // Usuarios: perfil = rol activo (USUARIO_ROL); carreras y locales = asignaciones activas (USUARIO_CAMPUS).
    this.serverUserRoles = new Map();
    for (const row of data.userRoles) {
      const roles = this.serverUserRoles.get(String(row.idUsuario)) ?? new Map<number, boolean>();
      roles.set(row.idRol, row.activo);
      this.serverUserRoles.set(String(row.idUsuario), roles);
    }
    this.serverUserCampus = new Map();
    for (const row of data.userCampus) {
      const rows = this.serverUserCampus.get(String(row.idUsuario)) ?? new Map<string, ApiRow>();
      rows.set(`${row.idPrograma}|${row.idCampus}`, { id: row.idUsuarioCampus, activo: row.activo });
      this.serverUserCampus.set(String(row.idUsuario), rows);
    }
    this.customUsers = data.users.map((user): AccessUser => {
      const id = String(user.idUsuario);
      const roleId = [...(this.serverUserRoles.get(id) ?? new Map<number, boolean>())].find(([, active]) => active)?.[0];
      const assignments = data.userCampus.filter((row) => row.idUsuario === user.idUsuario && row.activo);
      const programIds = [...new Set(assignments.map((row) => String(row.idPrograma)))];
      const campusIds = [...new Set(assignments.map((row) => String(row.idCampus)))];
      return {
        id, name: user.nombreCompleto, email: user.correoO365, dni: user.dni ?? '',
        profileId: roleId === undefined ? '' : profileByRole.get(roleId) ?? '',
        programIds, campusIds, campusId: campusIds[0] ?? '', active: user.activo,
      };
    });

    // Menús por perfil (MENU_ROL activos). Un perfil sin menús activos usa su menú por defecto.
    const catalogById = new Map(this.customMenuCatalog.map((entry) => [entry.id, entry]));
    this.serverMenuRoles = new Map();
    for (const row of data.menuRoles) {
      const rows = this.serverMenuRoles.get(row.idRol) ?? new Map<number, ApiRow>();
      rows.set(row.idMenu, { id: row.idMenuRol, activo: row.activo });
      this.serverMenuRoles.set(row.idRol, rows);
    }
    this.customMenus = {};
    for (const [roleId, rows] of this.serverMenuRoles) {
      const profileId = profileByRole.get(roleId);
      const entries = [...rows].filter(([, row]) => row.activo)
        .map(([menuId]) => catalogById.get(String(menuId)))
        .filter((entry): entry is MenuCatalogEntry => !!entry)
        .sort((a, b) => a.order - b.order);
      if (!profileId || !entries.length) continue;
      const sections = new Map<string, NavItem[]>();
      for (const entry of entries) sections.set(entry.sectionTitle, [...(sections.get(entry.sectionTitle) ?? []), { ...entry.item, children: undefined }]);
      this.customMenus[profileId] = [...sections].map(([title, items]) => ({ title, items }));
    }

    // Acciones por menú (ROL_BOTON con IDMENU); un registro inactivo guarda la acción deshabilitada.
    this.serverRoleButtons = new Map();
    this.customMenuActions = {};
    for (const row of data.roleButtons) {
      if (row.idMenu === null) continue;
      this.serverRoleButtons.set(`${row.idRol}|${row.idMenu}|${row.idBoton}`, { id: row.idRolBoton, activo: row.activo });
      const profileId = profileByRole.get(row.idRol);
      const entry = catalogById.get(String(row.idMenu));
      const actionId = this.actionForButton(row.idBoton);
      if (!profileId || !entry || !actionId) continue;
      const path = this.menuIdentity(entry.item);
      const byPath = this.customMenuActions[profileId] ?? {};
      byPath[path] = { ...(byPath[path] ?? {}), [actionId]: row.activo };
      this.customMenuActions[profileId] = byPath;
    }

    this.syncedRoles = new Map(this.profiles().filter((profile) => this.roleIds.has(String(profile.id)))
      .map((profile) => [String(profile.id), JSON.stringify(this.toRoleSaveDto(profile))]));
    this.syncedUsers = new Map(this.users().map((user) => [user.id, this.userSnapshot(user)]));
    this.syncedMenus = new Map([...this.roleIds.keys()].map((id) => [id, JSON.stringify(this.desiredMenuIds(id))]));
    this.syncedActions = new Map([...this.roleIds.keys()].map((id) => [id, this.actionSnapshot(id)]));
    for (const key of [this.profileStorageKey, this.userStorageKey, this.menuStorageKey, this.menuActionStorageKey]) {
      try { localStorage.removeItem(key); } catch { /* datos locales anteriores: ya no se usan */ }
    }
    this.accessReady = true;
    this.accessLoading.set(false);
    this.accessError.set('');
    this.revision.update((revision) => revision + 1);
  }

  private queueAccessSync(): void {
    if (!this.accessReady || this.accessSyncQueued || this.accessSyncFailures >= 2) return;
    this.accessSyncQueued = true;
    queueMicrotask(() => {
      this.accessSyncQueued = false;
      void this.syncAccess();
    });
  }

  /**
   * Lleva a SATT.API los perfiles, usuarios, menús y acciones que cambiaron desde la última carga o guardado.
   * Si algo falla, muestra el error y vuelve a cargar los datos de la API.
   */
  private async syncAccess(): Promise<void> {
    if (this.accessSyncRunning) { this.accessSyncPending = true; return; }
    this.accessSyncRunning = true;
    let changedIds = false;
    try {
      await this.syncRoles();
      changedIds = await this.syncUsers();
      for (const profile of this.profiles()) {
        const profileId = String(profile.id);
        const roleId = this.roleIds.get(profileId);
        // SATT.API no asigna menús ni acciones a un rol inactivo: se guardan al reactivarlo.
        if (roleId === undefined || !profile.active) continue;
        await this.syncProfileMenus(profileId, roleId);
        await this.syncProfileActions(profileId, roleId);
      }
      this.accessSyncFailures = 0;
      this.accessError.set('');
    } catch (error: unknown) {
      this.accessSyncFailures++;
      this.accessError.set(this.menuApiError(error, 'No se pudieron guardar los cambios de perfiles y usuarios en SATT.API.'));
      this.accessSyncRunning = false;
      this.accessSyncPending = false;
      this.reloadAccessData();
      return;
    }
    this.accessSyncRunning = false;
    if (changedIds) this.revision.update((revision) => revision + 1);
    if (this.accessSyncPending) {
      this.accessSyncPending = false;
      this.queueAccessSync();
    }
  }

  private async syncRoles(): Promise<void> {
    const profiles = this.profiles();
    for (const profile of profiles) {
      const id = String(profile.id);
      const body = this.toRoleSaveDto(profile);
      const serialized = JSON.stringify(body);
      if (this.syncedRoles.get(id) === serialized) continue;
      const roleId = this.roleIds.get(id);
      if (roleId === undefined) {
        const created = await this.accessRequest<RolApiDto>('POST', 'Rol', body);
        this.roleIds.set(id, created.idRol);
      } else {
        await this.accessRequest<RolApiDto>('PUT', `Rol/${roleId}`, body);
      }
      this.syncedRoles.set(id, serialized);
    }
    const current = new Set(profiles.map((profile) => String(profile.id)));
    for (const [id, serialized] of [...this.syncedRoles]) {
      if (current.has(id)) continue;
      const roleId = this.roleIds.get(id);
      // La API no borra roles: «Eliminar» un perfil lo inactiva.
      if (roleId !== undefined && (JSON.parse(serialized) as RolSaveApiDto).activo) await this.accessRequest<boolean>('DELETE', `Rol/${roleId}`);
      this.syncedRoles.delete(id);
    }
  }

  /** Devuelve true si algún usuario nuevo recibió su ID_USUARIO. */
  private async syncUsers(): Promise<boolean> {
    let changedIds = false;
    for (const user of this.users()) {
      if (this.syncedUsers.get(user.id) === this.userSnapshot(user)) continue;
      let id = user.id;
      const body = this.toUserSaveDto(user);
      if (!/^\d+$/.test(id)) {
        const created = await this.accessRequest<UsuarioApiDto>('POST', 'Usuario', body);
        const newId = String(created.idUsuario);
        this.customUsers = this.customUsers.map((item) => item.id === id ? { ...item, id: newId } : item);
        id = newId;
        changedIds = true;
      } else {
        await this.accessRequest<UsuarioApiDto>('PUT', `Usuario/${id}`, body);
      }
      // SATT.API no asigna roles ni campus a un usuario inactivo.
      if (user.active) {
        await this.syncUserRole(id, this.roleIds.get(user.profileId));
        await this.syncUserCampus(id, user);
      }
      this.syncedUsers.set(id, this.userSnapshot({ ...user, id }));
    }
    const current = new Set(this.customUsers.map((user) => user.id));
    for (const [id, snapshot] of [...this.syncedUsers]) {
      if (current.has(id)) continue;
      // La API no borra usuarios: «Eliminar» un usuario lo inactiva.
      if ((JSON.parse(snapshot) as { body: UsuarioSaveApiDto }).body.activo) await this.accessRequest<boolean>('DELETE', `Usuario/${id}`);
      this.syncedUsers.delete(id);
    }
    return changedIds;
  }

  /** Un solo perfil por usuario: activa el rol elegido y desactiva los demás. */
  private async syncUserRole(userId: string, roleId: number | undefined): Promise<void> {
    const roles = this.serverUserRoles.get(userId) ?? new Map<number, boolean>();
    if (roleId !== undefined && !roles.get(roleId)) {
      if (roles.has(roleId)) await this.accessRequest<unknown>('PUT', `UsuarioRol/${userId}/${roleId}`, { activo: true });
      else await this.accessRequest<unknown>('POST', 'UsuarioRol', { idUsuario: Number(userId), idRol: roleId });
      roles.set(roleId, true);
    }
    for (const [otherRole, active] of [...roles]) {
      if (!active || otherRole === roleId) continue;
      await this.accessRequest<boolean>('DELETE', `UsuarioRol/${userId}/${otherRole}`);
      roles.set(otherRole, false);
    }
    this.serverUserRoles.set(userId, roles);
  }

  /** USUARIO_CAMPUS guarda una fila por combinación de carrera/programa y local elegidos. */
  private async syncUserCampus(userId: string, user: AccessUser): Promise<void> {
    const rows = this.serverUserCampus.get(userId) ?? new Map<string, ApiRow>();
    const numeric = (values: string[]) => values.filter((value) => /^\d+$/.test(value));
    const desired = new Set(numeric(user.programIds).flatMap((program) => numeric(user.campusIds).map((campus) => `${program}|${campus}`)));
    for (const key of desired) {
      const row = rows.get(key);
      if (row?.activo) continue;
      const [idPrograma, idCampus] = key.split('|').map(Number);
      if (row) {
        await this.accessRequest<unknown>('PUT', `UsuarioCampus/${row.id}`, { idPrograma, idCampus, activo: true });
        row.activo = true;
      } else {
        const created = await this.accessRequest<UsuarioCampusApiDto>('POST', 'UsuarioCampus', { idUsuario: Number(userId), idPrograma, idCampus });
        rows.set(key, { id: created.idUsuarioCampus, activo: true });
      }
    }
    for (const [key, row] of rows) {
      if (!row.activo || desired.has(key)) continue;
      await this.accessRequest<boolean>('DELETE', `UsuarioCampus/${row.id}`);
      row.activo = false;
    }
    this.serverUserCampus.set(userId, rows);
  }

  private async syncProfileMenus(profileId: string, roleId: number): Promise<void> {
    const desiredIds = this.desiredMenuIds(profileId);
    const snapshot = JSON.stringify(desiredIds);
    if (this.syncedMenus.get(profileId) === snapshot) return;
    const rows = this.serverMenuRoles.get(roleId) ?? new Map<number, ApiRow>();
    const desired = new Set(desiredIds);
    for (const menuId of desired) {
      const row = rows.get(menuId);
      if (row?.activo) continue;
      if (row) {
        await this.accessRequest<unknown>('PUT', `MenuRol/${row.id}`, { idRol: roleId, idMenu: menuId, activo: true });
        row.activo = true;
      } else {
        const created = await this.accessRequest<MenuRolApiDto>('POST', 'MenuRol', { idRol: roleId, idMenu: menuId, activo: true });
        rows.set(menuId, { id: created.idMenuRol, activo: true });
      }
    }
    // Solo se quitan menús activos del catálogo; las filas de menús inactivos quedan como están.
    const activeMenus = new Set(this.serverMenuEntries().filter((entry) => entry.item.active !== false).map((entry) => Number(entry.id)));
    for (const [menuId, row] of rows) {
      if (!row.activo || desired.has(menuId) || !activeMenus.has(menuId)) continue;
      await this.accessRequest<boolean>('DELETE', `MenuRol/${row.id}`);
      row.activo = false;
    }
    this.serverMenuRoles.set(roleId, rows);
    this.syncedMenus.set(profileId, snapshot);
  }

  private async syncProfileActions(profileId: string, roleId: number): Promise<void> {
    const snapshot = this.actionSnapshot(profileId);
    if (this.syncedActions.get(profileId) === snapshot) return;
    for (const [key, enabled] of this.desiredActions(profileId)) {
      const [menuId, buttonId] = key.split('|').map(Number);
      const rowKey = `${roleId}|${key}`;
      const row = this.serverRoleButtons.get(rowKey);
      if (row) {
        if (row.activo === enabled) continue;
        if (enabled) await this.accessRequest<unknown>('PUT', `RolBoton/${row.id}`, { idRol: roleId, idBoton: buttonId, idMenu: menuId, activo: true });
        else await this.accessRequest<boolean>('DELETE', `RolBoton/${row.id}`);
        row.activo = enabled;
        continue;
      }
      // Sin registro rige el valor por defecto: solo se guarda lo que difiere de él.
      const actionId = this.actionForButton(buttonId);
      if (!actionId || enabled === this.defaultActionEnabled(profileId, actionId)) continue;
      const created = await this.accessRequest<RolBotonApiDto>('POST', 'RolBoton', { idRol: roleId, idBoton: buttonId, idMenu: menuId });
      if (!enabled) await this.accessRequest<boolean>('DELETE', `RolBoton/${created.idRolBoton}`);
      this.serverRoleButtons.set(rowKey, { id: created.idRolBoton, activo: enabled });
    }
    this.syncedActions.set(profileId, snapshot);
  }

  private async accessRequest<T>(method: 'POST' | 'PUT' | 'DELETE', resource: string, body?: unknown): Promise<T> {
    const url = `${this.apiBase}/${resource}`;
    const request = method === 'POST'
      ? this.http.post<MenuApiResponse<T>>(url, body)
      : method === 'PUT' ? this.http.put<MenuApiResponse<T>>(url, body) : this.http.delete<MenuApiResponse<T>>(url);
    const response = await firstValueFrom(request);
    if (!response?.success) throw new Error(response?.message || 'No se pudo guardar el cambio en SATT.API.');
    return response.data as T;
  }

  private profileIdForRole(code: string): string {
    return profileIdForRoleCode(code);
  }

  private roleCodeForProfile(profileId: string): string {
    return roleCodeForProfileId(profileId);
  }

  private toRoleSaveDto(profile: AccessProfile): RolSaveApiDto {
    return {
      codigo: this.roleCodeForProfile(String(profile.id)),
      nombre: profile.name,
      descripcion: profile.description?.trim() || null,
      identificadorAd: profile.identifierAd?.trim() || null,
      excluyeProgramaLocal: profile.excludeProgramAndLocal,
      alcanceAsignacion: profile.assignmentScope === 'per-expediente' ? 'POR_EXPEDIENTE' : 'ESCUELA_PROGRAMA_LOCAL',
      activo: profile.active,
    };
  }

  private toUserSaveDto(user: AccessUser): UsuarioSaveApiDto {
    return { correoO365: user.email, nombreCompleto: user.name, dni: user.dni?.trim() || null, activo: user.active };
  }

  private userSnapshot(user: AccessUser): string {
    return JSON.stringify({
      body: this.toUserSaveDto(user),
      profileId: user.profileId,
      programIds: [...user.programIds].sort(),
      campusIds: [...user.campusIds].sort(),
    });
  }

  /** Menús del catálogo que ya existen en SATT.API. */
  private serverMenuEntries(): MenuCatalogEntry[] {
    return this.customMenuCatalog.filter((entry) => this.serverMenus.has(entry.id));
  }

  /** ID_MENU (activos) asignados al perfil; vacío si el perfil usa su menú por defecto. */
  private desiredMenuIds(profileId: string): number[] {
    const sections = this.customMenus[profileId];
    if (!sections) return [];
    const byIdentity = new Map(this.serverMenuEntries().filter((entry) => entry.item.active !== false)
      .map((entry) => [this.menuIdentity(entry.item), Number(entry.id)]));
    return [...new Set(this.flattenMenu(sections).map((item) => byIdentity.get(this.menuIdentity(item))).filter((id): id is number => id !== undefined))]
      .sort((a, b) => a - b);
  }

  /** Acciones guardadas del perfil como "ID_MENU|IDBOTON" → habilitada. */
  private desiredActions(profileId: string): Map<string, boolean> {
    const result = new Map<string, boolean>();
    const entries = this.serverMenuEntries();
    for (const [path, saved] of Object.entries(this.customMenuActions[profileId] ?? {})) {
      const entry = entries.find((item) => this.menuIdentity(item.item) === path) ?? entries.find((item) => item.item.path === path);
      if (!entry) continue;
      for (const [actionId, enabled] of Object.entries(saved)) {
        const buttonId = this.buttonIdForAction(actionId);
        if (buttonId !== undefined) result.set(`${entry.id}|${buttonId}`, enabled);
      }
    }
    return result;
  }

  private actionSnapshot(profileId: string): string {
    return JSON.stringify([...this.desiredActions(profileId)].sort(([a], [b]) => a.localeCompare(b)));
  }

  private buttonIdForAction(actionId: string): number | undefined {
    return (ACTION_BUTTONS[actionId] ?? []).map((name) => this.buttonIds.get(this.normalize(name))).find((id) => id !== undefined);
  }

  private actionForButton(buttonId: number): string | undefined {
    const description = this.normalize(this.buttonDescriptions.get(buttonId) ?? '');
    if (!description) return undefined;
    return Object.entries(ACTION_BUTTONS).find(([, names]) => names.some((name) => this.normalize(name) === description))?.[0];
  }

  private queueMenuSync(): void {
    if (!this.menuCatalogReady || this.menuSyncQueued || this.menuSyncFailures >= 2) return;
    this.menuSyncQueued = true;
    queueMicrotask(() => {
      this.menuSyncQueued = false;
      void this.syncMenuCatalog();
    });
  }

  /**
   * Lleva a SATT.API las diferencias entre el catálogo en memoria y el último estado conocido:
   * crea los menús nuevos (padres antes que hijos), actualiza los modificados e inactiva los retirados.
   * Si algo falla, muestra el error y vuelve a cargar el catálogo de la API.
   */
  private async syncMenuCatalog(): Promise<void> {
    if (this.menuSyncRunning) { this.menuSyncPending = true; return; }
    this.menuSyncRunning = true;
    let changedIds = false;
    try {
      for (;;) {
        const pending = this.customMenuCatalog.filter((entry) => !this.serverMenus.has(entry.id));
        if (!pending.length) break;
        const next = pending.find((entry) => !entry.parentId || this.serverMenus.has(entry.parentId));
        if (!next) throw new Error('Hay menús nuevos cuyo menú padre no existe en SATT.API.');
        const created = await firstValueFrom(this.http.post<MenuApiResponse<MenuApiDto>>(this.menuEndpoint, this.toMenuSaveDto(next)));
        if (!created.success || !created.data) throw new Error(created.message || 'No se pudo crear el menú.');
        const newId = String(created.data.idMenu);
        this.replaceMenuId(next.id, newId);
        const saved = this.customMenuCatalog.find((entry) => entry.id === newId)!;
        this.serverMenus.set(newId, JSON.stringify(this.toMenuSaveDto(saved)));
        changedIds = true;
      }
      for (const entry of [...this.customMenuCatalog]) {
        const body = this.toMenuSaveDto(entry);
        const serialized = JSON.stringify(body);
        if (this.serverMenus.get(entry.id) === serialized) continue;
        const updated = await firstValueFrom(this.http.put<MenuApiResponse<MenuApiDto>>(`${this.menuEndpoint}/${entry.id}`, body));
        if (!updated.success) throw new Error(updated.message || 'No se pudo actualizar el menú.');
        this.serverMenus.set(entry.id, serialized);
      }
      const current = new Set(this.customMenuCatalog.map((entry) => entry.id));
      for (const [id, serialized] of [...this.serverMenus]) {
        if (current.has(id)) continue;
        const body = JSON.parse(serialized) as MenuSaveApiDto;
        if (body.activo) {
          const removed = await firstValueFrom(this.http.put<MenuApiResponse<MenuApiDto>>(`${this.menuEndpoint}/${id}`, { ...body, activo: false }));
          if (!removed.success) throw new Error(removed.message || 'No se pudo inactivar el menú.');
        }
        this.serverMenus.delete(id);
      }
      this.menuSyncFailures = 0;
      this.menuCatalogError.set('');
      this.writeMenuMeta();
    } catch (error: unknown) {
      this.menuSyncFailures++;
      this.menuCatalogError.set(this.menuApiError(error, 'No se pudieron guardar los cambios de menús en SATT.API.'));
      this.menuSyncRunning = false;
      this.menuSyncPending = false;
      this.reloadMenuCatalog();
      return;
    }
    this.menuSyncRunning = false;
    if (changedIds) {
      this.menuCatalogRevision.update((revision) => revision + 1);
      this.revision.update((revision) => revision + 1);
    }
    if (this.menuSyncPending) {
      this.menuSyncPending = false;
      this.queueMenuSync();
    }
  }

  /** Cambia el id local de un menú recién creado por el ID_MENU que asignó SATT.API. */
  private replaceMenuId(oldId: string, newId: string): void {
    this.customMenuCatalog = this.customMenuCatalog.map((entry) => ({
      ...entry,
      ...(entry.id === oldId ? { id: newId } : {}),
      ...(entry.parentId === oldId ? { parentId: newId } : {}),
    }));
  }

  private toMenuSaveDto(entry: MenuCatalogEntry): MenuSaveApiDto {
    const parent = this.menuParent(entry);
    const parentId = parent && /^\d+$/.test(parent.id) ? Number(parent.id) : null;
    return {
      descripcion: entry.item.label,
      idMenuPadre: parentId,
      tipoMenu: entry.menuType,
      ubicacion: entry.location,
      icono: entry.item.icon || null,
      orden: entry.order,
      esExpandible: entry.expandable,
      visible: entry.item.visible !== false,
      ruta: this.menuIdentity(entry.item) || null,
      activo: entry.item.active !== false,
    };
  }

  private parseMenuRoute(route: string): { path: string; queryParams?: Record<string, string> } {
    const [rawPath, rawQuery = ''] = route.split('?', 2);
    const path = this.normalizeRoutePath(rawPath || '/');
    const queryParams = Object.fromEntries(new URLSearchParams(rawQuery));
    return Object.keys(queryParams).length ? { path, queryParams } : { path };
  }

  private writeMenuMeta(): void {
    const meta: Record<string, MenuLocalMeta> = {};
    for (const entry of this.customMenuCatalog) {
      if (!this.serverMenus.has(entry.id)) continue;
      meta[entry.id] = { sectionTitle: entry.sectionTitle, ...(entry.item.isMain ? { isMain: true } : {}), aliases: entry.aliases };
    }
    this.writeStorage(this.menuMetaStorageKey, meta);
  }

  private menuApiError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'No se pudo conectar con SATT.API. Verifica que el backend esté activo en http://localhost:5292.';
      const body = error.error as Partial<MenuApiResponse<unknown>> | null;
      const detail = [body?.message, ...(body?.errors ?? [])].filter((value): value is string => !!value).join(' ');
      return detail || fallback;
    }
    if (error instanceof Error) return error.message;
    return fallback;
  }

  private ensureCatalogSections(sections: NavSection[]): void {
    let changed = false;
    for (const section of sections) for (const item of section.items) {
      const add = (value: NavItem, parent?: NavItem): void => {
        const identity = this.menuIdentity(value);
        let entry = this.customMenuCatalog.find((candidate) => this.menuIdentity(candidate.item) === identity);
        if (!entry) {
          entry = {
            id: this.createMenuId(),
            sectionTitle: section.title,
            item: { ...value, visible: value.visible !== false, children: undefined },
            ...(parent ? { parentPath: parent.path, parentId: this.customMenuCatalog.find((candidate) => this.menuIdentity(candidate.item) === this.menuIdentity(parent))?.id } : {}),
            menuType: !parent ? 'PRINCIPAL' : value.children?.length ? 'SUBMENU' : 'OPCION',
            expandable: !parent || !!value.children?.length,
            location: 'LATERAL',
            order: this.customMenuCatalog.length,
            createdAt: null,
            createdBy: null,
            modifiedAt: null,
            modifiedBy: null,
            aliases: [value.path],
          };
          this.customMenuCatalog.push(entry);
          changed = true;
        }
        for (const child of value.children ?? []) add(child, value);
      };
      add(item);
    }
    if (changed) this.persistMenuCatalog();
  }

  private menuIdentity(item: Pick<NavItem, 'path' | 'queryParams'>): string {
    const query = Object.entries(item.queryParams ?? {}).sort(([left], [right]) => left.localeCompare(right));
    return query.length ? `${item.path}?${new URLSearchParams(query).toString()}` : item.path;
  }

  private ensureTesistaProposalAssignment(): void {
    const saved = this.customMenus['tesista'];
    const defaults = defaultProfileMenus['tesista'];
    if (!saved || !defaults) return;
    const defaultHome = defaults.flatMap((section) => section.items).find((item) => item.queryParams?.['section'] === 'home');
    const proposal = defaults.flatMap((section) => section.items).find((item) => item.queryParams?.['section'] === 'propuestas');
    if (!defaultHome || !proposal) return;
    const key = this.menuIdentity(proposal);
    const homeKey = this.menuIdentity(defaultHome);
    // "Mis propuestas" es un menú principal (nivel 1), igual que "Documentos": no debe colgar de Inicio.
    const topLevel = saved.some((section) => section.items.some((item) => this.menuIdentity(item) === key));
    const nested = saved.some((section) => section.items.some((item) => item.children?.some((child) => this.menuIdentity(child) === key)));
    if (topLevel && !nested) return;
    const sections = this.clone(saved);
    for (const section of sections) {
      section.items = section.items.map((item) => ({
        ...item,
        children: item.children?.filter((child) => this.menuIdentity(child) !== key),
      }));
    }
    const target = sections.find((section) => section.items.some((item) => this.menuIdentity(item) === homeKey)) ?? sections[0];
    if (!target) return;
    if (!target.items.some((item) => this.menuIdentity(item) === key) && !sections.some((section) => section.items.some((item) => this.menuIdentity(item) === key))) {
      const homeIndex = target.items.findIndex((item) => this.menuIdentity(item) === homeKey);
      target.items.splice(homeIndex >= 0 ? homeIndex + 1 : target.items.length, 0, { ...proposal });
    }
    this.customMenus['tesista'] = sections;
    this.writeStorage(this.menuStorageKey, this.customMenus);
    this.revision.update((revision) => revision + 1);
  }

  private ensureTesistaCatalogHierarchy(): void {
    const home = this.customMenuCatalog.find((entry) =>
      entry.item.path === '/tesista' && entry.item.queryParams?.['section'] === 'home',
    );
    const proposal = this.customMenuCatalog.find((entry) =>
      entry.item.path === '/tesista' && entry.item.queryParams?.['section'] === 'propuestas',
    );
    if (!home || !proposal) return;
    const documents = this.customMenuCatalog.find((entry) =>
      entry.item.path === '/tesista' && entry.item.queryParams?.['section'] === 'documentos',
    );
    const expandable = documents?.expandable ?? true;
    if (!proposal.parentId && !proposal.parentPath && proposal.menuType === 'PRINCIPAL'
      && proposal.sectionTitle === home.sectionTitle && proposal.expandable === expandable) return;
    this.customMenuCatalog = this.customMenuCatalog.map((entry) =>
      entry.id === proposal.id
        ? { ...entry, parentId: undefined, parentPath: undefined, menuType: 'PRINCIPAL', expandable, sectionTitle: home.sectionTitle }
        : entry,
    );
    this.persistMenuCatalog();
  }

  private ensureAcademicConfigurationHierarchy(): void {
    const academic = this.customMenuCatalog.find((entry) =>
      entry.item.path === '/configuracion/academico'
      && this.normalize(entry.item.label) === 'academico',
    );
    if (!academic) return;
    const childPaths = new Set([
      '/configuracion/sedes-locales',
      '/configuracion/facultades',
      '/configuracion/programa-plan-motivo-accion',
    ]);
    let changed = false;
    const academicEntry = this.customMenuCatalog.find((entry) => entry.id === academic.id);
    if (academicEntry && (academicEntry.parentId || academicEntry.parentPath || academicEntry.menuType !== 'PRINCIPAL')) {
      this.customMenuCatalog = this.customMenuCatalog.map((entry) =>
        entry.id === academic.id
          ? { ...entry, parentId: undefined, parentPath: undefined, menuType: 'PRINCIPAL', expandable: true }
          : entry,
      );
      changed = true;
    }
    this.customMenuCatalog = this.customMenuCatalog.map((entry) => {
      if (!childPaths.has(entry.item.path)) return entry;
      if (entry.parentId === academic.id && entry.parentPath === academic.item.path) return entry;
      changed = true;
      return {
        ...entry,
        parentId: academic.id,
        parentPath: academic.item.path,
        sectionTitle: academic.sectionTitle,
      };
    });
    if (changed) this.persistMenuCatalog();
  }

  private ensureAdministratorAssignments(): void {
    const profileId = 'administrativo';
    if (!this.customMenus[profileId]) {
      this.customMenus[profileId] = this.fullAccessMenu();
      this.writeStorage(this.menuStorageKey, this.customMenus);
    }
    const actions = this.customMenuActions[profileId] ?? {};
    let changed = false;
    for (const item of this.flattenMenu(this.fullAccessMenu())) {
      const pathActions = actions[item.path] ?? {};
      for (const action of MENU_ACTIONS) {
        if (pathActions[action.id] === undefined) {
          pathActions[action.id] = true;
          changed = true;
        }
      }
      actions[item.path] = pathActions;
    }
    if (changed || !this.customMenuActions[profileId]) {
      this.customMenuActions[profileId] = actions;
      this.writeStorage(this.menuActionStorageKey, this.customMenuActions);
    }
  }

  private ensureAlertMenuAssignments(menus: Record<string, NavSection[]>): void {
    let changed = false;
    for (const [profileId, saved] of Object.entries(this.customMenus)) {
      if (this.flattenMenu(saved).some((item) => item.path === '/alertas')) continue;
      const source = menus[profileId] ?? defaultProfileMenus[profileId] ?? [];
      const alert = this.flattenMenu(source).find((item) => item.path === '/alertas');
      if (!alert) continue;
      const section = saved[0] ?? { title: 'NOTIFICACIONES', items: [] };
      if (!saved.length) saved.push(section);
      section.items.push({ ...alert });
      changed = true;
    }
    if (changed) {
      this.writeStorage(this.menuStorageKey, this.customMenus);
      this.revision.update((revision) => revision + 1);
    }
  }

  private synchronizeTesistaCatalogSection(): void {
    const studentMenus = defaultProfileMenus['tesista'];
    if (!studentMenus) return;
    const isLegacyHome = (item: NavItem) => item.path === '/tesista' && item.queryParams?.['section'] === 'Home';
    let catalogChanged = false;
    const legacyCatalogEntries = this.customMenuCatalog.filter((entry) => isLegacyHome(entry.item));
    const hasCanonicalHome = this.customMenuCatalog.some((entry) => entry.item.path === '/tesista' && entry.item.queryParams?.['section'] === 'home');
    if (hasCanonicalHome && legacyCatalogEntries.length) {
      this.customMenuCatalog = this.customMenuCatalog.filter((entry) => !isLegacyHome(entry.item));
      catalogChanged = true;
    } else if (legacyCatalogEntries.length) {
      this.customMenuCatalog = this.customMenuCatalog.map((entry) => isLegacyHome(entry.item)
        ? { ...entry, item: { ...entry.item, queryParams: { ...entry.item.queryParams, section: 'home' } } }
        : entry);
      catalogChanged = true;
    }
    const savedTesistaMenu = this.customMenus['tesista'];
    if (savedTesistaMenu?.some((section) => section.items.some((item) => isLegacyHome(item) || item.children?.some(isLegacyHome)))) {
      this.customMenus['tesista'] = savedTesistaMenu.map((section) => ({
        ...section,
        items: section.items.map((item) => ({
          ...item,
          ...(isLegacyHome(item) ? { queryParams: { ...item.queryParams, section: 'home' } } : {}),
          children: item.children?.map((child) => isLegacyHome(child) ? { ...child, queryParams: { ...child.queryParams, section: 'home' } } : child),
        })),
      }));
      this.writeStorage(this.menuStorageKey, this.customMenus);
    }
    const expected = new Map<string, { sectionTitle: string; parentPath?: string; parentId?: string; label: string; isMain?: boolean }>();
    for (const section of studentMenus) for (const item of section.items) {
      expected.set(this.menuIdentity(item), { sectionTitle: section.title, parentPath: undefined, parentId: undefined, label: item.label, isMain: item.isMain });
      const parentId = this.customMenuCatalog.find((entry) => this.menuIdentity(entry.item) === this.menuIdentity(item))?.id;
      for (const child of item.children ?? []) expected.set(this.menuIdentity(child), { sectionTitle: section.title, parentPath: item.path, parentId, label: child.label, isMain: child.isMain });
    }
    let changed = catalogChanged;
    this.customMenuCatalog = this.customMenuCatalog.map((entry) => {
      const config = expected.get(this.menuIdentity(entry.item));
      if (!config || (entry.sectionTitle === config.sectionTitle && entry.parentPath === config.parentPath && entry.parentId === config.parentId && entry.item.label === config.label && entry.item.isMain === config.isMain)) return entry;
      changed = true;
      return { ...entry, ...config, item: { ...entry.item, label: config.label, isMain: config.isMain } };
    });
    if (changed) this.persistMenuCatalog();
  }

  private profileDefaults(id: string, name: string): AccessProfile {
    const system = profileOptions.some((item) => item.key === id);
    const description = profileOptions.find((item) => item.key === id)?.description ?? '';
    return { id, name, description, active: true, identifierAd: this.defaultAdIdentifier(id), excludeProgramAndLocal: this.isExpedienteAssigned(id), assignmentScope: this.defaultAssignmentScope(id), system };
  }

  private defaultAdIdentifier(id: string): string {
    if (id === 'tesista') return 'estudiantes-upsjb; estudiantes-uspjsb; Egresados-upsjb';
    if (id === 'jurado' || id === 'revisor') return 'docentes-upsjb; docentes-upsajb';
    return 'SATT-upsjb';
  }

  private isExpedienteAssigned(id: string): boolean { return ['asesor', 'jurado', 'revisor'].includes(id.toLocaleLowerCase()); }
  private defaultAssignmentScope(id: string): AssignmentScope { return this.isExpedienteAssigned(id) ? 'per-expediente' : 'school-program-local'; }

  private readStorage<T>(key: string, fallback: T): T {
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) as T : fallback;
    } catch { return fallback; }
  }

  private writeStorage<T>(key: string, value: T): void {
    // Perfiles, usuarios, menús por perfil y acciones se guardan en SATT.API, no en el navegador.
    if (key === this.profileStorageKey || key === this.userStorageKey || key === this.menuStorageKey || key === this.menuActionStorageKey) {
      this.queueAccessSync();
      return;
    }
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value)); }
    catch (error) { console.error(`No se pudo guardar ${key}.`, error); }
  }

  private normalizeMenuCatalog(entries: MenuCatalogEntry[]): MenuCatalogEntry[] {
    const usedIds = new Set(entries.map((entry) => entry.id).filter((id) => /^\d+$/.test(id)));
    let nextId = Date.now();
    const idMap = new Map<string, string>();
    for (const entry of entries) {
      if (/^\d+$/.test(entry.id) && !idMap.has(entry.id)) {
        idMap.set(entry.id, entry.id);
        continue;
      }
      while (usedIds.has(String(nextId))) nextId++;
      const id = String(nextId++);
      usedIds.add(id);
      idMap.set(entry.id, id);
    }
    const oldIdsWithChildren = new Set(entries.flatMap((entry) => entry.parentId ? [entry.parentId] : []));
    const oldPathsWithChildren = new Set(entries.flatMap((entry) => entry.parentPath ? [entry.parentPath] : []));
    return entries.map((entry) => {
      const pathParent = entry.parentPath ? entries.find((candidate) => candidate.item.path === entry.parentPath) : undefined;
      const parentId = entry.parentId
        ? idMap.get(entry.parentId) ?? (pathParent ? idMap.get(pathParent.id) : undefined)
        : pathParent ? idMap.get(pathParent.id) : undefined;
      const hasParent = !!parentId || !!entry.parentPath;
      const hasChildren = oldIdsWithChildren.has(entry.id) || oldPathsWithChildren.has(entry.item.path);
      const menuType = ['PRINCIPAL', 'SUBMENU', 'OPCION'].includes(entry.menuType)
        ? entry.menuType
        : hasParent ? hasChildren ? 'SUBMENU' : 'OPCION' : 'PRINCIPAL';
      return {
        ...entry,
        id: idMap.get(entry.id) ?? entry.id,
        ...(parentId ? { parentId } : {}),
        menuType,
        expandable: entry.expandable ?? menuType !== 'OPCION',
        location: entry.location === 'SUPERIOR' || (entry.location as string) === 'topbar' ? 'SUPERIOR' : 'LATERAL',
        item: { ...entry.item, active: entry.item.active !== false, visible: entry.item.visible !== false, children: undefined },
        createdAt: entry.createdAt ?? null,
        createdBy: entry.createdBy ?? null,
        modifiedAt: entry.modifiedAt ?? null,
        modifiedBy: entry.modifiedBy ?? null,
      };
    });
  }

  private createMenuId(): string {
    const ids = new Set(this.customMenuCatalog.map((entry) => entry.id));
    let candidate = Date.now();
    while (ids.has(String(candidate))) candidate++;
    return String(candidate);
  }

  private createId(prefix: string): string { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`; }
}
