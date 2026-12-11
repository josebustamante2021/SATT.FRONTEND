# AGENTS.md â€” SATT (Sistema de AsesorÃ­a de Tesis y TitulaciÃ³n, UPSJB)

**Todo agente debe leer este archivo y `promt-front.md` al iniciar cada mensaje/tarea.**

## Proyecto
- App Angular standalone en `satt-app/` (Angular 22, TypeScript, SCSS, signals). Sin backend: estado en signals, `sessionStorage` y `localStorage`.
- DiseÃ±o funcional: `docs/satt-review-advising-jury-design.md`. DiseÃ±o visual y reglas de frontend: `promt-front.md`.
- Perfiles: Tesista, Docente (revisor/asesor/jurado), Escuela Profesional, CIEI, DirecciÃ³n de Grados y TÃ­tulos, Administrador.

## Mapa real del proyecto (`satt-app/src/app/`)
La estructura real NO es la `core/shared/features` de `promt-front.md`; usa esta:
- `app.routes.ts` â€” rutas lazy (`loadComponent`) y guards (`guestsOnly` y guards por perfil/permiso). `app.config.ts`, `app.ts/.html/.scss` â€” raÃ­z.
- `auth/` â€” `session.service.ts` (sesiÃ³n en `sessionStorage` `satt-session`), `profile-options.ts`.
- `layout/` â€” `app-header`, `app-sidebar`, `app-notificacion`.
- `shared/` â€” `app-icon.ts`, `module-page.ts`, `profile-navigation.ts`.
- `services/` â€” `access-control` (perfiles, usuarios, permisos), `proposal-review` (propuestas, clave `satt-proposals`), `proposal-workflow` (flujos/etapas), `research-catalog` (lÃ­neas/Ã¡reas), `academic-structure` (facultades/sedes), `system-rules-config` (reglas/plazos).
- `pages/<nombre>/<nombre>.ts` â€” una pÃ¡gina por ruta. Estilos globales: `src/styles.scss`.

### Rutas â†’ pÃ¡gina
- PÃºblico: `/login` â†’ `pages/login`.
- Por perfil: `/tesista`, `/tesista-detalle`, `/expediente` â†’ tesista; `/docentes`, `/revisiones`, `/actas` â†’ docente; `/escuela`, `/bandeja-solicitudes` â†’ escuela; `/ciei` â†’ CIEI; `/grados`, `/defensa`, `/graduacion`, `/documentos` â†’ grados y tÃ­tulos; `/administrativo`, `/home`, `/inicio`, `/perfil`, `/alertas`.
- AdministraciÃ³n (`/configuracion/...`): `lineas-investigacion`, `areas-investigacion`, `sedes-filiales`, `sedes-locales`, `facultades`, `flujos-propuesta`, `requisitos-etapa`, `modalidades-titulacion`, `grados-programas`, `tipos-asesoria`, `plazos-sla`, `formatos-oficiales`, `reglas-negocio`, `etapas`, `menu`, `menu-perfiles`, `usuarios-perfiles`, `notificaciones`. PÃ¡ginas en `pages/configuracion*`.
- DÃ³nde tocar segÃºn la tarea: menÃº/permisos â†’ `access-control.service.ts` + `profile-navigation.ts`; flujo de propuestas â†’ `proposal-review.service.ts` + `proposal-workflow.service.ts`; login/sesiÃ³n â†’ `pages/login` + `auth/session.service.ts`.

## Comandos (dentro de `satt-app/`)
`npm install` Â· `npm start` Â· `npm run build` Â· `npm test`

## Reglas
1. Idioma: responder y comentar en espaÃ±ol; identificadores de cÃ³digo en su forma original.
2. AuditorÃ­as o bÃºsquedas amplias: delegar primero al subagente `explorador` (Haiku, solo lectura) antes de leer archivos grandes.
3. Cambios mÃ­nimos y quirÃºrgicos; no refactorizar fuera de lo pedido.
4. Componentes visuales: siempre tres archivos (`.ts`, `.html`, `.scss`); nada de `template:`/`styles:` inline.
5. Standalone components, control flow `@if/@for/@switch`, sin NgModules nuevos, sin `any` nuevos.
6. Una sola fuente de verdad para propuestas: `ProposalReviewService`. No leer/escribir `satt-proposals` directamente desde componentes.
7. No guardar archivos en base64 en `sessionStorage`/`localStorage`.
8. No aÃ±adir autorizaciÃ³n nueva solo en cliente; la seguridad real requiere backend.
9. Verificar con `npm run build` antes de dar un cambio por terminado.

## Problemas conocidos (auditorÃ­a del `explorador`)
AutorizaciÃ³n solo en cliente, login sin validar contraseÃ±a, perfil maestro por id fijo, `satt-proposals` escrita por 4 mÃ³dulos, `strict` desactivado, `tesista.ts` (1770 lÃ­neas), carpeta `public` inexistente en `angular.json`, sin tests.

## Cambios funcionales añadidos
- `pages/configuracion-programa-plan/` mantiene localmente los códigos/descripciones de Programa plan y Motivo acción; ruta `/configuracion/programa-plan-motivo-accion`, CRUD simulado por `localStorage` (`satt-programa-plan-motivo-accion`).
- `services/notification-center.service.ts` es la fuente compartida del centro de notificaciones, leído/no leído y configuración persistida localmente. El envío de correo no está conectado a backend.
- `access-control.service.ts` incorpora notificación por expediente como acción `notificar` de `/alertas`; Tesista no recibe esa acción. Menús personalizados se guardan en `satt-access-menus`, acciones en `satt-access-menu-actions`, catálogo en `satt-menu-catalog`.
- Navegación Tesista: `Inicio` usa `/tesista?section=home` y `Mis propuestas` usa `/tesista?section=propuestas` como hijo del menú de titulación. El menú admite niveles anidados (máximo cinco) y `isMain` marca accesos principales.
- Los formularios de usuario admiten carreras/locales múltiples; el correo es único al guardar. Los datos y permisos siguen siendo simulados en navegador hasta integrar servicios institucionales.

## Lineamientos añadidos
- Los filtros con opción global deben iniciar en “Todos”; filtros sin opción global deben iniciar en “Seleccionar” y no seleccionar automáticamente el primer dato.
- En asignaciones de menú, priorizar opciones activas, búsqueda por menú/acción y controles compactos por sección.
- Las configuraciones locales de notificaciones y catálogos son prototipos de persistencia; no equivalen a seguridad de servidor ni a entrega real de correo.
