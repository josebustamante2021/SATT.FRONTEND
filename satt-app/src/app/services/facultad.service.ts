import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface FacultadDto {
  idFacultad: number;
  codigo: string;
  nombre: string;
  activo: boolean;
}

export interface ProgramaDto {
  idPrograma: number;
  idFacultad: number;
  nombre: string;
  nivel: string;
  codigoPsCampus: string | null;
  activo: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: string[];
}

/** Consulta de facultades y programas (carreras) de SATT.API. */
@Injectable({ providedIn: 'root' })
export class FacultadService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = 'http://localhost:5292/api';

  list(): Observable<FacultadDto[]> {
    return this.get<FacultadDto[]>(`${this.baseUrl}/Facultad`, 'No se pudo cargar el catálogo de facultades.');
  }

  listProgramas(): Observable<ProgramaDto[]> {
    return this.get<ProgramaDto[]>(`${this.baseUrl}/Programa`, 'No se pudo cargar el catálogo de carreras.');
  }

  private get<T>(url: string, fallbackMessage: string): Observable<T> {
    return this.http.get<ApiResponse<T>>(url).pipe(
      map((response) => {
        if (!response.success || !response.data) throw new Error(response.message || fallbackMessage);
        return response.data;
      }),
    );
  }
}
