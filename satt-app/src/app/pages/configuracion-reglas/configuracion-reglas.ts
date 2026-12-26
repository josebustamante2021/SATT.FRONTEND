import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AdvisingTypeConfig,
  SystemRulesConfigService,
  TeacherPolicyConfig,
} from '../../services/system-rules-config.service';
import { ProgramPlanCatalogService } from '../../services/program-plan-catalog.service';

type RuleConfigMode = 'advising' | 'policies';

@Component({
  selector: 'app-configuracion-reglas-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-reglas.html',
  styleUrl: './configuracion-reglas.scss',
})
export class ConfiguracionReglasPage {
  private readonly rulesService = inject(SystemRulesConfigService);
  private readonly planCatalog = inject(ProgramPlanCatalogService);
  private readonly route = inject(ActivatedRoute);

  readonly mode = signal<RuleConfigMode>('advising');
  readonly searchQuery = signal('');
  readonly advisingFormOpen = signal(false);
  readonly advisingDraft = signal<AdvisingTypeConfig>({ id: '', name: '', durationMonths: 1, conditionRequired: '', singleUseOnly: false, requiresPayment: false, description: '', active: true, itemCode: undefined, programPlans: [] });
  readonly editingAdvisingId = signal<string | null>(null);
  readonly programPlanSearch = signal('');
  readonly reasonActionSearch = signal('');
  readonly programPlanOptions = computed(() => {
    const query = this.programPlanSearch().trim().toLocaleLowerCase();
    return this.planCatalog.activeProgramPlans().filter((item) =>
      !query || `${item.code} ${item.description}`.toLocaleLowerCase().includes(query),
    );
  });
  readonly reasonActionOptions = computed(() => {
    const query = this.reasonActionSearch().trim().toLocaleLowerCase();
    return this.planCatalog.activeReasons().filter((item) =>
      !query || `${item.code} ${item.description}`.toLocaleLowerCase().includes(query),
    );
  });

  constructor() {
    this.route.data.pipe(takeUntilDestroyed()).subscribe((data) => {
      const mode = data['ruleMode'] as RuleConfigMode;
      if (mode) this.mode.set(mode);
    });
  }

  readonly pageTitle = computed(() =>
    this.mode() === 'advising'
      ? 'Tipos de Asesoría y Vigencias Reglamentarias'
      : 'Políticas e Incompatibilidades Docentes',
  );

  readonly pageDescription = computed(() =>
    this.mode() === 'advising'
      ? 'Configuración de asesoría temprana, gratuita, individual y talleres.'
      : 'Validaciones de incompatibilidad entre roles docentes.',
  );

  readonly filteredAdvising = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rulesService.advisingTypes().filter((a) =>
      !q || a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q),
    );
  });

  readonly filteredPolicies = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rulesService.policies().filter((p) => !q || p.ruleTitle.toLowerCase().includes(q) || p.ruleDescription.toLowerCase().includes(q));
  });

  readonly recordCount = computed(() => {
    switch (this.mode()) {
      case 'advising': return this.filteredAdvising().length;
      case 'policies': return this.filteredPolicies().length;
    }
  });

  setSearchQuery(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  readonly advisingLoading = this.rulesService.advisingLoading;
  readonly advisingError = this.rulesService.advisingError;
  readonly advisingSaving = signal(false);
  readonly formatsError = this.rulesService.formatsError;
  readonly policiesLoading = this.rulesService.policiesLoading;
  readonly policiesError = this.rulesService.policiesError;

  togglePolicy(id: string): void {
    void this.rulesService.togglePolicy(id);
  }

  openAdvising(item?: AdvisingTypeConfig): void {
    this.editingAdvisingId.set(item?.id ?? null);
    this.advisingDraft.set(item
      ? { ...item, programPlanIds: [...(item.programPlanIds ?? [])], reasonActionIds: [...(item.reasonActionIds ?? [])] }
      : { id: `asesoria-${Date.now()}`, name: '', durationMonths: 1, conditionRequired: '', singleUseOnly: false, requiresPayment: false, description: '', active: true, itemCode: undefined, programPlans: [], programPlanIds: [], reasonActionIds: [] });
    this.programPlanSearch.set('');
    this.reasonActionSearch.set('');
    this.rulesService.advisingError.set('');
    this.advisingFormOpen.set(true);
  }
  setAdvisingField(field: keyof AdvisingTypeConfig, event: Event): void { const target = event.target as HTMLInputElement | HTMLTextAreaElement; this.advisingDraft.update((draft) => ({ ...draft, [field]: field === 'durationMonths' || field === 'itemCode' ? Number(target.value) : target.value })); }
  setAdvisingCheck(field: 'singleUseOnly' | 'requiresPayment', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.advisingDraft.update((draft) => ({ ...draft, [field]: checked }));
  }
  setAdvisingFormat(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.advisingDraft.update((draft) => ({ ...draft, requiredFormatCode: value || undefined }));
  }
  /** Formatos oficiales activos del catálogo, más el ya asociado al tipo aunque esté inactivo o no exista. */
  readonly formatOptions = computed(() => {
    const current = this.advisingDraft().requiredFormatCode;
    const options = this.rulesService.formats()
      .filter((format) => format.active || format.code === current)
      .map((format) => ({ code: format.code, label: `${format.code} · ${format.name}` }));
    if (current && !options.some((option) => option.code === current)) options.push({ code: current, label: current });
    return options;
  });
  setAdvisingSearch(field: 'programPlanSearch' | 'reasonActionSearch', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this[field].set(value);
  }
  setMultiAdvising(field: 'programPlanIds' | 'reasonActionIds', event: Event): void {
    const values = [...(event.target as HTMLSelectElement).selectedOptions].map((option) => option.value);
    this.advisingDraft.update((draft) => ({ ...draft, [field]: values }));
  }
  planNames(ids: string[] | undefined): string {
    return (ids ?? []).map((id) => {
      const item = this.planCatalog.items().find((entry) => entry.id === id);
      return item ? `${item.planCode} · ${item.planDescription}` : id;
    }).join(', ') || 'Sin asignar';
  }
  reasonNames(ids: string[] | undefined): string {
    return (ids ?? []).map((id) => {
      const item = this.planCatalog.items().find((entry) => entry.id === id);
      return item ? `${item.reasonCode} · ${item.reasonDescription}` : id;
    }).join(', ') || 'Sin asignar';
  }
  advisingReasonLabel(item: AdvisingTypeConfig): string {
    const selected = this.reasonNames(item.reasonActionIds);
    return selected === 'Sin asignar' ? item.conditionRequired : selected;
  }
  async saveAdvising(event: Event): Promise<void> {
    event.preventDefault();
    const value = this.advisingDraft();
    if (this.advisingSaving() || !value.name.trim() || !value.itemCode || !value.conditionRequired.trim()) return;
    this.advisingSaving.set(true);
    const saved = await this.rulesService.saveAdvisingType(value);
    this.advisingSaving.set(false);
    if (saved) this.advisingFormOpen.set(false);
  }
  annulAdvising(id: string): void { void this.rulesService.setAdvisingTypeActive(id, false); }
}
