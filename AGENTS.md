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
- `services/` — `access-control` (perfiles, usuarios, permisos), `proposal-review` (propuestas, clave `satt-proposals`), `proposal-workflow` (flujos/etapas), `research-catalog` (líneas/áreas), `academic-structure` (facultades/sedes), `system-rules-config` (reglas/plazos), `notification-center` (notificaciones y configuración local), `program-plan-catalog` (Programa plan y Motivo acción).
- `pages/<nombre>/<nombre>.ts` — una página por ruta. Estilos globales: `src/styles.scss`.

### Rutas → página
- Público: `/login` → `pages/login`.
- Por perfil: `/tesista`, `/tesista-detalle`, `/expediente` → tesista; `/docentes`, `/revisiones`, `/actas` → docente; `/escuela`, `/bandeja-solicitudes` → escuela; `/ciei` → CIEI; `/grados`, `/defensa`, `/graduacion`, `/documentos` → grados y títulos; `/administrativo`, `/home`, `/inicio`, `/perfil`, `/alertas`.
- Administración (`/configuracion/...`): `lineas-investigacion`, `areas-investigacion`, `sedes-locales`, `facultades`, `flujos-propuesta`, `requisitos`, `modalidades-titulacion`, `grados-programas`, `tipos-asesoria`, `programa-plan-motivo-accion`, `plazos-sla`, `reglas-negocio`, `etapas`, `menu`, `usuarios-perfiles`, `notificaciones`. `/configuracion/requisitos-etapa` y `/configuracion/formatos-oficiales` redirigen a `/configuracion/requisitos`.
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
- La navegación admite hasta cinco niveles. Los tipos `Menú principal`/`Submenú` y el nivel se administran por separado; al editar se conserva el tipo registrado y se puede cambiar el menú padre.
- La sección `Configuración` incluye el agrupador `Académico`, con `Sede y locales` y `Facultades y carreras`. El catálogo normaliza automáticamente padres e IDs heredados.
- `configuracion-menu` guarda el padre mediante `parentId`; al editar se resuelve el ID aunque el registro antiguo solo tenga `parentPath`, se precarga nivel/tipo y se cargan opciones antes de asignar el formulario. No usar `parentPath` como valor de selección.
- `Programa plan / Motivo acción` se visualiza bajo `Académico` en menú, catálogo y permisos. La normalización de catálogo actualiza jerarquía y revisión para evitar datos cacheados.
- `Mis propuestas` es un submenú de `Inicio` dentro de `MI TITULACIÓN` para Tesista y debe mantenerse sincronizado en menú y permisos.
- El tab `Menú y acciones` lista únicamente menús activos después de ejecutar una búsqueda. Agrupa por sección y jerarquía, permite asignación por sección y controla acciones por perfil.
- Administrator conserva asignaciones explícitas de menú y acciones. `Configuración` y `Académico` se presentan al mismo nivel dentro de la sección Configuración; sus submenús se agrupan jerárquicamente.
- En `Perfiles` y `Usuarios` existe N°, paginación y acciones de estado. Perfiles incorpora `Inactivar` sin eliminar el registro.
- Los usuarios se crean con correo único. `Copiar permisos` copia perfil, carreras y locales; si el correo destino ya existe, abre el usuario existente para edición.
- Tipos de asesoría usa `Código de ítem` como texto numérico, Programa plan y Motivo acción seleccionables en múltiples valores. El catálogo compartido usa `satt-programa-plan-motivo-accion`.
- El modal de notificaciones permite marcar cada aviso como leído/no leído; `Ver todas` navega a `/alertas`. Tesista no recibe acceso a configuración de notificaciones.
- El color primario vigente es `#ff0a41`; los fondos y estados secundarios deben incorporar tonos azules para evitar interfaces exclusivamente rojas y blancas.
- `/configuracion/requisitos` administra N°/Ítem, descripción, una de cinco etapas, responsable, obligatoriedad, cumplimiento (emisión automática, pago o documento), SLA, fecha base de pago, autorizador de desbloqueo y notificaciones asociadas.
- El N°/Ítem se genera automáticamente; el responsable se selecciona de perfiles creados; Autorizar desbloqueo busca usuarios con permiso; el formato usa nombre sincronizado y no editable.
- `Grados y programas` y `Plazos SLA` no se asocian en `/configuracion/requisitos`. La emisión automática carga el archivo por nombre, permite mapeo con vista previa y conserva el código GYT/INV en detalle/configuración.
- Emisión automática usa el catálogo de formatos oficiales como plantilla; Pago se vincula a `tipos-asesoria` sin fusionar ambos mantenimientos; Adjuntar documento exige carga del responsable.
- Los requisitos pueden asociarse a varias notificaciones configuradas en `/configuracion/notificaciones`. Los eventos incluyen generación, activación, cambio de estado, cumplimiento, alerta, vencimiento de SLA y desbloqueo.
- La configuración de notificaciones incluye cuenta de salida, nombre visible, respuesta, pie, variables dinámicas, destinatarios por rol y correos/listas adicionales. El envío real requiere backend; el frontend conserva la configuración local.

## Lineamientos añadidos
- Los filtros con opción global deben iniciar en `Todos`; filtros sin opción global deben iniciar en `Seleccionar` y no seleccionar automáticamente el primer dato.
- En asignaciones de menú, priorizar opciones activas, búsqueda por menú/acción y controles compactos por sección.
- Las configuraciones locales de notificaciones y catálogos son prototipos de persistencia; no equivalen a seguridad de servidor ni a entrega real de correo.
- Los filtros globales usan `Todos`/`Todas`; los selectores sin opción global usan `Seleccionar` y no preseleccionan el primer elemento.
