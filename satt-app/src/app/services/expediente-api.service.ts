import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

/** Respuesta de `/api/Expediente` (ExpedienteResponseDto). */
export interface ExpedienteApi {
  idExpediente: number;
  codigo: string;
  titulo: string;
  idTesista: number;
  nombreTesista: string | null;
  idModalidad: number;
  nombreModalidad: string | null;
  idTipoAsesoria: number | null;
  nombreTipoAsesoria: string | null;
  idLinea: number | null;
  nombreLinea: string | null;
  idEstado: number;
  codigoEstado: string | null;
  nombreEstado: string | null;
  activo: boolean;
  esGrupal: boolean;
  fechaRegistro: string;
  fechaLimiteRevision: string | null;
  idEtapa: number | null;
  nombreEtapa: string | null;
  idEtapaRevisor: number | null;
  completado: boolean;
  fechaModificacion: string | null;
}

/** Cuerpo de POST `/api/Expediente` (ExpedienteCreateDto). */
export interface ExpedienteCreateApi {
  codigo: string;
  titulo: string;
  idTesista: number;
  idModalidad: number;
  idEstado: number;
  esGrupal: boolean;
  idUsuario: number;
  idLinea: number | null;
  idOds: number;
  fechaInicioEjecucion: string;
  fechaFinEjecucion: string;
  idFuenteFinanciamiento: number;
  presupuesto: number;
  activo: boolean;
}

/** Cuerpo de PUT `/api/Expediente/{id}/etapa` (ExpedienteEtapaDto). */
export interface ExpedienteEtapaApi {
  idEtapa: number | null;
  idEtapaRevisor: number | null;
  completado: boolean;
}

/** Respuesta de `/api/Revision` (RevisionResponseDto). */
export interface RevisionApi {
  idRevision: number;
  idDesignacion: number;
  idExpediente: number | null;
  codigoExpediente: string | null;
  nombreDocente: string | null;
  nombreRol: string | null;
  fechaLimite: string;
  veredicto: string | null;
  idInformeDoc: number | null;
  observacion: string | null;
  activo: boolean;
}

/** Respuesta de `/api/Tesista` (TesistaResponseDto). */
export interface TesistaApi {
  idTesista: number;
  idUsuario: number;
  idPrograma: number;
  dni: string;
  apellidosNombres: string;
  condicionAcademica: string;
  nivelGradoAcademico: string | null;
  activo: boolean;
}

/** Cuerpo de POST `/api/Tesista` (TesistaCreateDto). */
export interface TesistaCreateApi {
  idUsuario: number;
  idPrograma: number;
  dni: string;
  apellidosNombres: string;
  condicionAcademica: string;
  nivelGradoAcademico: string | null;
  activo: boolean;
}

/** Estado de `/api/EstadoExpediente` (solo lo que usa el registro). */
export interface EstadoExpedienteApi {
  idEstado: number;
  codigo: string;
  nombre: string;
  orden: number;
  activo: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors?: string[];
}

/** Acceso HTTP a expedientes, revisiones y tesistas de SATT.API para la bandeja y el registro del tesista. */
@Injectable({ providedIn: 'root' })
export class ExpedienteApiService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = 'http://localhost:5292/api';

  listExpedientes(): Observable<ExpedienteApi[]> {
    return this.get<ExpedienteApi[]>('Expediente');
  }

  createExpediente(body: ExpedienteCreateApi): Observable<ExpedienteApi> {
    return this.send(this.http.post<ApiResponse<ExpedienteApi>>(`${this.endpoint}/Expediente`, body));
  }

  updateEtapa(idExpediente: number, body: ExpedienteEtapaApi): Observable<ExpedienteApi> {
    return this.send(this.http.put<ApiResponse<ExpedienteApi>>(`${this.endpoint}/Expediente/${idExpediente}/etapa`, body));
  }

  listRevisiones(): Observable<RevisionApi[]> {
    return this.get<RevisionApi[]>('Revision');
  }

  createRevision(body: { idDesignacion: number; idExpediente: number; fechaLimite: string; observacion: string | null }): Observable<RevisionApi> {
    return this.send(this.http.post<ApiResponse<RevisionApi>>(`${this.endpoint}/Revision`, body));
  }

  updateRevision(id: number, body: { fechaLimite: string; veredicto: string; idInformeDoc: number | null; observacion: string | null; activo: boolean }): Observable<RevisionApi> {
    return this.send(this.http.put<ApiResponse<RevisionApi>>(`${this.endpoint}/Revision/${id}`, body));
  }

  listTesistas(): Observable<TesistaApi[]> {
    return this.get<TesistaApi[]>('Tesista');
  }

  createTesista(body: TesistaCreateApi): Observable<TesistaApi> {
    return this.send(this.http.post<ApiResponse<TesistaApi>>(`${this.endpoint}/Tesista`, body));
  }

  listEstados(): Observable<EstadoExpedienteApi[]> {
    return this.get<EstadoExpedienteApi[]>('EstadoExpediente');
  }

  private get<T>(path: string): Observable<T> {
    return this.send(this.http.get<ApiResponse<T>>(`${this.endpoint}/${path}`));
  }

  private send<T>(request: Observable<ApiResponse<T>>): Observable<T> {
    return request.pipe(
      map((response) => {
        if (!response.success || response.data === null) throw new Error(this.compose(response.message, response.errors));
        return response.data;
      }),
      catchError((error: unknown) => throwError(() => new Error(this.errorMessage(error)))),
    );
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'No se pudo conectar con SATT.API. Verifica que la API esté en ejecución.';
      const body = error.error as Partial<ApiResponse<unknown>> & { errors?: string[] | Record<string, string[]> } | null;
      const errors: string[] = Array.isArray(body?.errors) ? body.errors : body?.errors ? Object.values(body.errors).flat().map(String) : [];
      return this.compose(body?.message || `SATT.API respondió con el estado ${error.status}.`, errors);
    }
    return error instanceof Error ? error.message : 'No se pudo completar la operación en SATT.API.';
  }

  private compose(message: string, errors?: string[]): string {
    const detail = (errors ?? []).filter((item) => !!item && item !== message);
    return [message || 'No se pudo completar la operación en SATT.API.', ...detail].join(' ');
  }
}
