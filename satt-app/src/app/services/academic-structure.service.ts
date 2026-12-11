import { Injectable, inject, signal } from '@angular/core';
import { ResearchCatalogService } from './research-catalog.service';

export interface AcademicCareer { id: string; name: string; active: boolean; }
export interface AcademicFaculty { id: string; name: string; active: boolean; careers: AcademicCareer[]; }
export interface AcademicCareerOption extends AcademicCareer { facultyId: string; facultyName: string; facultyActive: boolean; }

const newId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

@Injectable({ providedIn: 'root' })
export class AcademicStructureService {
  private readonly storageKey = 'satt-academic-structure';
  private readonly researchCatalog = inject(ResearchCatalogService);
  readonly faculties = signal<AcademicFaculty[]>(this.restore());

  careers(activeOnly = false): AcademicCareerOption[] {
    return this.faculties().flatMap((faculty) => faculty.careers
      .filter((career) => !activeOnly || (faculty.active && career.active))
      .map((career) => ({ ...career, facultyId: faculty.id, facultyName: faculty.name, facultyActive: faculty.active })));
  }

  saveFaculty(name: string, active: boolean, id?: string): boolean {
    const value = name.trim();
    if (!value || this.faculties().some((faculty) => faculty.id !== id && faculty.name.toLocaleLowerCase() === value.toLocaleLowerCase())) return false;
    if (id) {
      if (!this.faculties().some((faculty) => faculty.id === id)) return false;
      this.faculties.update((items) => items.map((faculty) => faculty.id === id ? { ...faculty, name: value, active } : faculty));
    } else {
      this.faculties.update((items) => [...items, { id: newId('facultad'), name: value, active, careers: [] }]);
    }
    this.persist();
    return true;
  }

  setFacultyActive(id: string, active: boolean): void {
    this.faculties.update((items) => items.map((faculty) => faculty.id === id ? { ...faculty, active } : faculty));
    this.persist();
  }

  deleteFaculty(id: string): 'deleted' | 'has-careers' | 'missing' {
    const faculty = this.faculties().find((item) => item.id === id);
    if (!faculty) return 'missing';
    if (faculty.careers.length) return 'has-careers';
    this.faculties.update((items) => items.filter((item) => item.id !== id));
    this.persist();
    return 'deleted';
  }

  saveCareer(facultyId: string, name: string, active: boolean, id?: string): boolean {
    const value = name.trim();
    const faculty = this.faculties().find((item) => item.id === facultyId);
    if (!value || !faculty) return false;
    const source = id ? this.faculties().find((item) => item.careers.some((career) => career.id === id)) : undefined;
    if (id && !source) return false;
    if (faculty.careers.some((career) => career.id !== id && career.name.toLocaleLowerCase() === value.toLocaleLowerCase())) return false;
    const existing = source?.careers.find((career) => career.id === id);
    const career = existing ? { ...existing, name: value, active } : { id: newId('carrera'), name: value, active };
    this.faculties.update((items) => items.map((item) => {
      if (existing && source?.id === facultyId && item.id === facultyId) return { ...item, careers: item.careers.map((saved) => saved.id === id ? career : saved) };
      if (existing && item.id === source?.id) return { ...item, careers: item.careers.filter((saved) => saved.id !== id) };
      if (item.id === facultyId) return { ...item, careers: [...item.careers, career] };
      return item;
    }));
    this.persist();
    return true;
  }

  setCareerActive(facultyId: string, careerId: string, active: boolean): void {
    this.faculties.update((items) => items.map((faculty) => faculty.id !== facultyId ? faculty : {
      ...faculty,
      careers: faculty.careers.map((career) => career.id === careerId ? { ...career, active } : career),
    }));
    this.persist();
  }

  deleteCareer(facultyId: string, careerId: string): boolean {
    const faculty = this.faculties().find((item) => item.id === facultyId);
    if (!faculty?.careers.some((career) => career.id === careerId)) return false;
    this.faculties.update((items) => items.map((item) => item.id !== facultyId ? item : { ...item, careers: item.careers.filter((career) => career.id !== careerId) }));
    this.persist();
    return true;
  }

  facultyReferences(name: string): { careers: number } {
    return { careers: this.faculties().find((faculty) => faculty.name.toLocaleLowerCase() === name.toLocaleLowerCase())?.careers.length ?? 0 };
  }

  private restore(): AcademicFaculty[] {
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) return (parsed as AcademicFaculty[]).map((faculty) => ({
          ...faculty,
          active: faculty.active !== false,
          careers: Array.isArray(faculty.careers) ? faculty.careers.map((career) => ({ ...career, active: career.active !== false })) : [],
        }));
      }
    } catch { /* Start with the existing faculty names when saved data is unavailable. */ }
    const existing = this.researchCatalog.campuses().flatMap((campus) => campus.areas.flatMap((area) => area.faculties));
    const unique = new Map<string, string>();
    for (const faculty of existing) {
      const name = faculty.name.trim();
      if (name && name.toLocaleLowerCase() !== 'facultad por configurar') unique.set(name.toLocaleLowerCase(), name);
    }
    return [...unique.values()].map((name) => ({ id: `facultad-${this.slug(name)}`, name, active: true, careers: [] }));
  }

  private persist(): void {
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.faculties())); }
    catch { /* Keep the catalog available in memory if browser storage is unavailable. */ }
  }

  private slug(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'; }
}
