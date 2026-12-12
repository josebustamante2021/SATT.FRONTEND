import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AppIconComponent } from '../../shared/app-icon';
import { AccessControlService, MenuCatalogEntry, MenuLocation } from '../../services/access-control.service';
import { defaultProfileMenus } from '../../shared/profile-navigation';

type MenuDraft = { id?: string; label: string; path: string; queryParams: string; icon: string; sectionTitle: string; parentPath: string; menuType: 'main' | 'submenu'; level: number; location: MenuLocation; order: number; active: boolean; isMain: boolean };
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
  readonly error = signal('');
  readonly draft = signal<MenuDraft>(this.emptyDraft());
  readonly entries = signal<MenuCatalogEntry[]>(this.access.menuCatalog());
  constructor() { this.access.registerNavigationDefaults(defaultProfileMenus); this.refresh(); }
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
      const matchesType = type === 'all' || (type === 'main' ? !entry.parentId && !entry.parentPath : !!entry.parentId || !!entry.parentPath);
      return matchesQuery && matchesState && (location === 'all' || entry.location === location) && (section === 'all' || entry.sectionTitle === section) && matchesType && (level === 'all' || depth === Number(level));
    }).sort((a, b) => a.sectionTitle.localeCompare(b.sectionTitle) || this.depth(a) - this.depth(b) || a.order - b.order || a.item.label.localeCompare(b.item.label));
  });
  readonly sections = computed(() => [...new Set(this.entries().map((entry) => entry.sectionTitle))].sort((a, b) => a.localeCompare(b)));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredEntries().length / this.pageSize)));
  readonly paginatedEntries = computed(() => this.filteredEntries().slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize));
  readonly parentOptions = computed(() => this.entries().filter((entry) =>
    entry.item.active !== false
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
  locationLabel(location: MenuLocation): string { return ({ sidebar: 'Barra lateral', settings: 'Configuraciones' })[location]; }
  menuPath(entry: MenuCatalogEntry): string { const query = new URLSearchParams(entry.item.queryParams ?? {}).toString(); return query ? `${entry.item.path}?${query}` : entry.item.path; }
  isParentInactive(entry: MenuCatalogEntry): boolean { const parent = this.entries().find((item) => item.id === entry.parentId) ?? this.entries().find((item) => item.item.path === entry.parentPath); return !!parent && parent.item.active === false; }
  openCreate(): void { const nextOrder = Math.max(-1, ...this.entries().map((entry) => entry.order)) + 1; this.draft.set({ ...this.emptyDraft(), order: nextOrder }); this.error.set(''); this.formOpen.set(true); }
  edit(entry: MenuCatalogEntry): void {
    const parentPath = entry.parentId ?? entry.parentPath ?? '';
    const level = this.depth(entry);
    this.draft.set({
      id: entry.id,
      label: entry.item.label,
      path: entry.item.path,
      queryParams: new URLSearchParams(entry.item.queryParams ?? {}).toString(),
      icon: entry.item.icon,
      sectionTitle: entry.sectionTitle,
      parentPath,
      menuType: parentPath ? 'submenu' : 'main',
      level,
      location: entry.location,
      order: entry.order,
      active: entry.item.active !== false,
      isMain: entry.item.isMain === true,
    });
    this.error.set('');
    this.formOpen.set(true);
  }
  setField(field: 'label' | 'path' | 'queryParams' | 'icon' | 'sectionTitle' | 'location', event: Event): void { this.draft.update((value) => ({ ...value, [field]: this.inputValue(event) })); }
  setMenuType(event: Event): void {
    const menuType = this.inputValue(event) === 'submenu' ? 'submenu' : 'main';
    this.draft.update((value) => ({
      ...value,
      menuType,
      level: menuType === 'main' ? 1 : Math.max(2, value.level),
      parentPath: menuType === 'main' ? '' : value.parentPath,
    }));
  }
  setLevel(event: Event): void {
    const level = Math.min(5, Math.max(1, Number(this.inputValue(event)) || 1));
    this.draft.update((value) => {
      const parent = value.parentPath
        ? this.entries().find((entry) => entry.id === value.parentPath)
        : undefined;
      const parentMatches = parent && this.depth(parent) === level - 1;
      return {
        ...value,
        level,
        menuType: level === 1 ? 'main' : 'submenu',
        parentPath: level === 1 ? '' : parentMatches ? value.parentPath : '',
      };
    });
  }
  setParent(event: Event): void {
    const parentPath = this.inputValue(event);
    const parent = this.entries().find((entry) => entry.id === parentPath);
    this.draft.update((value) => ({
      ...value,
      parentPath,
      menuType: parent ? 'submenu' : 'main',
      level: parent ? this.depth(parent) + 1 : 1,
    }));
  }
  setOrder(event: Event): void { const order = Number(this.inputValue(event)); this.draft.update((value) => ({ ...value, order: Number.isFinite(order) ? Math.max(0, Math.trunc(order)) : 0 })); }
  setActive(event: Event): void { this.draft.update((value) => ({ ...value, active: (event.target as HTMLInputElement).checked })); }
  setMain(event: Event): void { this.draft.update((value) => ({ ...value, isMain: (event.target as HTMLInputElement).checked })); }
  save(event: Event): void {
    event.preventDefault();
    const draft = this.draft();
    const normalizedPath = this.normalizePath(draft.path);
    if (!normalizedPath) { this.error.set('Ingresa una ruta válida sin parámetros ni barras invertidas.'); return; }
    const queryParams = Object.fromEntries(new URLSearchParams(draft.queryParams.trim()));
    const identity = this.menuIdentity(normalizedPath, queryParams);
    if (this.entries().some((entry) => entry.id !== draft.id && this.menuIdentity(entry.item.path, entry.item.queryParams) === identity)) { this.error.set('Ya existe un menú o submenú con esa ruta y parámetros.'); return; }
    const parent = this.entries().find((entry) => entry.id === draft.parentPath) ?? this.entries().find((entry) => entry.item.path === draft.parentPath);
    if (parent && parent.location !== draft.location) { this.error.set('El submenú debe conservar la ubicación del menú principal.'); return; }
    const existing = this.entries().find((entry) => entry.id === draft.id);
    if (existing && parent && this.isCatalogDescendant(parent, existing.id)) { this.error.set('No puedes colocar un menú dentro de uno de sus propios submenús.'); return; }
    if (parent && this.depth(parent) >= 5) { this.error.set('La navegación admite hasta cinco niveles.'); return; }
    const hasChildren = this.entries().some((entry) => entry.id !== existing?.id && (entry.parentId === existing?.id || (!entry.parentId && entry.parentPath === existing?.item.path)));
    if (existing?.item.active !== false && !draft.active && hasChildren && !globalThis.confirm('Este menú tiene submenús. Al inactivarlo, estos tampoco aparecerán en navegación. ¿Continuar?')) return;
    const sectionTitle = parent?.sectionTitle ?? draft.sectionTitle;
    const saved = this.access.saveMenuCatalogEntry({ id: draft.id, sectionTitle: parent ? parent.sectionTitle : draft.sectionTitle, item: { label: draft.label, path: normalizedPath, queryParams, icon: draft.icon, active: draft.active, isMain: draft.isMain }, parentPath: parent?.item.path, parentId: parent?.id, location: draft.location, order: draft.order });
    if (!saved) { this.error.set('No se pudo guardar. Revisa la ruta, el menú padre y los datos obligatorios.'); return; }
    this.refresh(); this.closeForm();
  }
  toggle(entry: MenuCatalogEntry): void {
    const active = entry.item.active === false;
    const hasChildren = this.entries().some((value) => value.id !== entry.id && (value.parentId === entry.id || (!value.parentId && value.parentPath === entry.item.path)));
    if (!active && hasChildren && !globalThis.confirm('Este menú tiene submenús. Al inactivarlo, estos tampoco aparecerán en navegación mientras el padre esté inactivo. ¿Continuar?')) return;
    this.access.setMenuCatalogState(entry.id, active); this.refresh();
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
    if (result === 'deleted' || result === 'missing') this.pendingDelete.set(null);
  }
  closeForm(): void { this.formOpen.set(false); this.error.set(''); }

  private refresh(): void { this.entries.set(this.access.menuCatalog()); }
  private menuIdentity(path: string, queryParams?: Record<string, string>): string { const query = new URLSearchParams(Object.entries(queryParams ?? {}).sort(([left], [right]) => left.localeCompare(right))).toString(); return query ? `${path}?${query}` : path; }
  depth(entry: MenuCatalogEntry): number { let level = 1; let parent = this.entries().find((candidate) => candidate.id === entry.parentId) ?? this.entries().find((candidate) => candidate.item.path === entry.parentPath); const visited = new Set<string>([entry.id]); while (parent && !visited.has(parent.id)) { visited.add(parent.id); level++; parent = this.entries().find((candidate) => candidate.id === parent?.parentId) ?? this.entries().find((candidate) => candidate.item.path === parent?.parentPath); } return level; }
  private isCatalogDescendant(entry: MenuCatalogEntry, ancestorId: string, visited = new Set<string>()): boolean { if (visited.has(entry.id)) return false; visited.add(entry.id); const parent = this.entries().find((candidate) => candidate.id === entry.parentId) ?? this.entries().find((candidate) => candidate.item.path === entry.parentPath); return parent ? parent.id === ancestorId || this.isCatalogDescendant(parent, ancestorId, visited) : false; }
  private normalizePath(value: string): string { const path = value.trim(); if (!path || /[?#\\]/.test(path)) return ''; return `/${path.replace(/^\/+/, '').replace(/\/{2,}/g, '/')}`.replace(/\/$/, '') || '/'; }
  private emptyDraft(): MenuDraft { return { label: '', path: '', queryParams: '', icon: 'file', sectionTitle: 'CONFIGURACIÓN', parentPath: '', menuType: 'main', level: 1, location: 'settings', order: 0, active: true, isMain: false }; }
}
