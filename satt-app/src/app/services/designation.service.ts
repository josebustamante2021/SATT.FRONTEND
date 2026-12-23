import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { Observable, catchError, defer, map, of, switchMap, tap, throwError } from 'rxjs';
import { NotificationCenterService, NotificationDispatch } from './notification-center.service';

export type TeacherDedication = 'TIEMPO_COMPLETO' | 'TIEMPO_PARCIAL' | 'ADMINISTRATIVO';

export const teacherDedicationLabels: Record<TeacherDedication, string> = {
  TIEMPO_COMPLETO: 'Tiempo completo',
  TIEMPO_PARCIAL: 'Tiempo parcial',
  ADMINISTRATIVO: 'Administrativo',
};

/** Docente consultable (DOCENTE del diccionario). Sin cuenta, contraseña ni datos de sesión. */
export interface TeacherDirectoryEntry {
  dni: string;
  fullName: string;
  dedication: TeacherDedication;
  ciieMember: boolean;
  suggestedRoleName?: string;
}

export type DesignationDocumentKind = 'RESOLUCION_DIRECTORAL' | 'ASIGNACION_ASESOR' | 'ASIGNACION_REVISOR';

export interface DesignationDocumentDto {
  id: string;
  kind: DesignationDocumentKind;
  title: string;
  /** Todo documento generado queda aprobado por el tesista (simulación). */
  status: 'APROBADO_TESISTA';
}

/** Propuesta asignada al docente desde la bandeja de solicitudes. */
export interface DesignationAssignmentDto {
  expedienteId: string;
  expedienteLabel: string;
  assignedAt: string;
}

export interface DesignationDto {
  id: string;
  dni: string;
  fullName: string;
  dedication: TeacherDedication;
  roleId: string;
  /** Nombre del rol docente al momento de designar (el catálogo puede cambiar después). */
  roleName: string;
  ciieMember: boolean;
  startDate: string;
  endDate: string | null;
  active: boolean;
  /** Propuestas asignadas al docente; se registran desde la bandeja de solicitudes. */
  assignments: DesignationAssignmentDto[];
  resolutionNumber: string;
  documents: DesignationDocumentDto[];
}

export interface CreateDesignationDto {
  dni: string;
  fullName: string;
  dedication: TeacherDedication;
  ciieMember: boolean;
  roleId: string;
  roleName: string;
  startDate: string;
  endDate: string | null;
}

export interface UpdateDesignationDto {
  roleId: string;
  roleName: string;
  startDate: string;
  endDate: string | null;
}

export interface AssignExpedienteDto {
  expedienteId: string;
  expedienteLabel: string;
}

export interface DesignationsRepository {
  list(): Observable<DesignationDto[]>;
  create(payload: CreateDesignationDto): Observable<DesignationDto>;
  update(id: string, payload: UpdateDesignationDto): Observable<DesignationDto>;
  setActive(id: string, active: boolean): Observable<DesignationDto>;
  assignExpediente(id: string, payload: AssignExpedienteDto): Observable<DesignationDto>;
  searchTeachers(term: string): Observable<TeacherDirectoryEntry[]>;
}

export const DESIGNATIONS_REPOSITORY = new InjectionToken<DesignationsRepository>('DESIGNATIONS_REPOSITORY');
const DESIGNATIONS_API_ENDPOINT = new InjectionToken<string>('DESIGNATIONS_API_ENDPOINT');
const DESIGNATIONS_STORAGE_KEY = 'satt-designaciones';

export interface DesignationAssignmentResult {
  designation: DesignationDto;
  notification: NotificationDispatch | null;
}

export const normalizeSearchText = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().replace(/\s+/g, ' ').trim();

@Injectable({ providedIn: 'root' })
export class DesignationsService {
  private readonly repository = inject(DESIGNATIONS_REPOSITORY);
  private readonly notifications = inject(NotificationCenterService);

  /** Copia en memoria de las designaciones, para derivar permisos de forma síncrona (p. ej. en AccessControlService). */
  readonly activeDesignations = signal<DesignationDto[]>([]);

  constructor() { this.refresh(); }

  /** Recarga la copia en memoria desde el repositorio (mock local o HTTP). */
  refresh(): void { this.repository.list().subscribe({ next: (items) => this.activeDesignations.set(items), error: () => undefined }); }

  list(): Observable<DesignationDto[]> { return this.repository.list().pipe(tap((items) => this.activeDesignations.set(items))); }
  update(id: string, payload: UpdateDesignationDto): Observable<DesignationDto> { return this.repository.update(id, payload).pipe(tap(() => this.refresh())); }
  setActive(id: string, active: boolean): Observable<DesignationDto> { return this.repository.setActive(id, active).pipe(tap(() => this.refresh())); }
  create(payload: CreateDesignationDto): Observable<DesignationDto> { return this.repository.create(payload).pipe(tap(() => this.refresh())); }
  searchTeachers(term: string): Observable<TeacherDirectoryEntry[]> { return this.repository.searchTeachers(term); }

  /**
   * Asigna una propuesta a un docente ya registrado en `/configuracion/designacion` y, con la plantilla configurada
   * en `/configuracion/notificaciones`, emite la alerta al tesista y el correo (simulado hasta conectar un servicio real).
   */
  assignExpediente(id: string, payload: AssignExpedienteDto): Observable<DesignationAssignmentResult> {
    return this.repository.assignExpediente(id, payload).pipe(
      tap(() => this.refresh()),
      map((designation) => {
        const [expediente, tesista] = payload.expedienteLabel.split(' · ');
        const notification = this.notifications.notifyEvent({
          event: 'designation-assigned',
          status: 'Asignado',
          nombre: tesista ?? 'Tesista',
          expediente,
          docente: designation.fullName,
          rol: designation.roleName,
          resolucion: designation.resolutionNumber,
          notificationIds: ['designation-assigned'],
        });
        return { designation, notification };
      }),
    );
  }
}

/** Documentos generados al registrar: la resolución directoral y, según el motivo, la asignación de asesor o revisor. */
export function designationDocuments(id: string, roleName: string, resolutionNumber: string): DesignationDocumentDto[] {
  const role = normalizeSearchText(roleName);
  const documents: DesignationDocumentDto[] = [
    { id: `${id}-rd`, kind: 'RESOLUCION_DIRECTORAL', title: `Resolución directoral ${resolutionNumber}`, status: 'APROBADO_TESISTA' },
  ];
  if (role.includes('asesor')) {
    documents.push({ id: `${id}-asesor`, kind: 'ASIGNACION_ASESOR', title: 'Asignación de asesor', status: 'APROBADO_TESISTA' });
  }
  if (role.includes('revisor')) {
    documents.push({ id: `${id}-revisor`, kind: 'ASIGNACION_REVISOR', title: 'Asignación de revisor', status: 'APROBADO_TESISTA' });
  }
  return documents;
}

const teacherSeed: TeacherDirectoryEntry[] = [
  { dni: '40125873', fullName: 'Ramírez Quispe, Carlos Alberto', dedication: 'TIEMPO_COMPLETO', ciieMember: true, suggestedRoleName: 'Asesor' },
  { dni: '42760318', fullName: 'Salazar Medina, Lucía Fernanda', dedication: 'TIEMPO_COMPLETO', ciieMember: false, suggestedRoleName: 'Revisor' },
  { dni: '09874521', fullName: 'Vargas Huamán, Jorge Luis', dedication: 'TIEMPO_PARCIAL', ciieMember: false },
  { dni: '45218690', fullName: 'Mendoza Ríos, Patricia Elena', dedication: 'TIEMPO_COMPLETO', ciieMember: true },
  { dni: '10453287', fullName: 'Castillo Paredes, Miguel Ángel', dedication: 'TIEMPO_PARCIAL', ciieMember: false, suggestedRoleName: 'Jurado' },
  { dni: '43981257', fullName: 'Flores Gutiérrez, Rosa María', dedication: 'ADMINISTRATIVO', ciieMember: false },
  { dni: '41632905', fullName: 'Torres Cárdenas, Luis Enrique', dedication: 'TIEMPO_COMPLETO', ciieMember: false, suggestedRoleName: 'Asesor' },
  { dni: '08127346', fullName: 'Quispe Almeida, Ana Cecilia', dedication: 'TIEMPO_COMPLETO', ciieMember: true, suggestedRoleName: 'Revisor' },
];

@Injectable()
export class MockDesignationsRepository implements DesignationsRepository {
  private memoryRows: DesignationDto[] = [];

  list(): Observable<DesignationDto[]> {
    return this.run(() => this.readRows());
  }

  create(payload: CreateDesignationDto): Observable<DesignationDto> {
    return this.run(() => {
      const rows = this.readRows();
      this.validate(payload.startDate, payload.endDate);
      if (!payload.dni || !payload.fullName) throw new Error('Selecciona un docente de la búsqueda.');
      if (!payload.roleId) throw new Error('Selecciona el motivo de la designación.');
      if (this.hasActiveDuplicate(rows, payload.dni, payload.roleId)) throw new Error('El docente ya tiene una designación activa con ese motivo.');

      const resolutionNumber = this.nextResolutionNumber(rows);
      const id = this.nextId(rows);
      const row: DesignationDto = {
        id,
        dni: payload.dni,
        fullName: payload.fullName,
        dedication: payload.dedication,
        roleId: payload.roleId,
        roleName: payload.roleName,
        ciieMember: payload.ciieMember,
        startDate: payload.startDate,
        endDate: payload.endDate,
        active: true,
        assignments: [],
        resolutionNumber,
        documents: this.generateDocuments(id, payload.roleName, resolutionNumber),
      };
      this.writeRows([...rows, row]);
      return this.clone(row);
    });
  }

  update(id: string, payload: UpdateDesignationDto): Observable<DesignationDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      this.validate(payload.startDate, payload.endDate);
      if (!payload.roleId) throw new Error('Selecciona el motivo de la designación.');
      const current = rows[index];
      if (current.active && this.hasActiveDuplicate(rows, current.dni, payload.roleId, current.id)) {
        throw new Error('El docente ya tiene una designación activa con ese motivo.');
      }
      const updated: DesignationDto = { ...current, ...payload };
      if (payload.roleId !== current.roleId) {
        updated.documents = this.generateDocuments(current.id, payload.roleName, current.resolutionNumber);
      }
      rows[index] = updated;
      this.writeRows(rows);
      return this.clone(updated);
    });
  }

  setActive(id: string, active: boolean): Observable<DesignationDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      const current = rows[index];
      if (active && this.hasActiveDuplicate(rows, current.dni, current.roleId, current.id)) {
        throw new Error('El docente ya tiene otra designación activa con ese motivo.');
      }
      const updated = { ...current, active };
      rows[index] = updated;
      this.writeRows(rows);
      return this.clone(updated);
    });
  }

  assignExpediente(id: string, payload: AssignExpedienteDto): Observable<DesignationDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      const current = rows[index];
      const today = new Date().toISOString().slice(0, 10);
      if (!payload.expedienteId) throw new Error('Selecciona el expediente a asignar.');
      if (!current.active || current.startDate > today || (current.endDate && current.endDate < today)) {
        throw new Error('La designación del docente no está activa o vigente.');
      }
      if (current.assignments.some((item) => item.expedienteId === payload.expedienteId)) {
        throw new Error('El expediente ya está asignado a este docente.');
      }
      const updated: DesignationDto = {
        ...current,
        assignments: [...current.assignments, { ...payload, assignedAt: new Date().toISOString() }],
      };
      rows[index] = updated;
      this.writeRows(rows);
      return this.clone(updated);
    });
  }

  searchTeachers(term: string): Observable<TeacherDirectoryEntry[]> {
    return this.run(() => {
      const tokens = normalizeSearchText(term).split(' ').filter(Boolean);
      if (!tokens.length) return [];
      return teacherSeed
        .filter((teacher) => {
          const haystack = normalizeSearchText(`${teacher.fullName} ${teacher.dni}`);
          return tokens.every((token) => haystack.includes(token));
        })
        .map((teacher) => ({ ...teacher }));
    });
  }

  private run<T>(operation: () => T): Observable<T> {
    return defer(() => of(operation()));
  }

  private hasActiveDuplicate(rows: DesignationDto[], dni: string, roleId: string, exceptId?: string): boolean {
    return rows.some((row) => row.active && row.id !== exceptId && row.dni === dni && row.roleId === roleId);
  }

  private validate(startDate: string, endDate: string | null): void {
    if (!startDate) throw new Error('La fecha de inicio es obligatoria.');
    if (endDate && endDate < startDate) throw new Error('La fecha de fin no puede ser anterior a la fecha de inicio.');
  }

  private generateDocuments(id: string, roleName: string, resolutionNumber: string): DesignationDocumentDto[] {
    return designationDocuments(id, roleName, resolutionNumber);
  }

  private nextResolutionNumber(rows: DesignationDto[]): string {
    const year = new Date().getFullYear();
    const max = rows.reduce((current, row) => {
      const match = /^RD-\d{4}-(\d+)-UPSJB$/.exec(row.resolutionNumber);
      return match ? Math.max(current, Number(match[1])) : current;
    }, 0);
    return `RD-${year}-${String(max + 1).padStart(3, '0')}-UPSJB`;
  }

  private indexOf(rows: DesignationDto[], id: string): number {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) throw new Error('No se encontró la designación solicitada.');
    return index;
  }

  private readRows(): DesignationDto[] {
    if (typeof localStorage === 'undefined') return this.memoryRows.map((row) => this.clone(row));

    let stored: string | null;
    try {
      stored = localStorage.getItem(DESIGNATIONS_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer las designaciones locales.');
    }
    if (stored === null) {
      this.memoryRows = [];
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('Las designaciones locales contienen datos inválidos.');
    }
    if (Array.isArray(parsed)) parsed = this.migrateLegacyRows(parsed);
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isRow(row))) {
      throw new Error('Las designaciones locales no coinciden con el modelo esperado.');
    }
    this.memoryRows = parsed.map((row) => this.clone(row));
    return this.memoryRows.map((row) => this.clone(row));
  }

  private writeRows(rows: DesignationDto[]): void {
    this.memoryRows = rows.map((row) => this.clone(row));
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(DESIGNATIONS_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar las designaciones locales.');
    }
  }

  /**
   * Migra filas guardadas con un único `expedienteId` al modelo con `assignments`.
   * Las designaciones activas del mismo docente y motivo se fusionan en un solo registro.
   */
  private migrateLegacyRows(rows: unknown[]): unknown[] {
    const result: Array<Record<string, unknown>> = [];
    for (const value of rows) {
      if (typeof value !== 'object' || value === null) { result.push(value as Record<string, unknown>); continue; }
      const { expedienteId, expedienteLabel, ...rest } = value as Record<string, unknown>;
      if (Array.isArray(rest['assignments'])) { result.push(rest); continue; }
      const assignments = typeof expedienteId === 'string' && expedienteId
        ? [{ expedienteId, expedienteLabel: typeof expedienteLabel === 'string' ? expedienteLabel : expedienteId, assignedAt: typeof rest['startDate'] === 'string' ? rest['startDate'] : '' }]
        : [];
      const migrated = { ...rest, assignments };
      const twin = rest['active'] === true
        ? result.find((row) => row['active'] === true && row['dni'] === rest['dni'] && row['roleId'] === rest['roleId'])
        : undefined;
      if (twin) twin['assignments'] = [...(twin['assignments'] as unknown[]), ...assignments];
      else result.push(migrated);
    }
    return result;
  }

  private clone(row: DesignationDto): DesignationDto {
    return {
      ...row,
      assignments: row.assignments.map((assignment) => ({ ...assignment })),
      documents: row.documents.map((document) => ({ ...document })),
    };
  }

  private nextId(rows: DesignationDto[]): string {
    const ids = new Set(rows.map((row) => row.id));
    const prefix = `designacion-${Date.now()}`;
    let id = prefix;
    let suffix = 1;
    while (ids.has(id)) id = `${prefix}-${suffix++}`;
    return id;
  }

  private isRow(value: unknown): value is DesignationDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    return typeof row['id'] === 'string'
      && typeof row['dni'] === 'string'
      && typeof row['fullName'] === 'string'
      && typeof row['dedication'] === 'string'
      && typeof row['roleId'] === 'string'
      && typeof row['roleName'] === 'string'
      && typeof row['ciieMember'] === 'boolean'
      && typeof row['startDate'] === 'string'
      && (row['endDate'] === null || typeof row['endDate'] === 'string')
      && typeof row['active'] === 'boolean'
      && Array.isArray(row['assignments'])
      && typeof row['resolutionNumber'] === 'string'
      && Array.isArray(row['documents']);
  }
}

/** Docente tal como lo expone SATT.API (`/api/Docente`, tabla `DOCENTE`). */
interface DocenteApi {
  idDocente: number;
  dni: string;
  nombres: string;
  tipoDedicacion: TeacherDedication;
  esMiembroCiei: boolean;
  activo: boolean;
}

interface DesignacionAsignacionApi {
  codigoExpediente: string;
  etiqueta: string | null;
  fechaAsignacion: string;
}

/** Designación tal como la expone SATT.API (`/api/Designacion`, tabla `DESIGNACION`). */
interface DesignacionApi {
  idDesignacion: number;
  idExpediente: number | null;
  codigoExpediente: string | null;
  idDocente: number;
  nombreDocente: string | null;
  dniDocente: string | null;
  tipoDedicacion: TeacherDedication | null;
  esMiembroCiei: boolean;
  idRol: number | null;
  nombreRol: string | null;
  motivo: string | null;
  idDocumento: number | null;
  resolucionDirectoral: string | null;
  fechaInicio: string;
  fechaFin: string | null;
  activa: boolean;
  asignaciones: DesignacionAsignacionApi[];
}

interface DesignacionSaveApi {
  idDocente?: number;
  idRol: number;
  motivo?: string | null;
  idDocumento?: number | null;
  resolucionDirectoral?: string | null;
  fechaInicio: string;
  fechaFin: string | null;
  activa: boolean;
}

interface DesignacionApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: string[];
}

/**
 * Adaptador de SATT.API: designación ↔ `DESIGNACION` (docente `ID_DOCENTE`, motivo = rol docente `ID_ROL`, fechas,
 * resolución que genera la base y estado `ACTIVA`); propuestas asignadas ↔ `DESIGNACION_ASIGNACION`; docentes ↔ `/api/Docente`.
 * Los documentos generados se derivan del motivo y la resolución; no se guardan.
 */
@Injectable()
export class HttpDesignationsRepository implements DesignationsRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(DESIGNATIONS_API_ENDPOINT).replace(/\/$/, '');
  /** `/api/Docente`, junto al de designaciones. */
  private readonly teachersEndpoint = this.endpoint.replace(/\/Designacion$/i, '/Docente');
  private readonly rows = new Map<string, DesignacionApi>();
  private teachers: DocenteApi[] | null = null;

  constructor() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(DESIGNATIONS_STORAGE_KEY);
    } catch {
      // Sin acceso al almacenamiento local no hay copia antigua que limpiar.
    }
  }

  list(): Observable<DesignationDto[]> {
    return this.http.get<DesignacionApiResponse<DesignacionApi[]>>(this.endpoint).pipe(
      map((response) => {
        this.rows.clear();
        for (const row of response.data ?? []) this.rows.set(String(row.idDesignacion), row);
        return (response.data ?? []).map((row) => this.toDto(row));
      }),
      catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudieron cargar las designaciones.'))),
    );
  }

  create(payload: CreateDesignationDto): Observable<DesignationDto> {
    return this.loadTeachers().pipe(
      switchMap((teachers) => {
        this.validate(payload.startDate, payload.endDate);
        const teacher = teachers.find((item) => item.dni === payload.dni);
        if (!payload.dni || !teacher) throw new Error('Selecciona un docente de la búsqueda.');
        return this.save('POST', this.endpoint, {
          idDocente: teacher.idDocente,
          idRol: this.roleId(payload.roleId),
          fechaInicio: payload.startDate,
          fechaFin: payload.endDate || null,
          activa: true,
        }, 'No se pudo registrar la designación.');
      }),
    );
  }

  update(id: string, payload: UpdateDesignationDto): Observable<DesignationDto> {
    return defer(() => {
      const current = this.current(id);
      this.validate(payload.startDate, payload.endDate);
      return this.save('PUT', this.urlFor(id), {
        ...this.keep(current),
        idRol: this.roleId(payload.roleId),
        fechaInicio: payload.startDate,
        fechaFin: payload.endDate || null,
        activa: current.activa,
      }, 'No se pudo actualizar la designación.');
    });
  }

  setActive(id: string, active: boolean): Observable<DesignationDto> {
    return defer(() => {
      const current = this.current(id);
      if (current.idRol === null) throw new Error('La designación no tiene motivo; edítala antes de cambiar su estado.');
      return this.save('PUT', this.urlFor(id), {
        ...this.keep(current),
        idRol: current.idRol,
        fechaInicio: current.fechaInicio.slice(0, 10),
        fechaFin: current.fechaFin ? current.fechaFin.slice(0, 10) : null,
        activa: active,
      }, 'No se pudo cambiar el estado de la designación.');
    });
  }

  assignExpediente(id: string, payload: AssignExpedienteDto): Observable<DesignationDto> {
    return defer(() => {
      if (!payload.expedienteId) throw new Error('Selecciona el expediente a asignar.');
      return this.http.post<DesignacionApiResponse<DesignacionApi>>(`${this.urlFor(id)}/asignaciones`, {
        codigoExpediente: payload.expedienteId,
        etiqueta: payload.expedienteLabel || null,
      }).pipe(
        map((response) => this.remember(response.data)),
        catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudo asignar el expediente.'))),
      );
    });
  }

  searchTeachers(term: string): Observable<TeacherDirectoryEntry[]> {
    return this.loadTeachers().pipe(
      map((teachers) => {
        const tokens = normalizeSearchText(term).split(' ').filter(Boolean);
        if (!tokens.length) return [];
        return teachers
          .filter((teacher) => teacher.activo)
          .filter((teacher) => tokens.every((token) => normalizeSearchText(`${teacher.nombres} ${teacher.dni}`).includes(token)))
          .map((teacher): TeacherDirectoryEntry => ({
            dni: teacher.dni,
            fullName: teacher.nombres,
            dedication: teacher.tipoDedicacion,
            ciieMember: teacher.esMiembroCiei,
          }));
      }),
    );
  }

  private loadTeachers(): Observable<DocenteApi[]> {
    if (this.teachers) return of(this.teachers);
    return this.http.get<DesignacionApiResponse<DocenteApi[]>>(this.teachersEndpoint).pipe(
      map((response) => {
        this.teachers = response.data ?? [];
        return this.teachers;
      }),
      catchError((error: unknown) => throwError(() => this.toError(error, 'No se pudo consultar el directorio de docentes.'))),
    );
  }

  private save(method: 'POST' | 'PUT', url: string, body: DesignacionSaveApi, fallback: string): Observable<DesignationDto> {
    return this.http.request<DesignacionApiResponse<DesignacionApi>>(method, url, { body }).pipe(
      map((response) => this.remember(response.data)),
      catchError((error: unknown) => throwError(() => this.toError(error, fallback))),
    );
  }

  private remember(row: DesignacionApi): DesignationDto {
    this.rows.set(String(row.idDesignacion), row);
    return this.toDto(row);
  }

  private current(id: string): DesignacionApi {
    const row = this.rows.get(id);
    if (!row) throw new Error('No se encontró la designación solicitada.');
    return row;
  }

  /** Datos que la pantalla no edita y se conservan tal como están en la base. */
  private keep(row: DesignacionApi): Pick<DesignacionSaveApi, 'motivo' | 'idDocumento' | 'resolucionDirectoral'> {
    return { motivo: row.motivo, idDocumento: row.idDocumento, resolucionDirectoral: row.resolucionDirectoral };
  }

  private roleId(value: string): number {
    const id = Number(value);
    if (!value || !Number.isInteger(id) || id < 1) throw new Error('Selecciona el motivo de la designación.');
    return id;
  }

  private validate(startDate: string, endDate: string | null): void {
    if (!startDate) throw new Error('La fecha de inicio es obligatoria.');
    if (endDate && endDate < startDate) throw new Error('La fecha de fin no puede ser anterior a la fecha de inicio.');
  }

  private toDto(row: DesignacionApi): DesignationDto {
    const id = String(row.idDesignacion);
    const roleName = row.nombreRol ?? '';
    const resolutionNumber = row.resolucionDirectoral ?? '';
    const assignments: DesignationAssignmentDto[] = (row.asignaciones ?? []).map((item) => ({
      expedienteId: item.codigoExpediente,
      expedienteLabel: item.etiqueta ?? item.codigoExpediente,
      assignedAt: item.fechaAsignacion,
    }));
    // Las designaciones creadas por expediente (flujo de asesoría, revisión y jurado) muestran ese expediente como asignado.
    if (row.codigoExpediente && !assignments.some((item) => item.expedienteId === row.codigoExpediente)) {
      assignments.unshift({ expedienteId: row.codigoExpediente, expedienteLabel: row.codigoExpediente, assignedAt: row.fechaInicio });
    }
    return {
      id,
      dni: row.dniDocente ?? '',
      fullName: row.nombreDocente ?? '',
      dedication: row.tipoDedicacion ?? 'TIEMPO_COMPLETO',
      roleId: row.idRol === null ? '' : String(row.idRol),
      roleName,
      ciieMember: row.esMiembroCiei,
      startDate: row.fechaInicio.slice(0, 10),
      endDate: row.fechaFin ? row.fechaFin.slice(0, 10) : null,
      active: row.activa,
      assignments,
      resolutionNumber,
      documents: resolutionNumber ? designationDocuments(id, roleName, resolutionNumber) : [],
    };
  }

  private urlFor(id: string): string {
    return `${this.endpoint}/${encodeURIComponent(id)}`;
  }

  private toError(error: unknown, fallback: string): Error {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as Partial<DesignacionApiResponse<unknown>> | null;
      const details = Array.isArray(body?.errors) ? body.errors.filter(Boolean).join(' ') : '';
      if (body?.message) return new Error(details ? `${body.message} ${details}` : body.message);
      if (error.status === 0) return new Error(`${fallback} Verifica que SATT.API esté en ejecución.`);
    }
    return error instanceof Error && error.message ? error : new Error(fallback);
  }
}

export function provideMockDesignationsRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: DESIGNATIONS_REPOSITORY, useClass: MockDesignationsRepository },
  ]);
}

export function provideHttpDesignationsRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de designaciones.');
  return makeEnvironmentProviders([
    provideHttpClient(),
    { provide: DESIGNATIONS_API_ENDPOINT, useValue: endpoint },
    { provide: DESIGNATIONS_REPOSITORY, useClass: HttpDesignationsRepository },
  ]);
}
