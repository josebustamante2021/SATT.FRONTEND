import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProgramPlanCatalogItem, ProgramPlanCatalogService } from '../../services/program-plan-catalog.service';

const normalize = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().trim();

@Component({ selector: 'app-configuracion-programa-plan', standalone: true, imports: [CommonModule], templateUrl: './configuracion-programa-plan.html', styleUrl: './configuracion-programa-plan.scss' })
export class ConfiguracionProgramaPlanPage {
  private readonly catalog = inject(ProgramPlanCatalogService);
  readonly loading = this.catalog.loading;
  readonly loadError = this.catalog.loadError;

  // Vista de solo consulta (SATT.API): búsqueda, orden alfabético y paginación.
  readonly pageSizes = [5, 10, 20, 50];
  readonly query = signal('');
  readonly currentPage = signal(1);
  readonly pageSize = signal(10);
  readonly savingId = signal<string | null>(null);
  readonly actionError = signal('');
  readonly pendingInactivation = signal<ProgramPlanCatalogItem | null>(null);

  constructor() {
    // Vuelve a consultar la API cada vez que se abre la pantalla.
    this.catalog.reload();
  }

  readonly filteredItems = computed(() => {
    const query = normalize(this.query());
    return this.catalog.items()
      .filter((item) => !query || [item.planCode, item.planDescription, item.reasonCode, item.reasonDescription]
        .some((value) => normalize(value).includes(query)))
      .sort((a, b) => a.planDescription.localeCompare(b.planDescription, 'es', { sensitivity: 'base', numeric: true })
        || a.reasonDescription.localeCompare(b.reasonDescription, 'es', { sensitivity: 'base', numeric: true }));
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredItems().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.currentPage(), this.totalPages()));
  readonly paginatedItems = computed(() => {
    const start = (this.safePage() - 1) * this.pageSize();
    return this.filteredItems().slice(start, start + this.pageSize());
  });
  readonly pageStart = computed(() => this.filteredItems().length ? (this.safePage() - 1) * this.pageSize() + 1 : 0);
  readonly pageEnd = computed(() => Math.min(this.safePage() * this.pageSize(), this.filteredItems().length));

  value(event: Event): string { return (event.target as HTMLInputElement | HTMLSelectElement).value; }
  setActive(item: ProgramPlanCatalogItem, active: boolean): void {
    if (this.savingId()) return;
    if (!active) {
      this.pendingInactivation.set(item);
      return;
    }
    void this.saveActive(item, true);
  }

  cancelInactivation(): void { this.pendingInactivation.set(null); }

  confirmInactivation(): void {
    const item = this.pendingInactivation();
    if (!item) return;
    this.pendingInactivation.set(null);
    void this.saveActive(item, false);
  }

  private async saveActive(item: ProgramPlanCatalogItem, active: boolean): Promise<void> {
    this.savingId.set(item.id);
    this.actionError.set('');
    try {
      await firstValueFrom(this.catalog.setActive(item, active));
      this.catalog.reload();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error));
    } finally {
      this.savingId.set(null);
    }
  }

  onSearch(value: string): void { this.query.set(value); this.currentPage.set(1); }
  setPageSize(value: string): void { this.pageSize.set(Number(value) || 10); this.currentPage.set(1); }
  nextPage(): void { if (this.safePage() < this.totalPages()) this.currentPage.set(this.safePage() + 1); }
  previousPage(): void { if (this.safePage() > 1) this.currentPage.set(this.safePage() - 1); }

  private getActionError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'No se pudo conectar con SATT.API para actualizar el estado.';
      const body = error.error as { message?: string; errors?: string[] } | null;
      if (body?.message) return `${body.message}${body.errors?.length ? ` ${body.errors.join(' ')}` : ''}`;
    }
    if (error instanceof Error) return error.message;
    return 'Ocurrió un error al actualizar el estado del registro.';
  }
}
