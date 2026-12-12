import { Injectable, inject, signal } from '@angular/core';
import { profileOptions, ProfileKey } from '../auth/profile-options';
import { NavItem, NavSection } from '../layout/app-sidebar';
import { defaultProfileMenus } from '../shared/profile-navigation';
import { AcademicStructureService } from './academic-structure.service';
import { ResearchCatalogService } from './research-catalog.service';

export interface ExpedienteAccessRecord {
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
export type MenuLocation = 'sidebar' | 'settings';
export interface MenuCatalogEntry {
  id: string;
  sectionTitle: string;
  item: NavSection['items'][number];
  parentPath?: string;
  parentId?: string;
  location: MenuLocation;
  order: number;
  aliases: string[];
  effectiveActive?: boolean;
}
export type SaveMenuCatalogPayload = Omit<MenuCatalogEntry, 'id' | 'aliases' | 'effectiveActive'> & { id?: string };

const MENU_ACTIONS: ReadonlyArray<Omit<AccessActionPermission, 'enabled'>> = [
  { id: 'consultar', label: 'Consultar' },
  { id: 'crear', label: 'Crear' },
  { id: 'editar', label: 'Editar' },
  { id: 'inactivar', label: 'Inactivar' },
  { id: 'notificar', label: 'Enviar notificaciones por expediente' },
];

@Injectable({ providedIn: 'root' })
export class AccessControlService {
  private readonly academic = inject(AcademicStructureService);
  private readonly researchCatalog = inject(ResearchCatalogService);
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
  private customMenuCatalog = this.readStorage<MenuCatalogEntry[] | null>(this.menuCatalogStorageKey, null)
    ?? this.migrateMenuCatalog();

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
      profileId: user.profileId,
      programIds: user.programIds ?? [],
      campusIds: user.campusIds ?? (user.campusId ? [user.campusId] : []),
      campusId: user.campusIds?.[0] ?? user.campusId ?? '',
      active: user.active,
    }));
  }

  saveUser(user: SaveUserPayload, existingId?: string): boolean {
    const name = user.name.trim();
    const email = user.email.trim().toLocaleLowerCase();
    const profile = this.getProfileById(user.profileId);
    if (!name || !email || !profile) return false;
    const programIds = profile.excludeProgramAndLocal ? [] : [...new Set(user.programIds.filter(Boolean))];
    const campusIds = profile.excludeProgramAndLocal ? [] : [...new Set(user.campusIds.filter(Boolean))];
    if (!profile.excludeProgramAndLocal && (!programIds.length || !campusIds.length)) return false;
    const duplicate = this.users().some((item) => item.email.toLocaleLowerCase() === email && item.id !== existingId);
    if (duplicate) return false;

    const id = existingId ?? this.createId('user');
    const saved: AccessUser = { id, name, email, profileId: String(user.profileId), programIds, campusIds, campusId: campusIds[0] ?? '', active: user.active };
    const index = this.customUsers.findIndex((item) => item.id === id);
    if (index >= 0) this.customUsers[index] = saved;
    else this.customUsers.push(saved);
    this.writeStorage(this.userStorageKey, this.customUsers);
    this.revision.update((revision) => revision + 1);
    return true;
  }

  setUserState(id: string, payload: SetUserStatePayload): void {
    if (!this.customUsers.some((item) => item.id === id)) return;
    this.customUsers = this.customUsers.map((item) => item.id === id ? { ...item, active: payload.active } : item);
    this.writeStorage(this.userStorageKey, this.customUsers);
    this.revision.update((revision) => revision + 1);
  }

  deleteUser(id: string): void {
    this.customUsers = this.customUsers.filter((item) => item.id !== id);
    this.writeStorage(this.userStorageKey, this.customUsers);
    this.revision.update((revision) => revision + 1);
  }

  menuFor(profile: string, defaultMenu: NavSection[]): NavSection[] {
    this.revision();
    if (this.isMasterProfile(profile)) return this.fullAccessMenu();
    this.ensureCatalogSections(defaultMenu);
    const menuProfile = profile === 'coordinador' || profile === 'escuela' ? 'escuela' : profile;
    const menu = this.customMenus[profile] ?? this.customMenus[menuProfile] ?? this.runtimeDefaultMenus[profile] ?? this.runtimeDefaultMenus[menuProfile] ?? defaultProfileMenus[menuProfile] ?? defaultMenu;
    this.ensureCatalogSections(menu);
    return this.synchronizeMenu(menu);
  }

  navigationFor(profile: string, defaultMenu: NavSection[]): NavSection[] {
    this.revision();
    if (this.isMasterProfile(profile)) return this.fullAccessMenu();
    this.ensureCatalogSections(defaultMenu);
    const menuProfile = profile === 'coordinador' || profile === 'escuela' ? 'escuela' : profile;
    const menu = this.customMenus[profile] ?? this.customMenus[menuProfile] ?? defaultMenu;
    return this.synchronizeMenu(menu);
  }

  registerNavigationDefaults(menus: Record<string, NavSection[]>): void {
    this.runtimeDefaultMenus = { ...this.runtimeDefaultMenus, ...this.clone(menus) };
    this.migrateRequirementRoutes();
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
    return this.flattenMenu(this.menuFor(profileId, defaults)).some((item) => this.normalizeRoutePath(item.path) === expectedPath);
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

  canAccessExpediente(profileId: string, email: string, record: ExpedienteAccessRecord, displayName = ''): boolean {
    if (this.isMasterProfile(profileId)) return true;
    const profile = this.getProfileById(profileId);
    if (!profile?.active) return false;
    const normalizedEmail = email.trim().toLocaleLowerCase();
    const user = this.users().find((item) => item.active && item.profileId === profileId && item.email.toLocaleLowerCase() === normalizedEmail);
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
    const career = this.academic.careers().find((item) => user.programIds.includes(item.id));
    const campus = this.researchCatalog.campuses().find((item) => user.campusIds.includes(item.id));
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

  saveMenuCatalogEntry(payload: SaveMenuCatalogPayload): boolean {
    const label = payload.item.label.trim();
    const path = this.normalizeMenuPath(payload.item.path);
    const icon = payload.item.icon.trim();
    if (!label || !icon || !path || !Number.isFinite(payload.order)) return false;
    const identity = this.menuIdentity({ ...payload.item, path });
    if (this.customMenuCatalog.some((entry) => entry.id !== payload.id && this.menuIdentity(entry.item) === identity)) return false;
    const parent = payload.parentId
      ? this.customMenuCatalog.find((entry) => entry.id === payload.parentId)
      : payload.parentPath
        ? this.customMenuCatalog.find((entry) => entry.item.path === payload.parentPath)
      : undefined;
    if ((payload.parentPath || payload.parentId) && (!parent || parent.id === payload.id)) return false;
    if (parent && parent.location !== payload.location) return false;

    const prior = payload.id ? this.customMenuCatalog.find((entry) => entry.id === payload.id) : undefined;
    if (payload.id && !prior) return false;
    if (parent && this.catalogDepth(parent) >= 5) return false;
    if (prior && parent && this.catalogDescendsFrom(parent, prior.id)) return false;
    const entry: MenuCatalogEntry = {
      id: prior?.id ?? this.createId('menu'),
      sectionTitle: payload.sectionTitle.trim() || 'NAVEGACIÓN',
      item: { ...(prior?.item ?? {}), ...payload.item, label, icon, path, active: payload.item.active !== false, children: undefined },
      ...(payload.parentPath ? { parentPath: payload.parentPath } : {}),
      ...(parent ? { parentPath: parent.item.path, parentId: parent.id } : {}),
      location: payload.location,
      order: Math.max(0, Math.trunc(payload.order)),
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
    this.customMenuCatalog = this.customMenuCatalog.map((entry) => entry.id === id
      ? { ...entry, item: { ...entry.item, active } }
      : entry);
    this.persistMenuCatalog();
  }

  deleteMenuCatalogEntry(id: string): 'deleted' | 'has-children' | 'assigned' | 'missing' {
    const entry = this.customMenuCatalog.find((value) => value.id === id);
    if (!entry) return 'missing';
    if (this.customMenuCatalog.some((value) => value.id !== entry.id && this.menuParent(value)?.id === entry.id)) return 'has-children';
    const assigned = [
      ...Object.values(this.customMenus),
      ...Object.values(defaultProfileMenus),
    ].some((sections) => this.containsMenuPath(sections, entry.item.path));
    if (assigned) return 'assigned';
    this.customMenuCatalog = this.customMenuCatalog.filter((value) => value.id !== id);
    this.persistMenuCatalog();
    return 'deleted';
  }

  saveMenu(profile: string, sections: NavSection[]): void {
    this.customMenus[profile] = JSON.parse(JSON.stringify(sections)) as NavSection[];
    this.writeStorage(this.menuStorageKey, this.customMenus);
    this.revision.update((revision) => revision + 1);
  }

  assignProfileMenu(payload: AssignProfileMenuPayload): void { this.saveMenu(payload.profileId, payload.sections); }

  resetMenu(profile: string): void {
    if (this.isMasterProfile(profile)) return;
    delete this.customMenus[profile];
    if (profile === 'coordinador' || profile === 'escuela') delete this.customMenus[profile === 'coordinador' ? 'escuela' : 'coordinador'];
    this.writeStorage(this.menuStorageKey, this.customMenus);
    this.revision.update((revision) => revision + 1);
  }

  menuActions(profileId: string, menuPath: string): AccessActionPermission[] {
    this.revision();
    const isAlertMenu = this.normalizeRoutePath(menuPath) === '/alertas';
    const actions = MENU_ACTIONS.filter((action) => action.id !== 'notificar' || isAlertMenu);
    if (this.isMasterProfile(profileId) && profileId !== 'administrativo') {
      return actions.map((action) => ({ ...action, enabled: true }));
    }
    const saved = this.customMenuActions[profileId]?.[menuPath] ?? {};
    return actions.map((action) => ({
      ...action,
      enabled: action.id === 'notificar'
        ? profileId !== 'tesista' && (saved[action.id] ?? true)
        : saved[action.id] ?? false,
    }));
  }

  setMenuAction(payload: SetMenuActionPayload): void {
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
          location: path.startsWith('/configuracion') ? 'settings' : 'sidebar',
          order: entries.size,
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
  private fullAccessMenu(): NavSection[] {
    const groups = new Map<string, NavSection['items']>();
    const roots = this.customMenuCatalog.filter((entry) => !entry.parentId && !entry.parentPath)
      .sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label));
    const buildItem = (entry: MenuCatalogEntry, depth: number): NavSection['items'][number] => ({
      ...entry.item,
      active: entry.item.active !== false,
      children: depth < 5 ? this.customMenuCatalog.filter((child) => child.id !== entry.id && this.isDirectChild(child, entry))
        .sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label))
        .map((child) => buildItem(child, depth + 1)) : [],
    });
    for (const entry of roots) {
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
      this.writeStorage(this.menuCatalogStorageKey, this.customMenuCatalog);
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
      if (!entry || entry.item.active === false) return;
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
    const buildChildren = (entry: MenuCatalogEntry): NavSection['items'] => catalog
      .filter((child) => child.id !== entry.id && this.isDirectChild(child, entry) && selected.has(this.menuIdentity(child.item)) && child.item.active !== false)
      .sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label))
      .map((child) => ({ ...selected.get(this.menuIdentity(child.item))!, children: buildChildren(child) }));
    const roots = catalog.filter((entry) => !entry.parentId && !entry.parentPath && selected.has(this.menuIdentity(entry.item)) && entry.item.active !== false)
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

  private migrateRequirementRoutes(): void {
    const mappings = [
      ['/configuracion/requisitos-etapa', '/configuracion/requisitos'],
      ['/configuracion/formatos-oficiales', '/configuracion/requisitos'],
    ];
    let catalogChanged = false;
    for (const [oldPath, newPath] of mappings) {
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
                  label: 'Requisitos',
                  path: newPath,
                  icon: 'clipboard',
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

  private containsMenuPath(sections: NavSection[], path: string): boolean {
    const contains = (items: NavItem[]): boolean => items.some((item) => item.path === path || contains(item.children ?? []));
    return sections.some((section) => contains(section.items));
  }

  private normalizeMenuPath(value: string): string {
    const trimmed = value.trim();
    if (!trimmed || /[?#\\]/.test(trimmed)) return '';
    return `/${trimmed.replace(/^\/+/, '').replace(/\/{2,}/g, '/')}`.replace(/\/$/, '') || '/';
  }

  private persistMenuCatalog(): void {
    this.customMenuCatalog.sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label));
    this.writeStorage(this.menuCatalogStorageKey, this.customMenuCatalog);
    this.menuCatalogRevision.update((revision) => revision + 1);
    this.revision.update((revision) => revision + 1);
  }

  private ensureCatalogSections(sections: NavSection[]): void {
    let changed = false;
    for (const section of sections) for (const item of section.items) {
      const add = (value: NavItem, parent?: NavItem): void => {
        const identity = this.menuIdentity(value);
        let entry = this.customMenuCatalog.find((candidate) => this.menuIdentity(candidate.item) === identity);
        if (!entry) {
          entry = {
            id: `menu:${identity}`,
            sectionTitle: section.title,
            item: { ...value, children: undefined },
            ...(parent ? { parentPath: parent.path, parentId: this.customMenuCatalog.find((candidate) => this.menuIdentity(candidate.item) === this.menuIdentity(parent))?.id } : {}),
            location: value.path.startsWith('/configuracion') ? 'settings' : 'sidebar',
            order: this.customMenuCatalog.length,
            aliases: [value.path],
          };
          this.customMenuCatalog.push(entry);
          changed = true;
        }
        for (const child of value.children ?? []) add(child, value);
      };
      add(item);
    }
    if (changed) {
      this.customMenuCatalog.sort((a, b) => a.order - b.order || a.item.label.localeCompare(b.item.label));
      this.writeStorage(this.menuCatalogStorageKey, this.customMenuCatalog);
    }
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
    const proposal = defaults.flatMap((section) => section.items.flatMap((item) => item.children ?? [])).find((item) => item.queryParams?.['section'] === 'propuestas');
    if (!defaultHome || !proposal) return;
    if (saved.some((section) => section.items.some((item) => this.menuIdentity(item) === this.menuIdentity(defaultHome)
      && item.children?.some((child) => this.menuIdentity(child) === this.menuIdentity(proposal))))) return;
    const sections = this.clone(saved);
    let home: NavItem | undefined;
    for (const section of sections) {
      section.items = section.items.filter((item) => {
        if (this.menuIdentity(item) === this.menuIdentity(proposal)) return false;
        if (this.menuIdentity(item) === this.menuIdentity(defaultHome)) home = item;
        item.children = (item.children ?? []).filter((child) => {
          return this.menuIdentity(child) !== this.menuIdentity(proposal);
        });
        return true;
      });
    }
    if (!home) {
      const section = sections.find((item) => item.title === defaults[0].title) ?? sections[0];
      if (!section) return;
      home = { ...defaultHome, children: [] };
      section.items.push(home);
    }
    home.children = [...(home.children ?? []), { ...proposal }];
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
    if (!home || !proposal || (proposal.parentId === home.id && proposal.parentPath === home.item.path)) return;
    this.customMenuCatalog = this.customMenuCatalog.map((entry) =>
      entry.id === proposal.id
        ? { ...entry, parentId: home.id, parentPath: home.item.path, sectionTitle: home.sectionTitle }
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
    if (academicEntry?.parentId || academicEntry?.parentPath) {
      this.customMenuCatalog = this.customMenuCatalog.map((entry) =>
        entry.id === academic.id
          ? { ...entry, parentId: undefined, parentPath: undefined }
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
      expected.set(this.menuIdentity(item), { sectionTitle: section.title, label: item.label, isMain: item.isMain });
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
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value)); }
    catch (error) { console.error(`No se pudo guardar ${key}.`, error); }
  }

  private createId(prefix: string): string { return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`; }
}
