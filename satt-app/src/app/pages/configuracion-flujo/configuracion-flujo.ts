import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { AccessControlService } from '../../services/access-control.service';
import { ProposalWorkflowService } from '../../services/proposal-workflow.service';
import { RequirementCatalogService } from '../../services/requirement-catalog.service';
import { StageConfigurationDto, StageConfigurationsService } from '../../services/stage-configuration.service';

interface FlowRequirementRow {
  id: string;
  itemNumber: number | null;
  name: string;
  mandatory: boolean;
  sla: string;
  responsible: string;
}

interface FlowStageRow {
  id: string;
  order: number;
  name: string;
  active: boolean;
  /** 'none': sin configuración; 'inactive': configuración desactivada; 'active': configurada. */
  configState: 'none' | 'inactive' | 'active';
  profiles: string[];
  requirements: FlowRequirementRow[];
}

const SLA_UNITS: Record<string, string> = { hours: 'horas', days: 'días', 'business-days': 'días hábiles' };

/**
 * Vista de solo lectura del flujo de cada modalidad, armada con lo que ya vive en SATT.API:
 * etapas de la modalidad (/configuracion/etapas) y su configuración (/configuracion/etapas-reglas, CONFIG_ETAPA).
 * La edición se hace en esas pantallas.
 */
@Component({
  selector: 'app-configuracion-flujo',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './configuracion-flujo.html',
  styleUrl: './configuracion-flujo.scss',
})
export class ConfiguracionFlujoPage {
  private readonly workflow = inject(ProposalWorkflowService);
  private readonly configurations = inject(StageConfigurationsService);
  private readonly requirementsCatalog = inject(RequirementCatalogService);
  private readonly access = inject(AccessControlService);
  private readonly destroyRef = inject(DestroyRef);

  readonly selectedModalityId = signal('');
  readonly configsLoading = signal(true);
  readonly configsError = signal('');

  readonly catalogLoading = this.workflow.catalogLoading;
  readonly catalogError = this.workflow.catalogError;

  readonly modalities = computed(() =>
    [...this.workflow.modalities()].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'es')));

  readonly selectedModality = computed(() => this.modalities().find((item) => item.id === this.selectedModalityId()) ?? null);

  readonly stages = computed<FlowStageRow[]>(() => {
    const modalityId = this.selectedModalityId();
    if (!modalityId) return [];
    const configs = new Map<string, StageConfigurationDto>(this.configurations.items().map((item) => [item.stageId, item]));
    return this.workflow.modalityStagesFor(modalityId).map((stage) => {
      const config = configs.get(stage.id);
      return {
        id: stage.id,
        order: stage.order,
        name: stage.name,
        active: stage.active,
        configState: !config ? 'none' : config.active ? 'active' : 'inactive',
        profiles: config ? config.profileIds.map((id) => this.profileName(id)) : [],
        requirements: config ? config.requirements.map((item) => this.requirementRow(item)) : [],
      };
    });
  });

  readonly summary = computed(() => {
    const stages = this.stages();
    return {
      stages: stages.length,
      activeStages: stages.filter((stage) => stage.active).length,
      configured: stages.filter((stage) => stage.configState === 'active').length,
      requirements: stages.reduce((total, stage) => total + (stage.configState === 'active' ? stage.requirements.length : 0), 0),
    };
  });

  constructor() {
    this.configurations.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.configsLoading.set(false),
      error: (error: unknown) => {
        this.configsLoading.set(false);
        this.configsError.set(error instanceof Error && error.message
          ? error.message
          : 'No se pudo leer la configuración de las etapas desde SATT.API.');
      },
    });
  }

  selectModality(event: Event): void {
    this.selectedModalityId.set((event.target as HTMLSelectElement).value);
  }

  private requirementRow(item: StageConfigurationDto['requirements'][number]): FlowRequirementRow {
    const catalog = this.requirementsCatalog.items().find((candidate) => candidate.id === item.requirementId);
    const responsible = item.responsibleProfileId
      ? this.profileName(item.responsibleProfileId)
      : catalog?.responsible || '—';
    return {
      id: item.requirementId,
      itemNumber: catalog?.itemNumber ?? null,
      name: catalog?.name ?? `Requisito ${item.requirementId}`,
      mandatory: item.mandatory,
      sla: item.slaDays > 0 ? `${item.slaDays} ${SLA_UNITS[item.slaUnit] ?? item.slaUnit}` : '—',
      responsible,
    };
  }

  private profileName(id: string): string {
    return this.access.profiles().find((profile) => String(profile.id) === id)?.name ?? id;
  }
}
