import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AcademicDegreeConfig,
  AdvisingTypeConfig,
  OfficialFormatConfig,
  SlaRuleConfig,
  SystemRulesConfigService,
  TeacherPolicyConfig,
} from '../../services/system-rules-config.service';
import { ProgramPlanCatalogService } from '../../services/program-plan-catalog.service';

type RuleConfigMode = 'degrees' | 'advising' | 'slas' | 'formats' | 'policies';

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

  readonly mode = signal<RuleConfigMode>('degrees');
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

  readonly pageTitle = computed(() => {
    switch (this.mode()) {
      case 'advising': return 'Tipos de Asesoría y Vigencias Reglamentarias';
      case 'slas': return 'Plazos Reglamentarios, SLAs y Reglas de Bloqueo';
      case 'formats': return 'Catálogo Maestro de Formatos Oficiales (GYT / INV)';
      case 'policies': return 'Políticas e Incompatibilidades Docentes';
      default: return 'Configuración institucional';
    }
  });

  readonly pageDescription = computed(() => {
    switch (this.mode()) {
      case 'degrees': return 'Parametrización de Pregrado, Maestrías, Doctorado y Segundas Especialidades, sustentación e idiomas.';
      case 'advising': return 'Configuración de asesoría temprana, gratuita (6 meses), individual (12 meses) y talleres (5 meses).';
      case 'slas': return 'Control de plazos por etapa (10 días de revisión con bloqueo por Dr. William Sánchez, 20 días previa, etc.).';
      case 'formats': return 'Catálogo oficial de formatos normalizados para las distintas etapas del proceso de titulación UPSJB.';
      case 'policies': return 'Validaciones de incompatibilidad: asesor no puede ser jurado, revisor sí puede ser jurado, etc.';
      default: return 'Configuración institucional.';
    }
  });

  readonly filteredDegrees = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rulesService.degrees().filter((d) => !q || d.name.toLowerCase().includes(q) || d.level.toLowerCase().includes(q));
  });

  readonly filteredAdvising = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rulesService.advisingTypes().filter((a) => !q || a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q));
  });

  readonly filteredSlas = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rulesService.slas().filter((s) => !q || s.stageName.toLowerCase().includes(q) || s.actionName.toLowerCase().includes(q));
  });

  readonly filteredFormats = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rulesService.formats().filter((f) => !q || f.code.toLowerCase().includes(q) || f.name.toLowerCase().includes(q));
  });

  readonly filteredPolicies = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    return this.rulesService.policies().filter((p) => !q || p.ruleTitle.toLowerCase().includes(q) || p.ruleDescription.toLowerCase().includes(q));
  });

  readonly recordCount = computed(() => {
    switch (this.mode()) {
      case 'degrees': return this.filteredDegrees().length;
      case 'advising': return this.filteredAdvising().length;
      case 'slas': return this.filteredSlas().length;
      case 'formats': return this.filteredFormats().length;
      case 'policies': return this.filteredPolicies().length;
    }
  });

  setSearchQuery(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  togglePolicy(id: string): void {
    this.rulesService.togglePolicy(id);
  }

  openAdvising(item?: AdvisingTypeConfig): void {
    this.editingAdvisingId.set(item?.id ?? null);
    this.advisingDraft.set(item
      ? { ...item, programPlanIds: [...(item.programPlanIds ?? [])], reasonActionIds: [...(item.reasonActionIds ?? [])] }
      : { id: `asesoria-${Date.now()}`, name: '', durationMonths: 1, conditionRequired: '', singleUseOnly: false, requiresPayment: false, description: '', active: true, itemCode: undefined, programPlans: [], programPlanIds: [], reasonActionIds: [] });
    this.programPlanSearch.set('');
    this.reasonActionSearch.set('');
    this.advisingFormOpen.set(true);
  }
  setAdvisingField(field: keyof AdvisingTypeConfig, event: Event): void { const target = event.target as HTMLInputElement | HTMLTextAreaElement; this.advisingDraft.update((draft) => ({ ...draft, [field]: field === 'durationMonths' || field === 'itemCode' ? Number(target.value) : target.value })); }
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
  saveAdvising(event: Event): void { event.preventDefault(); const value = this.advisingDraft(); if (!value.name.trim() || !value.itemCode || !value.conditionRequired.trim()) return; this.rulesService.saveAdvisingType(value); this.advisingFormOpen.set(false); }
  annulAdvising(id: string): void { this.rulesService.setAdvisingTypeActive(id, false); }
}
