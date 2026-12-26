import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

/** Estados de validación que admite SATT.API (`DOCUMENTO.ESTADO_VALIDACION`). */
export type DocumentValidationStatus = 'PENDIENTE' | 'OBSERVADO' | 'APROBADO' | 'RECHAZADO';

/** Respuesta de GET `/api/Documento` (DocumentoResponseDto). */
export interface DocumentoDto {
  idDocumento: number;
  idExpediente: number;
  codigoExpediente: string | null;
  idTipoDoc: number;
  codigoTipoDoc: string | null;
  nombreTipoDoc: string | null;
  estadoValidacion: string;
  activo: boolean;
  fechaCreacion: string | null;
  fechaModificacion: string | null;
}

/** Respuesta de GET `/api/DocumentoVersion` (DocumentoVersionResponseDto). */
export interface DocumentoVersionDto {
  idVersion: number;
  idDocumento: number;
  idExpediente: number;
  codigoExpediente: string | null;
  nombreTipoDoc: string | null;
  nroVersion: number;
  rutaArchivo: string | null;
  hashSha256: string | null;
  idUsuario: number | null;
  nombreUsuario: string | null;
  activo: boolean;
  fechaCarga: string | null;
  fechaModificacion: string | null;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: string[];
}

/** Consulta (solo lectura) de documentos y versiones de expediente en SATT.API. */
@Injectable({ providedIn: 'root' })
export class DocumentoService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = 'http://localhost:5292/api';

  listDocuments(): Observable<DocumentoDto[]> {
    return this.http
      .get<ApiResponse<DocumentoDto[]>>(`${this.endpoint}/Documento`)
      .pipe(map((response) => this.data(response, 'No se pudieron cargar los documentos.')));
  }

  listVersions(): Observable<DocumentoVersionDto[]> {
    return this.http
      .get<ApiResponse<DocumentoVersionDto[]>>(`${this.endpoint}/DocumentoVersion`)
      .pipe(map((response) => this.data(response, 'No se pudieron cargar las versiones de los documentos.')));
  }

  private data<T>(response: ApiResponse<T>, fallback: string): T {
    if (!response.success || response.data === null) {
      throw new Error(response.message || fallback);
    }
    return response.data;
  }
}
