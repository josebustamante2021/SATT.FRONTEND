import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { NotificationCenterService } from '../../services/notification-center.service';
import {
  RequirementCatalogItem,
  RequirementCatalogService,
  requirementStages,
} from '../../services/requirement-catalog.service';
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

  readonly stages = requirementStages;
  readonly search = signal('');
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

  readonly filteredItems = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.items()
      .filter((item) => !query || [
        item.name,
        item.description,
        item.stage,
        item.responsible,
        item.formatCode ?? '',
      ].some((value) => value.toLocaleLowerCase().includes(query)))
      .sort((a, b) => a.itemNumber - b.itemNumber);
  });

  readonly paymentRequirements = computed(() =>
    this.items().filter((item) => item.active && item.complianceType === 'payment'),
  );

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  openCreate(): void {
    this.editingId.set(null);
    this.draft.set(this.emptyDraft());
    this.error.set('');
    this.formOpen.set(true);
  }

  openEdit(item: RequirementCatalogItem): void {
    this.editingId.set(item.id);
    this.draft.set({
      ...item,
      notificationIds: [...item.notificationIds],
    });
    this.error.set('');
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.error.set('');
  }

  setField(
    field: 'itemNumber' | 'name' | 'description' | 'stage' | 'responsible'
      | 'complianceType' | 'formatCode' | 'advisingTypeId' | 'slaDays'
      | 'slaUnit' | 'paymentBaseDate' | 'paymentRequirementId' | 'unlockRole',
    event: Event,
  ): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const value = field === 'itemNumber' || field === 'slaDays'
      ? Number(target.value)
      : target.value;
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
      || !value.unlockRole.trim() || value.itemNumber < 1 || value.slaDays < 1) {
      this.error.set('Completa los datos obligatorios, el N°/Ítem y los parámetros SLA.');
      return;
    }
    if (value.complianceType === 'automatic' && !value.formatCode) {
      this.error.set('Selecciona el formato oficial para la emisión automática.');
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
    const duplicate = this.items().some((item) =>
      item.id !== this.editingId() && item.itemNumber === value.itemNumber,
    );
    if (duplicate) {
      this.error.set('El N°/Ítem ya está registrado.');
      return;
    }
    const savedItem: RequirementCatalogItem = {
      ...value,
      id: this.editingId() ?? `requirement-${Date.now()}`,
      name: value.name.trim(),
      description: value.description.trim(),
      responsible: value.responsible.trim(),
      unlockRole: value.unlockRole.trim(),
    };
    this.requirements.save(savedItem);
    this.notifyRequirement(savedItem, this.editingId() ? 'requirement-status' : 'requirement-generated', savedItem.active ? 'Activo' : 'Anulado');
    this.closeForm();
  }

  annul(item: RequirementCatalogItem): void {
    if (globalThis.confirm(`¿Anular el requisito ${item.itemNumber} - ${item.name}?`)) {
      this.requirements.setActive(item.id, false);
      this.notifyRequirement({ ...item, active: false }, 'requirement-status', 'Anulado');
    }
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

  setFormatField(field: 'code' | 'name' | 'templateFileName' | 'templateInstructions', event: Event): void {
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
    this.draft.update((item) => ({ ...item, formatCode: format.code }));
    this.formatConfigOpen.set(false);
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
