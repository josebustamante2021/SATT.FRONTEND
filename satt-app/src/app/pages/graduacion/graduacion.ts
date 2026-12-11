import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-graduacion-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './graduacion.html',
  styleUrl: './graduacion.scss',
})
export class GraduacionPage {
  readonly metrics: MetricCard[] = [
    { label: 'Egresados del ciclo', value: '36', trend: '+4.8%', tone: 'primary' },
    { label: 'Certificados emitidos', value: '29', trend: '+10.2%', tone: 'success' },
    { label: 'Pendientes', value: '07', trend: '+1.1%', tone: 'warning' },
    { label: 'En revisión', value: '05', trend: '-0.3%', tone: 'neutral' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Ana Quispe', detail: 'Entrega de certificado pendiente de registro', status: 'En proceso', tone: 'info' },
    { name: 'Luis Peña', detail: 'Acta de cierre aprobada por la escuela', status: 'Aprobado', tone: 'success' },
    { name: 'Carla Soto', detail: 'Necesita revisión final antes de graduación', status: 'Pendiente', tone: 'warning' },
    { name: 'José Vega', detail: 'Observaciones en acta de nota final', status: 'Observado', tone: 'danger' },
  ];
}
