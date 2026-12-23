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
}
