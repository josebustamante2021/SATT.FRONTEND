import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { DocumentValidationStatus, DocumentoDto, DocumentoService, DocumentoVersionDto } from '../../services/documento.service';

type StatusTone = 'warning' | 'danger' | 'success' | 'neutral';

interface DocumentRow {
  id: number;
  expediente: string;
  type: string;
  status: string;
  statusLabel: string;
  tone: StatusTone;
  active: boolean;
  versions: DocumentoVersionDto[];
  lastUpload: string | null;
}

const STATUS_LABELS: Record<DocumentValidationStatus, { label: string; tone: StatusTone }> = {
  PENDIENTE: { label: 'Pendiente', tone: 'warning' },
  OBSERVADO: { label: 'Observado', tone: 'danger' },
  APROBADO: { label: 'Aprobado', tone: 'success' },
  RECHAZADO: { label: 'Rechazado', tone: 'danger' },
};

@Component({
  selector: 'app-documentos-page',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './documentos.html',
  styleUrl: './documentos.scss',
})
export class DocumentosPage {
  private readonly documentoService = inject(DocumentoService);

  readonly pageSizes = [5, 10, 20, 50];
  readonly statusOptions = (Object.keys(STATUS_LABELS) as DocumentValidationStatus[]).map((code) => ({
    code,
    label: STATUS_LABELS[code].label,
  }));

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly documents = signal<DocumentoDto[]>([]);
  readonly versions = signal<DocumentoVersionDto[]>([]);

  readonly query = signal('');
  readonly statusFilter = signal('all');
  readonly typeFilter = signal('all');
  readonly currentPage = signal(1);
  readonly pageSize = signal(10);
  readonly expandedId = signal<number | null>(null);

  readonly rows = computed<DocumentRow[]>(() => {
    const versionsByDocument = new Map<number, DocumentoVersionDto[]>();
    for (const version of this.versions()) {
      const list = versionsByDocument.get(version.idDocumento) ?? [];
      list.push(version);
      versionsByDocument.set(version.idDocumento, list);
    }
    return this.documents().map((document) => {
      const status = (document.estadoValidacion || '').toUpperCase();
      const info = STATUS_LABELS[status as DocumentValidationStatus];
      const versions = (versionsByDocument.get(document.idDocumento) ?? []).sort((a, b) => b.nroVersion - a.nroVersion);
      const lastUpload = versions.reduce<string | null>(
        (latest, version) => (version.fechaCarga && (!latest || version.fechaCarga > latest) ? version.fechaCarga : latest),
        null,
      );
      return {
        id: document.idDocumento,
        expediente: document.codigoExpediente || `Expediente ${document.idExpediente}`,
        type: document.nombreTipoDoc || document.codigoTipoDoc || 'Sin tipo',
        status,
        statusLabel: info?.label ?? (document.estadoValidacion || 'Sin estado'),
        tone: info?.tone ?? 'neutral',
        active: document.activo,
        versions,
        lastUpload,
      };
    });
  });

  readonly typeOptions = computed(() =>
    [...new Set(this.rows().map((row) => row.type))].sort((a, b) => a.localeCompare(b, 'es')),
  );

  readonly metrics = computed(() => {
    const rows = this.rows();
    const count = (status: DocumentValidationStatus) => rows.filter((row) => row.status === status).length;
    return [
      { label: 'Documentos registrados', value: rows.length, tone: 'info' },
      { label: 'Pendientes de validación', value: count('PENDIENTE'), tone: 'warning' },
      { label: 'Aprobados', value: count('APROBADO'), tone: 'success' },
      { label: 'Observados o rechazados', value: count('OBSERVADO') + count('RECHAZADO'), tone: 'danger' },
    ];
  });

  readonly filteredRows = computed(() => {
    const term = this.normalize(this.query());
    const status = this.statusFilter();
    const type = this.typeFilter();
    return this.rows().filter(
      (row) =>
        (status === 'all' || row.status === status) &&
        (type === 'all' || row.type === type) &&
        (!term || this.normalize(`${row.expediente} ${row.type} ${row.statusLabel}`).includes(term)),
    );
  });

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.filteredRows().length / this.pageSize())));
  readonly safePage = computed(() => Math.min(this.currentPage(), this.totalPages()));
  readonly paginatedRows = computed(() => {
    const start = (this.safePage() - 1) * this.pageSize();
    return this.filteredRows().slice(start, start + this.pageSize());
  });
  readonly pageStart = computed(() => (this.filteredRows().length ? (this.safePage() - 1) * this.pageSize() + 1 : 0));
  readonly pageEnd = computed(() => Math.min(this.safePage() * this.pageSize(), this.filteredRows().length));

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    forkJoin({
      documents: this.documentoService.listDocuments(),
      versions: this.documentoService.listVersions(),
    }).subscribe({
      next: ({ documents, versions }) => {
        this.documents.set([...documents].sort((a, b) => b.idDocumento - a.idDocumento));
        this.versions.set(versions);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  onSearch(value: string): void {
    this.query.set(value);
    this.currentPage.set(1);
  }

  setStatus(value: string): void {
    this.statusFilter.set(value);
    this.currentPage.set(1);
  }

  setType(value: string): void {
    this.typeFilter.set(value);
    this.currentPage.set(1);
  }

  setPageSize(value: string): void {
    this.pageSize.set(Number(value) || 10);
    this.currentPage.set(1);
  }

  nextPage(): void {
    if (this.safePage() < this.totalPages()) this.currentPage.set(this.safePage() + 1);
  }

  previousPage(): void {
    if (this.safePage() > 1) this.currentPage.set(this.safePage() - 1);
  }

  toggleVersions(id: number): void {
    this.expandedId.set(this.expandedId() === id ? null : id);
  }

  fileName(path: string | null): string {
    if (!path) return '—';
    const parts = path.split(/[\\/]/);
    return parts[parts.length - 1] || path;
  }

  shortHash(hash: string | null): string {
    return hash ? `${hash.slice(0, 12)}…` : '—';
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'No se pudo conectar con SATT.API. Verifica que la API esté en ejecución.';
      const body = error.error as { message?: string } | null;
      return body?.message || `SATT.API respondió con el estado ${error.status}.`;
    }
    return error instanceof Error ? error.message : 'No se pudieron cargar los documentos.';
  }
}
