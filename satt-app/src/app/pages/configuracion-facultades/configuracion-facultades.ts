import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AccessControlService } from '../../services/access-control.service';
import { AcademicCareer, AcademicFaculty, AcademicStructureService } from '../../services/academic-structure.service';
import { ResearchCatalogService } from '../../services/research-catalog.service';
import { SystemRulesConfigService } from '../../services/system-rules-config.service';

type EditorKind = 'faculty' | 'career';

@Component({
  selector: 'app-configuracion-facultades',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-facultades.html',
  styleUrl: './configuracion-facultades.scss',
})
export class ConfiguracionFacultadesPage {
  readonly catalog = inject(AcademicStructureService);
  private readonly research = inject(ResearchCatalogService);
  private readonly rules = inject(SystemRulesConfigService);
  private readonly access = inject(AccessControlService);
  readonly query = signal('');
  readonly stateFilter = signal('all');
  readonly formOpen = signal(false);
  readonly editorKind = signal<EditorKind>('faculty');
  readonly editId = signal<string | null>(null);
  readonly facultyId = signal('');
  readonly name = signal('');
  readonly active = signal(true);
  readonly error = signal('');
  readonly message = signal('');
  readonly title = computed(() => `${this.editId() ? 'Editar' : 'Nueva'} ${this.editorKind() === 'faculty' ? 'facultad' : 'carrera'}`);
  readonly filteredFaculties = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    const state = this.stateFilter();
    return this.catalog.faculties().filter((faculty) => {
      const matchesQuery = !query || [faculty.name, ...faculty.careers.map((career) => career.name)].some((value) => value.toLocaleLowerCase().includes(query));
      const matchesState = state === 'all' || (state === 'active' ? faculty.active : !faculty.active);
      return matchesQuery && matchesState;
    });
  });
  readonly careerCount = computed(() => this.filteredFaculties().reduce((count, faculty) => count + this.filteredCareers(faculty).length, 0));

  value(event: Event): string { return (event.target as HTMLInputElement | HTMLSelectElement).value; }
  checked(event: Event): boolean { return (event.target as HTMLInputElement).checked; }
  filteredCareers(faculty: AcademicFaculty): AcademicCareer[] {
    const query = this.query().trim().toLocaleLowerCase();
    const state = this.stateFilter();
    return faculty.careers.filter((career) => (!query || faculty.name.toLocaleLowerCase().includes(query) || career.name.toLocaleLowerCase().includes(query)) && (state === 'all' || (state === 'active' ? career.active && faculty.active : !career.active || !faculty.active)));
  }

  openCreate(kind: EditorKind): void { this.editorKind.set(kind); this.editId.set(null); this.name.set(''); this.active.set(true); this.facultyId.set(''); this.error.set(''); this.message.set(''); this.formOpen.set(true); }
  openCreateCareer(faculty: AcademicFaculty): void { this.openCreate('career'); this.facultyId.set(faculty.id); }
  openEditFaculty(faculty: AcademicFaculty): void { this.openEdit('faculty', faculty.id, '', faculty.name, faculty.active); }
  openEditCareer(faculty: AcademicFaculty, career: AcademicCareer): void { this.openEdit('career', career.id, faculty.id, career.name, career.active); }
  closeForm(): void { this.formOpen.set(false); this.error.set(''); }

  save(event: Event): void {
    event.preventDefault();
    const previousFaculty = this.editorKind() === 'faculty' && this.editId()
      ? this.catalog.faculties().find((faculty) => faculty.id === this.editId())
      : undefined;
    const success = this.editorKind() === 'faculty'
      ? this.catalog.saveFaculty(this.name(), this.active(), this.editId() ?? undefined)
      : this.catalog.saveCareer(this.facultyId(), this.name(), this.active(), this.editId() ?? undefined);
    if (!success) { this.error.set('No se pudo guardar. Verifica el nombre, la facultad seleccionada y que no exista un duplicado.'); return; }
    if (previousFaculty && previousFaculty.name !== this.name().trim()) {
      this.rules.renameFacultyReferences(previousFaculty.name, this.name());
      this.research.renameResearchFaculty(previousFaculty.name, this.name());
    }
    this.closeForm();
  }

  toggleFaculty(faculty: AcademicFaculty): void {
    const active = !faculty.active;
    const activeCareers = faculty.careers.filter((career) => career.active).length;
    const assignedUsers = this.access.users().filter((user) => faculty.careers.some((career) => user.programIds.includes(career.id))).length;
    if (!active && (activeCareers || assignedUsers) && !globalThis.confirm(`La facultad tiene ${activeCareers} carreras activas y ${assignedUsers} usuarios asignados. Al inactivarla, sus carreras no estarán disponibles para nuevas asignaciones. ¿Continuar?`)) return;
    this.catalog.setFacultyActive(faculty.id, active);
  }
  toggleCareer(faculty: AcademicFaculty, career: AcademicCareer): void {
    const active = !career.active;
    const assignedUsers = this.access.users().filter((user) => user.programIds.includes(career.id)).length;
    if (!active && assignedUsers && !globalThis.confirm(`Esta carrera está asignada a ${assignedUsers} usuarios. Al inactivarla, no estará disponible para nuevas asignaciones. ¿Continuar?`)) return;
    this.catalog.setCareerActive(faculty.id, career.id, active);
  }

  deleteFaculty(faculty: AcademicFaculty): void {
    const referencedByFormat = this.rules.formats().some((format) => format.faculty?.toLocaleLowerCase() === faculty.name.toLocaleLowerCase());
    const referencedByResearch = this.research.campuses().some((campus) => campus.areas.some((area) => area.faculties.some((item) => item.name.toLocaleLowerCase() === faculty.name.toLocaleLowerCase())));
    if (faculty.careers.length || referencedByFormat || referencedByResearch) { this.message.set(`“${faculty.name}” tiene carreras o registros asociados. Inactívala para conservar sus relaciones.`); return; }
    if (!globalThis.confirm(`¿Eliminar la facultad “${faculty.name}”?`)) return;
    const result = this.catalog.deleteFaculty(faculty.id);
    if (result !== 'deleted') this.message.set('La facultad no se pudo eliminar porque tiene carreras asociadas.');
    else this.message.set('');
  }

  deleteCareer(faculty: AcademicFaculty, career: AcademicCareer): void {
    const assigned = this.access.users().some((user) => user.programIds.includes(career.id));
    if (assigned) { this.message.set(`“${career.name}” está asignada a usuarios. Inactívala para conservar esas asignaciones.`); return; }
    if (!globalThis.confirm(`¿Eliminar la carrera “${career.name}” de ${faculty.name}?`)) return;
    this.catalog.deleteCareer(faculty.id, career.id); this.message.set('');
  }

  private openEdit(kind: EditorKind, id: string, facultyId: string, name: string, active: boolean): void {
    this.editorKind.set(kind); this.editId.set(id); this.facultyId.set(facultyId); this.name.set(name); this.active.set(active); this.error.set(''); this.message.set(''); this.formOpen.set(true);
  }
}
