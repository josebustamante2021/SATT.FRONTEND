import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { AppIconComponent } from '../../shared/app-icon';
import { AccessControlService, MenuCatalogEntry, MenuDatabaseRecord, MenuLocation, MenuRecordType } from '../../services/access-control.service';
import { defaultProfileMenus } from '../../shared/profile-navigation';

type MenuDraft = { id?: string; label: string; path: string; queryParams: string; icon: string; sectionTitle: string; parentId: string; menuType: MenuRecordType; level: number; location: MenuLocation; order: number; active: boolean; visible: boolean; expandable: boolean; isMain: boolean };
const ICONS = ['home', 'file-edit', 'file', 'user', 'users', 'bell', 'settings', 'research', 'campus', 'school', 'review', 'clipboard', 'presentation', 'award', 'folder', 'inbox', 'book'];

@Component({
  selector: 'app-configuracion-menu',
  standalone: true,
  imports: [CommonModule, AppIconComponent],
  templateUrl: './configuracion-menu.html',
  styleUrl: './configuracion-menu.scss',
})
export class ConfiguracionMenuPage {
  private readonly access = inject(AccessControlService);
  readonly icons = ICONS;
  readonly search = signal('');
  readonly stateFilter = signal('all');
  readonly locationFilter = signal('all');
  readonly sectionFilter = signal('all');
  readonly typeFilter = signal('all');
  readonly levelFilter = signal('all');
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly formOpen = signal(false);
  readonly pendingDelete = signal<MenuCatalogEntry | null>(null);
  readonly pendingInactivation = signal<MenuCatalogEntry | null>(null);
  private pendingFormInactivation = false;
  private allowConfirmedInactivationSave = false;
  readonly error = signal('');
  readonly notice = signal('');
  readonly draft = signal<MenuDraft>(this.emptyDraft());
  readonly entries = signal<MenuCatalogEntry[]>(this.access.menuCatalog());
  /** Estado del catálogo en SATT.API (carga inicial y errores al guardar). */
  readonly catalogLoading = this.access.menuCatalogLoading;
  readonly catalogError = this.access.menuCatalogError;
  constructor() {
    this.access.registerNavigationDefaults(defaultProfileMenus);
    this.access.reloadMenuCatalog();
    // Refresca la tabla cuando el catálogo cambia (carga de la API, ids asignados al guardar, recargas tras un error).
    effect(() => { this.access.menuCatalogRevision(); this.refresh(); });
  }
  readonly filteredEntries = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    const state = this.stateFilter();
    const location = this.locationFilter();
    const section = this.sectionFilter();
    const type = this.typeFilter();
    const level = this.levelFilter();
    return [...this.entries()].filter((entry) => {
      const matchesQuery = !query || [entry.item.label, entry.item.path, entry.item.icon, entry.sectionTitle].some((value) => value.toLocaleLowerCase().includes(query));
      const matchesState = state === 'all' || (state === 'active' ? entry.effectiveActive !== false : entry.effectiveActive === false);
      const depth = this.depth(entry);
      const matchesType = type === 'all' || entry.menuType === type;
      return matchesQuery && matchesState && (location === 'all' || entry.location === location) && (section === 'all' || entry.sectionTitle === section) && matchesType && (level === 'all' || depth === Number(level));
    }).sort((a, b) => a.sectionTitle.localeCompare(b.sectionTitle) || this.depth(a) - this.depth(b) || a.order - b.order || a.item.label.localeCompare(b.item.label));
  });
  readonly sections = computed(() => [...new Set(this.entries().map((entry) => entry.sectionTitle))].sort((a, b) => a.localeCompare(b)));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredEntries().length / this.pageSize)));
  readonly paginatedEntries = computed(() => this.filteredEntries().slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize));
  readonly parentOptions = computed(() => this.entries().filter((entry) =>
    entry.item.active !== false
    && entry.item.visible !== false
    && entry.menuType !== 'OPCION'
    && entry.expandable
    && entry.location === this.draft().location
    && this.depth(entry) === this.draft().level - 1
    && this.depth(entry) < 5
    && (!this.draft().id || !this.isCatalogDescendant(entry, this.draft().id!)),
  ));

  inputValue(event: Event): string { return (event.target as HTMLInputElement | HTMLSelectElement).value; }
  setFilter(field: 'search' | 'state' | 'location' | 'section' | 'type' | 'level', event: Event): void {
    const value = this.inputValue(event);
    const filters = {
      search: this.search,
      state: this.stateFilter,
      location: this.locationFilter,
      section: this.sectionFilter,
      type: this.typeFilter,
      level: this.levelFilter,
    };
    filters[field].set(value);
    this.page.set(1);
  }
  previousPage(): void { this.page.update((value) => Math.max(1, value - 1)); }
  nextPage(): void { this.page.update((value) => Math.min(this.totalPages(), value + 1)); }
  locationLabel(location: MenuLocation): string { return ({ LATERAL: 'Lateral', SUPERIOR: 'Superior' })[location]; }
  menuTypeLabel(menuType: MenuRecordType): string { return ({ PRINCIPAL: 'Principal', SUBMENU: 'Submenú', OPCION: 'Opción' })[menuType]; }
  databaseRecord(entry: MenuCatalogEntry): MenuDatabaseRecord {
    const record = this.access.menuDatabaseRecord(entry.id);
    if (!record) throw new Error(`No se encontró el registro de menú ${entry.id}.`);
    return record;
  }
  menuPath(entry: MenuCatalogEntry): string { const query = new URLSearchParams(entry.item.queryParams ?? {}).toString(); return query ? `${entry.item.path}?${query}` : entry.item.path; }
  isParentInactive(entry: MenuCatalogEntry): boolean { const parent = this.entries().find((item) => item.id === entry.parentId) ?? this.entries().find((item) => item.item.path === entry.parentPath); return !!parent && parent.item.active === false; }
  openCreate(): void { const nextOrder = Math.max(-1, ...this.entries().map((entry) => entry.order)) + 1; this.draft.set({ ...this.emptyDraft(), order: nextOrder }); this.error.set(''); this.formOpen.set(true); }
  edit(entry: MenuCatalogEntry): void {
    const parentId = entry.parentId
      ?? this.entries().find((candidate) => candidate.item.path === entry.parentPath)?.id
      ?? '';
    const level = this.depth(entry);
    this.draft.set({
      id: entry.id,
      label: entry.item.label,
      path: entry.item.path,
      queryParams: new URLSearchParams(entry.item.queryParams ?? {}).toString(),
      icon: entry.item.icon,
      sectionTitle: entry.sectionTitle,
      parentId,
      menuType: entry.menuType,
      level,
      location: entry.location,
      order: entry.order,
      active: entry.item.active !== false,
      visible: entry.item.visible !== false,
      expandable: entry.expandable,
      isMain: entry.item.isMain === true,
    });
    this.error.set('');
    this.formOpen.set(true);
  }
  setField(field: 'label' | 'path' | 'queryParams' | 'icon' | 'sectionTitle' | 'location', event: Event): void {
    const nextValue = this.inputValue(event);
    this.draft.update((value) => {
      if (field !== 'location') return { ...value, [field]: nextValue };
      const parent = this.entries().find((entry) => entry.id === value.parentId);
      if (parent && parent.location !== nextValue) {
        return { ...value, location: nextValue as MenuLocation, parentId: '', menuType: 'PRINCIPAL', level: 1, expandable: true };
      }
      return { ...value, location: nextValue as MenuLocation };
    });
  }
  setMenuType(event: Event): void {
    const menuType = this.inputValue(event) as MenuRecordType;
    this.draft.update((value) => ({
      ...value,
      menuType,
      level: menuType === 'PRINCIPAL' ? 1 : Math.max(2, value.level),
      parentId: menuType === 'PRINCIPAL' ? '' : value.parentId,
      expandable: menuType === 'OPCION' ? false : true,
    }));
  }
  setLevel(event: Event): void {
    const level = Math.min(5, Math.max(1, Number(this.inputValue(event)) || 1));
    this.draft.update((value) => {
      const parent = value.parentId
        ? this.entries().find((entry) => entry.id === value.parentId)
        : undefined;
      const parentMatches = parent && this.depth(parent) === level - 1;
      const menuType = level === 1 ? 'PRINCIPAL' : value.menuType === 'PRINCIPAL' ? 'SUBMENU' : value.menuType;
      return {
        ...value,
        level,
        menuType,
        expandable: menuType === 'OPCION' ? false : value.menuType === menuType ? value.expandable : true,
        parentId: level === 1 ? '' : parentMatches ? value.parentId : '',
      };
    });
  }
  setParent(event: Event): void {
    const parentId = this.inputValue(event);
    const parent = this.entries().find((entry) => entry.id === parentId);
    this.draft.update((value) => ({
      ...value,
      parentId,
      menuType: parent ? 'SUBMENU' : 'PRINCIPAL',
      expandable: true,
      level: parent ? this.depth(parent) + 1 : 1,
    }));
  }
  setOrder(event: Event): void { const order = Number(this.inputValue(event)); this.draft.update((value) => ({ ...value, order: Number.isFinite(order) ? Math.max(0, Math.trunc(order)) : 0 })); }
  setActive(event: Event): void { this.draft.update((value) => ({ ...value, active: (event.target as HTMLInputElement).checked })); }
  setVisible(event: Event): void { this.draft.update((value) => ({ ...value, visible: (event.target as HTMLInputElement).checked })); }
  setExpandable(event: Event): void { this.draft.update((value) => ({ ...value, expandable: (event.target as HTMLInputElement).checked })); }
  setMain(event: Event): void { this.draft.update((value) => ({ ...value, isMain: (event.target as HTMLInputElement).checked })); }
  save(event: Event): void {
    event.preventDefault();
    this.error.set('');
    const draft = this.draft();
    const normalizedPath = this.normalizePath(draft.path);
    if (!normalizedPath) { this.error.set('Ingresa una ruta válida sin parámetros ni barras invertidas.'); return; }
    const queryParams = Object.fromEntries(new URLSearchParams(draft.queryParams.trim()));
    const identity = this.menuIdentity(normalizedPath, queryParams);
    if (this.entries().some((entry) => entry.id !== draft.id && this.menuIdentity(entry.item.path, entry.item.queryParams) === identity)) { this.error.set('Ya existe un menú o submenú con esa ruta y parámetros.'); return; }
    const parent = this.entries().find((entry) => entry.id === draft.parentId);
    if (draft.menuType === 'PRINCIPAL' && parent) { this.error.set('Un menú principal no puede tener un menú padre.'); return; }
    if (draft.menuType !== 'PRINCIPAL' && !parent) { this.error.set('Selecciona el menú padre para una opción o submenú.'); return; }
    if (parent && parent.location !== draft.location) { this.error.set('El menú hijo debe conservar la ubicación de su padre.'); return; }
    if (parent?.menuType === 'OPCION') { this.error.set('Una opción no puede contener submenús.'); return; }
    if (parent && !parent.expandable) { this.error.set('El menú padre no permite elementos hijos.'); return; }
    const existing = this.entries().find((entry) => entry.id === draft.id);
    if (existing && parent && this.isCatalogDescendant(parent, existing.id)) { this.error.set('No puedes colocar un menú dentro de uno de sus propios submenús.'); return; }
    if (parent && this.depth(parent) >= 5) { this.error.set('La navegación admite hasta cinco niveles.'); return; }
    const children = existing ? this.childrenOf(existing.id) : [];
    const hasChildren = children.length > 0;
    if (children.some((entry) => entry.location !== draft.location)) { this.error.set('La ubicación debe coincidir con la de todos sus submenús.'); return; }
    if ((draft.menuType === 'OPCION' || !draft.expandable) && hasChildren) { this.error.set('Una opción o un menú no expandible no puede contener submenús.'); return; }
    const queryString = new URLSearchParams(Object.entries(queryParams).sort(([left], [right]) => left.localeCompare(right))).toString();
    if ((queryString ? `${normalizedPath}?${queryString}` : normalizedPath).length > 100) { this.error.set('La ruta completa, incluidos sus parámetros, no puede superar 100 caracteres.'); return; }
    if (existing && existing.item.active !== false && !draft.active && !this.allowConfirmedInactivationSave) {
      this.pendingFormInactivation = true;
      this.pendingInactivation.set(existing);
      return;
    }
    const sectionTitle = parent?.sectionTitle ?? draft.sectionTitle;
    const saved = this.access.saveMenuCatalogEntry({ id: draft.id, sectionTitle: parent ? parent.sectionTitle : draft.sectionTitle, item: { label: draft.label, path: normalizedPath, queryParams, icon: draft.icon, active: draft.active, visible: draft.visible, isMain: draft.isMain }, parentPath: parent?.item.path, parentId: parent?.id, menuType: draft.menuType, expandable: draft.expandable, location: draft.location, order: draft.order });
    if (!saved) { this.error.set('No se pudo guardar. Revisa la ruta, el menú padre y los datos obligatorios.'); return; }
    this.refresh(); this.closeForm();
  }
  toggle(entry: MenuCatalogEntry): void {
    const active = entry.item.active === false;
    if (!active) { this.pendingInactivation.set(entry); return; }
    this.access.setMenuCatalogState(entry.id, active); this.refresh();
  }
  cancelInactivation(): void { this.pendingFormInactivation = false; this.pendingInactivation.set(null); }
  confirmInactivation(): void {
    const entry = this.pendingInactivation();
    if (!entry) return;
    if (this.pendingFormInactivation) {
      this.pendingFormInactivation = false;
      this.pendingInactivation.set(null);
      this.allowConfirmedInactivationSave = true;
      this.save({ preventDefault: () => undefined } as Event);
      this.allowConfirmedInactivationSave = false;
      return;
    }
    this.access.setMenuCatalogState(entry.id, false);
    this.pendingInactivation.set(null);
    this.refresh();
  }
  remove(entry: MenuCatalogEntry): void { this.pendingDelete.set(entry); this.error.set(''); }
  cancelDelete(): void { this.pendingDelete.set(null); }
  confirmDelete(): void {
    const entry = this.pendingDelete();
    if (!entry) return;
    const result = this.access.deleteMenuCatalogEntry(entry.id);
    if (result === 'has-children') this.error.set('No se puede eliminar: el menú tiene submenús. Inactívalo para conservar la jerarquía.');
    else if (result === 'assigned') this.error.set('No se puede eliminar: está asignado a perfiles. Inactívalo para conservar las asignaciones.');
    else if (result === 'deleted') { this.error.set(''); this.refresh(); }
    else if (result === 'deactivated') { this.error.set(''); this.notice.set(`“${entry.item.label}” quedó inactivo: SATT.API no borra menús, conserva el registro inactivo.`); this.refresh(); }
    if (result === 'deleted' || result === 'deactivated' || result === 'missing') this.pendingDelete.set(null);
  }
  closeForm(): void { this.formOpen.set(false); this.error.set(''); }

  // Misma resolución de padre que usa AccessControlService (parentId y, si falta, la primera ruta coincidente).
  private childrenOf(id: string): MenuCatalogEntry[] {
    return this.entries().filter((entry) => entry.id !== id && (entry.parentId ?? this.entries().find((candidate) => candidate.item.path === entry.parentPath)?.id) === id);
  }
  private refresh(): void { this.entries.set(this.access.menuCatalog()); }
  private menuIdentity(path: string, queryParams?: Record<string, string>): string { const query = new URLSearchParams(Object.entries(queryParams ?? {}).sort(([left], [right]) => left.localeCompare(right))).toString(); return query ? `${path}?${query}` : path; }
  depth(entry: MenuCatalogEntry): number { let level = 1; let parent = this.entries().find((candidate) => candidate.id === entry.parentId) ?? this.entries().find((candidate) => candidate.item.path === entry.parentPath); const visited = new Set<string>([entry.id]); while (parent && !visited.has(parent.id)) { visited.add(parent.id); level++; parent = this.entries().find((candidate) => candidate.id === parent?.parentId) ?? this.entries().find((candidate) => candidate.item.path === parent?.parentPath); } return level; }
  private isCatalogDescendant(entry: MenuCatalogEntry, ancestorId: string, visited = new Set<string>()): boolean { if (visited.has(entry.id)) return false; visited.add(entry.id); const parent = this.entries().find((candidate) => candidate.id === entry.parentId) ?? this.entries().find((candidate) => candidate.item.path === entry.parentPath); return parent ? parent.id === ancestorId || this.isCatalogDescendant(parent, ancestorId, visited) : false; }
  private normalizePath(value: string): string { const path = value.trim(); if (!path || /[?#\\]/.test(path)) return ''; return `/${path.replace(/^\/+/, '').replace(/\/{2,}/g, '/')}`.replace(/\/$/, '') || '/'; }
  private emptyDraft(): MenuDraft { return { label: '', path: '', queryParams: '', icon: 'file', sectionTitle: 'CONFIGURACIÓN', parentId: '', menuType: 'PRINCIPAL', level: 1, location: 'LATERAL', order: 0, active: true, visible: true, expandable: true, isMain: false }; }
}
