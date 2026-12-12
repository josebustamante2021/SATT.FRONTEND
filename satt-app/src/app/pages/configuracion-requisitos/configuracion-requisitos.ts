import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { NotificationCenterService } from '../../services/notification-center.service';
import {
  RequirementCatalogItem,
  RequirementCatalogService,
  RequirementFormatMapping,
  requirementStages,
} from '../../services/requirement-catalog.service';
import {
  AccessControlService,
  AccessUser,
} from '../../services/access-control.service';
import {
  OfficialFormatConfig,
  SystemRulesConfigService,
} from '../../services/system-rules-config.service';

type RequirementDraft = RequirementCatalogItem;

@Component({
  selector: 'app-configuracion-requisitos',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-requisitos.html',
  styleUrl: './configuracion-requisitos.scss',
})
export class ConfiguracionRequisitosPage {
  private readonly requirements = inject(RequirementCatalogService);
  private readonly rules = inject(SystemRulesConfigService);
  private readonly notifications = inject(NotificationCenterService);
  private readonly access = inject(AccessControlService);

  readonly stages = requirementStages;
  readonly search = signal('');
  readonly page = signal(1);
  readonly pageSize = 8;
  readonly unlockSearch = signal('');
  readonly formOpen = signal(false);
  readonly details = signal<RequirementCatalogItem | null>(null);
  readonly formatConfigOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly error = signal('');
  readonly draft = signal<RequirementDraft>(this.emptyDraft());
  readonly formatDraft = signal<OfficialFormatConfig>(this.emptyFormatDraft());
  readonly items = this.requirements.items;
  readonly formats = this.rules.formats;
  readonly advisingTypes = this.rules.advisingTypes;
  readonly notificationTemplates = computed(() => this.notifications.settings().notifications);
  readonly profiles = computed(() => this.access.activeProfiles());

  readonly filteredItems = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.items()
      .filter((item) => !query || [
        item.name,
        item.description,
        item.stage,
        item.responsible,
      ].some((value) => value.toLocaleLowerCase().includes(query)))
      .sort((a, b) => a.itemNumber - b.itemNumber);
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredItems().length / this.pageSize)),
  );

  readonly paginatedItems = computed(() =>
    this.filteredItems().slice(
      (this.page() - 1) * this.pageSize,
      this.page() * this.pageSize,
    ),
  );

  readonly paymentRequirements = computed(() =>
    this.items().filter((item) => item.active && item.complianceType === 'payment'),
  );

  readonly unlockCandidates = computed(() => {
    const query = this.unlockSearch().trim().toLocaleLowerCase();
    if (!query) return [];
    return this.access.users()
      .filter((user) =>
        user.active
        && this.access.canPerform(user.profileId, '/configuracion/requisitos', 'editar')
        && `${user.name} ${user.email}`.toLocaleLowerCase().includes(query),
      )
      .slice(0, 8);
  });

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }

  previousPage(): void {
    this.page.update((value) => Math.max(1, value - 1));
  }

  nextPage(): void {
    this.page.update((value) => Math.min(this.totalPages(), value + 1));
  }

  openCreate(): void {
    this.editingId.set(null);
    this.draft.set(this.emptyDraft());
    this.unlockSearch.set('');
    this.error.set('');
    this.formOpen.set(true);
  }

  openEdit(item: RequirementCatalogItem): void {
    this.editingId.set(item.id);
    this.draft.set({
      ...item,
      notificationIds: [...item.notificationIds],
      formatMapping: { ...item.formatMapping },
    });
    this.unlockSearch.set(item.unlockRole);
    this.error.set('');
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.error.set('');
  }

  setField(
    field: 'name' | 'description' | 'stage' | 'responsible'
      | 'complianceType' | 'formatCode' | 'advisingTypeId' | 'slaDays'
      | 'slaUnit' | 'paymentBaseDate' | 'paymentRequirementId',
    event: Event,
  ): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const value = field === 'slaDays' ? Number(target.value) : target.value;
    this.draft.update((item) => ({ ...item, [field]: value }));
  }

  setMandatory(event: Event): void {
    this.draft.update((item) => ({ ...item, mandatory: (event.target as HTMLInputElement).checked }));
  }

  setMandatoryOption(event: Event): void {
    this.draft.update((item) => ({
      ...item,
      mandatory: (event.target as HTMLSelectElement).value === 'required',
    }));
  }

  setFormatQuestion(event: Event): void {
    const isFormat = (event.target as HTMLInputElement).checked;
    this.draft.update((item) => ({
      ...item,
      isFormat,
      complianceType: isFormat ? 'automatic' : item.complianceType === 'automatic' ? 'document' : item.complianceType,
    }));
  }

  setFormatCode(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    const format = this.formats().find((item) => item.code === code);
    this.draft.update((item) => ({
      ...item,
      formatCode: code || undefined,
      formatName: format?.name,
      formatFileName: format?.templateFileName,
      formatInstructions: format?.templateInstructions,
    }));
  }

  setFormatFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.draft.update((item) => ({ ...item, formatFileName: file.name }));
  }

  setFormatMapping(field: keyof RequirementFormatMapping, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.draft.update((item) => ({
      ...item,
      formatMapping: { ...item.formatMapping, [field]: value },
    }));
  }

  setUnlockSearch(event: Event): void {
    this.unlockSearch.set((event.target as HTMLInputElement).value);
  }

  selectUnlockUser(user: AccessUser): void {
    this.unlockSearch.set(user.name);
    this.draft.update((item) => ({
      ...item,
      unlockUserId: user.id,
      unlockRole: user.name,
    }));
  }

  toggleNotification(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((item) => ({
      ...item,
      notificationIds: checked
        ? [...new Set([...item.notificationIds, id])]
        : item.notificationIds.filter((notificationId) => notificationId !== id),
    }));
  }

  save(): void {
    const value = this.draft();
    if (!value.name.trim() || !value.description.trim() || !value.responsible.trim()
      || !value.unlockRole.trim() || value.slaDays < 1) {
      this.error.set('Completa los datos obligatorios, responsable y autorización de desbloqueo.');
      return;
    }
    if (value.isFormat && (!value.formatCode || !value.formatName)) {
      this.error.set('Selecciona el formato oficial y configura su plantilla.');
      return;
    }
    if (value.complianceType === 'payment' && !value.advisingTypeId) {
      this.error.set('Selecciona el tipo de asesoría asociado al pago.');
      return;
    }
    if (value.paymentBaseDate === 'requirement' && !value.paymentRequirementId) {
      this.error.set('Selecciona el requisito de pago que inicia el control SLA.');
      return;
    }
    const savedItem: RequirementCatalogItem = {
      ...value,
      id: this.editingId() ?? `requirement-${Date.now()}`,
      itemNumber: this.editingId()
        ? value.itemNumber
        : this.requirements.nextItemNumber(),
      name: value.name.trim(),
      description: value.description.trim(),
      responsible: value.responsible.trim(),
      unlockRole: value.unlockRole.trim(),
      formatMapping: { ...value.formatMapping },
    };
    this.requirements.save(savedItem);
    this.notifyRequirement(
      savedItem,
      this.editingId() ? 'requirement-status' : 'requirement-generated',
      'Activo',
    );
    this.closeForm();
  }

  annul(item: RequirementCatalogItem): void {
    if (globalThis.confirm(`¿Anular el requisito ${item.itemNumber} - ${item.name}?`)) {
      this.requirements.setActive(item.id, false);
      this.notifyRequirement({ ...item, active: false }, 'requirement-status', 'Anulado');
    }
  }

  complianceLabel(type: RequirementCatalogItem['complianceType']): string {
    return {
      automatic: 'Emisión automática',
      payment: 'Pago',
      document: 'Adjuntar documento',
    }[type];
  }

  notificationNames(ids: string[]): string {
    return ids
      .map((id) => this.notificationTemplates().find((item) => item.id === id)?.name ?? id)
      .join(', ') || 'Sin asociar';
  }

  formatName(code?: string): string {
    return code ? this.formats().find((item) => item.code === code)?.name ?? code : 'Sin formato';
  }

  openFormatConfig(item: RequirementCatalogItem): void {
    const format = this.formats().find((candidate) => candidate.code === item.formatCode);
    this.formatDraft.set(format ? { ...format } : this.emptyFormatDraft());
    this.formatConfigOpen.set(true);
  }

  setFormatField(field: 'code' | 'name' | 'templateInstructions', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.formatDraft.update((item) => ({ ...item, [field]: value }));
  }

  setFormatAutomatic(event: Event): void {
    this.formatDraft.update((item) => ({ ...item, autoEmission: (event.target as HTMLInputElement).checked }));
  }

  saveFormat(): void {
    const value = this.formatDraft();
    const format: OfficialFormatConfig = {
      ...value,
      code: value.code.trim().toLocaleUpperCase(),
      name: value.name.trim(),
      process: this.draft().stage,
      issuerRole: this.draft().responsible,
      mandatory: this.draft().mandatory,
      requiredness: this.draft().mandatory ? 'Obligatorio' : 'Opcional',
      description: this.draft().description,
      active: true,
    };
    if (!format.code || !format.name || !this.rules.saveFormat(format, this.formatDraft().code)) {
      this.error.set('No fue posible guardar la plantilla del formato.');
      return;
    }
    this.draft.update((item) => ({
      ...item,
      formatCode: format.code,
      formatName: format.name,
      formatFileName: item.formatFileName,
      formatInstructions: format.templateInstructions,
    }));
    this.formatConfigOpen.set(false);
  }

  formatPreview(): string {
    const value = this.draft();
    const mapping = value.formatMapping;
    return [
      `Expediente: ${mapping.expediente}`,
      `Tesista: ${mapping.tesista}`,
      `Etapa: ${mapping.etapa}`,
      `Requisito: ${mapping.requisito}`,
      `Responsable: ${mapping.responsable}`,
      `Fecha: ${mapping.fecha}`,
    ].join('\n');
  }

  private notifyRequirement(
    item: RequirementCatalogItem,
    event: 'requirement-generated' | 'requirement-status',
    status: string,
  ): void {
    this.notifications.notifyEvent({
      event,
      stage: item.stage,
      status,
      estado: status,
      requisito: item.name,
      expediente: 'Configuración institucional',
      nombre: item.responsible,
      autorizador: item.unlockRole,
      sla: `${item.slaDays} ${item.slaUnit}`,
      notificationIds: item.notificationIds,
    });
  }

  private emptyDraft(): RequirementDraft {
    return {
      id: '',
      itemNumber: this.requirements.nextItemNumber(),
      name: '',
      description: '',
      stage: 'Inscripción',
      responsible: '',
      mandatory: true,
      complianceType: 'document',
      isFormat: false,
      formatMapping: {
        expediente: '{{expediente}}',
        tesista: '{{nombre}}',
        etapa: '{{etapa}}',
        requisito: '{{requisito}}',
        responsable: '{{responsable}}',
        fecha: '{{fecha}}',
      },
      slaDays: 5,
      slaUnit: 'business-days',
      paymentBaseDate: 'none',
      unlockRole: '',
      notificationIds: [],
      active: true,
    };
  }

  private emptyFormatDraft(): OfficialFormatConfig {
    return {
      code: '',
      name: '',
      process: 'Inscripción',
      mandatory: true,
      issuerRole: '',
      description: '',
      autoEmission: true,
      templateFileName: '',
      templateInstructions: '',
      active: true,
    };
  }
}
