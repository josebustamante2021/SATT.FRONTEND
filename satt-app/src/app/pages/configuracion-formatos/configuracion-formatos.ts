import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { OfficialFormatConfig, OfficialFormatHistoryEntry, SystemRulesConfigService } from '../../services/system-rules-config.service';
import { AcademicStructureService } from '../../services/academic-structure.service';

type FormatDraft = OfficialFormatConfig;

@Component({
  selector: 'app-configuracion-formatos-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-formatos.html',
  styleUrl: './configuracion-formatos.scss',
})
export class ConfiguracionFormatosPage {
  private readonly rules = inject(SystemRulesConfigService);
  private readonly academicCatalog = inject(AcademicStructureService);

  readonly searchQuery = signal('');
  readonly formOpen = signal(false);
  readonly editingCode = signal<string | null>(null);
  readonly formError = signal('');
  readonly details = signal<OfficialFormatConfig | null>(null);
  readonly draft = signal<FormatDraft>(this.emptyDraft());
  readonly processOptions = computed(() => this.rules.advisingTypes().filter((item) => item.active).map((item) => item.name));
  readonly facultyOptions = computed(() => {
    const names = this.academicCatalog.faculties().filter((faculty) => faculty.active).map((faculty) => faculty.name);
    const current = this.draft().faculty;
    if (current && !names.some((name) => name.toLocaleLowerCase() === current.toLocaleLowerCase())) names.push(current);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  });
  readonly filteredFormats = computed(() => {
    const query = this.searchQuery().trim().toLocaleLowerCase();
    return this.rules.formats().filter((item) => !query || [item.code, item.name, item.description].some((value) => value.toLocaleLowerCase().includes(query)));
  });

  setSearch(event: Event): void { this.searchQuery.set((event.target as HTMLInputElement).value); }
  requirement(item: OfficialFormatConfig): string { return item.requiredness ?? (item.mandatory ? 'Obligatorio' : 'Opcional'); }
  historyFor(code: string): OfficialFormatHistoryEntry[] { return this.rules.formatHistory().filter((entry) => entry.code === code).slice().reverse(); }

  openCreate(): void { this.editingCode.set(null); this.draft.set(this.emptyDraft()); this.formError.set(''); this.formOpen.set(true); }
  openEdit(item: OfficialFormatConfig): void { this.editingCode.set(item.code); this.draft.set({ ...item, requiredness: this.requirement(item) as FormatDraft['requiredness'] }); this.formError.set(''); this.formOpen.set(true); }
  openDetails(item: OfficialFormatConfig): void { this.details.set(item); }
  closeForm(): void { this.formOpen.set(false); this.formError.set(''); }

  setField(field: keyof FormatDraft, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const value = target instanceof HTMLInputElement && target.type === 'checkbox' ? target.checked : target.value;
    this.draft.update((item) => ({ ...item, [field]: value }));
    this.formError.set('');
  }

  selectTemplate(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => this.draft.update((item) => ({ ...item, templateFileName: file.name, templateDataUrl: typeof reader.result === 'string' ? reader.result : undefined }));
    reader.onerror = () => this.formError.set('No fue posible leer la plantilla seleccionada.');
    reader.readAsDataURL(file);
  }

  save(): void {
    const item = this.draft();
    if (!item.code.trim() || !item.name.trim() || !item.process || !item.faculty?.trim() || !item.issuerRole.trim() || !item.description.trim()) {
      this.formError.set('Completa el código, nombre, descripción, etapa, facultad y rol responsable.');
      return;
    }
    const format: OfficialFormatConfig = { ...item, code: item.code.trim().toLocaleUpperCase(), name: item.name.trim(), issuerRole: item.issuerRole.trim(), description: item.description.trim(), mandatory: item.requiredness === 'Obligatorio', active: true };
    if (!this.rules.saveFormat(format, this.editingCode() ?? undefined)) {
      this.formError.set('Ya existe un formato con ese código. Verifica el código e inténtalo de nuevo.');
      return;
    }
    this.closeForm();
  }

  annul(item: OfficialFormatConfig): void {
    if (!item.active) return;
    if (globalThis.confirm(`¿Anular el formato ${item.code} - ${item.name}? El registro y su historial se conservarán.`)) this.rules.annulFormat(item.code);
  }

  private emptyDraft(): FormatDraft {
    return { code: '', name: '', process: '', faculty: '', mandatory: true, requiredness: 'Obligatorio', issuerRole: '', description: '', autoEmission: false, templateInstructions: '', active: true };
  }
}
