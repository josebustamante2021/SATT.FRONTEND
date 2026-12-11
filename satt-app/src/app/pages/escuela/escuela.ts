import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-escuela-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './escuela.html',
  styleUrl: './escuela.scss',
})
export class EscuelaPage {
  readonly metrics: MetricCard[] = [
    { label: 'Expedientes derivados', value: '97', trend: '+7.8%', tone: 'primary' },
    { label: 'Revisiones pendientes', value: '18', trend: '+2.7%', tone: 'warning' },
    { label: 'Cumplimiento documental', value: '92%', trend: '+4.1%', tone: 'success' },
    { label: 'Asignaciones docentes', value: '56', trend: '+6.0%', tone: 'info' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Ingeniería de Sistemas', detail: 'Derivación a revisión', status: 'En curso', tone: 'info' },
    { name: 'Administración', detail: 'Validación de requisitos', status: 'Aprobado', tone: 'success' },
    { name: 'Contabilidad', detail: 'Asignación de revisor', status: 'Pendiente', tone: 'warning' },
    { name: 'Economía', detail: 'Solicitudes con observaciones', status: 'Observado', tone: 'danger' },
  ];
}
