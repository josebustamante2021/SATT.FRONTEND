import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { SessionService } from '../../auth/session.service';
import type { NavItem, NavSection } from '../../layout/app-sidebar';
import {
  AccessControlService,
  type AccessActionPermission,
  type AccessProfile,
  type AccessUser,
  type AssignmentScope,
  type CreateProfilePayload,
  type SaveUserPayload,
} from '../../services/access-control.service';
import { DesignationsService, type TeacherDirectoryEntry } from '../../services/designation.service';
import { defaultProfileMenus } from '../../shared/profile-navigation';

type AdminTab = 'profiles' | 'menus' | 'users';
interface MenuOption {
  entryId: string;
  sectionTitle: string;
  groupTitle: string;
  item: NavItem;
  key: string;
  parentPath?: string;
  parentId?: string;
  parentLabel?: string;
  level: number;
}
type PersonField = 'firstNames' | 'lastNames' | 'email';
/** Registro del directorio simulado de docentes; el DNI no se muestra, solo vincula designaciones. */
interface DirectoryPerson { dni: string; firstNames: string; lastNames: string; email: string; }

interface DirectoryCandidate {
  id: string;
  name: string;
  email: string;
}

@Component({
  selector: 'app-configuracion-usuarios-perfiles',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-usuarios-perfiles.html',
  styleUrl: './configuracion-usuarios-perfiles.scss',
})
export class ConfiguracionUsuariosPerfilesPage {
  readonly access = inject(AccessControlService);
  readonly session = inject(SessionService);
  private readonly designations = inject(DesignationsService);

  readonly tab = signal<AdminTab>('profiles');
  readonly profileSearch = signal('');
  readonly profileStateFilter = signal('all');
  readonly profilePage = signal(1);
  readonly userPage = signal(1);
  readonly pageSize = 10;
  readonly profileFormOpen = signal(false);
  readonly pendingProfileInactivation = signal<AccessProfile | null>(null);
  readonly editingProfileId = signal<string | null>(null);
  readonly profileError = signal('');
  readonly profileDraft = signal<CreateProfilePayload>(this.emptyProfileDraft());
  readonly menuProfileStateFilter = signal('all');
  readonly programSearch = signal('');
  readonly copyProfileId = signal('');
  readonly collapsedSections = signal<string[]>([]);
  readonly menuOptionSearch = signal('');
  readonly menuPageSizes = [5, 10, 20, 50];
  readonly menuPage = signal(1);
  readonly menuPageSize = signal(10);
  readonly selectedMenuProfile = signal(
    String(
      this.access.getProfileById('administrativo')?.id ??
        this.access.profiles()[0]?.id ??
        'administrativo',
    ),
  );
  readonly menuDraft = signal<NavSection[]>([]);
  readonly userSearch = signal('');
  readonly userFormOpen = signal(false);
  readonly pendingUserInactivation = signal<AccessUser | null>(null);
  readonly editingUserId = signal<string | null>(null);
  readonly userError = signal('');
  readonly directorySearch = signal('');
  readonly firstNames = signal('');
  readonly lastNames = signal('');
  readonly personField = signal<PersonField | null>(null);
  readonly personResults = signal<DirectoryPerson[]>([]);
  readonly userDraft = signal<SaveUserPayload>({
    name: '',
    email: '',
    profileId: '',
    programIds: [],
    campusIds: [],
    active: true,
  });

  readonly filteredProfiles = computed(() => {
    const query = this.profileSearch().trim().toLocaleLowerCase();
    const state = this.profileStateFilter();
    return this.access.profiles().filter((item) => {
      const matchesQuery =
        !query ||
        [item.name, item.description, item.identifierAd, String(item.id)].some((value) =>
          value.toLocaleLowerCase().includes(query),
        );
      const matchesState = state === 'all' || (state === 'active' ? item.active : !item.active);
      return matchesQuery && matchesState;
    });
  });
  readonly filteredMenuProfiles = computed(() => {
    const state = this.menuProfileStateFilter();
    return this.access
      .profiles()
      .filter((item) => state === 'all' || (state === 'active' ? item.active : !item.active));
  });
  readonly availableMenuOptions = computed(() => {
    const catalog = this.access.menuCatalog();
    const query = this.menuOptionSearch().trim().toLocaleLowerCase();
    
    return catalog
      .map((entry) => {
        const hierarchy = this.menuHierarchy(entry);
        const parentLabel = catalog.find((parent) => parent.id === entry.parentId)?.item.label
          ?? catalog.find((parent) => parent.item.path === entry.parentPath)?.item.label;
        return {
          entryId: entry.id,
          sectionTitle: entry.sectionTitle,
          groupTitle: hierarchy.length > 1 ? hierarchy.slice(0, -1).join(' → ') : entry.sectionTitle,
          item: { ...entry.item, active: entry.effectiveActive },
          key: this.menuIdentity(entry.item),
          parentPath: entry.parentPath,
          parentId: entry.parentId,
          parentLabel,
          level: this.menuLevel(entry),
        };
      })
      .filter((option) => (!query
        || [
          option.groupTitle,
          option.sectionTitle,
          option.item.label,
          this.menuPath(option.item),
          ...this.menuActions(this.selectedMenuProfile(), option.key).map((action) => action.label),
        ].some((value) => value.toLocaleLowerCase().includes(query)))
        && option.item.active !== false)
      .sort(
        (a, b) =>
          a.groupTitle.localeCompare(b.groupTitle) || a.level - b.level || a.item.label.localeCompare(b.item.label),
      );
  });
  readonly showMenuOptions = computed(() => !!this.selectedMenuProfile());
  readonly menuTotalPages = computed(() => Math.max(1, Math.ceil(this.availableMenuOptions().length / this.menuPageSize())));
  readonly menuSafePage = computed(() => Math.min(this.menuPage(), this.menuTotalPages()));
  readonly pagedMenuOptions = computed(() => {
    const start = (this.menuSafePage() - 1) * this.menuPageSize();
    return this.availableMenuOptions().slice(start, start + this.menuPageSize());
  });
  readonly menuPageStart = computed(() => this.availableMenuOptions().length ? (this.menuSafePage() - 1) * this.menuPageSize() + 1 : 0);
  readonly menuPageEnd = computed(() => Math.min(this.menuSafePage() * this.menuPageSize(), this.availableMenuOptions().length));
  readonly filteredProgramOptions = computed(() => { const q = this.programSearch().trim().toLocaleLowerCase(); return this.programOptions().filter((program) => program.name.toLocaleLowerCase().includes(q)); });
  readonly filteredUsers = computed(() => {
    const query = this.userSearch().trim().toLocaleLowerCase();
    return this.access
      .users()
      .filter(
        (user) =>
          !query ||
          [user.name, user.email].some((value) => value.toLocaleLowerCase().includes(query)),
      );
  });
  readonly paginatedProfiles = computed(() =>
    this.filteredProfiles().slice(
      (this.profilePage() - 1) * this.pageSize,
      this.profilePage() * this.pageSize,
    ),
  );
  readonly profileTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredProfiles().length / this.pageSize)),
  );
  readonly paginatedUsers = computed(() =>
    this.filteredUsers().slice(
      (this.userPage() - 1) * this.pageSize,
      this.userPage() * this.pageSize,
    ),
  );
  readonly userTotalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredUsers().length / this.pageSize)),
  );

  constructor() {
    this.loadMenuForSelectedProfile();
    // Al terminar de cargar perfiles, menús y acciones desde SATT.API se refresca el menú del perfil elegido.
    effect(() => { if (!this.access.accessLoading()) this.loadMenuForSelectedProfile(); });
  }

  setTab(tab: AdminTab): void {
    this.tab.set(tab);
    if (tab === 'menus') this.loadMenuForSelectedProfile();
  }
  inputValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  }
  setProfileSearch(event: Event): void {
    this.profileSearch.set(this.inputValue(event));
    this.profilePage.set(1);
  }
  setProfileStateFilter(event: Event): void {
    this.profileStateFilter.set(this.inputValue(event));
    this.profilePage.set(1);
  }
  setUserSearch(event: Event): void {
    this.userSearch.set(this.inputValue(event));
    this.userPage.set(1);
  }
  previousProfilePage(): void { this.profilePage.update((value) => Math.max(1, value - 1)); }
  nextProfilePage(): void { this.profilePage.update((value) => Math.min(this.profileTotalPages(), value + 1)); }
  previousUserPage(): void { this.userPage.update((value) => Math.max(1, value - 1)); }
  nextUserPage(): void { this.userPage.update((value) => Math.min(this.userTotalPages(), value + 1)); }
  scopeLabel(scope: AssignmentScope): string {
    return scope === 'per-expediente'
      ? 'Designación por expediente; carrera/local se mantiene en la designación'
      : 'Expedientes filtrados por escuela/carrera y local';
  }

  setProfileField(field: 'id' | 'name' | 'description' | 'identifierAd', event: Event): void {
    const value = this.inputValue(event);
    this.profileDraft.update((draft) =>
      field === 'id'
        ? {
            ...draft,
            id: value,
            identifierAd: this.defaultAdIdentifier(value),
            excludeProgramAndLocal: this.isPerExpediente(value),
            assignmentScope: this.scopeFor(value),
          }
        : { ...draft, [field]: value },
    );
  }
  setProfileCheckbox(field: 'excludeProgramAndLocal', event: Event): void {
    this.profileDraft.update((draft) => ({ ...draft, [field]: this.checked(event) }));
  }
  submitProfile(event: Event): void {
    event.preventDefault();
    const draft = this.profileDraft();
    if (!draft.id.trim() || !draft.name.trim() || !draft.identifierAd.trim()) {
      this.profileError.set('Completa identificador, nombre e identificador AD.');
      return;
    }
    const payload = { ...draft, id: draft.id.trim().toLocaleLowerCase().replace(/\s+/g, '-') };
    if (!this.access.saveProfile(payload, this.editingProfileId() ?? undefined)) {
      this.profileError.set('Ya existe un perfil con ese identificador.');
      return;
    }
    this.profileDraft.set(this.emptyProfileDraft());
    this.editingProfileId.set(null);
    this.profileFormOpen.set(false);
    this.profileError.set('');
  }
  cancelProfileCreate(): void {
    this.profileFormOpen.set(false);
    this.editingProfileId.set(null);
    this.profileError.set('');
    this.profileDraft.set(this.emptyProfileDraft());
  }
  openProfileCreate(): void { this.editingProfileId.set(null); this.profileDraft.set(this.emptyProfileDraft()); this.profileError.set(''); this.profileFormOpen.set(true); }
  editProfile(profile: AccessProfile): void {
    this.editingProfileId.set(String(profile.id));
    this.profileDraft.set({ id: String(profile.id), name: profile.name, description: profile.description, active: profile.active, identifierAd: profile.identifierAd, excludeProgramAndLocal: profile.excludeProgramAndLocal, assignmentScope: profile.assignmentScope });
    this.profileError.set(''); this.profileFormOpen.set(true);
  }
  updateDescription(profile: AccessProfile, event: Event): void {
    this.access.saveProfile({ ...profile, description: this.inputValue(event) }, profile.id);
  }
  setProfileState(profile: AccessProfile): void {
    if (this.access.isMasterProfile(profile.id)) return;
    if (profile.active) {
      this.pendingProfileInactivation.set(profile);
      return;
    }
    this.access.setProfileState(profile.id, { active: true });
  }

  cancelProfileInactivation(): void { this.pendingProfileInactivation.set(null); }

  confirmProfileInactivation(): void {
    const profile = this.pendingProfileInactivation();
    if (!profile) return;
    this.pendingProfileInactivation.set(null);
    this.access.setProfileState(profile.id, { active: false });
  }

  setMenuSearch(event: Event): void { this.menuOptionSearch.set(this.inputValue(event)); this.menuPage.set(1); }
  setMenuPageSize(event: Event): void { this.menuPageSize.set(Number(this.inputValue(event)) || 10); this.menuPage.set(1); }
  previousMenuPage(): void { this.menuPage.set(Math.max(1, this.menuSafePage() - 1)); }
  nextMenuPage(): void { this.menuPage.set(Math.min(this.menuTotalPages(), this.menuSafePage() + 1)); }
  selectMenuProfile(event: Event): void {
    this.selectedMenuProfile.set(this.inputValue(event));
    this.menuPage.set(1);
    this.loadMenuForSelectedProfile();
  }
  selectedMenuIsMaster(): boolean {
    return this.access.isMasterProfile(this.selectedMenuProfile());
  }
  selectedMenuCanEdit(): boolean {
    return this.selectedMenuProfile() === 'administrativo' || !this.selectedMenuIsMaster();
  }
  menuActions(profileId: string, path: string): AccessActionPermission[] {
    return this.access.menuActions(profileId, path);
  }
  isMenuAssigned(option: MenuOption): boolean {
    return this.findMenuItem(this.menuDraft(), option.key) !== null;
  }
  toggleMenuOption(option: MenuOption, event: Event): void {
    if (!this.selectedMenuCanEdit()) return;
    const enabled = this.checked(event);
    const draft = this.cloneMenu();
    const existing = this.findMenuItem(draft, option.key);
    if (!enabled && existing) {
      for (const section of draft) if (this.removeMenuIdentity(section.items, option.key)) break;
    } else if (enabled && !existing) {
      const sectionIndex = Math.max(
        0,
        draft.findIndex((section) => section.title === option.sectionTitle),
      );
      if (!draft[sectionIndex]) draft.push({ title: option.sectionTitle, items: [] });
      const targetSection = draft[sectionIndex] ?? draft[draft.length - 1];
      this.ensureMenuOption(targetSection.items, option);
    }
    this.menuDraft.set(draft);
  }
  toggleAction(path: string, action: AccessActionPermission, event: Event): void {
    if (this.selectedMenuCanEdit())
      this.access.setMenuAction({
        profileId: this.selectedMenuProfile(),
        menuPath: path,
        actionId: action.id,
        enabled: this.checked(event),
      });
  }
  toggleSection(sectionTitle: string, event: Event): void {
    if (!this.selectedMenuCanEdit()) return;
    const keys = this.availableMenuOptions().filter((option) => option.groupTitle === sectionTitle).map((option) => option.key);
    const enable = this.checked(event);
    const draft = this.cloneMenu();
    for (const key of keys) { const found = this.findMenuItem(draft, key); if (!enable && found) { for (const section of draft) if (this.removeMenuIdentity(section.items, key)) break; } else if (enable && !found) { const option = this.availableMenuOptions().find((item) => item.key === key); if (option) { let section = draft.find((item) => item.title === sectionTitle); if (!section) { section = { title: sectionTitle, items: [] }; draft.push(section); } this.ensureMenuOption(section.items, option); } } }
    this.menuDraft.set(draft);
  }
  sectionOptions(): string[] { return [...new Set(this.pagedMenuOptions().map((option) => option.groupTitle))]; }
  sectionAssigned(sectionTitle: string): boolean { const options = this.availableMenuOptions().filter((option) => option.groupTitle === sectionTitle); return options.length > 0 && options.every((option) => this.isMenuAssigned(option)); }
  saveProfileMenu(): void {
    if (this.selectedMenuCanEdit())
      this.access.assignProfileMenu({
        profileId: this.selectedMenuProfile(),
        sections: this.cloneMenu(),
      });
  }

  /** Abre el alta con el perfil elegido y copia carreras/locales de un usuario con ese perfil. */
  copyPermission(): void {
    const profileId = this.copyProfileId();
    if (!profileId) return;
    const holders = this.access.users().filter((user) => user.profileId === profileId);
    const source = holders.find((user) => user.active) ?? holders[0];
    this.openUserForm();
    this.userDraft.update((draft) => ({
      ...draft,
      profileId,
      programIds: source ? [...source.programIds] : [],
      campusIds: source ? [...source.campusIds] : [],
    }));
  }
  openUserForm(): void {
    this.editingUserId.set(null);
    this.userError.set('');
    this.directorySearch.set('');
    this.resetPersonSearch();
    const first = this.access.activeProfiles()[0];
    this.userDraft.set({
      name: '',
      email: '',
      dni: '',
      profileId: String(first?.id ?? ''),
      programIds: [],
      campusIds: [],
      active: true,
    });
    this.userFormOpen.set(true);
  }
  editUser(user: AccessUser): void {
    this.editingUserId.set(user.id);
    this.userDraft.set({
      name: user.name,
      email: user.email,
      dni: user.dni ?? '',
      profileId: user.profileId,
      programIds: [...user.programIds],
      campusIds: [...user.campusIds],
      active: user.active,
    });
    this.userError.set('');
    this.directorySearch.set('');
    this.userFormOpen.set(true);
  }
  closeUserForm(): void {
    this.userFormOpen.set(false);
    this.userError.set('');
    this.editingUserId.set(null);
  }
  /** Simulador de búsqueda: sugiere docentes del directorio y autocompleta Nombres, Apellidos y Correo. */
  searchPerson(field: PersonField, event: Event): void {
    const value = this.inputValue(event);
    if (field === 'firstNames') this.firstNames.set(value);
    else if (field === 'lastNames') this.lastNames.set(value);
    this.userDraft.update((draft) => ({
      ...draft,
      ...(field === 'email' ? { email: value } : { name: `${this.firstNames()} ${this.lastNames()}`.trim() }),
    }));
    this.personField.set(field);
    const term = field === 'email' ? value.split('@')[0].replace(/[._-]+/g, ' ') : value;
    if (term.trim().length < 2) { this.personResults.set([]); return; }
    this.designations.searchTeachers(term).subscribe((entries) => {
      const registered = new Set(this.access.users().map((user) => user.email.toLocaleLowerCase()));
      this.personResults.set(entries.map((entry) => this.toDirectoryPerson(entry)).filter((person) => !registered.has(person.email)).slice(0, 6));
    });
  }
  selectPerson(person: DirectoryPerson): void {
    this.firstNames.set(person.firstNames);
    this.lastNames.set(person.lastNames);
    this.userDraft.update((draft) => ({ ...draft, name: `${person.firstNames} ${person.lastNames}`.trim(), email: person.email, dni: person.dni }));
    this.resetPersonSearch();
  }
  closePersonList(): void { this.personField.set(null); }
  private resetPersonSearch(): void { this.personField.set(null); this.personResults.set([]); this.firstNames.set(''); this.lastNames.set(''); }
  private toDirectoryPerson(entry: TeacherDirectoryEntry): DirectoryPerson {
    const [lastNames, firstNames] = entry.fullName.includes(',') ? entry.fullName.split(',').map((part) => part.trim()) : ['', entry.fullName.trim()];
    const plain = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z]/g, '');
    const local = `${plain(firstNames.split(' ')[0] ?? '')}.${plain(lastNames.split(' ')[0] ?? '')}`.replace(/^\.|\.$/g, '');
    return { dni: entry.dni, firstNames, lastNames, email: `${local}@upsjb.edu.pe` };
  }
  selectUserProfile(event: Event): void {
    const profileId = this.inputValue(event);
    const profile = this.access.getProfileById(profileId);
    this.userDraft.update((draft) => ({
      ...draft,
      profileId,
      programIds: profile?.excludeProgramAndLocal ? [] : draft.programIds,
      campusIds: profile?.excludeProgramAndLocal ? [] : draft.campusIds,
    }));
  }
  setMultiSelection(field: 'programIds' | 'campusIds', event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.userDraft.update((draft) => ({
      ...draft,
      [field]: [...target.selectedOptions].map((option) => option.value),
    }));
  }
  setUserActive(event: Event): void {
    this.userDraft.update((draft) => ({ ...draft, active: this.checked(event) }));
  }
  selectCandidate(candidate: DirectoryCandidate): void {
    this.userDraft.update((draft) => ({ ...draft, name: candidate.name, email: candidate.email }));
    this.directorySearch.set(candidate.email);
  }
  directoryCandidates(): DirectoryCandidate[] {
    const query = this.directorySearch().trim().toLocaleLowerCase();
    if (!query) return [];
    const current = this.session.activeSession();
    const candidates = [
      ...this.access.users().map((user) => ({ id: user.id, name: user.name, email: user.email })),
      ...(current
        ? [{ id: `session:${current.email}`, name: current.displayName, email: current.email }]
        : []),
    ];
    return [
      ...new Map(
        candidates
          .filter((item) => `${item.name} ${item.email}`.toLocaleLowerCase().includes(query))
          .map((item) => [item.email.toLocaleLowerCase(), item]),
      ).values(),
    ].slice(0, 6);
  }
  selectableProfiles(): AccessProfile[] {
    return this.access.activeProfiles();
  }
  selectedUserProfile(): AccessProfile | undefined {
    return this.access.getProfileById(this.userDraft().profileId);
  }
  /** Carreras/programas de SATT.API (`/api/Programa`). */
  programOptions() {
    const allCareers = this.access.programCatalog();
    const selected = new Set(this.userDraft().programIds);
    const available = allCareers.filter((career) => career.active);
    const savedInactive = allCareers
      .filter((career) => selected.has(career.id) && !career.active)
      .map((career) => ({ ...career, name: `${career.name} · Inactiva` }));
    const known = new Set(allCareers.map((career) => career.id));
    const savedLegacy = [...selected]
      .filter((id) => !known.has(id))
      .map((id) => ({ id, name: `Registro anterior (${id})`, facultyName: 'Asignación existente', active: false }));
    return [...available, ...savedInactive, ...savedLegacy];
  }
  /** Locales/campus de SATT.API (`/api/SedeCampus`). */
  campusOptions() {
    const selected = new Set(this.userDraft().campusIds);
    const all = this.access.campusCatalog();
    const label = (item: { name: string; branch: string }) => item.branch ? `${item.branch} · ${item.name}` : item.name;
    const active = all.filter((item) => item.active).map((item) => ({ id: item.id, label: label(item) }));
    const selectedInactive = all.filter((item) => selected.has(item.id) && !item.active)
      .map((item) => ({ id: item.id, label: `${label(item)} · Inactivo` }));
    const known = new Set(all.map((item) => item.id));
    const legacy = [...selected].filter((id) => !known.has(id)).map((id) => ({ id, label: `Registro anterior (${id})` }));
    return [...active, ...selectedInactive, ...legacy];
  }
  submitUser(event: Event): void {
    event.preventDefault();
    const profile = this.selectedUserProfile();
    if (!this.userDraft().name.trim() || !this.userDraft().email.trim() || !profile) {
      this.userError.set('Completa nombre, correo y perfil.');
      return;
    }
    if (
      !profile.excludeProgramAndLocal &&
      (!this.userDraft().programIds.length || !this.userDraft().campusIds.length)
    ) {
      this.userError.set('Selecciona al menos una carrera/programa y un local.');
      return;
    }
    const duplicate = !this.editingUserId() ? this.access.users().find((user) => user.email.toLocaleLowerCase() === this.userDraft().email.trim().toLocaleLowerCase()) : undefined;
    if (duplicate) { this.editUser(duplicate); this.userError.set('El correo ya existe; se abri� el usuario para editar sus permisos.'); return; }
    if (!this.access.saveUser(this.userDraft(), this.editingUserId() ?? undefined)) {
      this.userError.set(
        'No se pudo guardar. Verifica el correo duplicado, que el docente no esté vinculado a otro usuario y las asignaciones requeridas.',
      );
      return;
    }
    this.closeUserForm();
  }
  setUserState(user: AccessUser, active: boolean): void {
    if (active) {
      this.access.setUserState(user.id, { active: true });
      return;
    }
    this.pendingUserInactivation.set(user);
  }

  cancelUserInactivation(): void { this.pendingUserInactivation.set(null); }

  confirmUserInactivation(): void {
    const user = this.pendingUserInactivation();
    if (!user) return;
    this.pendingUserInactivation.set(null);
    this.access.setUserState(user.id, { active: false });
  }
  profileName(id: string): string {
    return this.access.getProfileById(id)?.name ?? 'Perfil no disponible';
  }
  programNames(ids: string[]): string {
    return (
      ids
        .map((id) => this.programOptions().find((option) => option.id === id)?.name ?? id)
        .join(', ') || 'No aplica'
    );
  }
  campusNames(ids: string[]): string {
    return (
      ids
        .map((id) => this.campusOptions().find((item) => item.id === id)?.label ?? id)
        .join(', ') || 'No aplica'
    );
  }
  private loadMenuForSelectedProfile(): void {
    const id = this.selectedMenuProfile();
    this.menuDraft.set(this.access.menuFor(id, defaultProfileMenus[id] ?? []));
  }
  private findMenuItem(sections: NavSection[], key: string): NavItem | null {
    const find = (items: NavItem[]): NavItem | null => {
      for (const item of items) {
        if (this.menuIdentity(item) === key) return item;
        const child = find(item.children ?? []);
        if (child) return child;
      }
      return null;
    };
    for (const section of sections) { const result = find(section.items); if (result) return result; }
    return null;
  }
  private removeMenuIdentity(items: NavItem[], key: string): boolean {
    const index = items.findIndex((item) => this.menuIdentity(item) === key);
    if (index >= 0) { items.splice(index, 1); return true; }
    return items.some((item) => this.removeMenuIdentity(item.children ?? [], key));
  }
  private ensureMenuOption(items: NavItem[], option: MenuOption): void {
    if (this.findMenuItem([{ title: '', items }], option.key)) return;
    const parentEntry = option.parentId ? this.access.menuCatalog().find((candidate) => candidate.id === option.parentId) : undefined;
    const parent: MenuOption | undefined = parentEntry ? {
      entryId: parentEntry.id,
      sectionTitle: parentEntry.sectionTitle,
      groupTitle: this.menuHierarchy(parentEntry).slice(0, -1).join(' → ') || parentEntry.sectionTitle,
      item: { ...parentEntry.item, active: parentEntry.effectiveActive },
      key: this.menuIdentity(parentEntry.item), parentId: parentEntry.parentId, parentPath: parentEntry.parentPath, level: this.menuLevel(parentEntry),
    } : undefined;
    const fallbackParent = option.parentPath ? this.availableMenuOptions().find((candidate) => candidate.item.path === option.parentPath && candidate.level === option.level - 1) : undefined;
    const targetParent = parent ?? fallbackParent;
    if (!targetParent) { items.push({ ...option.item, children: [] }); return; }
    this.ensureMenuOption(items, targetParent);
    const parentItem = this.findMenuItem([{ title: '', items }], targetParent.key);
    if (parentItem) parentItem.children = [...(parentItem.children ?? []), { ...option.item, children: [] }];
  }
  private cloneMenu(): NavSection[] {
    return JSON.parse(JSON.stringify(this.menuDraft())) as NavSection[];
  }
  menuPath(item: NavItem): string {
    const query = new URLSearchParams(item.queryParams ?? {}).toString();
    return query ? `${item.path}?${query}` : item.path;
  }
  private menuIdentity(item: NavItem): string { return this.menuPath(item); }
  private menuLevel(entry: { parentId?: string; parentPath?: string }): number {
    let current = entry; let level = 1; const visited = new Set<string>();
    while (current.parentId || current.parentPath) {
      const catalog = this.access.menuCatalog();
      const parent = catalog.find((candidate) => candidate.id === current.parentId) ?? catalog.find((candidate) => candidate.item.path === current.parentPath);
      if (!parent || visited.has(parent.id)) break;
      visited.add(parent.id); current = parent; level++;
    }
    return level;
  }
  private menuHierarchy(entry: { id: string; sectionTitle: string; parentId?: string; parentPath?: string }): string[] {
    const catalog = this.access.menuCatalog();
    const labels: string[] = [];
    const visited = new Set<string>();
    let current: typeof entry | undefined = entry;
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      const item = catalog.find((candidate) => candidate.id === current?.id);
      if (item) labels.unshift(item.item.label);
      current = current.parentId
        ? catalog.find((candidate) => candidate.id === current?.parentId)
        : current.parentPath
          ? catalog.find((candidate) => candidate.item.path === current?.parentPath)
          : undefined;
    }
    return labels.length ? labels : [entry.sectionTitle];
  }
  private defaultAdIdentifier(id: string): string {
    if (id.trim().toLocaleLowerCase() === 'tesista')
      return 'estudiantes-upsjb; estudiantes-uspjsb; Egresados-upsjb';
    if (['jurado', 'revisor'].includes(id.trim().toLocaleLowerCase()))
      return 'docentes-upsjb; docentes-upsajb';
    return 'SATT-upsjb';
  }
  private isPerExpediente(id: string): boolean {
    return ['asesor', 'jurado', 'revisor'].includes(id.trim().toLocaleLowerCase());
  }
  private scopeFor(id: string): AssignmentScope {
    return this.isPerExpediente(id) ? 'per-expediente' : 'school-program-local';
  }
  private emptyProfileDraft(): CreateProfilePayload {
    return {
      id: '',
      name: '',
      description: '',
      active: true,
      identifierAd: 'SATT-upsjb',
      excludeProgramAndLocal: false,
      assignmentScope: 'school-program-local',
    };
  }
  private checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }
}
