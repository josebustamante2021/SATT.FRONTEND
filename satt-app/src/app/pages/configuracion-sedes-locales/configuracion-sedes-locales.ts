import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { SedeCampusDto, SedeCampusSaveDto, SedeCampusService } from '../../services/sede-campus.service';

type SedeField = 'codigoCampus' | 'nombre' | 'codigoFilial' | 'filial';

interface SedeForm {
  codigoCampus: string;
  nombre: string;
  codigoFilial: string;
  filial: string;
  activo: boolean;
}

const FIELD_LIMITS: Record<SedeField, number> = { codigoCampus: 20, nombre: 200, codigoFilial: 10, filial: 200 };

const emptyForm = (): SedeForm => ({ codigoCampus: '', nombre: '', codigoFilial: '', filial: '', activo: true });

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

  // Búsqueda, orden por código de campus, paginación y mantenimiento en SATT.API (/api/SedeCampus).
  readonly pageSizes = [5, 10, 20, 50];
  readonly query = signal('');
  readonly currentPage = signal(1);
  readonly pageSize = signal(10);
  readonly locals = signal<SedeCampusDto[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly saving = signal(false);

  // Formulario de alta/edición.
  readonly dialogOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly form = signal<SedeForm>(emptyForm());
  readonly fieldErrors = signal<Partial<Record<SedeField, string>>>({});
  readonly formError = signal('');

  constructor() {
    this.load();
  }

  private load(): void {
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

  openCreate(): void {
    this.editingId.set(null);
    this.form.set(emptyForm());
    this.openDialog();
  }

  openEdit(local: SedeCampusDto): void {
    this.editingId.set(local.idCampus);
    this.form.set({
      codigoCampus: local.codigoCampus ?? '',
      nombre: local.nombre,
      codigoFilial: local.codigoFilial ?? '',
      filial: local.filial ?? '',
      activo: local.activo,
    });
    this.openDialog();
  }

  closeDialog(): void {
    if (this.saving()) return;
    this.dialogOpen.set(false);
  }

  setField(field: SedeField, event: Event): void {
    const value = this.value(event);
    this.form.update((form) => ({ ...form, [field]: value }));
    if (this.fieldErrors()[field]) {
      this.fieldErrors.update((errors) => ({ ...errors, [field]: undefined }));
    }
  }

  setActive(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.form.update((form) => ({ ...form, activo: checked }));
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    const form = this.form();
    const errors = this.validate(form);
    this.fieldErrors.set(errors);
    this.formError.set('');
    if (Object.values(errors).some(Boolean)) return;

    const dto: SedeCampusSaveDto = {
      codigoCampus: form.codigoCampus.trim(),
      nombre: form.nombre.trim(),
      codigoFilial: form.codigoFilial.trim() || null,
      filial: form.filial.trim() || null,
      activo: form.activo,
    };
    const id = this.editingId();
    this.saving.set(true);
    try {
      await firstValueFrom(id === null ? this.sedeCampusService.create(dto) : this.sedeCampusService.update(id, dto));
      this.saving.set(false);
      this.dialogOpen.set(false);
      this.load();
    } catch (error: unknown) {
      this.saving.set(false);
      this.formError.set(this.getSaveError(error));
    }
  }

  async deactivate(local: SedeCampusDto): Promise<void> {
    if (this.saving()) return;
    if (!window.confirm(`¿Inactivar la sede «${local.nombre}»? El registro se conserva y se puede reactivar.`)) return;
    await this.runAction(this.sedeCampusService.deactivate(local.idCampus));
  }

  async activate(local: SedeCampusDto): Promise<void> {
    if (this.saving()) return;
    await this.runAction(this.sedeCampusService.update(local.idCampus, {
      codigoCampus: local.codigoCampus,
      nombre: local.nombre,
      codigoFilial: local.codigoFilial,
      filial: local.filial,
      activo: true,
    }));
  }

  private async runAction(request: Observable<unknown>): Promise<void> {
    this.saving.set(true);
    this.actionError.set('');
    try {
      await firstValueFrom(request);
    } catch (error: unknown) {
      this.actionError.set(this.getSaveError(error));
    }
    this.saving.set(false);
    this.load();
  }

  private openDialog(): void {
    this.fieldErrors.set({});
    this.formError.set('');
    this.actionError.set('');
    this.dialogOpen.set(true);
  }

  private validate(form: SedeForm): Partial<Record<SedeField, string>> {
    const errors: Partial<Record<SedeField, string>> = {};
    if (!form.codigoCampus.trim()) errors.codigoCampus = 'Ingresa el código de campus.';
    if (!form.nombre.trim()) errors.nombre = 'Ingresa el nombre de la sede o campus.';
    (Object.keys(FIELD_LIMITS) as SedeField[]).forEach((field) => {
      if (!errors[field] && form[field].trim().length > FIELD_LIMITS[field]) {
        errors[field] = `Máximo ${FIELD_LIMITS[field]} caracteres.`;
      }
    });
    const code = normalize(form.codigoCampus);
    if (!errors.codigoCampus && this.locals().some((local) => local.idCampus !== this.editingId()
      && normalize(local.codigoCampus ?? '') === code)) {
      errors.codigoCampus = 'Ya existe una sede con ese código de campus.';
    }
    return errors;
  }

  private getSaveError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'No se pudo conectar con SATT.API. Verifica que el backend esté activo en http://localhost:5292.';
      }
      const body = error.error as { message?: string; errors?: string[] } | null;
      const detail = body?.errors?.length ? ` ${body.errors.join(' ')}` : '';
      if (body?.message) return `${body.message}${detail}`;
    }
    if (error instanceof Error) return error.message;
    return 'Ocurrió un error al guardar la sede.';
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
