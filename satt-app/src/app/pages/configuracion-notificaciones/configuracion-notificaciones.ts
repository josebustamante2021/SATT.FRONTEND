import { Component, computed, inject, signal } from '@angular/core';
import {
  NotificationCenterService,
  NotificationChannel,
  NotificationEvent,
  NotificationKind,
  NotificationLogic,
  NotificationModule,
  NotificationRecipientRole,
  NotificationRule,
  NotificationRuleOperator,
  NotificationSchedule,
  NotificationStatusTemplate,
  NotificationTimeUnit,
  SattNotificationSettings,
  defaultNotificationSchedule,
  notificationEventOptions,
  notificationKindOptions,
  notificationModuleOptions,
  notificationRecipientOptions,
  notificationRuleFieldOptions,
  notificationRuleOperatorOptions,
  notificationTimeUnitOptions,
  notificationTimezoneOptions,
  notificationVariablesByEvent,
} from '../../services/notification-center.service';
import { requirementStages } from '../../services/requirement-catalog.service';
import { AccessControlService } from '../../services/access-control.service';

type StatusFilter = 'all' | 'active' | 'inactive';
type ChannelFilter = 'all' | NotificationChannel;
type TextField = 'name' | 'description' | 'status' | 'stage' | 'subject' | 'banner' | 'template' | 'footer'
  | 'sender' | 'senderName' | 'replyTo' | 'additionalRecipients';
type ProfileField = 'recipientProfiles' | 'ccProfiles' | 'bccProfiles';
type FormTab = 'general' | 'content' | 'recipients' | 'schedule' | 'permissions';
type AccountDraft = Pick<SattNotificationSettings, 'enabled' | 'banner' | 'sender' | 'senderName' | 'replyTo' | 'footer' | 'timezone'>;
type AccountTextField = 'banner' | 'sender' | 'senderName' | 'replyTo' | 'footer' | 'timezone';
type ScheduleNumberField = 'leadValue' | 'reminderEvery' | 'maxReminders' | 'maxAttempts';
type ScheduleUnitField = 'leadUnit' | 'reminderUnit';
type RuleField = 'field' | 'operator' | 'value';

const uid = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VARIABLE_PATTERN = /\{\{\s*([^{}\s]+)\s*\}\}/g;

@Component({
  selector: 'app-configuracion-notificaciones',
  standalone: true,
  templateUrl: './configuracion-notificaciones.html',
  styleUrl: './configuracion-notificaciones.scss',
})
export class ConfiguracionNotificacionesPage {
  private readonly notificationCenter = inject(NotificationCenterService);
  readonly access = inject(AccessControlService);

  readonly eventOptions = notificationEventOptions;
  readonly moduleOptions = notificationModuleOptions;
  readonly kindOptions = notificationKindOptions;
  readonly recipientOptions = notificationRecipientOptions;
  readonly ruleFieldOptions = notificationRuleFieldOptions;
  readonly ruleOperatorOptions = notificationRuleOperatorOptions;
  readonly timeUnitOptions = notificationTimeUnitOptions;
  readonly weekDays = [
    { value: 1, label: 'Lun' }, { value: 2, label: 'Mar' }, { value: 3, label: 'Mié' }, { value: 4, label: 'Jue' },
    { value: 5, label: 'Vie' }, { value: 6, label: 'Sáb' }, { value: 0, label: 'Dom' },
  ];
  readonly tabs: Array<{ id: FormTab; label: string }> = [
    { id: 'general', label: '1. Información general' },
    { id: 'content', label: '2. Canales y contenido' },
    { id: 'recipients', label: '3. Destinatarios' },
    { id: 'schedule', label: '4. Condiciones y programación' },
    { id: 'permissions', label: '5. Permisos' },
  ];
  readonly timezoneOptions = notificationTimezoneOptions;
  readonly stages = requirementStages;
  readonly pageSizeOptions = [10, 20, 50] as const;
  readonly settings = this.notificationCenter.settings;
  readonly configLoading = this.notificationCenter.configLoading;
  readonly configError = this.notificationCenter.configError;
  readonly notifications = computed(() => this.settings().notifications);

  readonly search = signal('');
  readonly moduleFilter = signal<'all' | NotificationModule>('all');
  readonly stageFilter = signal('all');
  readonly statusFilter = signal<StatusFilter>('all');
  readonly channelFilter = signal<ChannelFilter>('all');
  readonly page = signal(1);
  readonly pageSize = signal<number>(10);

  readonly formOpen = signal(false);
  readonly draft = signal<NotificationStatusTemplate | null>(null);
  readonly isEditing = signal(false);
  readonly formError = signal('');
  readonly activeTab = signal<FormTab>('general');
  readonly detail = signal<NotificationStatusTemplate | null>(null);
  readonly pendingToggle = signal<NotificationStatusTemplate | null>(null);

  readonly accountOpen = signal(false);
  readonly accountDraft = signal<AccountDraft | null>(null);
  readonly accountError = signal('');
  readonly notice = signal('');

  readonly indicators = computed(() => {
    const items = this.notifications();
    return [
      { label: 'Total de configuraciones', value: items.length },
      { label: 'Activas', value: items.filter((item) => item.enabled).length },
      { label: 'Inactivas', value: items.filter((item) => !item.enabled).length },
      { label: 'Correo (EMAIL) habilitado', value: items.filter((item) => item.enabled && item.emailEnabled).length },
      { label: 'Aplicativo (APP) habilitado', value: items.filter((item) => item.enabled && item.appEnabled).length },
    ];
  });

  readonly filteredNotifications = computed(() => {
    const term = this.normalize(this.search());
    const module = this.moduleFilter();
    const stage = this.stageFilter();
    const status = this.statusFilter();
    const channel = this.channelFilter();
    return this.notifications().filter((item) => {
      const matchesText = !term || this.normalize(`${item.name} ${this.eventLabel(item.event)} ${item.description}`).includes(term);
      const matchesModule = module === 'all' || item.module === module;
      // Una configuración sin etapa aplica a todas las etapas.
      const matchesStage = stage === 'all' || !item.stage || item.stage === stage;
      const matchesStatus = status === 'all' || (status === 'active' ? item.enabled : !item.enabled);
      const matchesChannel = channel === 'all' || (channel === 'EMAIL' ? item.emailEnabled : item.appEnabled);
      return matchesText && matchesModule && matchesStage && matchesStatus && matchesChannel;
    });
  });

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filteredNotifications().length / this.pageSize())));
  readonly pagedNotifications = computed(() => {
    const start = (this.page() - 1) * this.pageSize();
    return this.filteredNotifications().slice(start, start + this.pageSize());
  });

  readonly allowedVariables = computed(() => {
    const draft = this.draft();
    return draft ? notificationVariablesByEvent[draft.event] : [];
  });

  readonly profileOptions = computed(() => this.access.profiles().map((profile) => ({ id: String(profile.id), name: profile.name, active: profile.active })));

  readonly preview = computed(() => {
    const item = this.draft();
    if (!item) return { subject: '', body: '' };
    const variables: Record<string, string> = {
      nombre: 'María Torres', expediente: 'EXP-2026-018', requisito: 'Informe de docente revisor',
      etapa: item.stage || 'Revisión', estado: item.status || 'Pendiente', sla: '10 días hábiles',
      fecha: new Intl.DateTimeFormat('es-PE').format(new Date()), fechaBasePago: '15/12/2026',
      responsable: 'Escuela Profesional', autorizador: 'Director de Escuela',
      docente: 'Ramírez Quispe, Carlos Alberto', rol: 'Asesor', resolucion: 'RD-2026-001-UPSJB',
    };
    const render = (text: string): string => Object.entries(variables).reduce(
      (result, [key, value]) => result.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g'), value), text);
    return { subject: render(item.subject), body: render([item.banner, item.template, item.footer].filter(Boolean).join('\n\n')) };
  });

  // --- Filtros y paginación -------------------------------------------------

  setSearch(value: string): void { this.search.set(value); this.page.set(1); }
  setModuleFilter(value: string): void {
    this.moduleFilter.set(this.moduleOptions.find((option) => option.value === value)?.value ?? 'all');
    this.page.set(1);
  }
  setStageFilter(value: string): void { this.stageFilter.set(value); this.page.set(1); }
  setStatusFilter(value: string): void {
    if (value === 'all' || value === 'active' || value === 'inactive') { this.statusFilter.set(value); this.page.set(1); }
  }
  setChannelFilter(value: string): void {
    if (value === 'all' || value === 'EMAIL' || value === 'APP') { this.channelFilter.set(value); this.page.set(1); }
  }
  clearFilters(): void {
    this.search.set(''); this.moduleFilter.set('all'); this.stageFilter.set('all');
    this.statusFilter.set('all'); this.channelFilter.set('all'); this.page.set(1);
  }
  setPageSize(value: string): void {
    const size = Number(value);
    if (!this.pageSizeOptions.some((option) => option === size)) return;
    this.pageSize.set(size);
    this.page.set(1);
  }
  previousPage(): void { if (this.page() > 1) this.page.update((current) => current - 1); }
  nextPage(): void { if (this.page() < this.pageCount()) this.page.update((current) => current + 1); }
  rowNumber(index: number): number { return (this.page() - 1) * this.pageSize() + index + 1; }
  get rangeStart(): number { return this.filteredNotifications().length ? (this.page() - 1) * this.pageSize() + 1 : 0; }
  get rangeEnd(): number { return Math.min(this.filteredNotifications().length, this.page() * this.pageSize()); }

  // --- Etiquetas ------------------------------------------------------------

  eventLabel(event: NotificationEvent): string {
    return this.eventOptions.find((item) => item.value === event)?.label ?? event;
  }
  moduleLabel(module: NotificationModule): string {
    return this.moduleOptions.find((item) => item.value === module)?.label ?? module;
  }
  kindLabel(kind: NotificationKind): string {
    return this.kindOptions.find((item) => item.value === kind)?.label ?? kind;
  }
  recipientLabel(role: NotificationRecipientRole): string {
    return this.recipientOptions.find((item) => item.value === role)?.label ?? role;
  }
  profileName(id: string): string {
    return this.access.getProfileById(id)?.name ?? id;
  }
  private recipientList(notification: NotificationStatusTemplate): string[] {
    return [...new Set([
      ...this.notificationCenter.notificationRecipients(notification),
      ...notification.recipientProfiles.map((id) => this.profileName(id)),
    ])];
  }
  recipients(notification: NotificationStatusTemplate): string {
    return this.recipientList(notification).join(', ') || 'Sin destinatarios';
  }
  recipientSummary(notification: NotificationStatusTemplate): string {
    const list = this.recipientList(notification);
    if (!list.length) return 'Sin destinatarios';
    return list.length > 2 ? `${list.slice(0, 2).join(', ')} +${list.length - 2}` : list.join(', ');
  }

  // --- Crear / editar -------------------------------------------------------

  openCreate(): void {
    this.formError.set('');
    this.isEditing.set(false);
    this.activeTab.set('general');
    this.draft.set({
      id: `status-${Date.now()}`,
      name: '',
      enabled: true,
      module: 'requisitos',
      kind: 'informativa',
      description: '',
      emailEnabled: true,
      appEnabled: true,
      recipientProfiles: [],
      ccProfiles: [],
      bccProfiles: [],
      ruleLogic: 'AND',
      ruleGroups: [],
      schedule: defaultNotificationSchedule(),
      event: 'requirement-status',
      stage: '',
      status: '',
      banner: '',
      subject: '',
      template: '',
      sender: this.settings().sender,
      senderName: this.settings().senderName,
      replyTo: this.settings().replyTo,
      footer: this.settings().footer,
      recipientRoles: [],
      additionalRecipients: '',
    });
    this.formOpen.set(true);
  }

  openEdit(item: NotificationStatusTemplate): void {
    this.formError.set('');
    this.isEditing.set(true);
    this.activeTab.set('general');
    this.draft.set(structuredClone(item));
    this.formOpen.set(true);
  }

  closeForm(): void { this.formOpen.set(false); this.draft.set(null); }

  setText(field: TextField, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
    this.draft.update((current) => current && { ...current, [field]: value });
    this.formError.set('');
  }
  setEvent(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const option = this.eventOptions.find((item) => item.value === value);
    if (option) this.draft.update((current) => current && { ...current, event: option.value });
  }
  setModule(event: Event): void {
    const option = this.moduleOptions.find((item) => item.value === (event.target as HTMLSelectElement).value);
    if (option) this.draft.update((current) => current && { ...current, module: option.value });
  }
  setKind(event: Event): void {
    const option = this.kindOptions.find((item) => item.value === (event.target as HTMLSelectElement).value);
    if (option) this.draft.update((current) => current && { ...current, kind: option.value });
  }
  setChannel(channel: NotificationChannel, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((current) => current && (channel === 'EMAIL' ? { ...current, emailEnabled: checked } : { ...current, appEnabled: checked }));
    this.formError.set('');
  }
  toggleRole(role: NotificationRecipientRole, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((current) => {
      if (!current) return current;
      const roles = checked ? [...new Set([...current.recipientRoles, role])] : current.recipientRoles.filter((value) => value !== role);
      return { ...current, recipientRoles: roles };
    });
    this.formError.set('');
  }
  toggleProfile(field: ProfileField, id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((current) => {
      if (!current) return current;
      const ids = checked ? [...new Set([...current[field], id])] : current[field].filter((value) => value !== id);
      return { ...current, [field]: ids };
    });
    this.formError.set('');
  }
  setEnabledDraft(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((current) => current && { ...current, enabled: checked });
  }
  selectTab(tab: FormTab): void { this.activeTab.set(tab); }

  /** Inserta la variable en la posición del cursor de la plantilla. */
  insertVariable(variable: string, area: HTMLTextAreaElement): void {
    const token = `{{${variable}}}`;
    const start = area.selectionStart ?? area.value.length;
    const end = area.selectionEnd ?? start;
    const value = `${area.value.slice(0, start)}${token}${area.value.slice(end)}`;
    this.draft.update((current) => current && { ...current, template: value });
    this.formError.set('');
    queueMicrotask(() => { area.focus(); area.setSelectionRange(start + token.length, start + token.length); });
  }

  // --- Condiciones y programación ------------------------------------------

  setRuleLogic(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'AND' || value === 'OR') this.draft.update((current) => current && { ...current, ruleLogic: value });
  }
  addRuleGroup(): void {
    this.draft.update((current) => current && {
      ...current,
      ruleGroups: [...current.ruleGroups, { id: uid(), logic: 'AND', rules: [this.emptyRule()] }],
    });
  }
  removeRuleGroup(groupId: string): void {
    this.draft.update((current) => current && { ...current, ruleGroups: current.ruleGroups.filter((group) => group.id !== groupId) });
  }
  setGroupLogic(groupId: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value as NotificationLogic;
    if (value !== 'AND' && value !== 'OR') return;
    this.updateGroup(groupId, (rules) => rules, value);
  }
  addRule(groupId: string): void { this.updateGroup(groupId, (rules) => [...rules, this.emptyRule()]); }
  removeRule(groupId: string, ruleId: string): void {
    this.draft.update((current) => current && {
      ...current,
      ruleGroups: current.ruleGroups
        .map((group) => group.id === groupId ? { ...group, rules: group.rules.filter((rule) => rule.id !== ruleId) } : group)
        .filter((group) => group.rules.length > 0),
    });
  }
  setRuleValue(groupId: string, ruleId: string, field: RuleField, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.updateGroup(groupId, (rules) => rules.map((rule) => rule.id === ruleId
      ? { ...rule, [field]: field === 'operator' ? this.ruleOperatorOptions.find((option) => option.value === value)?.value ?? rule.operator : value }
      : rule));
    this.formError.set('');
  }
  private emptyRule(): NotificationRule {
    return { id: uid(), field: this.ruleFieldOptions[0].value, operator: 'eq', value: '' };
  }
  private updateGroup(groupId: string, update: (rules: NotificationRule[]) => NotificationRule[], logic?: NotificationLogic): void {
    this.draft.update((current) => current && {
      ...current,
      ruleGroups: current.ruleGroups.map((group) => group.id === groupId ? { ...group, logic: logic ?? group.logic, rules: update(group.rules) } : group),
    });
  }

  setScheduleMode(mode: NotificationSchedule['mode']): void { this.patchSchedule({ mode }); }
  setScheduleNumber(field: ScheduleNumberField, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.patchSchedule({ [field]: Number.isFinite(value) ? value : 0 });
    this.formError.set('');
  }
  setScheduleUnit(field: ScheduleUnitField, event: Event): void {
    const option = this.timeUnitOptions.find((item) => item.value === (event.target as HTMLSelectElement).value);
    if (option) this.patchSchedule({ [field]: option.value as NotificationTimeUnit });
  }
  setSendTime(event: Event): void { this.patchSchedule({ sendTime: (event.target as HTMLInputElement).value }); this.formError.set(''); }
  toggleSendDay(day: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((current) => {
      if (!current) return current;
      const days = checked ? [...new Set([...current.schedule.sendDays, day])] : current.schedule.sendDays.filter((value) => value !== day);
      return { ...current, schedule: { ...current.schedule, sendDays: days } };
    });
    this.formError.set('');
  }
  private patchSchedule(patch: Partial<NotificationSchedule>): void {
    this.draft.update((current) => current && { ...current, schedule: { ...current.schedule, ...patch } });
  }

  saveForm(): void {
    const draft = this.draft();
    if (!draft) return;
    const problem = this.validate(draft);
    if (problem) { this.formError.set(problem.message); this.activeTab.set(problem.tab); return; }
    this.notificationCenter.saveNotificationTemplate({
      ...draft,
      name: draft.name.trim(),
      description: draft.description.trim(),
      status: draft.status.trim(),
      subject: draft.subject.trim(),
      template: draft.template.trim(),
    });
    this.notice.set(this.isEditing() ? 'La notificación se actualizó correctamente.' : 'La notificación se creó correctamente.');
    this.closeForm();
    this.page.set(Math.min(this.page(), this.pageCount()));
  }

  private validate(item: NotificationStatusTemplate): { tab: FormTab; message: string } | null {
    const fail = (tab: FormTab, message: string) => ({ tab, message });
    const name = item.name.trim();
    if (!name) return fail('general', 'El nombre interno es obligatorio.');
    if (name.length > 100) return fail('general', 'El nombre interno no puede superar los 100 caracteres.');
    if (this.notifications().some((other) => other.id !== item.id && this.normalize(other.name) === this.normalize(name))) {
      return fail('general', 'Ya existe una notificación con ese nombre interno.');
    }
    if (!item.event) return fail('general', 'Selecciona el evento.');
    if (item.enabled && this.notifications().some((other) =>
      other.id !== item.id && other.enabled && other.event === item.event
      && other.stage === item.stage && this.normalize(other.status) === this.normalize(item.status),
    )) {
      return fail('general', 'Ya existe una configuración activa para ese evento, etapa y estado.');
    }
    if (!item.emailEnabled && !item.appEnabled) return fail('content', 'Activa al menos un canal: correo (EMAIL) o aplicativo (APP).');
    if (item.emailEnabled && !item.subject.trim()) return fail('content', 'El asunto del correo es obligatorio cuando el canal EMAIL está activo.');
    if (!item.template.trim()) return fail('content', 'La plantilla del mensaje es obligatoria.');
    const allowed = notificationVariablesByEvent[item.event];
    const unknown = new Set<string>();
    for (const text of [item.subject, item.banner, item.template, item.footer]) {
      for (const match of text.matchAll(VARIABLE_PATTERN)) if (!allowed.includes(match[1])) unknown.add(`{{${match[1]}}}`);
    }
    if (unknown.size) return fail('content', `Variables no válidas para este evento: ${[...unknown].join(', ')}.`);
    if (item.emailEnabled) {
      for (const [label, value] of [['remitente', item.sender], ['de respuesta', item.replyTo]] as const) {
        if (!EMAIL_PATTERN.test(value.trim())) return fail('content', `El correo ${label} no tiene un formato válido.`);
      }
    }
    const extras = item.additionalRecipients.split(/[,;\n]/).map((email) => email.trim()).filter(Boolean);
    const invalid = extras.filter((email) => !EMAIL_PATTERN.test(email));
    if (invalid.length) return fail('recipients', `Correos con formato inválido: ${invalid.join(', ')}.`);
    if (!item.recipientRoles.length && !item.recipientProfiles.length && !extras.length) {
      return fail('recipients', 'Selecciona al menos un destinatario principal.');
    }
    const numeric = new Set(this.ruleFieldOptions.filter((option) => option.numeric).map((option) => option.value));
    for (const group of item.ruleGroups) {
      for (const rule of group.rules) {
        if (!rule.value.trim()) return fail('schedule', 'Completa el valor de todas las reglas o elimínalas.');
        const numericOperator = ['gt', 'gte', 'lt', 'lte'].includes(rule.operator);
        if ((numericOperator || numeric.has(rule.field)) && !Number.isFinite(Number(rule.value))) {
          return fail('schedule', 'Las reglas numéricas (SLA, días, mayor o menor que) requieren un valor numérico.');
        }
      }
    }
    const schedule = item.schedule;
    if (!Number.isInteger(schedule.maxAttempts) || schedule.maxAttempts < 1 || schedule.maxAttempts > 10) {
      return fail('schedule', 'El máximo de intentos debe ser un entero entre 1 y 10.');
    }
    if (schedule.mode === 'scheduled') {
      if (!Number.isInteger(schedule.leadValue) || schedule.leadValue < 1) return fail('schedule', 'La anticipación debe ser un entero mayor o igual a 1.');
      if (!Number.isInteger(schedule.reminderEvery) || schedule.reminderEvery < 1) return fail('schedule', 'La frecuencia de recordatorios debe ser un entero mayor o igual a 1.');
      if (!Number.isInteger(schedule.maxReminders) || schedule.maxReminders < 0 || schedule.maxReminders > 20) {
        return fail('schedule', 'El máximo de recordatorios debe ser un entero entre 0 y 20.');
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.sendTime)) return fail('schedule', 'Indica una hora de envío válida (HH:MM).');
      if (!schedule.sendDays.length) return fail('schedule', 'Selecciona al menos un día de envío.');
    }
    return null;
  }

  // --- Detalle y anulación --------------------------------------------------

  openDetail(item: NotificationStatusTemplate): void { this.detail.set(item); }
  closeDetail(): void { this.detail.set(null); }
  requestToggle(item: NotificationStatusTemplate): void { this.pendingToggle.set(item); }
  cancelToggle(): void { this.pendingToggle.set(null); }
  confirmToggle(): void {
    const item = this.pendingToggle();
    if (!item) return;
    this.notificationCenter.setNotificationTemplateEnabled(item.id, !item.enabled);
    this.notice.set(item.enabled ? `La notificación “${item.name}” se anuló. Se conserva para auditoría.` : `La notificación “${item.name}” se reactivó.`);
    this.pendingToggle.set(null);
  }
  dismissNotice(): void { this.notice.set(''); }

  // --- Cuenta de salida -------------------------------------------------------

  openAccount(): void {
    const { enabled, banner, sender, senderName, replyTo, footer, timezone } = this.settings();
    this.accountDraft.set({ enabled, banner, sender, senderName, replyTo, footer, timezone });
    this.accountError.set('');
    this.accountOpen.set(true);
  }
  closeAccount(): void { this.accountOpen.set(false); this.accountDraft.set(null); }
  setAccountText(field: AccountTextField, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
    this.accountDraft.update((current) => current && { ...current, [field]: value });
    this.accountError.set('');
  }
  setAccountEnabled(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.accountDraft.update((current) => current && { ...current, enabled: checked });
  }
  saveAccount(): void {
    const draft = this.accountDraft();
    if (!draft) return;
    if (!EMAIL_PATTERN.test(draft.sender.trim())) { this.accountError.set('Ingresa un correo remitente válido.'); return; }
    if (!draft.senderName.trim()) { this.accountError.set('El nombre visible es obligatorio.'); return; }
    if (!EMAIL_PATTERN.test(draft.replyTo.trim())) { this.accountError.set('Ingresa un correo de respuesta válido.'); return; }
    if (!this.timezoneOptions.some((option) => option.value === draft.timezone)) { this.accountError.set('Selecciona una zona horaria.'); return; }
    this.notificationCenter.saveSettings({
      ...this.settings(),
      ...draft,
      sender: draft.sender.trim(),
      senderName: draft.senderName.trim(),
      replyTo: draft.replyTo.trim(),
    });
    this.notice.set('La configuración de la cuenta de salida se envió a SATT.API.');
    this.closeAccount();
  }

  // --- Permisos (permiso `notificar` de /alertas por perfil) -------------------

  canNotify(profileId: string): boolean {
    return this.access.menuActions(profileId, '/alertas').find((action) => action.id === 'notificar')?.enabled ?? false;
  }
  permissionLocked(profileId: string): boolean {
    return profileId === 'tesista' || this.access.isMasterProfile(profileId);
  }
  permissionState(profileId: string): string {
    if (profileId === 'tesista') return 'No habilitado';
    if (this.access.isMasterProfile(profileId)) return 'Acceso total';
    return this.canNotify(profileId) ? 'Habilitado' : 'Sin permiso';
  }
  setNotifyPermission(profileId: string, event: Event): void {
    if (this.permissionLocked(profileId)) return;
    this.access.setMenuAction({
      profileId,
      menuPath: '/alertas',
      actionId: 'notificar',
      enabled: (event.target as HTMLInputElement).checked,
    });
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLocaleLowerCase();
  }
}
