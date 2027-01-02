import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';

export interface ProgramPlanCatalogItem {
  id: string;
  planCode: string;
  planDescription: string;
  reasonCode: string;
  reasonDescription: string;
  active: boolean;
}

interface ProgramaPlanMotivoAccionDto {
  idPlanMotivo: number;
  codigoPlan: string;
  descripcionPlan: string;
  codigoMotivo: string;
  descripcionMotivo: string;
  activo: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: string[];
}

/**
 * Catálogo Programa plan / Motivo acción leído de SATT.API (GET /api/ProgramaPlanMotivoAccion).
 * El id del registro es el ID_PLAN_MOTIVO de la base, como texto.
 */
@Injectable({ providedIn: 'root' })
export class ProgramPlanCatalogService {
  private readonly http = inject(HttpClient);
  private readonly endpoint = 'http://localhost:5292/api/ProgramaPlanMotivoAccion';

  readonly items = signal<ProgramPlanCatalogItem[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');

  constructor() {
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.http.get<ApiResponse<ProgramaPlanMotivoAccionDto[]>>(this.endpoint).pipe(
      map((response) => {
        if (!response.success || !response.data) {
          throw new Error(response.message || 'No se pudo cargar el catálogo de programa plan y motivo acción.');
        }
        return response.data.map((dto): ProgramPlanCatalogItem => ({
          id: String(dto.idPlanMotivo),
          planCode: dto.codigoPlan,
          planDescription: dto.descripcionPlan,
          reasonCode: dto.codigoMotivo,
          reasonDescription: dto.descripcionMotivo,
          active: dto.activo,
        }));
      }),
    ).subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(this.getLoadError(error));
      },
    });
  }

  setActive(item: ProgramPlanCatalogItem, active: boolean): Observable<void> {
    const url = `${this.endpoint}/${encodeURIComponent(item.id)}`;
    if (!active) {
      return this.http.delete<ApiResponse<boolean>>(url).pipe(
        map((response) => {
          if (!response.success || response.data !== true) {
            throw new Error(response.message || 'No se pudo inactivar el registro.');
          }
        }),
      );
    }

    const payload = {
      codigoPlan: item.planCode,
      descripcionPlan: item.planDescription,
      codigoMotivo: item.reasonCode,
      descripcionMotivo: item.reasonDescription,
      activo: true,
    };
    return this.http.put<ApiResponse<ProgramaPlanMotivoAccionDto>>(url, payload).pipe(
      map((response) => {
        if (!response.success || !response.data) {
          throw new Error(response.message || 'No se pudo activar el registro.');
        }
      }),
    );
  }

  activeProgramPlans(): Array<{ id: string; code: string; description: string }> {
    return this.items()
      .filter((item) => item.active)
      .map((item) => ({
        id: item.id,
        code: item.planCode,
        description: item.planDescription,
      }));
  }

  activeReasons(): Array<{ id: string; code: string; description: string }> {
    return this.items()
      .filter((item) => item.active)
      .map((item) => ({
        id: item.id,
        code: item.reasonCode,
        description: item.reasonDescription,
      }));
  }

  private getLoadError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'No se pudo conectar con SATT.API. Verifica que el backend esté activo en http://localhost:5292.';
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return 'SATT.API no tiene el endpoint /api/ProgramaPlanMotivoAccion. Reinicia el backend con la versión actual.';
    }
    if (error instanceof HttpErrorResponse && error.status === 401) {
      return 'La API requiere iniciar sesión para consultar el catálogo.';
    }
    if (error instanceof Error) return error.message;
    return 'Ocurrió un error al consultar el catálogo de programa plan y motivo acción.';
  }
}
