import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AccessControlService } from '../../services/access-control.service';
import { ButtonDto, ButtonsService } from '../../services/buttons.service';
import { NotificationCenterService } from '../../services/notification-center.service';
import { ProgramPlanCatalogService } from '../../services/program-plan-catalog.service';
import { ProposalWorkflowService } from '../../services/proposal-workflow.service';
import { RequirementCatalogItem, RequirementCatalogService } from '../../services/requirement-catalog.service';
import { StageConfigurationsService, StageRequirementConfigDto } from '../../services/stage-configuration.service';
import { AppMultiSelect, MultiSelectOption } from '../../shared/app-multi-select';

const slaUnitOptions: Array<{ value: RequirementCatalogItem['slaUnit']; label: string }> = [
  { value: 'hours', label: 'Horas' },
  { value: 'days', label: 'Días calendario' },
  { value: 'business-days', label: 'Días hábiles' },
];

/** Configuración unificada de una etapa: requisitos, carreras, locales, programa/plan/motivo/acción y perfiles. */
@Component({
  selector: 'app-configuracion-etapa-reglas',
  standalone: true,
  imports: [AppMultiSelect, RouterLink],
  templateUrl: './configuracion-etapa-reglas.html',
  styleUrl: './configuracion-etapa-reglas.scss',
})
export class ConfiguracionEtapaReglasPage {
  private readonly workflow = inject(ProposalWorkflowService);
  private readonly programPlans = inject(ProgramPlanCatalogService);
  private readonly requirementsCatalog = inject(RequirementCatalogService);
  private readonly access = inject(AccessControlService);
  private readonly notifications = inject(NotificationCenterService);
  private readonly configurations = inject(StageConfigurationsService);
  private readonly buttonsService = inject(ButtonsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly buttons = signal<ButtonDto[]>([]);
  readonly slaUnits = slaUnitOptions;
  readonly requirementPageSize = 5;

  readonly stageId = signal('');
  readonly careerIds = signal<string[]>([]);
  readonly branchIds = signal<string[]>([]);
  readonly programPlanIds = signal<string[]>([]);
  readonly profileIds = signal<string[]>([]);
  readonly requirementConfigs = signal<StageRequirementConfigDto[]>([]);
  readonly requirementPage = signal(1);
  readonly error = signal('');
  readonly notice = signal('');
  readonly saving = signal(false);

  readonly stageOptions = computed(() => this.workflow.modalityStages()
    .filter((stage) => stage.active)
    .map((stage) => ({ id: stage.id, label: `${this.workflow.modalities().find((item) => item.id === stage.modalityId)?.name ?? 'Modalidad'} · ${stage.name}` })));
  readonly selectedStage = computed(() => this.workflow.modalityStages().find((stage) => stage.id === this.stageId()));

  /** Carreras (`/api/Programa`) y locales (`/api/SedeCampus`) de SATT.API, los mismos del formulario de usuarios. */
  readonly careerOptions = computed<MultiSelectOption[]>(() => this.access.programCatalog().filter((item) => item.active).map((item) => ({ id: item.id, label: item.name, detail: item.facultyName })));
  readonly branchOptions = computed<MultiSelectOption[]>(() => this.access.campusCatalog().filter((item) => item.active).map((item) => ({ id: item.id, label: item.name, detail: item.branch })));
  readonly programPlanOptions = computed<MultiSelectOption[]>(() => this.programPlans.items().filter((item) => item.active)
    .map((item) => ({ id: item.id, label: `${item.planCode} · ${item.planDescription}`, detail: `${item.reasonCode} · ${item.reasonDescription}` })));
  readonly profileOptions = computed<MultiSelectOption[]>(() => this.access.activeProfiles().map((item) => ({ id: String(item.id), label: item.name, detail: item.description })));
  readonly requirementOptions = computed<MultiSelectOption[]>(() => this.requirementsCatalog.items().filter((item) => item.active)
    .map((item) => ({ id: item.id, label: `${item.itemNumber}. ${item.name}`, detail: `${item.stage} · ${item.responsible}` })));
  readonly notificationTemplates = computed(() => this.notifications.settings().notifications.filter((item) => item.enabled));
  readonly activeProfiles = computed(() => this.access.activeProfiles());

  readonly requirementPageCount = computed(() => Math.max(1, Math.ceil(this.requirementConfigs().length / this.requirementPageSize)));
  readonly pagedRequirementConfigs = computed(() => {
    const start = (Math.min(this.requirementPage(), this.requirementPageCount()) - 1) * this.requirementPageSize;
    return this.requirementConfigs().slice(start, start + this.requirementPageSize);
  });
  readonly selectedRequirementIds = computed(() => this.requirementConfigs().map((item) => item.requirementId));

  constructor() {
    this.buttonsService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => this.buttons.set(rows),
      error: () => this.buttons.set([]),
    });
    this.configurations.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.selectStage(this.workflow.resolveStageId(this.route.snapshot.queryParamMap.get('stage'))),
      error: (err: unknown) => this.error.set(err instanceof Error ? err.message : 'No se pudo leer la configuración guardada de etapas.'),
    });
  }

  private catalogButton(key: string): ButtonDto | undefined {
    const normalize = (value: string): string => value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase();
    return this.buttons().find((button) => normalize(button.description) === normalize(key));
  }
  buttonLabel(key: string, fallback = key): string { return this.catalogButton(key)?.description ?? fallback; }
  buttonAvailable(key: string): boolean { return this.catalogButton(key)?.active ?? true; }

  onStageChange(event: Event): void {
    this.selectStage((event.target as HTMLSelectElement).value);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { stage: this.stageId() || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private selectStage(stageId: string): void {
    this.error.set('');
    this.notice.set('');
    const valid = this.stageOptions().some((option) => option.id === stageId) ? stageId : '';
    this.stageId.set(valid);
    const saved = valid ? this.configurations.find(valid) : undefined;
    this.careerIds.set(saved ? [...saved.careerIds] : []);
    this.branchIds.set(saved ? [...saved.branchIds] : []);
    this.programPlanIds.set(saved ? [...saved.programPlanIds] : []);
    this.profileIds.set(saved ? [...saved.profileIds] : []);
    this.requirementConfigs.set(saved ? saved.requirements.map((item) => ({ ...item, notificationIds: [...item.notificationIds] })) : []);
    this.requirementPage.set(1);
  }

  setRequirementSelection(ids: string[]): void {
    const current = this.requirementConfigs();
    this.requirementConfigs.set(ids.map((id) => current.find((item) => item.requirementId === id) ?? this.defaultConfig(id)));
    this.requirementPage.set(Math.min(this.requirementPage(), this.requirementPageCount()));
  }

  private defaultConfig(requirementId: string): StageRequirementConfigDto {
    const item = this.requirementsCatalog.items().find((candidate) => candidate.id === requirementId);
    const profile = this.access.activeProfiles().find((candidate) => candidate.name === item?.responsible);
    return {
      requirementId,
      mandatory: item?.mandatory ?? true,
      slaDays: item?.slaDays && item.slaDays > 0 ? item.slaDays : 1,
      slaUnit: item?.slaUnit ?? 'days',
      responsibleProfileId: profile ? String(profile.id) : '',
      notificationIds: [...(item?.notificationIds ?? [])],
    };
  }

  requirementTitle(requirementId: string): string {
    const item = this.requirementsCatalog.items().find((candidate) => candidate.id === requirementId);
    return item ? `${item.itemNumber}. ${item.name}` : 'Requisito no disponible';
  }

  updateRequirement(requirementId: string, patch: Partial<StageRequirementConfigDto>): void {
    this.requirementConfigs.update((items) => items.map((item) => item.requirementId === requirementId ? { ...item, ...patch } : item));
  }

  setSla(requirementId: string, event: Event): void {
    this.updateRequirement(requirementId, { slaDays: Number((event.target as HTMLInputElement).value) });
  }
  setSlaUnit(requirementId: string, event: Event): void {
    this.updateRequirement(requirementId, { slaUnit: (event.target as HTMLSelectElement).value as RequirementCatalogItem['slaUnit'] });
  }
  setResponsible(requirementId: string, event: Event): void {
    this.updateRequirement(requirementId, { responsibleProfileId: (event.target as HTMLSelectElement).value });
  }
  setMandatory(requirementId: string, event: Event): void {
    this.updateRequirement(requirementId, { mandatory: (event.target as HTMLInputElement).checked });
  }
  toggleNotification(config: StageRequirementConfigDto, notificationId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.updateRequirement(config.requirementId, {
      notificationIds: checked ? [...new Set([...config.notificationIds, notificationId])] : config.notificationIds.filter((id) => id !== notificationId),
    });
  }
  isSelectedNotification(config: StageRequirementConfigDto, id: string): boolean { return config.notificationIds.includes(id); }

  changeRequirementPage(amount: number): void {
    this.requirementPage.set(Math.min(this.requirementPageCount(), Math.max(1, this.requirementPage() + amount)));
  }

  save(event: Event): void {
    event.preventDefault();
    this.error.set('');
    this.notice.set('');
    if (!this.stageId()) { this.error.set('Selecciona una etapa.'); return; }
    this.saving.set(true);
    this.configurations.save({
      stageId: this.stageId(),
      careerIds: this.careerIds(),
      branchIds: this.branchIds(),
      programPlanIds: this.programPlanIds(),
      profileIds: this.profileIds(),
      requirements: this.requirementConfigs(),
      active: true,
    }).subscribe({
      next: () => { this.saving.set(false); this.notice.set('La configuración de la etapa se guardó correctamente.'); },
      error: (err: unknown) => { this.saving.set(false); this.error.set(err instanceof Error ? err.message : 'No se pudo guardar la configuración.'); },
    });
  }
}
