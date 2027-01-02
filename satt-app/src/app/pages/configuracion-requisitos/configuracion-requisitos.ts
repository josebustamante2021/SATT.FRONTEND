import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ButtonsService } from '../../services/buttons.service';
import { NotificationCenterService } from '../../services/notification-center.service';
import {
  RequirementCatalogItem,
  RequirementCatalogService,
  RequirementFormatField,
  RequirementStage,
  defaultFormatFields,
  requirementFormatDataSources,
  requirementStages,
} from '../../services/requirement-catalog.service';
import { AccessControlService, AccessUser } from '../../services/access-control.service';
import { SystemRulesConfigService } from '../../services/system-rules-config.service';

/** Borrador del formulario: etapa y cumplimiento parten vacíos ("Seleccionar") hasta que el usuario elige. */
type RequirementDraft = Omit<RequirementCatalogItem, 'stage' | 'complianceType'> & {
  stage: RequirementStage | '';
  complianceType: RequirementCatalogItem['complianceType'] | '';
};
type ErrorKey = 'name' | 'stage' | 'responsible' | 'complianceType' | 'format' | 'advising' | 'concept' | 'sla' | 'unlock';
type FormErrors = Partial<Record<ErrorKey, string>>;

const normalizeText = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase();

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
  private readonly buttonsCatalog = inject(ButtonsService);

  readonly stages = requirementStages;
  readonly dataSources = requirementFormatDataSources;
  readonly search = signal('');
  readonly page = signal(1);
  readonly pageSize = 8;
  readonly unlockSearch = signal('');
  readonly unlockOpen = signal(false);
  readonly formOpen = signal(false);
  readonly details = signal<RequirementCatalogItem | null>(null);
  readonly pendingInactivation = signal<RequirementCatalogItem | null>(null);
  readonly editingId = signal<string | null>(null);
  readonly error = signal('');
  readonly errors = signal<FormErrors>({});
  readonly draft = signal<RequirementDraft>(this.emptyDraft());
  readonly items = this.requirements.items;
  /** Estado de la lectura desde SATT.API y último error devuelto. */
  readonly apiLoading = this.requirements.loading;
  readonly apiError = this.requirements.error;
  readonly saving = signal(false);
  readonly advisingTypes = computed(() => this.rules.advisingTypes().filter((item) => item.active));
  readonly notificationTemplates = computed(() => this.notifications.settings().notifications);
  readonly profiles = computed(() => this.access.activeProfiles());
  /** Botones activos de `/configuracion/botones` que pueden asociarse a un requisito. */
  readonly catalogButtons = computed(() => (this.buttonsCatalog.items() ?? []).filter((button) => button.active));

  readonly filteredItems = computed(() => {
    const query = normalizeText(this.search());
    return [...this.items()]
      .filter((item) => !query || [item.name, item.stage, item.responsible].some((value) => normalizeText(value).includes(query)))
      .sort((a, b) => a.itemNumber - b.itemNumber);
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredItems().length / this.pageSize)));
  readonly currentPage = computed(() => Math.min(this.page(), this.totalPages()));
  readonly paginatedItems = computed(() =>
    this.filteredItems().slice((this.currentPage() - 1) * this.pageSize, this.currentPage() * this.pageSize),
  );

  /** Usuarios activos que coinciden con la búsqueda (sin texto se ofrecen los primeros). */
  readonly unlockCandidates = computed(() => {
    const query = normalizeText(this.unlockSearch());
    return this.access.users()
      .filter((user) => user.active && (!query || normalizeText(`${user.name} ${user.email}`).includes(query)))
      .slice(0, 8);
  });

  readonly selectedUnlockUser = computed(() => {
    const id = this.draft().unlockUserId;
    return id ? this.access.users().find((user) => user.id === id && user.active) : undefined;
  });

  /** Condición para pedir el código del concepto: cumplimiento Pago con tipo de asesoría asociado. */
  readonly showConceptCode = computed(() => this.draft().complianceType === 'payment' && !!this.draft().advisingTypeId);

  /** Vista previa del formato con valores de ejemplo para cada dato configurado. */
  readonly formatPreviewRows = computed(() => {
    const value = this.draft();
    const samples: Record<string, string> = {
      '{{requisito}}': value.name.trim() || 'Requisito',
      '{{etapa}}': value.stage || 'Etapa',
      '{{responsable}}': value.responsible || 'Responsable',
      '{{autorizador}}': value.unlockRole || 'Autorizador',
      '{{sla}}': `${value.slaDays} ${this.slaUnitLabel(value.slaUnit)}`,
    };
    return value.formatFields.map((field) => ({
      id: field.id,
      label: field.label.trim() || 'Campo sin nombre',
      value: samples[field.token] ?? this.dataSources.find((source) => source.token === field.token)?.sample ?? field.token,
    }));
  });

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.page.set(1);
  }
  previousPage(): void { this.page.set(Math.max(1, this.currentPage() - 1)); }
  nextPage(): void { this.page.set(Math.min(this.totalPages(), this.currentPage() + 1)); }

  // --- Botones del catálogo (/configuracion/botones) ---
  private catalogButton(keys: string[]) {
    const wanted = keys.map(normalizeText);
    return (this.buttonsCatalog.items() ?? []).find((button) => wanted.includes(normalizeText(button.description)));
  }
  /** Texto del botón según el catálogo; sin coincidencia se usa el texto por defecto. */
  buttonLabel(keys: string[], fallback: string): string { return this.catalogButton(keys)?.description ?? fallback; }
  /** Una acción registrada como inactiva en el catálogo deja de mostrarse. */
  buttonAvailable(keys: string[]): boolean { return this.catalogButton(keys)?.active ?? true; }
  /** Nombres de los botones asociados (ignora ids que ya no existen en el catálogo). */
  buttonNames(ids: string[]): string[] {
    const all = this.buttonsCatalog.items() ?? [];
    return ids.map((id) => all.find((button) => button.id === id)?.description).filter((name): name is string => !!name);
  }
  hasButton(id: string): boolean { return this.draft().buttonIds.includes(id); }
  toggleButton(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((item) => ({
      ...item,
      buttonIds: checked ? [...new Set([...item.buttonIds, id])] : item.buttonIds.filter((current) => current !== id),
    }));
  }

  // --- Formulario ---
  openCreate(): void {
    this.editingId.set(null);
    this.draft.set(this.emptyDraft());
    this.unlockSearch.set('');
    this.resetFeedback();
    this.formOpen.set(true);
  }

  openEdit(item: RequirementCatalogItem): void {
    this.editingId.set(item.id);
    this.draft.set({
      ...item,
      formatFields: item.formatFields.map((field) => ({ ...field })),
      notificationIds: [...item.notificationIds],
      buttonIds: [...item.buttonIds],
    });
    this.unlockSearch.set(item.unlockRole);
    this.resetFeedback();
    this.formOpen.set(true);
  }

  closeForm(): void {
    this.formOpen.set(false);
    this.resetFeedback();
  }

  private resetFeedback(): void {
    this.error.set('');
    this.errors.set({});
    this.unlockOpen.set(false);
  }

  private clearError(key: ErrorKey): void {
    if (this.errors()[key]) this.errors.update((current) => ({ ...current, [key]: undefined }));
  }

  setField(
    field: 'name' | 'stage' | 'responsible' | 'complianceType' | 'advisingTypeId' | 'conceptCode' | 'slaDays' | 'slaUnit',
    event: Event,
  ): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const value = field === 'slaDays' ? Number(target.value) : target.value;
    this.draft.update((item) => {
      const next = { ...item, [field]: value } as RequirementDraft;
      // Evita datos residuales: el tipo de asesoría y el código del concepto solo existen con cumplimiento Pago.
      if (field === 'complianceType' && value !== 'payment') { next.advisingTypeId = undefined; next.conceptCode = undefined; }
      if (field === 'advisingTypeId' && !value) next.conceptCode = undefined;
      return next;
    });
    const keys: Partial<Record<typeof field, ErrorKey>> = {
      name: 'name', stage: 'stage', responsible: 'responsible', complianceType: 'complianceType',
      advisingTypeId: 'advising', conceptCode: 'concept', slaDays: 'sla',
    };
    const key = keys[field];
    if (key) this.clearError(key);
    if (field === 'complianceType') { this.clearError('advising'); this.clearError('concept'); }
    if (field === 'advisingTypeId') this.clearError('concept');
  }

  setMandatoryOption(event: Event): void {
    this.draft.update((item) => ({ ...item, mandatory: (event.target as HTMLSelectElement).value === 'required' }));
  }

  setFormatQuestion(event: Event): void {
    const isFormat = (event.target as HTMLInputElement).checked;
    this.draft.update((item) => ({
      ...item,
      isFormat,
      complianceType: isFormat ? 'automatic' : item.complianceType === 'automatic' ? 'document' : item.complianceType,
      formatFields: isFormat ? (item.formatFields.length ? item.formatFields : defaultFormatFields()) : [],
      formatFileName: isFormat ? item.formatFileName : undefined,
    }));
    this.clearError('format');
    this.clearError('complianceType');
  }

  setFormatFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.draft.update((item) => ({ ...item, formatFileName: file.name }));
  }

  // --- Mapeo de datos ---
  addFormatField(): void {
    const field: RequirementFormatField = { id: `field-${Date.now().toString(36)}-${this.draft().formatFields.length}`, label: '', token: '' };
    this.draft.update((item) => ({ ...item, formatFields: [...item.formatFields, field] }));
  }
  removeFormatField(id: string): void {
    this.draft.update((item) => ({ ...item, formatFields: item.formatFields.filter((field) => field.id !== id) }));
  }
  setFormatFieldLabel(id: string, event: Event): void {
    const label = (event.target as HTMLInputElement).value;
    this.draft.update((item) => ({ ...item, formatFields: item.formatFields.map((field) => field.id === id ? { ...field, label } : field) }));
    this.clearError('format');
  }
  setFormatFieldToken(id: string, event: Event): void {
    const token = (event.target as HTMLSelectElement).value;
    this.draft.update((item) => ({ ...item, formatFields: item.formatFields.map((field) => field.id === id ? { ...field, token } : field) }));
    this.clearError('format');
  }

  // --- Autorizar desbloqueo ---
  setUnlockSearch(event: Event): void {
    this.unlockSearch.set((event.target as HTMLInputElement).value);
    this.unlockOpen.set(true);
    // Al escribir se descarta la selección anterior: hay que elegir un usuario de la lista.
    this.draft.update((item) => ({ ...item, unlockUserId: undefined, unlockRole: '' }));
  }
  selectUnlockUser(user: AccessUser): void {
    this.unlockSearch.set(user.name);
    this.unlockOpen.set(false);
    this.draft.update((item) => ({ ...item, unlockUserId: user.id, unlockRole: user.name }));
    this.clearError('unlock');
  }
  clearUnlockUser(): void {
    this.unlockSearch.set('');
    this.draft.update((item) => ({ ...item, unlockUserId: undefined, unlockRole: '' }));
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

  // --- Guardar ---
  private validate(value: RequirementDraft): FormErrors {
    const errors: FormErrors = {};
    if (!value.name.trim()) errors.name = 'Ingresa el nombre del requisito.';
    if (!value.stage) errors.stage = 'Selecciona la etapa.';
    if (!value.responsible.trim()) errors.responsible = 'Selecciona el perfil responsable.';
    if (!value.complianceType) errors.complianceType = 'Selecciona el tipo de cumplimiento.';
    if (!Number.isFinite(value.slaDays) || value.slaDays < 1) errors.sla = 'El SLA debe ser de al menos 1.';
    if (!value.unlockUserId || !this.selectedUnlockUser()) errors.unlock = 'Busca y selecciona un usuario activo.';
    if (value.isFormat && (!value.formatFields.length || value.formatFields.some((field) => !field.label.trim() || !field.token))) {
      errors.format = 'Agrega al menos un campo y asigna nombre y dato a cada uno.';
    }
    if (value.complianceType === 'payment') {
      if (!value.advisingTypeId) errors.advising = 'Selecciona el tipo de asesoría asociado al pago.';
      else if (!value.conceptCode?.trim()) errors.concept = 'Ingresa el código del concepto.';
    }
    return errors;
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    const value = this.draft();
    const errors = this.validate(value);
    this.errors.set(errors);
    if (Object.keys(errors).length) {
      this.error.set('Revisa los campos marcados.');
      return;
    }
    this.error.set('');
    const isPayment = value.complianceType === 'payment';
    const savedItem: RequirementCatalogItem = {
      ...value,
      stage: value.stage as RequirementStage,
      complianceType: value.complianceType as RequirementCatalogItem['complianceType'],
      // Sin id: la API lo crea (POST) y devuelve ID_REQUISITO.
      id: this.editingId() ?? '',
      itemNumber: this.editingId() ? value.itemNumber : this.requirements.nextItemNumber(),
      name: value.name.trim(),
      responsible: value.responsible.trim(),
      unlockRole: value.unlockRole.trim(),
      // Sin datos residuales: lo que no aplica a la configuración elegida se descarta.
      advisingTypeId: isPayment ? value.advisingTypeId : undefined,
      conceptCode: isPayment && value.advisingTypeId ? value.conceptCode?.trim() : undefined,
      formatFields: value.isFormat ? value.formatFields.map((field) => ({ ...field, label: field.label.trim() })) : [],
      formatFileName: value.isFormat ? value.formatFileName : undefined,
      formatCode: value.isFormat ? value.formatCode : undefined,
      formatName: value.isFormat ? value.formatName : undefined,
      formatInstructions: value.isFormat ? value.formatInstructions : undefined,
      paymentBaseDate: undefined,
      paymentRequirementId: undefined,
    };
    this.saving.set(true);
    const saved = await this.requirements.save(savedItem);
    this.saving.set(false);
    if (!saved) {
      this.error.set(this.requirements.error() || 'No se pudo guardar el requisito en SATT.API.');
      return;
    }
    // El N°/Ítem y el id definitivos los asigna la base.
    this.notifyRequirement(saved, this.editingId() ? 'requirement-status' : 'requirement-generated', 'Activo');
    this.closeForm();
  }

  async annul(item: RequirementCatalogItem): Promise<void> {
    this.pendingInactivation.set(item);
  }

  cancelInactivation(): void { this.pendingInactivation.set(null); }

  async confirmInactivation(): Promise<void> {
    const item = this.pendingInactivation();
    if (!item || this.saving()) return;
    this.pendingInactivation.set(null);
    this.saving.set(true);
    if (await this.requirements.setActive(item.id, false)) {
      this.notifyRequirement({ ...item, active: false }, 'requirement-status', 'Anulado');
    }
    this.saving.set(false);
  }

  // --- Presentación ---
  complianceLabel(type: RequirementCatalogItem['complianceType']): string {
    return { automatic: 'Emisión automática', payment: 'Pago', document: 'Adjuntar documento' }[type];
  }

  slaUnitLabel(unit: RequirementCatalogItem['slaUnit']): string {
    return { hours: 'horas', days: 'días', 'business-days': 'días hábiles' }[unit];
  }

  advisingTypeName(id?: string): string {
    return id ? this.rules.advisingTypes().find((item) => item.id === id)?.name ?? id : 'No aplica';
  }

  notificationNames(ids: string[]): string {
    return ids
      .map((id) => this.notificationTemplates().find((item) => item.id === id)?.name ?? id)
      .join(', ') || 'Sin asociar';
  }

  private notifyRequirement(item: RequirementCatalogItem, event: 'requirement-generated' | 'requirement-status', status: string): void {
    this.notifications.notifyEvent({
      event,
      stage: item.stage,
      status,
      estado: status,
      requisito: item.name,
      expediente: 'Configuración institucional',
      nombre: item.responsible,
      autorizador: item.unlockRole,
      sla: `${item.slaDays} ${this.slaUnitLabel(item.slaUnit)}`,
      notificationIds: item.notificationIds,
    });
  }

  private emptyDraft(): RequirementDraft {
    return {
      id: '',
      itemNumber: this.requirements.nextItemNumber(),
      name: '',
      stage: '',
      responsible: '',
      mandatory: true,
      complianceType: '',
      isFormat: false,
      formatFields: [],
      slaDays: 5,
      slaUnit: 'business-days',
      unlockRole: '',
      notificationIds: [],
      buttonIds: [],
      active: true,
    };
  }
}
