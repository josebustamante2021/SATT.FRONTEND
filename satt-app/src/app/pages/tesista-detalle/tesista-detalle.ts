import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../auth/session.service';
import { AcademicStructureService } from '../../services/academic-structure.service';
import { AccessControlService } from '../../services/access-control.service';

@Component({ selector: 'app-tesista-detalle', standalone: true, imports: [CommonModule], templateUrl: './tesista-detalle.html', styleUrl: './tesista-detalle.scss' })
export class TesistaDetallePage {
  private readonly session = inject(SessionService);
  private readonly access = inject(AccessControlService);
  private readonly academic = inject(AcademicStructureService);
  private readonly student = computed(() => {
    const current = this.session.activeSession();
    return current ? this.access.users().find((user) => user.email.toLocaleLowerCase() === current.email.toLocaleLowerCase()) : undefined;
  });
  readonly careers = computed(() => {
    const ids = this.student()?.programIds ?? [];
    const options = this.academic.careers();
    return options.filter((career) => ids.includes(career.id));
  });
  readonly selectedCareerId = signal(this.restoreCareerId());
  readonly current = computed(() => this.session.activeSession());
  readonly fullName = computed(() => this.student()?.name || this.current()?.displayName || 'Usuario SATT');
  readonly initials = computed(() => this.fullName().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toLocaleUpperCase()).join(''));
  readonly selectedCareer = computed(() => this.careers().find((career) => career.id === this.selectedCareerId()) ?? this.careers()[0]);
  readonly programCount = computed(() => this.careers().length);
  readonly profileLabel = computed(() => this.current()?.profile === 'tesista' ? 'Tesista / egresado' : this.current()?.profile ?? 'Usuario');
  setCareer(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    this.selectedCareerId.set(id);
    try { sessionStorage.setItem('satt-active-career', id); } catch { /* La carrera queda seleccionada en memoria. */ }
  }
  private restoreCareerId(): string {
    try { return sessionStorage.getItem('satt-active-career') ?? ''; } catch { return ''; }
  }
}
