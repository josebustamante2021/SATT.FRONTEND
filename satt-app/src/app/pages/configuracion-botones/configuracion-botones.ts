import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, finalize } from 'rxjs';
import { ButtonDto, ButtonsService } from '../../services/buttons.service';

type StatusFilter = 'all' | 'active' | 'inactive';
type PendingOperation = { kind: 'delete' | 'toggle'; button: ButtonDto };

@Component({
  selector: 'app-configuracion-botones',
  standalone: true,
  templateUrl: './configuracion-botones.html',
  styleUrl: './configuracion-botones.scss',
})
export class ConfiguracionBotonesPage {
  private readonly buttonsService = inject(ButtonsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly buttons = signal<ButtonDto[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly page = signal(1);
  readonly pageSize = 10;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  readonly formOpen = signal(false);
  readonly formDescription = signal('');
  readonly editingId = signal<string | null>(null);
  readonly pendingOperation = signal<PendingOperation | null>(null);

  readonly filteredButtons = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    const status = this.statusFilter();
    return this.buttons().filter((button) => {
      const matchesDescription = !term || button.description.toLocaleLowerCase().includes(term);
      const matchesStatus = status === 'all' || (status === 'active' ? button.active : !button.active);
      return matchesDescription && matchesStatus;
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredButtons().length / this.pageSize)));
  readonly pagedButtons = computed(() => {
    const start = (this.page() - 1) * this.pageSize;
    return this.filteredButtons().slice(start, start + this.pageSize);
  });

  constructor() {
    this.loadButtons();
  }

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
    this.formDescription.set('');
    this.formOpen.set(true);
  }

  openEditForm(button: ButtonDto): void {
    this.errorMessage.set('');
    this.editingId.set(button.id);
    this.formDescription.set(button.description);
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.editingId.set(null);
  }

  setDescription(value: string): void {
    this.formDescription.set(value);
  }

  saveButton(): void {
    const description = this.formDescription().trim();
    if (!description) {
      this.errorMessage.set('La descripción del botón es obligatoria.');
      return;
    }
    if (description.length > 50) {
      this.errorMessage.set('La descripción del botón admite como máximo 50 caracteres.');
      return;
    }

    this.errorMessage.set('');
    this.saving.set(true);
    const editingId = this.editingId();
    const request = editingId
      ? this.buttonsService.update(editingId, {
        description,
        active: this.buttons().find((button) => button.id === editingId)?.active ?? true,
      })
      : this.buttonsService.create({ description });

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.formOpen.set(false);
        this.editingId.set(null);
        this.loadButtons();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  requestDelete(button: ButtonDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'delete', button });
  }

  requestStatusChange(button: ButtonDto): void {
    this.errorMessage.set('');
    this.pendingOperation.set({ kind: 'toggle', button });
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
      ? this.buttonsService.delete(pending.button.id)
      : this.buttonsService.setActive(pending.button.id, !pending.button.active);

    request.pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => {
        this.pendingOperation.set(null);
        this.loadButtons();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  refresh(): void {
    this.loadButtons();
  }

  private loadButtons(): void {
    this.loading.set(true);
    this.errorMessage.set('');
    this.buttonsService.list().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (buttons) => {
        this.buttons.set(buttons);
        this.page.set(Math.min(this.page(), this.pageCount()));
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  private showError(error: unknown): void {
    this.errorMessage.set(error instanceof Error ? error.message : 'No se pudo completar la operación de botones.');
  }
}
