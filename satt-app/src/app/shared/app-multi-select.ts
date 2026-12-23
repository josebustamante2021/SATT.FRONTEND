import { Component, computed, input, output, signal } from '@angular/core';

export interface MultiSelectOption {
  id: string;
  label: string;
  detail?: string;
}

/** Lista de selección múltiple con búsqueda y paginación, reutilizable en formularios con listados extensos. */
@Component({
  selector: 'app-multi-select',
  standalone: true,
  templateUrl: './app-multi-select.html',
  styleUrl: './app-multi-select.scss',
})
export class AppMultiSelect {
  readonly title = input.required<string>();
  readonly options = input.required<MultiSelectOption[]>();
  readonly selected = input<string[]>([]);
  readonly pageSize = input(6);
  readonly selectedChange = output<string[]>();

  readonly search = signal('');
  readonly page = signal(1);

  readonly filtered = computed(() => {
    const term = this.normalize(this.search());
    return this.options().filter((option) => !term || this.normalize(`${option.label} ${option.detail ?? ''}`).includes(term));
  });
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize())));
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  readonly pageItems = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });
  readonly allPageSelected = computed(() => this.pageItems().length > 0 && this.pageItems().every((option) => this.selected().includes(option.id)));

  isSelected(id: string): boolean { return this.selected().includes(id); }

  toggle(id: string, checked: boolean): void {
    const next = checked ? [...new Set([...this.selected(), id])] : this.selected().filter((item) => item !== id);
    this.selectedChange.emit(next);
  }

  togglePage(checked: boolean): void {
    const ids = this.pageItems().map((option) => option.id);
    this.selectedChange.emit(checked ? [...new Set([...this.selected(), ...ids])] : this.selected().filter((id) => !ids.includes(id)));
  }

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  changePage(amount: number): void {
    this.page.set(Math.min(this.totalPages(), Math.max(1, this.currentPage() + amount)));
  }

  checked(event: Event): boolean { return (event.target as HTMLInputElement).checked; }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().trim();
  }
}
