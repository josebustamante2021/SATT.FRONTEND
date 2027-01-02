# Complemento del prompt maestro de SATT

Este archivo complementa [`promt-front.md`](./promt-front.md); no lo sustituye ni altera su estructura base. Mantén las decisiones arquitectónicas y visuales del prompt maestro, salvo donde este complemento describa el estado real vigente. Mapa de rutas, servicios y reglas de negocio: [`AGENTS.md`](./AGENTS.md). Cómo trabajar en el repo: [`CLAUDE.md`](./CLAUDE.md).

## Estado técnico y estructura real

- La aplicación vive en `satt-app/` y usa Angular standalone, TypeScript y SCSS. No migres a otra arquitectura, framework o lenguaje.
- Estructura bajo `satt-app/src/app/`: `auth/`, `layout/`, `shared/`, `services/` y `pages/`. Rutas en `app.routes.ts`; no asumas una estructura `core/shared/features`.
- El estado de prototipo se conserva en signals y almacenamiento local mediante los servicios existentes. No agregues backend, autenticación real ni integraciones externas sin solicitud explícita.
- Excepción ya autorizada: `/configuracion/sedes-locales` lee y guarda sedes/campus en `http://localhost:5292/api/SedeCampus` mediante `SedeCampusService` (crear, editar, inactivar y activar); inactivar deja el registro inactivo. `/configuracion/sedes-filiales` redirige a esta pantalla.
- Excepción ya autorizada: `/configuracion/facultades` consulta `GET http://localhost:5292/api/Facultad` y `GET http://localhost:5292/api/Programa` (carreras enlazadas por `idFacultad`) mediante `services/facultad.service.ts`; es de solo consulta.
- Excepción ya autorizada: `/configuracion/programa-plan-motivo-accion` consulta `GET http://localhost:5292/api/ProgramaPlanMotivoAccion` mediante `services/program-plan-catalog.service.ts` y permite activar con `PUT` e inactivar lógicamente con `DELETE`; inactivar abre un popup de confirmación. También alimenta Tipos de asesoría y Requisitos y reglas por etapa.
- Excepción ya autorizada: el catálogo de menús (`/configuracion/menu`, barra lateral y permisos) lee y guarda en `http://localhost:5292/api/Menu` mediante `AccessControlService`.
- Excepción ya autorizada: `/configuracion/notificaciones` lee y guarda notificaciones (`/api/ConfigNotificacion`), destinatarios (`/api/config-notif-dest`), reglas (`/api/config-notif-regla`), programación (`/api/config-notif-program`) y cuenta de salida (`/api/config-general-notif`) mediante `NotificationCenterService`; anular deja la notificación inactiva.
- Excepción ya autorizada: `/configuracion/requisitos` lee y guarda el catálogo de requisitos en `http://localhost:5292/api/Requisito` (campos del formato, botones y notificaciones incluidos) mediante `RequirementCatalogService`; anular deja el requisito inactivo.
- Excepción ya autorizada: `/configuracion/etapas` y `/configuracion/modalidades-titulacion` leen y guardan modalidades (`/api/ModalidadTitulacion`) y etapas (`/api/Etapa`) mediante `ProposalWorkflowService`; inactivar deja el registro inactivo. Los ids son los de la base y los del prototipo local se traducen con `resolveStageId`/`resolveModalityId`.
- Excepción ya autorizada: `/configuracion/estados-expediente` lee y guarda en `http://localhost:5292/api/EstadoExpediente` (tabla `ESTADO_EXPEDIENTE`, la misma que usan los expedientes, con sus etapas en `ESTADO_EXPEDIENTE_ETAPA`) mediante `provideHttpExpedienteStatusesRepository`; anular marca `ANULADO` y deja el estado inactivo.
- Excepción ya autorizada: `/configuracion/designacion` y `/configuracion/rol-docente` leen y guardan en `http://localhost:5292/api/Designacion` (con `POST /api/Designacion/{id}/asignaciones` para las propuestas asignadas desde la bandeja) y `http://localhost:5292/api/RolDocente`; la búsqueda de docentes usa `/api/Docente`. Inactivar o «Eliminar» deja el registro inactivo.
- Excepción ya autorizada: `/configuracion/reglas-negocio` lee y guarda las políticas docentes (Permitido/Prohibido) en `http://localhost:5292/api/PoliticaDocente` y los tipos de asesoría en `http://localhost:5292/api/TipoAsesoria` (con programas plan y motivos acción) mediante `SystemRulesConfigService`; anular deja el tipo inactivo.
- Excepción ya autorizada: `/configuracion/etapas-reglas` lee y guarda la configuración por etapa en `http://localhost:5292/api/ConfigEtapa` mediante `StageConfigurationsService` (`provideHttpStageConfigurationsRepository`); la etapa es su `ID_ETAPA` y las carreras y los locales salen de `/api/Programa` y `/api/SedeCampus`.
- Excepción ya autorizada: `/configuracion/lineas-investigacion` y `/configuracion/areas-investigacion` leen y guardan líneas (`/api/LineaInvestigacion`, con N categorizaciones) y áreas (`/api/AreaInvestigacion`) mediante `ResearchLineService`; local y facultad salen de `/api/SedeCampus` y `/api/Facultad`. Eliminar una línea o inactivar un área deja el registro inactivo; las líneas inactivas se reactivan con «Activar».
- Excepción ya autorizada: `/configuracion/ods`, `/configuracion/fuentes-financiamiento` y `/configuracion/enmiendas` leen y guardan en `http://localhost:5292/api/Ods`, `http://localhost:5292/api/FuenteFinanciamiento` y `http://localhost:5292/api/TipoEnmienda` (tipos de enmienda) mediante `provideHttpOdsRepository`, `provideHttpFundingSourcesRepository` y `provideHttpAmendmentsRepository`; «Eliminar» e inactivar dejan el registro inactivo.
- Excepción ya autorizada: `/bandeja-solicitudes` y el registro de `/tesista` leen y guardan expedientes en SATT.API mediante `ProposalReviewService` y `ExpedienteApiService`: `/api/Expediente` (alta, etapa vigente y del revisor con `PUT /api/Expediente/{id}/etapa`), `/api/Revision` (veredicto), `/api/Tesista` (alta si falta) y `/api/EstadoExpediente`; la inscripción usa `/api/Ods`, `/api/FuenteFinanciamiento`, `/api/ModalidadTitulacion` y `/api/LineaInvestigacion`. Borradores y documentos siguen en la copia local `satt-proposals`, solo a través de `ProposalReviewService`.
- Excepción ya autorizada: `/documentos` consulta `GET http://localhost:5292/api/Documento` y `GET http://localhost:5292/api/DocumentoVersion` mediante `services/documento.service.ts`; es de solo consulta (sin carga de archivos ni firma digital).
- Excepción ya autorizada: `/configuracion/usuarios-perfiles` lee y guarda perfiles (`/api/Rol`), usuarios (`/api/Usuario`, `/api/UsuarioRol`, `/api/UsuarioCampus`), menús por perfil (`/api/MenuRol`) y acciones (`/api/RolBoton` con `IDMENU`) mediante `AccessControlService`; las carreras y locales del formulario de usuario salen de `/api/Programa` y `/api/SedeCampus`. Eliminar un perfil o usuario lo inactiva; inactivar un perfil o usuario desde la grilla solicita confirmación con un popup.

## Lineamientos visuales y de UX

- Primario `#ff0a41` combinado con tonalidades de azul en fondos, bordes, chips, foco y estados secundarios; nunca una interfaz solo roja y blanca. Diseño minimalista y responsive.
- Tablas paginadas con columna `N°`, búsqueda/filtros y acciones visibles en cada fila. Los textos y la disponibilidad de las acciones se leen del catálogo de `/configuracion/botones` (por descripción) cuando la pantalla lo soporta.
- Desplegables sin opción global: `Seleccionar`, sin preseleccionar el primer dato. Filtros con opción global: `Todos`/`Todas`. Usa `[selected]` por opción en `<select>` generados con `@for`.
- Selección 1..N con chips (`aria-pressed`) y validación explícita de «al menos uno»; al editar se precargan los valores asociados.
- Formularios completos en una sola pantalla o modal: todos los controles con estilo propio (inputs, selects, casillas, chips, botones), errores por campo (borde `#ff0a41`, mensaje bajo el campo, `aria-invalid`), `novalidate`, foco visible azul y estado deshabilitado.
- No mostrar campos internos de seguridad ni metadatos de auditoría en formularios o tablas. No inventes campos ni reincorpores elementos retirados.
- Componentes visuales con `.ts`, `.html` y `.scss` separados, standalone y control flow moderno. Prefiere variables/custom properties en SCSS nuevo.

## Patrones de pantalla acordados (mantenimientos)

- **Etapas y modalidades** (`/configuracion/etapas` y `/configuracion/modalidades-titulacion`, misma página): vista unificada. Modalidades con N° y paginación; cada una se expande para ver sus etapas con orden, estado y acciones. Alta de etapa con chips de N modalidades; edición con `Seleccionar` y orden. No navegar a subpantallas para administrar modalidades.
- **Estados de expediente** (`/configuracion/estados-expediente`): Descripción, 1..N modalidades, 1..N etapas (agrupadas por modalidad, con «seleccionar todas»), Orden y Estado en una sola pantalla; tabla con modalidades y etapas por fila; filtros de Modalidad, Etapa y Estado.
- **Requisitos** (`/configuracion/requisitos`): campos vigentes: Requisito, Etapa, Responsable, Tipo de cumplimiento, Obligatoriedad, `ES FORMATO`, SLA y unidad, Autorizar desbloqueo, Botones y Notificaciones. Retirados: Descripción, Fecha base del control, Formato oficial, Nombre de formato y Configurar plantilla.
  - `ES FORMATO` se resuelve en **Mapeo de datos**: campos que se completan automáticamente (nombre del campo + dato del sistema) y **vista previa** del formato.
  - Autorizar desbloqueo: búsqueda y selección de usuarios activos, placeholder `Seleccionar`.
  - Código del concepto: solo con Pago **y** tipo de asesoría asociado; se oculta y limpia si no aplica.
  - Botones: vinculados al catálogo activo de `/configuracion/botones`.
- **Designación** (`/configuracion/designacion`): solo los campos y acciones vigentes en el código (docente, motivo, CIEI de solo lectura, fechas; Ver detalles, Modificar, Anular/Activar; columna Propuestas asignadas). Sin expediente en el formulario; las propuestas se asignan desde la bandeja a docentes ya registrados.
- **Botones** (`/configuracion/botones`): tabla con N°, Descripción y Estado; búsqueda/filtro; crear, modificar, eliminar confirmado y anular/reactivar. Usa `ButtonsService`/`ButtonsRepository` con `provideHttpButtonsRepository('http://localhost:5292/api/Boton')` (SATT.API); Inactivar/Activar cambia `ACTIVO`, mientras «Eliminar» marca `ANULADO = 1` sin modificar `ACTIVO`. Sin auditoría ni campos no documentados.
- **Flujos de propuesta** (`/configuracion/flujos-propuesta`): vista de solo lectura del flujo por modalidad (etapas en orden y, por etapa, perfiles, requisitos, SLA y responsable) con datos de `/api/ModalidadTitulacion`, `/api/Etapa` y `/api/ConfigEtapa`; se edita en Etapas y en Requisitos y reglas por etapa. No crear tablas ni formularios propios de flujo.
- Otros mantenimientos vigentes: `/configuracion/notificaciones` (eventos, plantillas, variables y destinatarios guardados en SATT.API; el envío real de correo aún no existe), `/configuracion/reglas-negocio` (Políticas docentes, guardadas en SATT.API), `/configuracion/tipos-asesoria` (misma página en modo Tipos de asesoría, guardados en SATT.API), `/configuracion/etapas-reglas?stage=<id>`.
- `/configuracion/tipos-asesoria` abre el mantenimiento de tipos de asesoría (ya no redirige a Designación); alta y edición se presentan en un popup adaptable, separado de la tabla. El formulario incluye «Por única vez», «Genera pago» y el formato requerido (tipos de documento de `/api/TipoDocumento`; desplegable opcional de formatos oficiales); el catálogo (`SystemRulesConfigService`) sigue proporcionando los conceptos de pago que usan los requisitos.
- Retirados, no restaurar: `/configuracion/grados-programas`, `/configuracion/plazos-sla` y las pantallas por rol (`/docentes`, `/grados`, `/ciei`, `/actas`, etc.). El mantenimiento de formatos oficiales ya no está en navegación (`/configuracion/formatos-oficiales` redirige a Requisitos).

## Menú, perfiles y datos heredados

- Toda acción de interfaz que inactiva un registro abre un popup que muestra el nombre del registro y ofrece `Cancelar` e `Inactivar`.

- Administrator conserva acceso explícito a los mantenimientos administrativos activos y a sus acciones configuradas. Tesista conserva solo su navegación funcional: sin accesos administrativos ni configuración de notificaciones.
- `Eliminar` e `Inactivar` son permisos distintos. Las acciones del tab «Menú y acciones» solo se ofrecen si su botón existe y está activo en `/configuracion/botones`.
- La jerarquía, los permisos y la navegación se mantienen sincronizados mediante los servicios existentes. Respeta `parentId`, los datos históricos normalizados y la agrupación por sección; la barra lateral usa una sola sección «GESTIÓN» más Configuración para Administrator.
- El catálogo de `/configuracion/menu` vive en SATT.API (`/api/Menu`, tabla `MENU`) y se sincroniza desde `AccessControlService` (IDs `ID_MENU` como cadenas, `Mis propuestas` como `PRINCIPAL`, query params dentro de `RUTA` con máximo 100 caracteres, `Sección` como metadato local). «Eliminar» un menú guardado lo inactiva.
- `access-control.service.ts` limpia rutas retiradas de catálogos, menús y acciones guardados localmente; conserva esta limpieza.
- Los datos guardados con modelos anteriores se migran al leerlos; no los descartes. Los catálogos que ya viven en SATT.API (requisitos, menús, perfiles, botones, notificaciones, modalidades y etapas, configuración por etapa, estados de expediente, designaciones, roles docentes, políticas docentes, tipos de asesoría, áreas y líneas de investigación, sedes y locales, ODS, fuentes de financiamiento y tipos de enmienda) se leen de la base y descartan su copia local.
- Las configuraciones locales son un prototipo, no una frontera de seguridad ni una entrega efectiva de correo.

## Cambios y validación

- Cambios acotados, siguiendo patrones y tipos existentes; sin refactorizaciones no solicitadas.
- Ejecuta `npm run build` desde `satt-app/` y declara explícitamente lo que no pudiste probar.
- Si el cambio altera una pantalla o regla descrita aquí o en `AGENTS.md`, actualiza ambos documentos.

## Plantillas de instrucciones para pedir cambios

Usa estas plantillas al delegar o redactar un pedido de frontend; adáptalas sin añadir requisitos no solicitados.

**Modificar un mantenimiento existente**
> Revisa primero `/configuracion/<ruta>` (HTML, TS, SCSS, modelo y servicio) y delega la exploración amplia al `explorador`. Lista campos, columnas y acciones tal como están hoy; señala inconsistencias; resume los ajustes y luego aplícalos sin reincorporar elementos retirados. Mantén `#ff0a41` con azules, tabla paginada con `N°`, `Seleccionar` en desplegables, sin auditoría/seguridad. Valida con `npm run build`.

**Selección 1..N en un formulario**
> Permite elegir 1 o N de <entidad> con chips, exige al menos uno con mensaje bajo el campo, precarga lo asociado al editar y guarda en la misma pantalla. Conserva ids de catálogos existentes sin duplicarlos y migra los datos guardados.

**Retirar un campo**
> Retira <campo> del formulario, tabla, búsqueda, detalle y validaciones. Revisa consumidores externos; si algo aún lo lee, déjalo opcional en el modelo. No lo reincorpores en cambios posteriores.

**Vincular con el catálogo de botones**
> Muestra los botones activos de `/configuracion/botones`, permite asociarlos por id y resuélvelos por descripción para texto y disponibilidad de acciones; ignora ids que ya no existan.
