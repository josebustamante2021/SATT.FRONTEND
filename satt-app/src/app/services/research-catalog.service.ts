import { Injectable, WritableSignal, signal } from '@angular/core';

export interface ResearchLine {
  id: string;
  name: string;
  categorizations: string[];
}

export interface ResearchFaculty {
  id: string;
  name: string;
  lines: ResearchLine[];
}

export interface ResearchArea {
  id: string;
  number?: number;
  name: string;
  active?: boolean;
  faculties: ResearchFaculty[];
}

export interface ResearchCampus {
  id: string;
  number?: number;
  code?: string;
  branch?: string;
  branchId?: string;
  name: string;
  active?: boolean;
  areas: ResearchArea[];
}

export interface ResearchBranch { id: string; code: string; name: string; active: boolean; }

export interface ResearchPathInput {
  campus: string;
  area: string;
  faculty: string;
  line: string;
  categorizations: string[];
}

export interface ResearchFacultyTarget {
  campusId: string;
  areaId: string;
  facultyId: string;
}

export interface ResearchPathTarget extends ResearchFacultyTarget {
  lineId: string;
}

const legacyAreas = [
  { name: 'Ciencias Biológicas y Médicas', lines: ['Salud estomatológica', 'Biodiversidad y desarrollo sostenible', 'Bioinformática, biotecnología y biología computacional', 'Salud global', 'Prevención y control de enfermedades'] },
  { name: 'Ingeniería, Tecnología y Ciencias Agrícolas', lines: ['Infraestructura y gestión de riesgo de desastres', 'Tecnologías de la Información y la comunicación', 'Productos agroindustriales y vitivinícolas'] },
  { name: 'Ciencias Sociales', lines: ['Derecho público', 'Derecho privado', 'Educación, desarrollo humano y social', 'Gestión empresarial y emprendedurismo'] },
];

const newId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

@Injectable({ providedIn: 'root' })
export class ResearchCatalogService {
  readonly campuses = signal<ResearchCampus[]>(this.restoreCatalog());
  readonly branches = signal<ResearchBranch[]>(this.restoreBranches());

  activeCampuses(): ResearchCampus[] {
    return this.campuses().filter((campus) => campus.active !== false && this.branchIsActive(campus));
  }

  branchIsActive(campus: ResearchCampus): boolean {
    const branch = this.branches().find((item) => item.id === campus.branchId || item.name === (campus.branch ?? campus.name));
    return branch?.active !== false;
  }

  saveBranch(input: { name: string; code: string; active: boolean }, id?: string): boolean {
    const name = input.name.trim();
    const code = input.code.trim().toLocaleUpperCase();
    if (!name || !code || this.branches().some((branch) => branch.id !== id && (branch.name.toLocaleLowerCase() === name.toLocaleLowerCase() || branch.code.toLocaleLowerCase() === code.toLocaleLowerCase()))) return false;
    if (id) {
      const previous = this.branches().find((branch) => branch.id === id);
      if (!previous) return false;
      this.branches.update((items) => items.map((branch) => branch.id === id ? { ...branch, name, code, active: input.active } : branch));
      this.campuses.update((items) => items.map((campus) => campus.branchId === id || (campus.branchId == null && (campus.branch ?? campus.name) === previous.name)
        ? { ...campus, branchId: id, branch: name }
        : campus));
      this.persist();
    } else {
      this.branches.update((items) => [...items, { id: newId('sede'), name, code, active: input.active }]);
    }
    this.persistBranches();
    return true;
  }

  setBranchActive(id: string, active: boolean): void {
    this.branches.update((items) => items.map((branch) => branch.id === id ? { ...branch, active } : branch));
    this.persistBranches();
  }

  deleteBranch(id: string): 'deleted' | 'has-locals' | 'missing' {
    if (!this.branches().some((branch) => branch.id === id)) return 'missing';
    if (this.campuses().some((campus) => campus.branchId === id || (!campus.branchId && campus.branch === this.branches().find((item) => item.id === id)?.name))) return 'has-locals';
    this.branches.update((items) => items.filter((branch) => branch.id !== id));
    this.persistBranches();
    return 'deleted';
  }

  addCampus(name: string): void {
    const number = Math.max(0, ...this.campuses().map((campus) => campus.number ?? 0)) + 1;
    this.saveCampus({ name, code: `SEDE-${String(number).padStart(3, '0')}`, branch: name, active: true });
  }
  renameCampus(id: string, name: string): void { this.rename(this.campuses, id, name); }
  removeCampus(id: string): void { this.remove(this.campuses, id); }
  renameResearchFaculty(previousName: string, nextName: string): void {
    const previous = previousName.trim().toLocaleLowerCase(); const next = nextName.trim();
    if (!previous || !next) return;
    this.campuses.update((items) => items.map((campus) => ({
      ...campus,
      areas: campus.areas.map((area) => ({ ...area, faculties: area.faculties.map((faculty) => faculty.name.toLocaleLowerCase() === previous ? { ...faculty, name: next } : faculty) })),
    })));
    this.persist();
  }

  saveCampus(input: { name: string; code: string; branch: string; active: boolean; branchId?: string }, id?: string): boolean {
    const value = input.name.trim();
    const code = input.code.trim();
    if (!value || !code || !input.branch.trim()) return false;
    const duplicate = this.campuses().some((campus) =>
      (campus.name.toLocaleLowerCase() === value.toLocaleLowerCase() || campus.code?.toLocaleLowerCase() === code.toLocaleLowerCase()) && campus.id !== id,
    );
    if (duplicate || (input.branchId && !this.branches().some((branch) => branch.id === input.branchId))) return false;
    let branchRecord = this.branches().find((item) => item.id === input.branchId || item.name.toLocaleLowerCase() === input.branch.trim().toLocaleLowerCase());
    if (!branchRecord && input.branch.trim()) {
      const branchName = input.branch.trim();
      const nextBranchNumber = Math.max(0, ...this.branches().map((item) => Number(item.code.match(/\d+$/)?.[0] ?? 0))) + 1;
      const branchId = newId('sede');
      branchRecord = { id: branchId, name: branchName, code: `SEDE-${String(nextBranchNumber).padStart(3, '0')}`, active: true };
      this.branches.update((items) => [...items, branchRecord!]);
      this.persistBranches();
    }
    const branch = branchRecord?.name ?? input.branch.trim();
    if (!value || !code || !branch) return false;
    if (id) {
      this.campuses.update((items) => items.map((campus) => campus.id === id ? { ...campus, name: value, code, branch, branchId: branchRecord?.id, active: input.active } : campus));
      this.persist();
    } else {
      const nextNumber = Math.max(0, ...this.campuses().map((campus) => campus.number ?? 0)) + 1;
      this.campuses.update((items) => [...items, { id: newId('local'), number: nextNumber, code, branch, branchId: branchRecord?.id, name: value, active: input.active, areas: [] }]);
      this.persist();
    }
    return true;
  }

  setCampusActive(id: string, active: boolean): void {
    this.campuses.update((items) => items.map((campus) => campus.id === id ? { ...campus, active } : campus));
    this.persist();
  }

  saveResearchPath(input: ResearchPathInput, target?: ResearchPathTarget): boolean {
    const campusName = input.campus.trim();
    const areaName = input.area.trim();
    const facultyName = input.faculty.trim();
    const lineName = input.line.trim();
    const categorizations = this.unique(input.categorizations.map((value) => value.trim()));
    if (!campusName || !areaName || !facultyName || !lineName || !categorizations.length) return false;

    const campuses = JSON.parse(JSON.stringify(this.campuses())) as ResearchCampus[];
    let existingLine: ResearchLine | undefined;
    if (target) {
      const oldCampus = campuses.find((campus) => campus.id === target.campusId);
      const oldArea = oldCampus?.areas.find((area) => area.id === target.areaId);
      const oldFaculty = oldArea?.faculties.find((faculty) => faculty.id === target.facultyId);
      existingLine = oldFaculty?.lines.find((line) => line.id === target.lineId);
      if (!existingLine) return false;
      oldFaculty!.lines = oldFaculty!.lines.filter((line) => line.id !== target.lineId);
    }

    const campus = campuses.find((item) => item.name.toLocaleLowerCase() === campusName.toLocaleLowerCase() && item.active !== false && this.branchIsActive(item));
    if (!campus) return false;
    const area = campus.areas.find((item) => item.name.toLocaleLowerCase() === areaName.toLocaleLowerCase() && item.active !== false);
    if (!area) return false;
    let faculty = area.faculties.find((item) => item.name.toLocaleLowerCase() === facultyName.toLocaleLowerCase());
    if (!faculty) {
      faculty = { id: newId('facultad'), name: facultyName, lines: [] };
      area.faculties.push(faculty);
    }

    const duplicateLine = faculty.lines.find((line) => line.name.toLocaleLowerCase() === lineName.toLocaleLowerCase());
    if (duplicateLine && duplicateLine.id !== existingLine?.id) {
      duplicateLine.categorizations = this.unique([...duplicateLine.categorizations, ...categorizations]);
    } else {
      faculty.lines.push({
        id: existingLine?.id ?? newId('linea'),
        name: lineName,
        categorizations,
      });
    }

    this.campuses.set(campuses);
    this.persist();
    return true;
  }

  saveFacultyPath(campusName: string, areaName: string, facultyName: string, target?: ResearchFacultyTarget): boolean {
    const campusValue = campusName.trim();
    const areaValue = areaName.trim();
    const facultyValue = facultyName.trim();
    if (!campusValue || !areaValue || !facultyValue) return false;
    const campuses = JSON.parse(JSON.stringify(this.campuses())) as ResearchCampus[];
    let oldFaculty: ResearchFaculty | undefined;
    if (target) {
      const oldCampus = campuses.find((campus) => campus.id === target.campusId);
      const oldArea = oldCampus?.areas.find((area) => area.id === target.areaId);
      oldFaculty = oldArea?.faculties.find((faculty) => faculty.id === target.facultyId);
      if (!oldFaculty) return false;
      oldArea!.faculties = oldArea!.faculties.filter((faculty) => faculty.id !== target.facultyId);
    }
    const campus = campuses.find((item) => item.name.toLocaleLowerCase() === campusValue.toLocaleLowerCase() && item.active !== false && this.branchIsActive(item));
    if (!campus) return false;
    const area = campus.areas.find((item) => item.name.toLocaleLowerCase() === areaValue.toLocaleLowerCase() && item.active !== false);
    if (!area) return false;
    const duplicate = area.faculties.find((faculty) => faculty.name.toLocaleLowerCase() === facultyValue.toLocaleLowerCase());
    if (duplicate && duplicate.id !== oldFaculty?.id) return false;
    area.faculties.push({ id: oldFaculty?.id ?? newId('facultad'), name: facultyValue, lines: oldFaculty?.lines ?? [] });
    this.campuses.set(campuses);
    this.persist();
    return true;
  }

  addArea(campusId: string, name: string): void {
    this.saveResearchArea(campusId, name);
  }
  saveResearchArea(campusId: string, name: string, areaId?: string, active = true): boolean {
    const value = name.trim();
    if (!value) return false;
    const campuses = JSON.parse(JSON.stringify(this.campuses())) as ResearchCampus[];
    const campus = campuses.find((item) => item.id === campusId);
    if (!campus) return false;
    const duplicate = campus.areas.some((area) => area.name.toLocaleLowerCase() === value.toLocaleLowerCase() && area.id !== areaId);
    if (duplicate) return false;
    if (areaId) {
      const area = campus.areas.find((item) => item.id === areaId);
      if (!area) return false;
      area.name = value;
      area.active = active;
    } else {
      const number = Math.max(0, ...campuses.flatMap((item) => item.areas.map((area) => area.number ?? 0))) + 1;
      campus.areas.push({ id: newId('area'), number, name: value, active, faculties: [] });
    }
    this.campuses.set(campuses);
    this.persist();
    return true;
  }
  setResearchAreaActive(campusId: string, areaId: string, active: boolean): void {
    this.updateArea(campusId, areaId, (area) => ({ ...area, active }));
  }
  removeResearchArea(campusId: string, areaId: string): void {
    this.removeArea(campusId, areaId);
  }
  renameArea(campusId: string, areaId: string, name: string): void {
    if (!name.trim()) return;
    this.updateArea(campusId, areaId, (area) => ({ ...area, name: name.trim() }));
  }
  removeArea(campusId: string, areaId: string): void {
    this.updateCampus(campusId, (campus) => ({ ...campus, areas: campus.areas.filter((area) => area.id !== areaId) }));
  }

  addFaculty(campusId: string, areaId: string, name: string): void {
    this.updateArea(campusId, areaId, (area) => ({ ...area, faculties: [...area.faculties, { id: newId('facultad'), name: name.trim(), lines: [] }] }));
  }
  renameFaculty(campusId: string, areaId: string, facultyId: string, name: string): void {
    if (!name.trim()) return;
    this.updateFaculty(campusId, areaId, facultyId, (faculty) => ({ ...faculty, name: name.trim() }));
  }
  removeFaculty(campusId: string, areaId: string, facultyId: string): void {
    this.updateArea(campusId, areaId, (area) => ({ ...area, faculties: area.faculties.filter((faculty) => faculty.id !== facultyId) }));
  }

  addLine(campusId: string, areaId: string, facultyId: string, name: string): void {
    this.updateFaculty(campusId, areaId, facultyId, (faculty) => ({ ...faculty, lines: [...faculty.lines, { id: newId('linea'), name: name.trim(), categorizations: [] }] }));
  }
  renameLine(campusId: string, areaId: string, facultyId: string, lineId: string, name: string): void {
    if (!name.trim()) return;
    this.updateLine(campusId, areaId, facultyId, lineId, (line) => ({ ...line, name: name.trim() }));
  }
  removeLine(campusId: string, areaId: string, facultyId: string, lineId: string): void {
    this.updateFaculty(campusId, areaId, facultyId, (faculty) => ({ ...faculty, lines: faculty.lines.filter((line) => line.id !== lineId) }));
  }

  addCategorization(campusId: string, areaId: string, facultyId: string, lineId: string, name: string): void {
    this.updateLine(campusId, areaId, facultyId, lineId, (line) => ({ ...line, categorizations: this.unique([...line.categorizations, name.trim()]) }));
  }
  renameCategorization(campusId: string, areaId: string, facultyId: string, lineId: string, index: number, name: string): void {
    if (!name.trim()) return;
    this.updateLine(campusId, areaId, facultyId, lineId, (line) => ({ ...line, categorizations: line.categorizations.map((value, i) => i === index ? name.trim() : value) }));
  }
  removeCategorization(campusId: string, areaId: string, facultyId: string, lineId: string, index: number): void {
    this.updateLine(campusId, areaId, facultyId, lineId, (line) => ({ ...line, categorizations: line.categorizations.filter((_, i) => i !== index) }));
  }

  private restoreCatalog(): ResearchCampus[] {
    try {
      const saved = localStorage.getItem('satt-research-catalog');
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.every((item) => item && Array.isArray(item.areas))) {
          return (parsed as ResearchCampus[]).map((campus, index) => ({
            ...campus,
            number: campus.number ?? index + 1,
            code: campus.code ?? `SEDE-${String(index + 1).padStart(3, '0')}`,
            branch: campus.branch ?? campus.name,
            active: campus.active ?? true,
            areas: campus.areas.map((area, areaIndex) => ({ ...area, number: area.number ?? areaIndex + 1, active: area.active ?? true })),
          }));
        }
        if (Array.isArray(parsed)) return this.migrateLegacy(parsed);
      }
    } catch { /* Load the starter catalog when saved data is unavailable. */ }
    return this.migrateLegacy(legacyAreas);
  }

  private restoreBranches(): ResearchBranch[] {
    try {
      const saved = localStorage.getItem('satt-research-branches');
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) return (parsed as ResearchBranch[]).map((branch) => ({ ...branch, active: branch.active !== false }));
      }
    } catch { /* Rebuild the branch list from the compatible local catalog. */ }
    const unique = new Map<string, string>();
    for (const campus of this.campuses()) {
      const name = (campus.branch ?? campus.name).trim();
      if (name) unique.set(name.toLocaleLowerCase(), name);
    }
    return [...unique.values()].map((name, index) => ({
      id: `sede-${this.slug(name)}`,
      code: `SEDE-${String(index + 1).padStart(3, '0')}`,
      name,
      active: true,
    }));
  }

  private migrateLegacy(areas: Array<{ id?: string; name: string; lines?: string[] }>): ResearchCampus[] {
    return [{
      id: 'sede-principal', number: 1, code: 'SEDE-001', branch: 'Sede principal', name: 'Sede principal', active: true, areas: areas.map((area, index) => ({
        id: area.id ?? newId('area'), number: index + 1, name: area.name, active: true,
        faculties: [{ id: `facultad-${area.id ?? area.name}`, name: 'Facultad por configurar', lines: (area.lines ?? []).map((line, index) => ({ id: `linea-${area.id ?? area.name}-${index}`, name: line, categorizations: [] })) }],
      })),
    }];
  }

  private append<T extends { id: string; name: string }>(collection: WritableSignal<T[]>, item: T): void {
    const name = item.name.trim();
    if (!name || collection().some((entry) => entry.name.toLowerCase() === name.toLowerCase())) return;
    collection.update((items) => [...items, { ...item, name }]);
    this.persist();
  }
  private rename<T extends { id: string; name: string }>(collection: WritableSignal<T[]>, id: string, name: string): void {
    const value = name.trim();
    if (!value) return;
    collection.update((items) => items.map((item) => item.id === id ? { ...item, name: value } : item));
    this.persist();
  }
  private remove<T extends { id: string }>(collection: WritableSignal<T[]>, id: string): void {
    collection.update((items) => items.filter((item) => item.id !== id));
    this.persist();
  }
  private updateCampus(id: string, update: (campus: ResearchCampus) => ResearchCampus): void {
    this.campuses.update((items) => items.map((campus) => campus.id === id ? update(campus) : campus));
    this.persist();
  }
  private updateArea(campusId: string, areaId: string, update: (area: ResearchArea) => ResearchArea): void {
    this.updateCampus(campusId, (campus) => ({ ...campus, areas: campus.areas.map((area) => area.id === areaId ? update(area) : area) }));
  }
  private updateFaculty(campusId: string, areaId: string, facultyId: string, update: (faculty: ResearchFaculty) => ResearchFaculty): void {
    this.updateArea(campusId, areaId, (area) => ({ ...area, faculties: area.faculties.map((faculty) => faculty.id === facultyId ? update(faculty) : faculty) }));
  }
  private updateLine(campusId: string, areaId: string, facultyId: string, lineId: string, update: (line: ResearchLine) => ResearchLine): void {
    this.updateFaculty(campusId, areaId, facultyId, (faculty) => ({ ...faculty, lines: faculty.lines.map((line) => line.id === lineId ? update(line) : line) }));
  }
  private unique(values: string[]): string[] {
    const seen = new Set<string>();
    return values.filter((value) => {
      const key = value.toLocaleLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  private persist(): void {
    try { localStorage.setItem('satt-research-catalog', JSON.stringify(this.campuses())); } catch { /* Keep updates in memory. */ }
  }
  private persistBranches(): void {
    try { localStorage.setItem('satt-research-branches', JSON.stringify(this.branches())); } catch { /* Keep updates in memory. */ }
  }
  private slug(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sede'; }
}
