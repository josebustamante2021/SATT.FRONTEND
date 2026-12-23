import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import { ButtonDto, ButtonsService } from '../../services/buttons.service';
import { FundingSourceDto, FundingSourcesService } from '../../services/fuente-financiamiento.service';

type StatusFilter = 'all' | 'active' | 'inactive';
type PendingOperation = { kind: 'delete' | 'toggle'; item: FundingSourceDto };

@Component({
  selector: 'app-configuracion-fuente-financiamiento',
  standalone: true,
  templateUrl: './configuracion-fuente-financiamiento.html',
  styleUrl: './configuracion-fuente-financiamiento.scss',
})
export class ConfiguracionFuenteFinanciamientoPage {
  private readonly fundingSourcesService = inject(FundingSourcesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly buttonsService = inject(ButtonsService);

  /** Catálogo centralizado de `/configuracion/botones`: solo se consulta, no se duplica. */
  private readonly buttons = signal<ButtonDto[]>([]);

  readonly items = signal<FundingSourceDto[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly formOpen = signal(false);
  readonly formName = signal('');
  readonly editingId = signal<string | null>(null);
  readonly pendingOperation = signal<PendingOperation | null>(null);

  readonly filteredFundingSources = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    const status = this.statusFilter();
    return this.items().filter((item) => {
      const matchesName = !term || item.description.toLocaleLowerCase().includes(term);
      const matchesStatus = status === 'all' || (status === 'active' ? item.active : !item.active);
      return matchesName && matchesStatus;
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredFundingSources().length / this.pageSize)));
  readonly pagedFundingSources = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredFundingSources().slice(start, start + this.pageSize);
  });

  constructor() {
    this.buttonsService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.buttons.set(rows),
      error: () => this.buttons.set([]),
    });
    this.loadFundingSources();
  }

  private catalogButton(key: string): ButtonDto | undefined {
    const normalize = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase();
    return this.buttons().find((button) => normalize(button.description) === normalize(key));
  }

  /** Texto del botón según el catálogo; sin coincidencia se usa el texto por defecto. */
  buttonLabel(key: string, fallback = key): string { return this.catalogButton(key)?.description ?? fallback; }

  /** Una acción registrada como inactiva en el catálogo de botones deja de mostrarse. */
  buttonAvailable(key: string): boolean { return this.catalogButton(key)?.active ?? true; }

  setSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
  }

  setStatusFilter(value: string): void {
    if (value !== 'all' && value !== 'active' && value !== 'inactive') return;
    this.statusFilter.set(value);
    this.page.set(1);
  }

  previousPage(): void {
    if (this.page() > 1) this.page.update((current) => current - 1);
  }

  nextPage(): void {
    if (this.page() < this.pageCount()) this.page.update((current) => current + 1);
  }

  rowNumber(index: number): number {
    return (this.page() - 1) * this.pageSize + index + 1;
  }

  openCreateForm(): void {
    this.errorMessage.set('');
    this.editingId.set(null);
    this.formName.set('');
    this.formOpen.set(true);
  }

  openEditForm(item: FundingSourceDto): void {
    this.errorMessage.set('');
    this.editingId.set(item.id);
    this.formName.set(item.description);
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.editingId.set(null);
  }

  setName(value: string): void {
    this.formName.set(value);
  }

  saveItem(): void {
    const description = this.formName().trim();
    if (!description) {
      this.errorMessage.set('La descripción de la fuente de financiamiento es obligatoria.');
      return;
    }

    this.errorMessage.set('');
    this.saving.set(true);
    const editingId = this.editingId();
    const request = editingId
      ? this.fundingSourcesService.update(editingId, {
        description,
        active: this.items().find((item) => item.id === editingId)?.active ?? true,
      })
      : this.fundingSourcesService.create({ description });

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.formOpen.set(false);
        this.editingId.set(null);
        this.loadFundingSources();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  requestDelete(item: FundingSourceDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'delete', item });
  }

  requestStatusChange(item: FundingSourceDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'toggle', item });
  }

  cancelPendingOperation(): void {
    if (!this.saving()) this.pendingOperation.set(null);
  }

  confirmPendingOperation(): void {
    const pending = this.pendingOperation();
    if (!pending || this.saving()) return;

    this.errorMessage.set('');
    this.saving.set(true);
    const request: Observable<unknown> = pending.kind === 'delete'
      ? this.fundingSourcesService.delete(pending.item.id)
      : this.fundingSourcesService.setActive(pending.item.id, !pending.item.active);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.pendingOperation.set(null);
        this.loadFundingSources();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  refresh(): void {
    this.loadFundingSources();
  }

  private loadFundingSources(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.fundingSourcesService.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (items) => {
        this.items.set(items);
        this.page.set(Math.min(this.page(), this.pageCount()));
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  private showError(error: unknown): void {
    this.errorMessage.set(error instanceof Error ? error.message : 'No se pudo completar la operación de fuentes de financiamiento.');
  }
}
