# AGENTS.md — SATT (Sistema de Asesoría de Tesis y Titulación, UPSJB)

**Todo agente debe leer este archivo y `promt-front.md` al iniciar cada mensaje/tarea.**

## Proyecto
- App Angular standalone en `satt-app/` (Angular 22, TypeScript 6, SCSS y signals). Sin backend: estado en signals, `sessionStorage` y `localStorage`.
- Diseño funcional: `docs/satt-review-advising-jury-design.md`. Diseño visual y reglas de frontend: `promt-front.md`.
- Perfiles: Tesista, Docente (revisor/asesor/jurado), Escuela Profesional, CIEI, Dirección de Grados y Títulos, Administrador.

## Mapa real del proyecto (`satt-app/src/app/`)
La estructura real NO es la `core/shared/features` de `promt-front.md`; usa esta:
- `app.routes.ts` — rutas lazy (`loadComponent`) y guards (`guestsOnly` y guards por perfil/permiso). `app.config.ts`, `app.ts/.html/.scss` — raíz.
- `auth/` — `session.service.ts` (sesión en `sessionStorage` `satt-session`), `profile-options.ts`.
- `layout/` — `app-header`, `app-sidebar`, `app-notificacion`.
- `shared/` — `app-icon.ts`, `module-page.ts`, `profile-navigation.ts`.
- `services/` — `access-control` (perfiles, usuarios, permisos), `proposal-review` (propuestas, clave `satt-proposals`), `proposal-workflow` (flujos/etapas), `research-catalog` (líneas/áreas), `academic-structure` (facultades/sedes), `system-rules-config` (reglas/plazos), `notification-center` (notificaciones y configuración local).
- `pages/<nombre>/<nombre>.ts` — una página por ruta. Estilos globales: `src/styles.scss`.

### Rutas → página
- Público: `/login` → `pages/login`.
- Por perfil: `/tesista`, `/tesista-detalle`, `/expediente` → tesista; `/docentes`, `/revisiones`, `/actas` → docente; `/escuela`, `/bandeja-solicitudes` → escuela; `/ciei` → CIEI; `/grados`, `/defensa`, `/graduacion`, `/documentos` → grados y títulos; `/administrativo`, `/home`, `/inicio`, `/perfil`, `/alertas`.
- Administración (`/configuracion/...`): `lineas-investigacion`, `areas-investigacion`, `sedes-locales`, `facultades`, `flujos-propuesta`, `requisitos-etapa`, `modalidades-titulacion`, `grados-programas`, `tipos-asesoria`, `programa-plan-motivo-accion`, `plazos-sla`, `formatos-oficiales`, `reglas-negocio`, `etapas`, `menu`, `usuarios-perfiles`, `notificaciones`. Páginas en `pages/configuracion*`.
- Dónde tocar según la tarea: menú/permisos → `access-control.service.ts` + `profile-navigation.ts`; flujo de propuestas → `proposal-review.service.ts` + `proposal-workflow.service.ts`; login/sesión → `pages/login` + `auth/session.service.ts`.

## Comandos (dentro de `satt-app/`)
`npm install` · `npm start` · `npm run build` · `npm test`

## Reglas
1. Idioma: responder y comentar en español; identificadores de código en su forma original.
2. Auditorías o búsquedas amplias: delegar primero al subagente `explorador` (Haiku, solo lectura) antes de leer archivos grandes.
3. Cambios mínimos y quirúrgicos; no refactorizar fuera de lo pedido.
4. Componentes visuales: siempre tres archivos (`.ts`, `.html`, `.scss`); nada de `template:`/`styles:` inline.
5. Standalone components, control flow `@if/@for/@switch`, sin NgModules nuevos, sin `any` nuevos.
6. Una sola fuente de verdad para propuestas: `ProposalReviewService`. No leer/escribir `satt-proposals` directamente desde componentes.
7. No guardar archivos en base64 en `sessionStorage`/`localStorage`.
8. No añadir autorización nueva solo en cliente; la seguridad real requiere backend.
9. Verificar con `npm run build` antes de dar un cambio por terminado.

## Problemas conocidos (auditoría del `explorador`)
Autorización solo en cliente, login sin validar contraseña, perfil maestro por id fijo, persistencia local distribuida, `strict` desactivado, `tesista.ts` sigue siendo una página extensa y no hay tests automatizados.

## Cambios funcionales añadidos
- `pages/configuracion-programa-plan/` mantiene localmente los códigos/descripciones de Programa plan y Motivo acción; ruta `/configuracion/programa-plan-motivo-accion`, CRUD simulado por `localStorage` (`satt-programa-plan-motivo-accion`).
- `services/notification-center.service.ts` es la fuente compartida del centro de notificaciones, leído/no leído y configuración persistida localmente. El envío de correo no está conectado a backend.
- `access-control.service.ts` incorpora notificación por expediente como acción `notificar` de `/alertas`; Tesista no recibe esa acción. Menús personalizados se guardan en `satt-access-menus`, acciones en `satt-access-menu-actions`, catálogo en `satt-menu-catalog`.
- Navegación Tesista: `Inicio` usa `/tesista?section=home` y `Mis propuestas` usa `/tesista?section=propuestas` como hijo del menú de titulación. El menú admite niveles anidados (máximo cinco) y `isMain` marca accesos principales.
- Los formularios de usuario admiten carreras/locales múltiples; el correo es único al guardar. Los datos y permisos siguen siendo simulados en navegador hasta integrar servicios institucionales.

## Lineamientos añadidos
- Los filtros con opción global deben iniciar en `Todos`; filtros sin opción global deben iniciar en `Seleccionar` y no seleccionar automáticamente el primer dato.
- En asignaciones de menú, priorizar opciones activas, búsqueda por menú/acción y controles compactos por sección.
- Las configuraciones locales de notificaciones y catálogos son prototipos de persistencia; no equivalen a seguridad de servidor ni a entrega real de correo.
