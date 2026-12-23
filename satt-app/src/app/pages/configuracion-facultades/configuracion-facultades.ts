import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';

import { FacultadDto, FacultadService, ProgramaDto } from '../../services/facultad.service';

interface FacultyRow { faculty: FacultadDto; careers: ProgramaDto[]; totalCareers: number; }

const normalize = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().trim();
const byName = (a: { nombre: string }, b: { nombre: string }): number =>
  a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base', numeric: true });

@Component({
  selector: 'app-configuracion-facultades',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-facultades.html',
  styleUrl: './configuracion-facultades.scss',
})
export class ConfiguracionFacultadesPage {
  private readonly facultadService = inject(FacultadService);

  // Vista de solo consulta (SATT.API): búsqueda, filtro de estado, orden alfabético y paginación.
  readonly pageSizes = [5, 10, 20, 50];
  readonly query = signal('');
  readonly stateFilter = signal('all');
  readonly currentPage = signal(1);
  readonly pageSize = signal(10);
  readonly faculties = signal<FacultadDto[]>([]);
  readonly programs = signal<ProgramaDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');

  constructor() {
    forkJoin({ faculties: this.facultadService.list(), programs: this.facultadService.listProgramas() }).subscribe({
      next: ({ faculties, programs }) => {
        this.faculties.set(faculties);
        this.programs.set(programs);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(this.getLoadError(error));
      },
    });
  }

  /** Facultades ordenadas A-Z con sus carreras visibles (también ordenadas A-Z). */
  readonly rows = computed<FacultyRow[]>(() => {
    const query = normalize(this.query());
    const state = this.stateFilter();
    const programs = this.programs();
    return this.faculties()
      .map((faculty) => {
        const facultyMatches = !query
          || normalize(faculty.nombre).includes(query)
          || normalize(faculty.codigo ?? '').includes(query);
        const all = programs.filter((program) => program.idFacultad === faculty.idFacultad);
        const careers = all
          .filter((career) => (facultyMatches || normalize(career.nombre).includes(query))
            && (state === 'all' || (state === 'active' ? career.activo && faculty.activo : !career.activo || !faculty.activo)))
          .sort(byName);
        return { faculty, careers, totalCareers: all.length, facultyMatches };
      })
      .filter(({ faculty, careers, facultyMatches }) => {
        const matchesState = state === 'all' || (state === 'active' ? faculty.activo : !faculty.activo);
        return (facultyMatches && matchesState) || careers.length > 0;
      })
      .sort((a, b) => byName(a.faculty, b.faculty))
      .map(({ faculty, careers, totalCareers }) => ({ faculty, careers, totalCareers }));
  });

  readonly careerCount = computed(() => this.rows().reduce((count, row) => count + row.careers.length, 0));
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.currentPage(), this.totalPages()));
  readonly paginatedRows = computed(() => {
    const start = (this.safePage() - 1) * this.pageSize();
    return this.rows().slice(start, start + this.pageSize());
  });
  readonly pageStart = computed(() => this.rows().length ? (this.safePage() - 1) * this.pageSize() + 1 : 0);
  readonly pageEnd = computed(() => Math.min(this.safePage() * this.pageSize(), this.rows().length));

  value(event: Event): string { return (event.target as HTMLInputElement | HTMLSelectElement).value; }
  onSearch(value: string): void { this.query.set(value); this.currentPage.set(1); }
  setState(value: string): void { this.stateFilter.set(value); this.currentPage.set(1); }
  setPageSize(value: string): void { this.pageSize.set(Number(value) || 10); this.currentPage.set(1); }
  nextPage(): void { if (this.safePage() < this.totalPages()) this.currentPage.set(this.safePage() + 1); }
  previousPage(): void { if (this.safePage() > 1) this.currentPage.set(this.safePage() - 1); }

  private getLoadError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'No se pudo conectar con SATT.API. Verifica que el backend esté activo en http://localhost:5292.';
    }
    if (error instanceof HttpErrorResponse && error.status === 401) {
      return 'La API requiere iniciar sesión para consultar las facultades.';
    }
    if (error instanceof Error) return error.message;
    return 'Ocurrió un error al consultar las facultades.';
  }
}
