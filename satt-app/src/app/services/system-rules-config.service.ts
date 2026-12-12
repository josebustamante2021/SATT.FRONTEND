import { Injectable, signal } from '@angular/core';

export interface AcademicDegreeConfig {
  id: string;
  name: string;
  level: 'Pregrado' | 'Posgrado' | 'Segunda Especialidad';
  requiresDefense: boolean;
  requiredForeignLanguages: number;
  allowedModalities: string[];
  active: boolean;
}

export interface AdvisingTypeConfig {
  id: string;
  name: string;
  durationMonths: number;
  conditionRequired: string;
  singleUseOnly: boolean;
  requiresPayment: boolean;
  requiredFormatCode?: string;
  description: string;
  active: boolean;
  itemCode?: number;
  programPlans?: string[];
  programPlanIds?: string[];
  reasonActionIds?: string[];
}

export interface SlaRuleConfig {
  id: string;
  stageName: string;
  actionName: string;
  limitDays: number;
  daysType: 'habiles' | 'calendario';
  autoBlockOnExpire: boolean;
  unlockAuthorizer: string;
  description: string;
  active: boolean;
}

export interface OfficialFormatConfig {
  code: string;
  name: string;
  process: string;
  faculty?: string;
  mandatory: boolean;
  requiredness?: 'Obligatorio' | 'Opcional' | 'Condicional';
  issuerRole: string;
  description: string;
  autoEmission?: boolean;
  templateFileName?: string;
  templateDataUrl?: string;
  templateInstructions?: string;
  active: boolean;
}

export interface OfficialFormatHistoryEntry {
  code: string;
  action: 'Creado' | 'Editado' | 'Anulado';
  date: string;
  detail: string;
}

export interface TeacherPolicyConfig {
  id: string;
  ruleTitle: string;
  allowed: boolean;
  ruleDescription: string;
}

const initialDegrees: AcademicDegreeConfig[] = [
  {
    id: 'pregrado',
    name: 'Pregrado',
    level: 'Pregrado',
    requiresDefense: true,
    requiredForeignLanguages: 1,
    allowedModalities: ['Tesis', 'Trabajo de suficiencia profesional', 'Artículo científico', 'Taller de trabajo de suficiencia profesional'],
    active: true,
  },
  {
    id: 'maestrias',
    name: 'Maestrías',
    level: 'Posgrado',
    requiresDefense: true,
    requiredForeignLanguages: 1,
    allowedModalities: ['Tesis', 'Trabajo de investigación', 'Artículo científico'],
    active: true,
  },
  {
    id: 'doctorado',
    name: 'Doctorado',
    level: 'Posgrado',
    requiresDefense: true,
    requiredForeignLanguages: 2,
    allowedModalities: ['Tesis'],
    active: true,
  },
  {
    id: 'segunda-esp-enf-est',
    name: 'Segundas Especialidades (Enfermería / Estomatología)',
    level: 'Segunda Especialidad',
    requiresDefense: true,
    requiredForeignLanguages: 1,
    allowedModalities: ['Tesis', 'Trabajo académico', 'Artículo científico'],
    active: true,
  },
  {
    id: 'residentado-medico',
    name: 'Segundas Especialidades (Medicina Humana / Residentado)',
    level: 'Segunda Especialidad',
    requiresDefense: false,
    requiredForeignLanguages: 1,
    allowedModalities: ['Proyecto de investigación'],
    active: true,
  },
];

const initialAdvisingTypes: AdvisingTypeConfig[] = [
  {
    id: 'temprana',
    name: 'Asesoría Temprana',
    durationMonths: 4,
    conditionRequired: 'Estudiante',
    singleUseOnly: true,
    requiresPayment: true,
    description: 'Vigencia de acuerdo a las asignaturas del plan de estudio en PS-CAMPUS. Solo por única vez.',
    active: true,
  },
  {
    id: 'gratuita',
    name: 'Asesoría Gratuita',
    durationMonths: 6,
    conditionRequired: 'Bachiller',
    singleUseOnly: true,
    requiresPayment: false,
    description: 'Vigencia de 6 meses para bachilleres. No paga tasa de título. Solo por única vez.',
    active: true,
  },
  {
    id: 'individual',
    name: 'Asesoría Individual',
    durationMonths: 12,
    conditionRequired: 'Estudiante / Egresado / Bachiller',
    singleUseOnly: false,
    requiresPayment: true,
    requiredFormatCode: 'GYT-FR-55',
    description: 'Vigencia de 12 meses con formato GYT-FR-55 y validación de pago.',
    active: true,
  },
  {
    id: 'taller',
    name: 'Asesoría Taller',
    durationMonths: 5,
    conditionRequired: 'Egresado / Bachiller',
    singleUseOnly: false,
    requiresPayment: true,
    description: 'Vigencia de 5 meses según programación en campus con cuotas validadas.',
    active: true,
  },
];

const initialSlas: SlaRuleConfig[] = [
  {
    id: 'sla-revision',
    stageName: 'Revisión de Propuesta',
    actionName: 'Revisión y emisión de informe de docente revisor',
    limitDays: 10,
    daysType: 'habiles',
    autoBlockOnExpire: true,
    unlockAuthorizer: 'Dr. William Sánchez',
    description: 'Al superar 10 días hábiles el sistema bloquea el expediente. Desbloqueo exclusivo con sustento.',
    active: true,
  },
  {
    id: 'sla-asesor-designacion',
    stageName: 'Asesoría',
    actionName: 'Designación de docente asesor por Escuela Profesional',
    limitDays: 10,
    daysType: 'habiles',
    autoBlockOnExpire: false,
    unlockAuthorizer: 'Director(a) de Escuela',
    description: 'Plazo para emitir formato GYT-FR-31 y resolución directoral.',
    active: true,
  },
  {
    id: 'sla-jurado-designacion',
    stageName: 'Sustentación',
    actionName: 'Designación de terna de jurados (GYT-FR-48)',
    limitDays: 10,
    daysType: 'habiles',
    autoBlockOnExpire: false,
    unlockAuthorizer: 'Dirección de Grados y Títulos',
    description: 'Plazo a partir de la aprobación pre-sustentación de Grados y Títulos.',
    active: true,
  },
  {
    id: 'sla-reunion-previa',
    stageName: 'Sustentación',
    actionName: 'Reunión previa de jurados (GYT-FR-44)',
    limitDays: 20,
    daysType: 'habiles',
    autoBlockOnExpire: false,
    unlockAuthorizer: 'Presidente de Jurado',
    description: 'El jurado tiene 20 días hábiles para reunirse y emitir dictamen previo.',
    active: true,
  },
  {
    id: 'sla-subsanacion-jurado',
    stageName: 'Sustentación',
    actionName: 'Subsanación de observaciones de jurado',
    limitDays: 20,
    daysType: 'habiles',
    autoBlockOnExpire: true,
    unlockAuthorizer: 'Secretario de Jurado',
    description: 'Tesista debe presentar tesis corregida, Turnitin, IA y GYT-FR-64.',
    active: true,
  },
  {
    id: 'sla-reconsideracion',
    stageName: 'Sustentación',
    actionName: 'Reconsideración de desaprobado en reunión previa',
    limitDays: 5,
    daysType: 'habiles',
    autoBlockOnExpire: true,
    unlockAuthorizer: 'Docente Asesor',
    description: 'El egresado tiene un máximo de 5 días con aval del asesor para solicitar reconsideración.',
    active: true,
  },
  {
    id: 'sla-ciei-abandono',
    stageName: 'CIEI (Ética)',
    actionName: 'Levantamiento de observaciones del comité de ética',
    limitDays: 30,
    daysType: 'habiles',
    autoBlockOnExpire: true,
    unlockAuthorizer: 'Presidente CIEI',
    description: 'Plazo de 30 días hábiles. Si vence se declara en abandono del proyecto.',
    active: true,
  },
];

const initialFormats: OfficialFormatConfig[] = [
  { code: 'GYT-FR-73', name: 'Designación de docente revisor', process: 'Revisión', mandatory: true, issuerRole: 'Escuela Profesional', description: 'Generado al designar revisor técnico.', active: true },
  { code: 'GYT-FR-74', name: 'Informe de docente revisor (Carta de Procedencia)', process: 'Revisión', mandatory: true, issuerRole: 'Docente Revisor', description: 'Emitido cuando la propuesta es aprobada/procedente.', active: true },
  { code: 'GYT-FR-77', name: 'Compromiso de trabajo en conjunto (Coautoría grupal)', process: 'Inscripción', mandatory: true, issuerRole: 'Tesista', description: 'Obligatorio cuando la propuesta es grupal (máx 2).', active: true },
  { code: 'GYT-FR-70', name: 'Declaración jurada de ceder autoría', process: 'Asesoría', mandatory: false, issuerRole: 'Tesista', description: 'Bloquea las actividades del autor solicitante.', active: true },
  { code: 'GYT-FR-55', name: 'Solicitud de asesoría individual', process: 'Asesoría', mandatory: true, issuerRole: 'Tesista', description: 'Requisito para asesoría individual de 12 meses.', active: true },
  { code: 'GYT-FR-31', name: 'Designación de docente asesor', process: 'Asesoría', mandatory: true, issuerRole: 'Escuela Profesional', description: 'Acompañado de la Resolución Directoral.', active: true },
  { code: 'GYT-FR-78', name: 'Nuevo servicio de asesoría', process: 'Asesoría', mandatory: false, issuerRole: 'Escuela Profesional', description: 'Emitido al cambiar asesor a solicitud del tesista.', active: true },
  { code: 'GYT-FR-67', name: 'Cambio de docente asesor institucional', process: 'Asesoría', mandatory: false, issuerRole: 'Escuela Profesional', description: 'Emitido al cambiar asesor por decisión de Escuela.', active: true },
  { code: 'GYT-FR-64', name: 'Informe de verificación de software antiplagio', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Generado tras validar similitud e IA Turnitin.', active: true },
  { code: 'GYT-FR-56', name: 'Resumen de asesoría', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Pre-requisito para el informe final de tesis.', active: true },
  { code: 'GYT-FR-16', name: 'Presentación final y aprobación de tesis', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Informe final de culminación favorable de tesis.', active: true },
  { code: 'GYT-FR-65', name: 'No requerimiento de permiso institucional', process: 'CIEI', mandatory: false, issuerRole: 'Tesista', description: 'Declaración cuando no aplica autorización externa.', active: true },
  { code: 'GYT-FR-32', name: 'Designación de asesor de suficiencia profesional', process: 'Asesoría', mandatory: true, issuerRole: 'Educación Continua', description: 'Designación para taller o modalidad de suficiencia.', active: true },
  { code: 'GYT-FR-21', name: 'Culminación y aprobación de suficiencia', process: 'Asesoría', mandatory: true, issuerRole: 'Docente Asesor', description: 'Informe final de trabajo de suficiencia profesional.', active: true },
  { code: 'INV-FR-17', name: 'Autorización para publicación en el repositorio', process: 'Sustentación', mandatory: true, issuerRole: 'Tesista', description: 'Formulario y constancia para biblioteca institucional.', active: true },
  { code: 'GYT-FR-48', name: 'Designación de ternas de jurados', process: 'Sustentación', mandatory: true, issuerRole: 'Escuela Profesional', description: 'Resolución o formato de designación de 3 jurados.', active: true },
  { code: 'GYT-FR-44', name: 'Acta de reunión previa de jurados', process: 'Sustentación', mandatory: true, issuerRole: 'Terna de Jurados', description: 'Dictamen de reunión previa (Aprobado, Observado o Desaprobado).', active: true },
  { code: 'GYT-FR-46', name: 'Subsanación de observaciones de jurados', process: 'Sustentación', mandatory: false, issuerRole: 'Terna de Jurados', description: 'Conformidad de levantamiento de observaciones de jurado.', active: true },
  { code: 'GYT-FR-13', name: 'Acta de sustentación', process: 'Sustentación', mandatory: true, issuerRole: 'Terna de Jurados', description: 'Acta oficial del acto de defensa y veredicto final.', active: true },
  { code: 'GYT-FR-35', name: 'Solicitud de cambio de tema / título', process: 'Complementario', mandatory: false, issuerRole: 'Tesista', description: 'Conduce a ampliación o enmienda ante CIEI.', active: true },
];

const initialPolicies: TeacherPolicyConfig[] = [
  { id: 'p1', ruleTitle: 'Asesor puede ser Revisor del mismo egresado', allowed: true, ruleDescription: 'El docente asesor está autorizado a actuar como revisor de la propuesta.' },
  { id: 'p2', ruleTitle: 'Asesor NO puede ser Jurado del mismo egresado', allowed: false, ruleDescription: 'Incompatibilidad estricta: un docente asesor no puede integrar la terna de jurados.' },
  { id: 'p3', ruleTitle: 'Revisor puede ser Jurado del mismo egresado', allowed: true, ruleDescription: 'El docente revisor puede ser designado como miembro de la terna de jurados.' },
  { id: 'p4', ruleTitle: 'Dedicación docente para Asesor/Revisor/Jurado', allowed: true, ruleDescription: 'Se permite asignar docentes a Tiempo Completo (TC) o Tiempo Parcial (TP).' },
  { id: 'p5', ruleTitle: 'Dedicación exclusiva para miembros del CIEI', allowed: true, ruleDescription: 'Solo se pueden asignar miembros de ética con dedicación Tiempo Completo o Docente Administrativo.' },
];

@Injectable({ providedIn: 'root' })
export class SystemRulesConfigService {
  readonly degrees = signal<AcademicDegreeConfig[]>(this.restore('satt-config-degrees', initialDegrees));
  readonly advisingTypes = signal<AdvisingTypeConfig[]>(this.restore('satt-config-advising-types', initialAdvisingTypes));
  readonly slas = signal<SlaRuleConfig[]>(this.restore('satt-config-slas', initialSlas));
  readonly formats = signal<OfficialFormatConfig[]>(this.restore('satt-config-formats', initialFormats));
  readonly formatHistory = signal<OfficialFormatHistoryEntry[]>(this.restore('satt-config-format-history', []));
  readonly policies = signal<TeacherPolicyConfig[]>(this.restore('satt-config-policies', initialPolicies));

  saveDegree(degree: AcademicDegreeConfig): void {
    const list = this.degrees().map((d) => (d.id === degree.id ? degree : d));
    this.degrees.set(list);
    this.persist('satt-config-degrees', list);
  }

  saveAdvisingType(item: AdvisingTypeConfig): void {
    const list = [...this.advisingTypes().filter((t) => t.id !== item.id), item];
    this.advisingTypes.set(list);
    this.persist('satt-config-advising-types', list);
  }

  setAdvisingTypeActive(id: string, active: boolean): void {
    const list = this.advisingTypes().map((item) => item.id === id ? { ...item, active } : item);
    this.advisingTypes.set(list);
    this.persist('satt-config-advising-types', list);
  }

  saveSla(sla: SlaRuleConfig): void {
    const list = this.slas().map((s) => (s.id === sla.id ? sla : s));
    this.slas.set(list);
    this.persist('satt-config-slas', list);
  }

  saveFormat(format: OfficialFormatConfig, originalCode?: string): boolean {
    const code = format.code.trim().toLocaleUpperCase();
    const name = format.name.trim();
    const duplicate = this.formats().some((item) => item.code.toLocaleUpperCase() === code && item.code !== originalCode);
    if (!code || !name || duplicate) return false;

    const existing = originalCode ? this.formats().find((item) => item.code === originalCode) : undefined;
    const record = { ...format, code, name };
    const list = existing
      ? this.formats().map((item) => item.code === originalCode ? record : item)
      : [...this.formats(), record];
    this.formats.set(list);
    this.persist('satt-config-formats', list);
    if (existing && originalCode !== code) {
      const history = this.formatHistory().map((entry) => entry.code === originalCode ? { ...entry, code } : entry);
      this.formatHistory.set(history);
      this.persist('satt-config-format-history', history);
    }
    this.addFormatHistory(code, existing ? 'Editado' : 'Creado', existing ? `Formato actualizado: ${name}` : `Formato creado: ${name}`);
    return true;
  }

  renameFacultyReferences(previousName: string, nextName: string): void {
    const previous = previousName.trim().toLocaleLowerCase();
    const next = nextName.trim();
    if (!previous || !next) return;
    const formats = this.formats().map((format) => format.faculty?.trim().toLocaleLowerCase() === previous ? { ...format, faculty: next } : format);
    if (formats.some((format, index) => format !== this.formats()[index])) {
      this.formats.set(formats);
      this.persist('satt-config-formats', formats);
    }
  }

  annulFormat(code: string): void {
    const item = this.formats().find((format) => format.code === code);
    if (!item || !item.active) return;
    const list = this.formats().map((format) => format.code === code ? { ...format, active: false } : format);
    this.formats.set(list);
    this.persist('satt-config-formats', list);
    this.addFormatHistory(code, 'Anulado', `Formato anulado: ${item.name}`);
  }

  private addFormatHistory(code: string, action: OfficialFormatHistoryEntry['action'], detail: string): void {
    const entry: OfficialFormatHistoryEntry = { code, action, detail, date: new Date().toISOString() };
    const history = [...this.formatHistory(), entry];
    this.formatHistory.set(history);
    this.persist('satt-config-format-history', history);
  }

  togglePolicy(policyId: string): void {
    const list = this.policies().map((p) => (p.id === policyId ? { ...p, allowed: !p.allowed } : p));
    this.policies.set(list);
    this.persist('satt-config-policies', list);
  }

  private restore<T>(key: string, defaults: T): T {
    try {
      const stored = localStorage.getItem(key);
      if (stored) return JSON.parse(stored) as T;
    } catch {
      // fallback
    }
    return defaults;
  }

  private persist(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // fallback
    }
  }
}
