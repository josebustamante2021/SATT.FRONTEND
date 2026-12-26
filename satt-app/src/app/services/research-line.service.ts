import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FacultadDto, FacultadService } from './facultad.service';
import { SedeCampusDto, SedeCampusService } from './sede-campus.service';

/** Área de investigación de SATT.API (`/api/AreaInvestigacion`, tabla `AREA_INVESTIGACION`). */
export interface ResearchAreaRecord {
  id: string;
  description: string;
  active: boolean;
  /** Líneas activas asociadas. */
  lineCount: number;
}

/** Línea de investigación de SATT.API (`/api/LineaInvestigacion`, tabla `LINEA_INVESTIGACION`). */
export interface ResearchLineRecord {
  id: string;
  name: string;
  facultyId: string;
  facultyName: string;
  areaId: string;
  areaName: string;
  campusId: string;
  campusName: string;
  categorizations: string[];
  active: boolean;
}

export interface ResearchLineInput {
  campusId: string;
  areaId: string;
  facultyId: string;
  name: string;
  categorizations: string[];
}

export interface ResearchOption { id: string; label: string; }

interface ApiResponse<T> { success: boolean; message: string; data: T | null; errors: string[]; }

interface AreaInvestigacionApi {
  idArea: number;
  descripcion: string;
  activo: boolean;
  cantidadLineas: number;
}

interface LineaInvestigacionApi {
  idLinea: number;
  idFacultad: number;
  nombreFacultad: string | null;
  area: string | null;
  idArea: number | null;
  nombre: string;
  categorizacion: string | null;
  categorias: string[] | null;
  idCampus: number | null;
  nombreCampus: string | null;
  activo: boolean;
}

const API = 'http://localhost:5292/api';

/**
 * Áreas y líneas de investigación sincronizadas con SATT.API. Las facultades salen de `/api/Facultad`
 * y los locales de `/api/SedeCampus`. La API no borra: eliminar deja el registro inactivo.
 */
@Injectable({ providedIn: 'root' })
export class ResearchLineService {
  private readonly http = inject(HttpClient);
  private readonly facultades = inject(FacultadService);
  private readonly sedes = inject(SedeCampusService);

  readonly areas = signal<ResearchAreaRecord[]>([]);
  readonly lines = signal<ResearchLineRecord[]>([]);
  readonly faculties = signal<ResearchOption[]>([]);
  readonly campuses = signal<ResearchOption[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() {
    void this.load();
  }

  /** Recarga áreas, líneas, facultades activas y locales activos. */
  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const [areas, lines, faculties, campuses] = await Promise.all([
        firstValueFrom(this.http.get<ApiResponse<AreaInvestigacionApi[]>>(`${API}/AreaInvestigacion`)),
        firstValueFrom(this.http.get<ApiResponse<LineaInvestigacionApi[]>>(`${API}/LineaInvestigacion`)),
        firstValueFrom(this.facultades.list()),
        firstValueFrom(this.sedes.list()),
      ]);
      this.areas.set((areas.data ?? []).map((row) => this.toArea(row)));
      this.lines.set((lines.data ?? []).map((row) => this.toLine(row)));
      this.faculties.set(faculties.filter((item: FacultadDto) => item.activo).map((item) => ({ id: String(item.idFacultad), label: item.nombre })));
      this.campuses.set(campuses.filter((item: SedeCampusDto) => item.activo).map((item) => ({
        id: String(item.idCampus),
        label: item.filial ? `${item.filial} · ${item.nombre}` : item.nombre,
      })));
      this.error.set('');
    } catch (error) {
      this.error.set(this.apiError(error, 'No se pudo cargar el catálogo de áreas y líneas de investigación.'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Crea (POST) o actualiza (PUT) un área. Devuelve el mensaje de error, o '' si se guardó. */
  async saveArea(description: string, active: boolean, id?: string): Promise<string> {
    const body = { descripcion: description.trim().replace(/\s+/g, ' '), activo: active };
    if (!body.descripcion) return 'La descripción del área es obligatoria.';
    if (body.descripcion.length > 150) return 'La descripción admite como máximo 150 caracteres.';
    try {
      if (id) await firstValueFrom(this.http.put<ApiResponse<AreaInvestigacionApi>>(`${API}/AreaInvestigacion/${id}`, body));
      else await firstValueFrom(this.http.post<ApiResponse<AreaInvestigacionApi>>(`${API}/AreaInvestigacion`, body));
      await this.load();
      return '';
    } catch (error) {
      return this.apiError(error, 'No se pudo guardar el área de investigación.');
    }
  }

  /** Inactiva el área (DELETE lógico). Sus líneas se conservan. */
  async deactivateArea(id: string): Promise<string> {
    return this.remove(`${API}/AreaInvestigacion/${id}`, 'No se pudo inactivar el área de investigación.');
  }

  /** Crea (POST) o actualiza (PUT) una línea con sus categorizaciones. Devuelve el mensaje de error, o '' si se guardó. */
  async saveLine(input: ResearchLineInput, id?: string): Promise<string> {
    const name = input.name.trim().replace(/\s+/g, ' ');
    const categorias: string[] = [];
    for (const value of input.categorizations.map((item) => item.trim().replace(/\s+/g, ' ')).filter(Boolean)) {
      if (!categorias.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) categorias.push(value);
    }
    if (!input.campusId || !input.areaId || !input.facultyId || !name || !categorias.length) return 'Completa los campos obligatorios.';
    if (name.length > 250) return 'El nombre de la línea admite como máximo 250 caracteres.';
    if (categorias.some((value) => value.length > 100)) return 'Cada categorización admite como máximo 100 caracteres.';
    const current = id ? this.lines().find((line) => line.id === id) : undefined;
    const body = {
      idFacultad: Number(input.facultyId),
      idArea: Number(input.areaId),
      idCampus: Number(input.campusId),
      nombre: name,
      categorias,
      activo: current?.active ?? true,
    };
    try {
      if (id) await firstValueFrom(this.http.put<ApiResponse<LineaInvestigacionApi>>(`${API}/LineaInvestigacion/${id}`, body));
      else await firstValueFrom(this.http.post<ApiResponse<LineaInvestigacionApi>>(`${API}/LineaInvestigacion`, body));
      await this.load();
      return '';
    } catch (error) {
      return this.apiError(error, 'No se pudo guardar la línea de investigación.');
    }
  }

  /** Reactiva una línea inactiva con PUT (conserva sus datos y categorizaciones). */
  async activateLine(id: string): Promise<string> {
    const line = this.lines().find((item) => item.id === id);
    if (!line) return 'No se encontró la línea de investigación.';
    const body = {
      idFacultad: Number(line.facultyId),
      idArea: line.areaId ? Number(line.areaId) : null,
      idCampus: line.campusId ? Number(line.campusId) : null,
      nombre: line.name,
      categorias: line.categorizations,
      activo: true,
    };
    try {
      await firstValueFrom(this.http.put<ApiResponse<LineaInvestigacionApi>>(`${API}/LineaInvestigacion/${id}`, body));
      await this.load();
      return '';
    } catch (error) {
      return this.apiError(error, 'No se pudo activar la línea de investigación.');
    }
  }

  /** Inactiva la línea (DELETE lógico). */
  async deactivateLine(id: string): Promise<string> {
    return this.remove(`${API}/LineaInvestigacion/${id}`, 'No se pudo eliminar la línea de investigación.');
  }

  private async remove(url: string, fallback: string): Promise<string> {
    try {
      await firstValueFrom(this.http.delete<ApiResponse<boolean>>(url));
      await this.load();
      return '';
    } catch (error) {
      return this.apiError(error, fallback);
    }
  }

  private toArea(row: AreaInvestigacionApi): ResearchAreaRecord {
    return { id: String(row.idArea), description: row.descripcion, active: row.activo, lineCount: row.cantidadLineas ?? 0 };
  }

  private toLine(row: LineaInvestigacionApi): ResearchLineRecord {
    const categorizations = row.categorias?.length ? row.categorias : row.categorizacion ? [row.categorizacion] : [];
    return {
      id: String(row.idLinea),
      name: row.nombre,
      facultyId: String(row.idFacultad),
      facultyName: row.nombreFacultad ?? '',
      areaId: row.idArea === null ? '' : String(row.idArea),
      areaName: row.area ?? '',
      campusId: row.idCampus === null ? '' : String(row.idCampus),
      campusName: row.nombreCampus ?? '',
      categorizations,
      active: row.activo,
    };
  }

  private apiError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return `${fallback} Verifica que SATT.API esté en ejecución.`;
      const body = error.error as Partial<ApiResponse<unknown>> | null;
      const details = (body?.errors ?? []).filter(Boolean);
      return [body?.message || fallback, ...details].join(' ');
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }
}
