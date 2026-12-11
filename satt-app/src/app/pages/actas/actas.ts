import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-actas-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './actas.html',
  styleUrl: './actas.scss',
})
export class ActasPage {
  readonly metrics: MetricCard[] = [
    { label: 'Actas registradas', value: '46', trend: '+8.7%', tone: 'primary' },
    { label: 'Firmas pendientes', value: '08', trend: '+1.4%', tone: 'warning' },
    { label: 'Resueltas', value: '32', trend: '+12.3%', tone: 'success' },
    { label: 'Requieren revisión', value: '06', trend: '-1.1%', tone: 'neutral' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Acta de revisión final - Ana Quispe', detail: 'Defensa programada para 02 oct. 2026', status: 'Programada', tone: 'info' },
    { name: 'Resolución de aprobación - Luis Peña', detail: 'Firmado por comisión y archivo central', status: 'Aprobado', tone: 'success' },
    { name: 'Acta de observaciones - Carla Soto', detail: 'Pendiente de subsanación documental', status: 'En revisión', tone: 'warning' },
    { name: 'Constancia de culminación - José Vega', detail: 'Falta firma del director de escuela', status: 'Observado', tone: 'danger' },
  ];
}
