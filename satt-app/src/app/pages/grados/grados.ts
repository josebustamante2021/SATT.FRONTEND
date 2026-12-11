import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-grados-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './grados.html',
  styleUrl: './grados.scss',
})
export class GradosPage {
  readonly metrics: MetricCard[] = [
    { label: 'Sustentaciones programadas', value: '28', trend: '+7.4%', tone: 'primary' },
    { label: 'Pendientes de dictamen', value: '14', trend: '+5.1%', tone: 'warning' },
    { label: 'Titulos emitidos', value: '76', trend: '+10.8%', tone: 'success' },
    { label: 'Documentación final', value: '19', trend: '+2.4%', tone: 'info' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Sustentación - 05 oct', detail: 'Jurado designado', status: 'Programada', tone: 'success' },
    { name: 'Registro SUNEDU', detail: 'Documentación en validación', status: 'En proceso', tone: 'info' },
    { name: 'Expediente con observaciones', detail: 'Requiere correciones', status: 'Observado', tone: 'danger' },
    { name: 'Revisión final', detail: 'Validación de requisitos', status: 'Pendiente', tone: 'warning' },
  ];
}
