import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import { SedeCampusDto, SedeCampusService } from '../../services/sede-campus.service';

const normalize = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().trim();

@Component({
  selector: 'app-configuracion-sedes-locales',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-sedes-locales.html',
  styleUrl: './configuracion-sedes-locales.scss',
})
export class ConfiguracionSedesLocalesPage {
  private readonly sedeCampusService = inject(SedeCampusService);

  // Vista de solo consulta: búsqueda, orden alfabético y paginación.
  readonly pageSizes = [5, 10, 20, 50];
  readonly query = signal('');
  readonly currentPage = signal(1);
  readonly pageSize = signal(10);
  readonly locals = signal<SedeCampusDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');

  constructor() {
    this.sedeCampusService.list().subscribe({
      next: (locals) => {
        this.locals.set(locals);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(this.getLoadError(error));
      },
    });
  }

  readonly filteredLocals = computed(() => {
    const query = normalize(this.query());
    return this.locals()
      .filter((local) => !query
        || normalize(local.codigoCampus ?? '').includes(query)
        || normalize(local.nombre).includes(query)
        || normalize(local.filial ?? '').includes(query)
        || normalize(local.codigoFilial ?? '').includes(query))
      .sort((a, b) => (a.codigoCampus ?? '').localeCompare(b.codigoCampus ?? '', 'es', { sensitivity: 'base', numeric: true }));
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredLocals().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.currentPage(), this.totalPages()));
  readonly paginatedLocals = computed(() => {
    const start = (this.safePage() - 1) * this.pageSize();
    return this.filteredLocals().slice(start, start + this.pageSize());
  });
  readonly pageStart = computed(() => this.filteredLocals().length ? (this.safePage() - 1) * this.pageSize() + 1 : 0);
  readonly pageEnd = computed(() => Math.min(this.safePage() * this.pageSize(), this.filteredLocals().length));

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  onSearch(value: string): void {
    this.query.set(value);
    this.currentPage.set(1);
  }

  setPageSize(value: string): void {
    this.pageSize.set(Number(value) || 10);
    this.currentPage.set(1);
  }

  nextPage(): void {
    if (this.safePage() < this.totalPages()) this.currentPage.set(this.safePage() + 1);
  }

  previousPage(): void {
    if (this.safePage() > 1) this.currentPage.set(this.safePage() - 1);
  }

  private getLoadError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'No se pudo conectar con SATT.API. Verifica que el backend esté activo en http://localhost:5292.';
    }
    if (error instanceof HttpErrorResponse && error.status === 401) {
      return 'La API requiere iniciar sesión para consultar las sedes.';
    }
    if (error instanceof Error) return error.message;
    return 'Ocurrió un error al consultar las sedes.';
  }
}
