import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AccessControlService } from '../../services/access-control.service';
import { ResearchBranch, ResearchCampus, ResearchCatalogService } from '../../services/research-catalog.service';

type CatalogTab = 'branches' | 'locals';

@Component({
  selector: 'app-configuracion-sedes-locales',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-sedes-locales.html',
  styleUrl: './configuracion-sedes-locales.scss',
})
export class ConfiguracionSedesLocalesPage {
  readonly catalog = inject(ResearchCatalogService);
  private readonly access = inject(AccessControlService);
  readonly tab = signal<CatalogTab>('branches');
  readonly query = signal('');
  readonly stateFilter = signal('all');
  readonly formOpen = signal(false);
  readonly editId = signal<string | null>(null);
  readonly branchId = signal('');
  readonly code = signal('');
  readonly name = signal('');
  readonly active = signal(true);
  readonly error = signal('');
  readonly message = signal('');
  readonly filteredBranches = computed(() => {
    const query = this.query().trim().toLocaleLowerCase(); const state = this.stateFilter();
    return this.catalog.branches().filter((branch) => (!query || [branch.code, branch.name].some((value) => value.toLocaleLowerCase().includes(query))) && (state === 'all' || (state === 'active' ? branch.active : !branch.active)));
  });
  readonly filteredLocals = computed(() => {
    const query = this.query().trim().toLocaleLowerCase(); const state = this.stateFilter();
    return this.catalog.campuses().filter((local) => {
      const enabled = local.active !== false && this.catalog.branchIsActive(local);
      return (!query || [local.code ?? '', local.name, local.branch ?? ''].some((value) => value.toLocaleLowerCase().includes(query))) && (state === 'all' || (state === 'active' ? enabled : !enabled));
    });
  });

  value(event: Event): string { return (event.target as HTMLInputElement | HTMLSelectElement).value; }
  checked(event: Event): boolean { return (event.target as HTMLInputElement).checked; }
  setTab(tab: CatalogTab): void { this.tab.set(tab); this.formOpen.set(false); this.message.set(''); }
  localCount(branch: ResearchBranch): number { return this.catalog.campuses().filter((local) => local.branchId === branch.id || (!local.branchId && local.branch === branch.name)).length; }
  selectableBranches(): ResearchBranch[] { const current = this.catalog.branches().find((item) => item.id === this.branchId()); return this.catalog.branches().filter((item) => item.active || item.id === current?.id); }

  openCreate(): void {
    this.editId.set(null); this.error.set(''); this.message.set(''); this.active.set(true);
    if (this.tab() === 'branches') { this.code.set(`SEDE-${String(this.nextNumber(this.catalog.branches().map((item) => item.code))).padStart(3, '0')}`); this.name.set(''); }
    else { const branch = this.catalog.branches().find((item) => item.active); this.branchId.set(branch?.id ?? ''); this.code.set(`LOCAL-${String(this.nextNumber(this.catalog.campuses().map((item) => item.code ?? ''))).padStart(3, '0')}`); this.name.set(''); }
    this.formOpen.set(true);
  }
  editBranch(branch: ResearchBranch): void { this.editId.set(branch.id); this.code.set(branch.code); this.name.set(branch.name); this.active.set(branch.active); this.error.set(''); this.message.set(''); this.formOpen.set(true); }
  editLocal(local: ResearchCampus): void {
    this.editId.set(local.id); this.code.set(local.code ?? ''); this.name.set(local.name); this.active.set(local.active !== false);
    this.branchId.set(this.catalog.branches().find((branch) => branch.id === local.branchId || branch.name === local.branch)?.id ?? ''); this.error.set(''); this.message.set(''); this.formOpen.set(true);
  }
  closeForm(): void { this.formOpen.set(false); this.error.set(''); }

  save(event: Event): void {
    event.preventDefault();
    if (this.tab() === 'branches') {
      if (!this.catalog.saveBranch({ name: this.name(), code: this.code(), active: this.active() }, this.editId() ?? undefined)) { this.error.set('No se pudo guardar. Revisa que el código y el nombre no estén duplicados.'); return; }
    } else {
      const branch = this.catalog.branches().find((item) => item.id === this.branchId());
      if (!branch) { this.error.set('Selecciona una sede o filial activa.'); return; }
      if (!this.catalog.saveCampus({ name: this.name(), code: this.code(), branch: branch.name, branchId: branch.id, active: this.active() }, this.editId() ?? undefined)) { this.error.set('No se pudo guardar. Revisa que el código y nombre del local no estén duplicados.'); return; }
    }
    this.formOpen.set(false); this.message.set('');
  }

  toggleBranch(branch: ResearchBranch): void {
    const active = !branch.active; const locals = this.catalog.campuses().filter((local) => local.branchId === branch.id || (!local.branchId && local.branch === branch.name));
    const assignedUsers = this.access.users().filter((user) => locals.some((local) => user.campusIds.includes(local.id))).length;
    if (!active && (locals.some((local) => local.active !== false) || assignedUsers) && !globalThis.confirm(`La sede/filial tiene ${locals.length} locales y ${assignedUsers} usuarios asignados. Al inactivarla, sus locales no estarán disponibles para nuevas asignaciones. ¿Continuar?`)) return;
    this.catalog.setBranchActive(branch.id, active);
  }
  toggleLocal(local: ResearchCampus): void {
    const active = local.active === false;
    const assigned = this.access.users().some((user) => user.campusIds.includes(local.id));
    if (!active && assigned && !globalThis.confirm('Este local está asignado a uno o más usuarios. Al inactivarlo, no estará disponible para nuevas asignaciones. ¿Continuar?')) return;
    this.catalog.setCampusActive(local.id, active);
  }
  deleteBranch(branch: ResearchBranch): void {
    if (this.localCount(branch)) { this.message.set(`“${branch.name}” tiene locales asociados. Inactívala para conservarlos.`); return; }
    if (!globalThis.confirm(`¿Eliminar la sede/filial “${branch.name}”?`)) return;
    const result = this.catalog.deleteBranch(branch.id); this.message.set(result === 'deleted' ? '' : 'La sede/filial no se pudo eliminar.');
  }
  deleteLocal(local: ResearchCampus): void {
    const assigned = this.access.users().some((user) => user.campusIds.includes(local.id));
    if (assigned || local.areas.length) { this.message.set(`“${local.name}” tiene usuarios asignados o datos de investigación asociados. Inactívalo para conservar las relaciones.`); return; }
    if (!globalThis.confirm(`¿Eliminar el local “${local.name}” de ${local.branch}?`)) return;
    this.catalog.removeCampus(local.id); this.message.set('');
  }
  private nextNumber(codes: string[]): number { return Math.max(0, ...codes.map((code) => Number(code.match(/(\d+)$/)?.[1] ?? 0))) + 1; }
}
