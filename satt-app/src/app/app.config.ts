import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideHttpButtonsRepository } from './services/buttons.service';
import { provideHttpDesignationsRepository } from './services/designation.service';
import { provideHttpExpedienteStatusesRepository } from './services/expediente-status.service';
import { provideHttpAmendmentsRepository } from './services/enmienda.service';
import { provideHttpFundingSourcesRepository } from './services/fuente-financiamiento.service';
import { provideHttpOdsRepository } from './services/ods.service';
import { provideHttpStageConfigurationsRepository } from './services/stage-configuration.service';
import { provideHttpTeacherRolesRepository } from './services/rol-docente.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes),
    provideHttpButtonsRepository('http://localhost:5292/api/Boton'),
    provideHttpTeacherRolesRepository('http://localhost:5292/api/RolDocente'),
    provideHttpDesignationsRepository('http://localhost:5292/api/Designacion'),
    provideHttpExpedienteStatusesRepository('http://localhost:5292/api/EstadoExpediente'),
    provideHttpOdsRepository('http://localhost:5292/api/Ods'),
    provideHttpStageConfigurationsRepository('http://localhost:5292/api/ConfigEtapa'),
    provideHttpFundingSourcesRepository('http://localhost:5292/api/FuenteFinanciamiento'),
    provideHttpAmendmentsRepository('http://localhost:5292/api/TipoEnmienda')
  ]
};
