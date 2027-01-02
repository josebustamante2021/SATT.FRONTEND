import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  ResearchCampus,
  ResearchCatalogService,
  ResearchFaculty,
  ResearchFacultyTarget,
  ResearchPathInput,
} from '../../services/research-catalog.service';
import { ResearchLineRecord, ResearchLineService } from '../../services/research-line.service';

type CatalogMode = 'lines' | 'campuses' | 'areas' | 'faculties';

type LineRow = ResearchLineRecord;
interface CampusRow { id: string; number: number; code: string; branch: string; campus: string; active: boolean; areaCount: number; lineCount: number }
interface AreaRow { id: string; number: number; description: string; active: boolean; lineCount: number }
interface FacultyRow extends ResearchFacultyTarget { campus: string; area: string; faculty: string; lineCount: number }

@Component({
  selector: 'app-configuracion-lineas-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-lineas.html',
  styleUrl: './configuracion-lineas.scss',
})
export class ConfiguracionLineasPage {
  readonly catalog = inject(ResearchCatalogService);
  /** Áreas y líneas de SATT.API (modos `lines` y `areas`). */
  readonly research = inject(ResearchLineService);
  readonly saving = signal(false);
  readonly actionError = signal('');
  readonly pendingAreaInactivation = signal<AreaRow | null>(null);
  lineForm = { campusId: '', areaId: '', facultyId: '', name: '' };
  private lineTargetId?: string;
  private areaTargetId?: string;
  private readonly route = inject(ActivatedRoute);
  readonly mode = signal<CatalogMode>('lines');
  readonly pageSize = 8;
  readonly areaPageSize = 10;
  page = 1;
  searchTerm = '';
  areaStatusFilter: 'all' | 'active' | 'inactive' = 'all';
  /** Filtro de estado de la tabla de líneas (opción global «Todos»). */
  lineStatus: 'all' | 'active' | 'inactive' = 'all';
  modalOpen = false;
  isEditing = false;
  saveError = '';
  categoryDraft = '';
  areaDescription = '';
  areaActive = true;
  campusCode = '';
  campusBranch = '';
  campusActive = true;
  private campusAreaCount = 0;
  private campusLineCount = 0;
  form: ResearchPathInput = this.emptyForm();
  private campusTargetId?: string;
  private facultyTarget?: ResearchFacultyTarget;

  constructor() {
    this.route.data.pipe(takeUntilDestroyed()).subscribe((data) => {
      this.mode.set((data['catalogMode'] as CatalogMode) ?? 'lines');
      this.page = 1;
      this.searchTerm = '';
      this.areaStatusFilter = 'all';
      this.actionError.set('');
      this.closeModal();
    });
  }

  get modalTitle(): string {
    if (this.mode() === 'areas') return this.isEditing ? 'Editar área de investigación' : 'Nueva área de investigación';
    if (this.mode() === 'campuses') return this.isEditing ? 'Editar sede / filial' : 'Agregar sede / filial';
    if (this.mode() === 'faculties') return this.isEditing ? 'Editar facultad' : 'Agregar facultad';
    return this.isEditing ? 'Editar línea de investigación' : 'Agregar línea de investigación';
  }

  /** Líneas de SATT.API; las eliminadas se ocultan y las inactivas se pueden reactivar. */
  get lineRows(): LineRow[] {
    const status = this.lineStatus;
    return this.research.lines().filter((line) => status === 'all' || line.active === (status === 'active'));
  }
  get filteredLineRows(): LineRow[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.lineRows.filter((row) => !query || [row.campusName, row.areaName, row.facultyName, row.name, ...row.categorizations].some((value) => value.toLocaleLowerCase().includes(query)));
  }
  /** Áreas activas para el formulario de línea; al editar se conserva el área ya asociada aunque esté inactiva. */
  get lineAreaOptions(): { id: string; label: string }[] {
    return this.research.areas().filter((area) => area.active || area.id === this.lineForm.areaId).map((area) => ({ id: area.id, label: area.description }));
  }
  get pagedLineRows(): LineRow[] { return this.paginate(this.filteredLineRows); }
  get linePageCount(): number { return this.pageCount(this.filteredLineRows.length); }

  get campusRows(): CampusRow[] {
    return this.catalog.campuses().map((campus) => ({
      id: campus.id, number: campus.number ?? 0, code: campus.code ?? '', branch: campus.branch ?? campus.name, campus: campus.name, active: campus.active !== false, areaCount: campus.areas.length,
      lineCount: campus.areas.reduce((total, area) => total + area.faculties.reduce((subtotal, faculty) => subtotal + faculty.lines.length, 0), 0),
    }));
  }
  get activeCampuses(): ResearchCampus[] { return this.catalog.activeCampuses(); }
  get editingCampus(): { areaCount: number; lineCount: number } | undefined {
    return this.isEditing && this.mode() === 'campuses' ? { areaCount: this.campusAreaCount, lineCount: this.campusLineCount } : undefined;
  }
  get filteredCampusRows(): CampusRow[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.campusRows.filter((row) => !query || [row.code, row.branch, row.campus].some((value) => value.toLocaleLowerCase().includes(query)));
  }
  get pagedCampusRows(): CampusRow[] { return this.paginate(this.filteredCampusRows); }
  get campusPageCount(): number { return this.pageCount(this.filteredCampusRows.length); }

  get areaRows(): AreaRow[] {
    return this.research.areas().map((area, index) => ({ id: area.id, number: index + 1, description: area.description, active: area.active, lineCount: area.lineCount }));
  }
  get filteredAreaRows(): AreaRow[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.areaRows.filter((row) => (!query || row.description.toLocaleLowerCase().includes(query))
      && (this.areaStatusFilter === 'all' || row.active === (this.areaStatusFilter === 'active')));
  }
  get pagedAreaRows(): AreaRow[] { return this.filteredAreaRows.slice((this.page - 1) * this.areaPageSize, this.page * this.areaPageSize); }
  get areaPageCount(): number { return Math.max(1, Math.ceil(this.filteredAreaRows.length / this.areaPageSize)); }

  get facultyRows(): FacultyRow[] {
    return this.catalog.campuses().flatMap((campus) => campus.areas.flatMap((area) => area.faculties.map((faculty) => ({
      campusId: campus.id, campus: campus.name, areaId: area.id, area: area.name, facultyId: faculty.id, faculty: faculty.name, lineCount: faculty.lines.length,
    }))));
  }
  get filteredFacultyRows(): FacultyRow[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.facultyRows.filter((row) => !query || [row.campus, row.area, row.faculty].some((value) => value.toLocaleLowerCase().includes(query)));
  }
  get pagedFacultyRows(): FacultyRow[] { return this.paginate(this.filteredFacultyRows); }
  get facultyPageCount(): number { return this.pageCount(this.filteredFacultyRows.length); }

  get campusNames(): string[] { return this.unique(this.activeCampuses.map((campus) => campus.name)); }
  get areaNames(): string[] { return this.unique(this.catalog.campuses().flatMap((campus) => campus.areas.filter((area) => area.active !== false).map((area) => area.name))); }
  get facultyNames(): string[] { return this.unique(this.catalog.campuses().flatMap((campus) => campus.areas.flatMap((area) => area.faculties.map((faculty) => faculty.name)))); }
  get lineNames(): string[] { return this.unique(this.lineRows.map((row) => row.name)); }

  setSearch(event: Event): void { this.searchTerm = (event.target as HTMLInputElement).value; this.page = 1; }
  setAreaStatusFilter(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.areaStatusFilter = value === 'active' || value === 'inactive' ? value : 'all';
    this.page = 1;
  }
  setField(field: 'campus' | 'area' | 'faculty' | 'line', event: Event): void { this.form[field] = (event.target as HTMLInputElement).value; this.saveError = ''; }
  setLineField(field: 'campusId' | 'areaId' | 'facultyId' | 'name', event: Event): void { this.lineForm[field] = (event.target as HTMLInputElement).value; this.saveError = ''; }
  setCampusField(field: 'code' | 'branch', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (field === 'code') this.campusCode = value; else this.campusBranch = value;
    this.saveError = '';
  }
  setCampusActive(event: Event): void { this.campusActive = (event.target as HTMLInputElement).checked; }
  setAreaDescription(event: Event): void { this.areaDescription = (event.target as HTMLInputElement).value; this.saveError = ''; }
  setAreaActive(event: Event): void { this.areaActive = (event.target as HTMLInputElement).checked; }
  setCategoryDraft(event: Event): void { this.categoryDraft = (event.target as HTMLInputElement).value; this.saveError = ''; }
  goToPage(value: number): void { this.page = Math.max(1, Math.min(this.pageCount(this.currentRowsCount), value)); }

  openCreate(): void {
    this.form = this.emptyForm(); this.categoryDraft = ''; this.isEditing = false; this.saveError = '';
    this.campusCode = ''; this.campusBranch = ''; this.campusActive = true; this.campusAreaCount = 0; this.campusLineCount = 0;
    this.areaDescription = ''; this.areaActive = true;
    this.lineForm = { campusId: '', areaId: '', facultyId: '', name: '' };
    this.lineTargetId = undefined; this.areaTargetId = undefined; this.campusTargetId = undefined; this.facultyTarget = undefined; this.modalOpen = true;
  }
  openEditLine(row: LineRow): void {
    this.openCreate(); this.isEditing = true;
    this.lineForm = { campusId: row.campusId, areaId: row.areaId, facultyId: row.facultyId, name: row.name };
    this.categoryDraft = row.categorizations.join(', ');
    this.lineTargetId = row.id;
  }
  openEditCampus(row: CampusRow): void {
    this.openCreate(); this.isEditing = true; this.form.campus = row.campus; this.campusCode = row.code; this.campusBranch = row.branch; this.campusActive = row.active;
    this.campusAreaCount = row.areaCount; this.campusLineCount = row.lineCount; this.campusTargetId = row.id;
  }
  openEditArea(row: AreaRow): void {
    this.openCreate(); this.isEditing = true; this.areaDescription = row.description; this.areaActive = row.active;
    this.areaTargetId = row.id;
  }
  openEditFaculty(row: FacultyRow): void {
    this.openCreate(); this.isEditing = true;
    this.form = { campus: row.campus, area: row.area, faculty: row.faculty, line: '', categorizations: [] };
    this.facultyTarget = { campusId: row.campusId, areaId: row.areaId, facultyId: row.facultyId };
  }
  closeModal(): void { this.modalOpen = false; this.saveError = ''; }

  async save(): Promise<void> {
    if (this.saving()) return;
    if (this.mode() === 'lines' || this.mode() === 'areas') {
      this.saving.set(true);
      const error = this.mode() === 'lines'
        ? await this.research.saveLine({ ...this.lineForm, categorizations: this.categoryDraft.split(',') }, this.lineTargetId)
        : await this.research.saveArea(this.areaDescription, this.areaActive, this.areaTargetId);
      this.saveError = error;
      if (!error) { this.closeModal(); this.page = 1; }
      this.saving.set(false);
      return;
    }
    let saved = false;
    if (this.mode() === 'campuses') {
      saved = this.catalog.saveCampus({ name: this.form.campus, code: this.campusCode, branch: this.campusBranch, active: this.campusActive }, this.campusTargetId);
    } else {
      saved = this.catalog.saveFacultyPath(this.form.campus, this.form.area, this.form.faculty, this.facultyTarget);
    }
    if (!saved) { this.saveError = 'Completa los campos obligatorios y verifica que no exista un registro duplicado.'; return; }
    this.closeModal(); this.page = 1;
  }

  async deleteLine(row: LineRow): Promise<void> {
    if (this.saving()) return;
    if (!globalThis.confirm(`¿Eliminar la línea “${row.name}”? Dejará de mostrarse en la grilla.`)) return;
    this.saving.set(true);
    this.actionError.set(await this.research.deactivateLine(row.id));
    this.saving.set(false);
  }
  async activateLine(row: LineRow): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.actionError.set(await this.research.activateLine(row.id));
    this.saving.set(false);
  }
  setLineStatus(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.lineStatus = value === 'active' || value === 'inactive' ? value : 'all';
    this.page = 1;
  }
  deleteCampus(row: CampusRow): void {
    if (!globalThis.confirm(`¿Eliminar “${row.campus}” y todo su catálogo asociado?`)) return;
    this.catalog.removeCampus(row.id); this.page = 1;
  }
  async deleteArea(row: AreaRow): Promise<void> {
    this.pendingAreaInactivation.set(row);
  }
  async toggleArea(row: AreaRow): Promise<void> {
    if (row.active) { this.deleteArea(row); return; }
    if (this.saving()) return;
    this.saving.set(true);
    this.actionError.set(await this.research.saveArea(row.description, true, row.id));
    this.saving.set(false);
  }
  cancelAreaInactivation(): void { this.pendingAreaInactivation.set(null); }
  async confirmAreaInactivation(): Promise<void> {
    const row = this.pendingAreaInactivation();
    if (!row || this.saving()) return;
    this.pendingAreaInactivation.set(null);
    this.saving.set(true);
    this.actionError.set(await this.research.deactivateArea(row.id));
    this.saving.set(false);
  }
  deleteFaculty(row: FacultyRow): void {
    if (!globalThis.confirm(`¿Eliminar “${row.faculty}” y sus líneas asociadas?`)) return;
    this.catalog.removeFaculty(row.campusId, row.areaId, row.facultyId); this.page = 1;
  }

  private emptyForm(): ResearchPathInput {
    return { campus: '', area: '', faculty: '', line: '', categorizations: [] };
  }
  private get currentRowsCount(): number {
    if (this.mode() === 'campuses') return this.filteredCampusRows.length;
    if (this.mode() === 'areas') return this.filteredAreaRows.length;
    if (this.mode() === 'faculties') return this.filteredFacultyRows.length;
    return this.filteredLineRows.length;
  }
  private pageCount(total: number): number { return Math.max(1, Math.ceil(total / this.pageSize)); }
  private paginate<T>(rows: T[]): T[] { const start = (this.page - 1) * this.pageSize; return rows.slice(start, start + this.pageSize); }
  private unique(values: string[]): string[] { return [...new Set(values.map((value) => value.trim()).filter(Boolean))]; }
}
