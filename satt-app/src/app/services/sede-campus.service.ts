import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface SedeCampusDto {
  idCampus: number;
  codigoCampus: string | null;
  nombre: string;
  codigoFilial: string | null;
  filial: string | null;
  activo: boolean;
}

/** Cuerpo de POST/PUT `/api/SedeCampus` (SedeCampusSaveDto). */
export interface SedeCampusSaveDto {
  codigoCampus: string | null;
  nombre: string;
  codigoFilial: string | null;
  filial: string | null;
  activo: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: string[];
}

@Injectable({ providedIn: 'root' })
export class SedeCampusService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = 'http://localhost:5292/api/SedeCampus';

  list(): Observable<SedeCampusDto[]> {
    return this.http.get<ApiResponse<SedeCampusDto[]>>(this.endpoint).pipe(
      map((response) => {
        if (!response.success || !response.data) {
          throw new Error(response.message || 'No se pudo cargar el catálogo de sedes.');
        }
        return response.data;
      }),
    );
  }

  create(dto: SedeCampusSaveDto): Observable<SedeCampusDto> {
    return this.http.post<ApiResponse<SedeCampusDto>>(this.endpoint, dto).pipe(map((response) => this.data(response)));
  }

  update(id: number, dto: SedeCampusSaveDto): Observable<SedeCampusDto> {
    return this.http.put<ApiResponse<SedeCampusDto>>(`${this.endpoint}/${id}`, dto).pipe(map((response) => this.data(response)));
  }

  /** Eliminación lógica en la API (ACTIVO = 0). */
  deactivate(id: number): Observable<boolean> {
    return this.http.delete<ApiResponse<boolean>>(`${this.endpoint}/${id}`).pipe(map((response) => this.data(response)));
  }

  private data<T>(response: ApiResponse<T>): T {
    if (!response.success || response.data === null) {
      throw new Error(response.message || 'No se pudo guardar la sede.');
    }
    return response.data;
  }
}
