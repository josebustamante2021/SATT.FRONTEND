import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-documentos-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './documentos.html',
  styleUrl: './documentos.scss',
})
export class DocumentosPage {
  readonly metrics: MetricCard[] = [
    { label: 'Documentos cargados', value: '328', trend: '+13.4%', tone: 'primary' },
    { label: 'Pendientes de firma', value: '17', trend: '+2.3%', tone: 'warning' },
    { label: 'Validados', value: '241', trend: '+18.8%', tone: 'success' },
    { label: 'Requieren corrección', value: '12', trend: '-0.9%', tone: 'neutral' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Ana Quispe - Propuesta', detail: 'Documento validado y pendiente de firma del asesor', status: 'Pendiente', tone: 'warning' },
    { name: 'Luis Peña - Plan de trabajo', detail: 'Aprobado por coordinación académica', status: 'Aprobado', tone: 'success' },
    { name: 'Carla Soto - Formato de observación', detail: 'Se solicita corrección documental', status: 'Observado', tone: 'danger' },
    { name: 'José Vega - Constancia final', detail: 'En espera de firma electrónica del director', status: 'En proceso', tone: 'info' },
  ];
}
