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
  ResearchPathTarget,
} from '../../services/research-catalog.service';

type CatalogMode = 'lines' | 'campuses' | 'areas' | 'faculties';

interface LineRow extends ResearchPathInput, ResearchPathTarget {}
interface CampusRow { id: string; number: number; code: string; branch: string; campus: string; active: boolean; areaCount: number; lineCount: number }
interface AreaRow { id: string; campusId: string; number: number; description: string; active: boolean }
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
  private readonly route = inject(ActivatedRoute);
  readonly mode = signal<CatalogMode>('lines');
  readonly pageSize = 8;
  page = 1;
  searchTerm = '';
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
  private lineTarget?: ResearchPathTarget;
  private areaTarget?: { campusId: string; areaId: string };
  private campusTargetId?: string;
  private facultyTarget?: ResearchFacultyTarget;

  constructor() {
    this.route.data.pipe(takeUntilDestroyed()).subscribe((data) => {
      this.mode.set((data['catalogMode'] as CatalogMode) ?? 'lines');
      this.page = 1;
      this.searchTerm = '';
      this.closeModal();
    });
  }

  get modalTitle(): string {
    if (this.mode() === 'areas') return this.isEditing ? 'Editar área de investigación' : 'Nueva área de investigación';
    if (this.mode() === 'campuses') return this.isEditing ? 'Editar sede / filial' : 'Agregar sede / filial';
    if (this.mode() === 'faculties') return this.isEditing ? 'Editar facultad' : 'Agregar facultad';
    return this.isEditing ? 'Editar línea de investigación' : 'Agregar línea de investigación';
  }

  get lineRows(): LineRow[] {
    return this.catalog.campuses().flatMap((campus) => campus.areas.flatMap((area) => area.faculties.flatMap((faculty) => faculty.lines.map((line) => ({
      campusId: campus.id, campus: campus.name, areaId: area.id, area: area.name, facultyId: faculty.id, faculty: faculty.name,
      lineId: line.id, line: line.name, categorizations: [...line.categorizations],
    })))));
  }
  get filteredLineRows(): LineRow[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.lineRows.filter((row) => !query || [row.campus, row.area, row.faculty, row.line, ...row.categorizations].some((value) => value.toLocaleLowerCase().includes(query)));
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
    return this.catalog.campuses().flatMap((campus) => campus.areas.map((area) => ({
      id: area.id, campusId: campus.id, number: 0, description: area.name, active: area.active !== false,
    }))).map((row, index) => ({ ...row, number: index + 1 }));
  }
  get filteredAreaRows(): AreaRow[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.areaRows.filter((row) => !query || row.description.toLocaleLowerCase().includes(query));
  }
  get pagedAreaRows(): AreaRow[] { return this.paginate(this.filteredAreaRows); }
  get areaPageCount(): number { return this.pageCount(this.filteredAreaRows.length); }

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
  get lineNames(): string[] { return this.unique(this.lineRows.map((row) => row.line)); }

  setSearch(event: Event): void { this.searchTerm = (event.target as HTMLInputElement).value; this.page = 1; }
  setField(field: 'campus' | 'area' | 'faculty' | 'line', event: Event): void { this.form[field] = (event.target as HTMLInputElement).value; this.saveError = ''; }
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
    this.lineTarget = undefined; this.areaTarget = undefined; this.campusTargetId = undefined; this.facultyTarget = undefined; this.modalOpen = true;
  }
  openEditLine(row: LineRow): void {
    this.openCreate(); this.isEditing = true;
    this.form = { campus: row.campus, area: row.area, faculty: row.faculty, line: row.line, categorizations: [...row.categorizations] };
    this.categoryDraft = row.categorizations.join(', ');
    this.lineTarget = { campusId: row.campusId, areaId: row.areaId, facultyId: row.facultyId, lineId: row.lineId };
  }
  openEditCampus(row: CampusRow): void {
    this.openCreate(); this.isEditing = true; this.form.campus = row.campus; this.campusCode = row.code; this.campusBranch = row.branch; this.campusActive = row.active;
    this.campusAreaCount = row.areaCount; this.campusLineCount = row.lineCount; this.campusTargetId = row.id;
  }
  openEditArea(row: AreaRow): void {
    this.openCreate(); this.isEditing = true; this.form.campus = row.campusId; this.areaDescription = row.description; this.areaActive = row.active;
    this.areaTarget = { campusId: row.campusId, areaId: row.id };
  }
  openEditFaculty(row: FacultyRow): void {
    this.openCreate(); this.isEditing = true;
    this.form = { campus: row.campus, area: row.area, faculty: row.faculty, line: '', categorizations: [] };
    this.facultyTarget = { campusId: row.campusId, areaId: row.areaId, facultyId: row.facultyId };
  }
  closeModal(): void { this.modalOpen = false; this.saveError = ''; }

  save(): void {
    let saved = false;
    if (this.mode() === 'lines') {
      const categorizations = this.categoryDraft.split(',').map((value) => value.trim()).filter(Boolean);
      saved = this.catalog.saveResearchPath({ ...this.form, categorizations }, this.lineTarget);
    } else if (this.mode() === 'campuses') {
      saved = this.catalog.saveCampus({ name: this.form.campus, code: this.campusCode, branch: this.campusBranch, active: this.campusActive }, this.campusTargetId);
    } else if (this.mode() === 'areas') {
      const campusId = this.areaTarget?.campusId ?? this.form.campus;
      saved = this.catalog.saveResearchArea(campusId, this.areaDescription, this.areaTarget?.areaId, this.areaActive);
    } else {
      saved = this.catalog.saveFacultyPath(this.form.campus, this.form.area, this.form.faculty, this.facultyTarget);
    }
    if (!saved) { this.saveError = 'Completa los campos obligatorios y verifica que no exista un registro duplicado.'; return; }
    this.closeModal(); this.page = 1;
  }

  deleteLine(row: LineRow): void {
    if (!globalThis.confirm(`¿Eliminar la línea “${row.line}” y sus categorizaciones?`)) return;
    this.catalog.removeLine(row.campusId, row.areaId, row.facultyId, row.lineId); this.page = 1;
  }
  deleteCampus(row: CampusRow): void {
    if (!globalThis.confirm(`¿Eliminar “${row.campus}” y todo su catálogo asociado?`)) return;
    this.catalog.removeCampus(row.id); this.page = 1;
  }
  deleteArea(row: AreaRow): void {
    if (!globalThis.confirm(`¿Eliminar el área “${row.description}” y las líneas asociadas?`)) return;
    this.catalog.removeResearchArea(row.campusId, row.id); this.page = 1;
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
