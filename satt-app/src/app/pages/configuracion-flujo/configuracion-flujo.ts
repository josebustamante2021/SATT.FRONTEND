import {
  Component,
  signal,
  computed
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface RequirementConfig {
  id: string;
  name: string;
  type: 'DOCUMENT' | 'FORM' | 'APPROVAL';
  mandatory: boolean;
}

export interface StageConfig {
  id: string;
  name: string;
  slaDays: number;
  approverRole: string;
  requirements: RequirementConfig[];
}

export interface WorkflowConfig {
  id: string;
  flowName: string;
  description: string;
  active: boolean;
  stages: StageConfig[];
}

@Component({
  selector: 'app-configuracion-flujo',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule
  ],
  templateUrl: './configuracion-flujo.html',
  styleUrl: './configuracion-flujo.scss'
})
export class ConfiguracionFlujoPage {

  // ==========================================
  // CONFIGURACIÓN PRINCIPAL DEL FLUJO
  // ==========================================

  readonly workflow = signal<WorkflowConfig>({
    id: 'flujo-tesis-1',
    flowName: 'Flujo Principal de Asesoría de Tesis',
    description: 'Administración dinámica de etapas, permisos y SLAs.',
    active: true,
    stages: [
      {
        id: 'stg-1',
        name: 'Registro de Propuesta',
        slaDays: 5,
        approverRole: 'ASESOR',
        requirements: [
          {
            id: 'req-1',
            name: 'Documento Plan de Tesis',
            type: 'DOCUMENT',
            mandatory: true
          }
        ]
      }
    ]
  });

  // ==========================================
  // ESTADO Y SELECCIÓN DE ETAPAS
  // ==========================================

  readonly selectedStageId = signal<string | null>('stg-1');

  readonly validationError = signal<string | null>(null);

  readonly successMessage = signal<string | null>(null);

  readonly activeStage = computed(() => {
    const stages = this.workflow().stages;
    const id = this.selectedStageId();

    return stages.find(stage => stage.id === id) ?? null;
  });

  private messageTimeout?: ReturnType<typeof setTimeout>;

  // ==========================================
  // GESTIÓN DE MENSAJES
  // ==========================================

  private clearMessages(): void {
    this.validationError.set(null);
    this.successMessage.set(null);

    if (this.messageTimeout) {
      clearTimeout(this.messageTimeout);
      this.messageTimeout = undefined;
    }
  }

  private showSuccess(message: string): void {
    this.validationError.set(null);
    this.successMessage.set(message);

    if (this.messageTimeout) {
      clearTimeout(this.messageTimeout);
    }

    this.messageTimeout = setTimeout(() => {
      this.successMessage.set(null);
      this.messageTimeout = undefined;
    }, 4000);
  }

  // ==========================================
  // CAMBIOS EN LOS CAMPOS DEL FLUJO
  // ==========================================

  updateWorkflowField(
    field: 'flowName' | 'description' | 'active',
    value: string | boolean
  ): void {
    this.clearMessages();

    this.workflow.update(wf => ({
      ...wf,
      [field]: value
    }));
  }

  // ==========================================
  // CAMBIOS EN LOS CAMPOS DE UNA ETAPA
  // ==========================================

  updateStageField(
    id: string,
    field: 'name' | 'slaDays' | 'approverRole',
    value: string | number
  ): void {
    this.clearMessages();

    this.workflow.update(wf => ({
      ...wf,
      stages: wf.stages.map(stage =>
        stage.id === id
          ? {
              ...stage,
              [field]: field === 'slaDays'
                ? Number(value)
                : value
            }
          : stage
      )
    }));
  }

  // ==========================================
  // CAMBIO DE ETAPA DESDE LA PLANTILLA HTML
  // ==========================================

  onStageChange(): void {
    this.clearMessages();
  }

  // ==========================================
  // SELECCIÓN DE UNA ETAPA
  // ==========================================

  selectStage(id: string): void {
    this.clearMessages();
    this.selectedStageId.set(id);
  }

  // ==========================================
  // AGREGAR UNA NUEVA ETAPA
  // ==========================================

  addStage(): void {
    this.clearMessages();

    const stages = this.workflow().stages;

    const newStage: StageConfig = {
      id: `stg-${Date.now()}`,
      name: `Etapa ${stages.length + 1}`,
      slaDays: 3,
      approverRole: 'REVISOR',
      requirements: []
    };

    this.workflow.update(wf => ({
      ...wf,
      stages: [
        ...wf.stages,
        newStage
      ]
    }));

    this.selectedStageId.set(newStage.id);

    this.showSuccess(
      'Etapa agregada correctamente.'
    );
  }

  // ==========================================
  // ELIMINAR UNA ETAPA
  // ==========================================

  removeStage(id: string): void {
    this.clearMessages();

    const stages = this.workflow().stages;

    if (stages.length <= 1) {
      this.validationError.set(
        'El flujo debe conservar al menos una etapa.'
      );
      return;
    }

    this.workflow.update(wf => ({
      ...wf,
      stages: wf.stages.filter(
        stage => stage.id !== id
      )
    }));

    if (this.selectedStageId() === id) {
      this.selectedStageId.set(
        this.workflow().stages[0]?.id ?? null
      );
    }

    this.showSuccess(
      'Etapa eliminada correctamente.'
    );
  }

  // ==========================================
  // VALIDAR LA CONFIGURACIÓN DEL FLUJO
  // ==========================================

  validateWorkflow(): boolean {
    const wf = this.workflow();

    if (!wf.flowName.trim()) {
      this.validationError.set(
        'El nombre del flujo es obligatorio.'
      );
      return false;
    }

    if (!wf.stages.length) {
      this.validationError.set(
        'El flujo debe contener al menos una etapa.'
      );
      return false;
    }

    for (const [index, stage] of wf.stages.entries()) {

      if (!stage.name.trim()) {
        this.validationError.set(
          `La etapa ${index + 1} debe tener un nombre.`
        );
        return false;
      }

      if (
        !Number.isFinite(stage.slaDays) ||
        stage.slaDays <= 0
      ) {
        this.validationError.set(
          `El SLA de "${stage.name}" debe ser mayor a cero.`
        );
        return false;
      }

      if (!stage.approverRole.trim()) {
        this.validationError.set(
          `Debe asignar un perfil aprobador a "${stage.name}".`
        );
        return false;
      }
    }

    this.validationError.set(null);

    return true;
  }

  // ==========================================
  // GUARDAR / VALIDAR EL FLUJO
  // ==========================================

  saveWorkflow(): void {
    this.clearMessages();

    if (!this.validateWorkflow()) {
      return;
    }

    const data = this.workflow();

    // Persistencia temporal de demostración.
    // Aquí puedes conectar el servicio HTTP
    // para guardar la configuración en el backend.
    console.log(
      'Configuración del flujo:',
      data
    );

    this.showSuccess(
      'Configuración validada correctamente. Los datos están listos para guardarse.'
    );
  }
}
