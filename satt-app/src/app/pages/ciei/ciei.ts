import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-ciei-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './ciei.html',
  styleUrl: './ciei.scss',
})
export class CieiPage {
  readonly metrics: MetricCard[] = [
    { label: 'Solicitudes recibidas', value: '63', trend: '+8.0%', tone: 'primary' },
    { label: 'En evaluación', value: '15', trend: '+3.7%', tone: 'warning' },
    { label: 'Aprobadas', value: '39', trend: '+12.5%', tone: 'success' },
    { label: 'Exoneradas', value: '9', trend: '+2.1%', tone: 'info' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Proyecto de salud', detail: 'Revisión de consentimiento', status: 'En revisión', tone: 'info' },
    { name: 'Estudio educativo', detail: 'Evaluación ética', status: 'Aprobado', tone: 'success' },
    { name: 'Investigación aplicada', detail: 'Enmienda surgida', status: 'Observado', tone: 'danger' },
    { name: 'Proyecto de innovación', detail: 'Solicitud nueva', status: 'Pendiente', tone: 'warning' },
  ];
}
