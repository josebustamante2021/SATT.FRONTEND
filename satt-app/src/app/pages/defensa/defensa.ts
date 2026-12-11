import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-defensa-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './defensa.html',
  styleUrl: './defensa.scss',
})
export class DefensaPage {
  readonly metrics: MetricCard[] = [
    { label: 'Defensas programadas', value: '14', trend: '+3.2%', tone: 'primary' },
    { label: 'Tribunales activos', value: '05', trend: '+1.0%', tone: 'info' },
    { label: 'Aprobadas', value: '09', trend: '+12.5%', tone: 'success' },
    { label: 'Pendientes', value: '04', trend: '-0.6%', tone: 'warning' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Ana Quispe', detail: 'Defensa de tesis programada para el 02 de octubre', status: 'Programada', tone: 'info' },
    { name: 'Luis Peña', detail: 'Tribunal conformado y acta de evaluación revisada', status: 'Aprobado', tone: 'success' },
    { name: 'Carla Soto', detail: 'Requiere última revisión antes de sustentación', status: 'En revisión', tone: 'warning' },
    { name: 'José Vega', detail: 'Solicitud de cambio de jurado pendiente', status: 'Observado', tone: 'danger' },
  ];
}
