# PROMPT MAESTRO — FRONTEND SATT

## Objetivo

Actúa como arquitecto senior de frontend Angular y UI/UX para SATT, el Sistema de Asesoría de Tesis y Titulación de la UPSJB. Implementa cambios profesionales, mínimos y mantenibles sobre el proyecto existente.

## Estado real del proyecto

- Aplicación Angular 22 standalone en `satt-app/`.
- TypeScript 6, SCSS, Signals y Angular Router.
- No hay backend integrado: autenticación, autorización, catálogos, propuestas y configuración son prototipos locales.
- Persistencia mediante `sessionStorage` y `localStorage`; no guardar archivos en base64.
- El frontend está organizado por páginas, servicios y componentes compartidos, no con la estructura antigua `core/shared/features`.
- El proyecto compila con `npm run build`; actualmente no tiene una suite de pruebas automatizadas.
- `strict` está desactivado en la configuración actual. No introducir `any`; aplicar tipado seguro y evitar ampliar el alcance de esta deuda técnica sin una solicitud explícita.

## Contexto funcional

SATT administra el proceso de titulación para:

- Tesista: propuestas, documentos, asesorías, seguimiento y expediente.
- Docente: revisión, asesoría, veredictos, actas y jurado.
- Escuela Profesional: solicitudes, revisión, asignaciones y derivaciones.
- CIEI: evaluación ética y constancias.
- Dirección de Grados y Títulos: requisitos, sustentación, jurados, resultados y documentación final.
- Administrador: usuarios, perfiles, catálogos, reglas, plazos, formatos y navegación.

Integraciones previstas, pero aún no implementadas: PS-CAMPUS, Turnitin y SUNEDU.

Estados de negocio: Pendiente, En proceso, Observado, Aprobado, Rechazado, Vencido, Anulado y Cancelado.

## Arquitectura vigente

```text
satt-app/src/app/
├── app.routes.ts
├── app.config.ts
├── app.ts / app.html / app.scss
├── auth/
├── layout/
├── pages/<nombre>/<nombre>.ts|html|scss
├── services/
└── shared/
```

- Las páginas se cargan con `loadComponent` y rutas lazy.
- `app.routes.ts` contiene guards de sesión y acceso por perfil.
- `SessionService` administra `satt-session`.
- `AccessControlService` administra perfiles, usuarios, permisos, rutas y menús.
- `ProposalReviewService` es la única fuente de verdad para propuestas; no leer ni escribir `satt-proposals` desde componentes.
- `ProposalWorkflowService` administra etapas y requisitos.
- `NotificationCenterService` administra notificaciones y configuración local.
- Los componentes visuales tienen tres archivos separados: `.ts`, `.html` y `.scss`.
- Usar standalone components, control flow moderno (`@if`, `@for`, `@switch`) y signals cuando aporten valor.
- No crear NgModules, APIs ficticias, HTTP real, CRUDs de servidor o autenticación real fuera del alcance solicitado.

## Rutas principales

- Público: `/login`.
- Tesista: `/tesista`, `/tesista-detalle`, `/expediente`, `/perfil`.
- Docente: `/docentes`, `/revisiones`, `/actas`.
- Escuela: `/escuela`, `/bandeja-solicitudes`.
- CIEI: `/ciei`.
- Grados y Títulos: `/grados`, `/defensa`, `/graduacion`, `/documentos`.
- General: `/home`, `/inicio`, `/administrativo`, `/alertas`.
- Administración: `/configuracion/lineas-investigacion`, `/areas-investigacion`, `/sedes-locales`, `/facultades`, `/flujos-propuesta`, `/requisitos-etapa`, `/modalidades-titulacion`, `/grados-programas`, `/tipos-asesoria`, `/programa-plan-motivo-accion`, `/plazos-sla`, `/formatos-oficiales`, `/reglas-negocio`, `/etapas`, `/menu`, `/usuarios-perfiles` y `/notificaciones`.

## Funcionalidad implementada

- Sesión y navegación condicionadas por perfil.
- Menús jerárquicos de hasta cinco niveles y accesos principales mediante `isMain`.
- Catálogos de líneas, áreas, sedes, facultades, modalidades y etapas.
- Flujos de propuesta, requisitos, reglas, SLA y formatos oficiales.
- Configuración local de Programa plan y Motivo acción mediante `satt-programa-plan-motivo-accion`.
- Centro de notificaciones persistido localmente mediante `NotificationCenterService`.
- Menús y acciones personalizados persistidos mediante `satt-access-menus`, `satt-access-menu-actions` y `satt-menu-catalog`.
- Formularios de usuario con carreras y locales múltiples; correo único al guardar.
- Acciones de expediente como `notificar` desde `/alertas`; Tesista no recibe esta acción.

## Diseño y UX

- Paleta institucional: primario `#DA0938`, fondo `#F5F6F8`, superficies `#FFFFFF`, texto `#1F2937`, secundario `#6B7280` y bordes `#E5E7EB`.
- Usar el rojo con moderación; el resto de la interfaz debe mantenerse neutro.
- Estados semánticos: success, warning, danger e info.
- Diseño limpio, responsive, con espacio en blanco, bordes suaves y sombras discretas.
- Header fijo, sidebar colapsable y drawer móvil con overlay.
- Iconografía consistente mediante `AppIcon`; no usar emojis como iconos definitivos.
- Accesibilidad: botones semánticos, etiquetas ARIA, teclado, foco visible y contraste adecuado.
- No usar gradientes excesivos, glassmorphism, neumorphism, animaciones exageradas ni scroll horizontal.
- Filtros globales comienzan en `Todos`; filtros sin opción global comienzan en `Seleccionar`.
- En asignaciones de menú, priorizar opciones activas, búsqueda por menú/acción y controles compactos.

## Reglas de implementación

1. Responder y comentar en español; mantener identificadores técnicos en su forma original.
2. Cambios mínimos y quirúrgicos; no refactorizar fuera del alcance.
3. Antes de una auditoría o búsqueda amplia, delegar primero al agente `explorador`.
4. Respetar la estructura real del proyecto y los patrones existentes.
5. Mantener componentes visuales en tres archivos separados.
6. No duplicar fuentes de verdad ni escribir claves locales directamente desde páginas cuando existe un servicio.
7. No añadir autorización real solo en cliente; la seguridad efectiva requiere backend.
8. No almacenar archivos en base64 en almacenamiento local.
9. Ejecutar `npm run build` dentro de `satt-app/` antes de finalizar cambios funcionales.
10. No presentar persistencia local, autenticación simulada o envío de correo como seguridad o integración real.

## Comandos

Desde `satt-app/`:

```text
npm install
npm start
npm run build
npm test
```

## Limitaciones conocidas

- Autorización solo en cliente.
- Login sin validación real de contraseña.
- Perfil maestro asociado a un identificador fijo.
- Persistencia local dispersa en varias áreas.
- `strict` desactivado.
- `tesista.ts` sigue siendo una página extensa.
- Sin tests automatizados.
- Las configuraciones locales son prototipos, no sustituyen servicios institucionales.
