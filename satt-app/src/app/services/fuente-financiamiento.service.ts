import { HttpClient, provideHttpClient } from '@angular/common/http';
import { EnvironmentProviders, InjectionToken, Injectable, computed, inject, makeEnvironmentProviders, signal } from '@angular/core';
import { Observable, defer, of, tap } from 'rxjs';

/** Modelo de FUENTE_FINANCIAMIENTO (diccionario IDO_SATT) sin campos de auditoría ni de seguridad. */
export interface FundingSourceDto {
  id: string;
  description: string;
  active: boolean;
}

export interface CreateFundingSourceDto {
  description: string;
}

export interface UpdateFundingSourceDto {
  description: string;
  active: boolean;
}

export interface FundingSourcesRepository {
  list(): Observable<FundingSourceDto[]>;
  create(payload: CreateFundingSourceDto): Observable<FundingSourceDto>;
  update(id: string, payload: UpdateFundingSourceDto): Observable<FundingSourceDto>;
  setActive(id: string, active: boolean): Observable<FundingSourceDto>;
  delete(id: string): Observable<void>;
}

export const FUNDING_SOURCES_REPOSITORY = new InjectionToken<FundingSourcesRepository>('FUNDING_SOURCES_REPOSITORY');
const FUNDING_SOURCES_API_ENDPOINT = new InjectionToken<string>('FUNDING_SOURCES_API_ENDPOINT');
const FUNDING_SOURCES_STORAGE_KEY = 'satt-fuentes-financiamiento';

const fundingSourceNames = [
  'Recursos propios', 'Financiamiento institucional UPSJB', 'CONCYTEC', 'PROCIENCIA', 'Canon y sobrecanon',
  'Cooperación internacional', 'Financiamiento privado', 'Autofinanciado por el tesista',
];
const seedFundingSources = (): FundingSourceDto[] => fundingSourceNames.map((description, index) => ({ id: `fuente-financiamiento-${index + 1}`, description, active: true }));

@Injectable({ providedIn: 'root' })
export class FundingSourcesService {
  private readonly repository = inject(FUNDING_SOURCES_REPOSITORY);

  /** Copia reactiva del catálogo para alimentar selectores de otros mantenimientos. */
  readonly items = signal<FundingSourceDto[]>([]);
  readonly activeFundingSources = computed(() => this.items().filter((item) => item.active));

  list(): Observable<FundingSourceDto[]> {
    return this.repository.list().pipe(tap((rows) => this.items.set(rows)));
  }
  create(payload: CreateFundingSourceDto): Observable<FundingSourceDto> { return this.repository.create(payload); }
  update(id: string, payload: UpdateFundingSourceDto): Observable<FundingSourceDto> { return this.repository.update(id, payload); }
  setActive(id: string, active: boolean): Observable<FundingSourceDto> { return this.repository.setActive(id, active); }
  delete(id: string): Observable<void> { return this.repository.delete(id); }
}

@Injectable()
export class MockFundingSourcesRepository implements FundingSourcesRepository {
  private memoryRows: FundingSourceDto[] = seedFundingSources();

  list(): Observable<FundingSourceDto[]> {
    return this.run(() => this.readRows());
  }

  create(payload: CreateFundingSourceDto): Observable<FundingSourceDto> {
    return this.run(() => {
      const rows = this.readRows();
      const description = this.normalizeName(payload.description, rows);
      const row: FundingSourceDto = { id: this.nextId(rows), description, active: true };
      this.writeRows([...rows, row]);
      return { ...row };
    });
  }

  update(id: string, payload: UpdateFundingSourceDto): Observable<FundingSourceDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      const description = this.normalizeName(payload.description, rows, id);
      const updated = { ...rows[index], description, active: payload.active };
      rows[index] = updated;
      this.writeRows(rows);
      return { ...updated };
    });
  }

  setActive(id: string, active: boolean): Observable<FundingSourceDto> {
    return this.run(() => {
      const rows = this.readRows();
      const index = this.indexOf(rows, id);
      const updated = { ...rows[index], active };
      rows[index] = updated;
      this.writeRows(rows);
      return { ...updated };
    });
  }

  delete(id: string): Observable<void> {
    return this.run(() => {
      const rows = this.readRows();
      this.indexOf(rows, id);
      this.writeRows(rows.filter((row) => row.id !== id));
    });
  }

  private run<T>(operation: () => T): Observable<T> {
    return defer(() => of(operation()));
  }

  private indexOf(rows: FundingSourceDto[], id: string): number {
    const index = rows.findIndex((row) => row.id === id);
    if (index < 0) throw new Error('No se encontró la fuente de financiamiento solicitada.');
    return index;
  }

  private readRows(): FundingSourceDto[] {
    if (typeof localStorage === 'undefined') return this.memoryRows.map((row) => ({ ...row }));

    let stored: string | null;
    try {
      stored = localStorage.getItem(FUNDING_SOURCES_STORAGE_KEY);
    } catch {
      throw new Error('No se pudo leer el catálogo local de fuentes de financiamiento.');
    }
    if (stored === null) {
      this.memoryRows = seedFundingSources();
      this.writeRows(this.memoryRows);
      return this.memoryRows.map((row) => ({ ...row }));
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch {
      throw new Error('El catálogo local de fuentes de financiamiento contiene datos inválidos.');
    }
    if (!Array.isArray(parsed) || !parsed.every((row) => this.isRow(row))) {
      throw new Error('El catálogo local de fuentes de financiamiento no coincide con el modelo esperado.');
    }
    this.memoryRows = parsed.map((row) => ({ ...row }));
    return this.memoryRows.map((row) => ({ ...row }));
  }

  private writeRows(rows: FundingSourceDto[]): void {
    this.memoryRows = rows.map((row) => ({ ...row }));
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(FUNDING_SOURCES_STORAGE_KEY, JSON.stringify(rows));
    } catch {
      throw new Error('No se pudo guardar el catálogo local de fuentes de financiamiento.');
    }
  }

  private normalizeName(description: string, rows: FundingSourceDto[], ignoreId?: string): string {
    const normalized = description.trim().replace(/\s+/g, ' ');
    if (!normalized) throw new Error('La descripción de la fuente de financiamiento es obligatoria.');
    if (normalized.length > 100) throw new Error('La descripción de la fuente de financiamiento no puede superar los 100 caracteres.');
    const key = normalized.toLocaleLowerCase();
    if (rows.some((row) => row.id !== ignoreId && row.description.trim().toLocaleLowerCase() === key)) {
      throw new Error('Ya existe una fuente de financiamiento con esa descripción.');
    }
    return normalized;
  }

  private nextId(rows: FundingSourceDto[]): string {
    const ids = new Set(rows.map((row) => row.id));
    const prefix = `fuente-financiamiento-${Date.now()}`;
    let id = prefix;
    let suffix = 1;
    while (ids.has(id)) id = `${prefix}-${suffix++}`;
    return id;
  }

  private isRow(value: unknown): value is FundingSourceDto {
    if (typeof value !== 'object' || value === null) return false;
    const row = value as Record<string, unknown>;
    return typeof row['id'] === 'string'
      && typeof row['description'] === 'string'
      && typeof row['active'] === 'boolean';
  }
}

@Injectable()
export class HttpFundingSourcesRepository implements FundingSourcesRepository {
  private readonly http = inject(HttpClient);
  private readonly endpoint = inject(FUNDING_SOURCES_API_ENDPOINT);

  list(): Observable<FundingSourceDto[]> { return this.http.get<FundingSourceDto[]>(this.endpoint); }
  create(payload: CreateFundingSourceDto): Observable<FundingSourceDto> { return this.http.post<FundingSourceDto>(this.endpoint, payload); }
  update(id: string, payload: UpdateFundingSourceDto): Observable<FundingSourceDto> { return this.http.put<FundingSourceDto>(this.urlFor(id), payload); }
  setActive(id: string, active: boolean): Observable<FundingSourceDto> { return this.http.patch<FundingSourceDto>(this.urlFor(id), { active }); }
  delete(id: string): Observable<void> { return this.http.delete<void>(this.urlFor(id)); }

  private urlFor(id: string): string {
    return `${this.endpoint.replace(/\/$/, '')}/${encodeURIComponent(id)}`;
  }
}

export function provideMockFundingSourcesRepository(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: FUNDING_SOURCES_REPOSITORY, useClass: MockFundingSourcesRepository },
  ]);
}

export function provideHttpFundingSourcesRepository(endpoint: string): EnvironmentProviders {
  if (!endpoint.trim()) throw new Error('Se requiere la URL base real del servicio de fuentes de financiamiento.');
  return makeEnvironmentProviders([
    provideHttpClient(),
    { provide: FUNDING_SOURCES_API_ENDPOINT, useValue: endpoint },
    { provide: FUNDING_SOURCES_REPOSITORY, useClass: HttpFundingSourcesRepository },
  ]);
}
