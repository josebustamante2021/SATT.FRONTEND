import { Component } from '@angular/core';
import { MetricCard, ModulePageComponent, ModuleRow } from '../../shared/module-page';

@Component({
  selector: 'app-configuracion-page',
  standalone: true,
  imports: [ModulePageComponent],
  templateUrl: './configuracion.html',
  styleUrl: './configuracion.scss',
})
export class ConfiguracionPage {
  readonly metrics: MetricCard[] = [
    { label: 'Parámetros activos', value: '78', trend: '+3.2%', tone: 'primary' },
    { label: 'Plazos por etapa', value: '9', trend: '+1.0%', tone: 'warning' },
    { label: 'Catálogos vigentes', value: '26', trend: '+4.8%', tone: 'success' },
    { label: 'Alertas de sistema', value: '3', trend: '-0.4%', tone: 'neutral' },
  ];

  readonly rows: ModuleRow[] = [
    { name: 'Plazos institucionales', detail: 'Actualización semestre 2026-II', status: 'Vigente', tone: 'success' },
    { name: 'Tipos de asesoría', detail: 'Configuración por modalidad', status: 'Activo', tone: 'info' },
    { name: 'Documentos obligatorios', detail: 'Revisión de etapas', status: 'Pendiente', tone: 'warning' },
    { name: 'Roles y permisos', detail: 'Ajustes por perfil', status: 'En revisión', tone: 'neutral' },
  ];
}
