# Proyecto SATT

Aplicación Angular en `satt-app/` (Angular 22 standalone, TypeScript 6, SCSS, signals). Sin backend: estado en signals, `sessionStorage` y `localStorage`.

## Comandos (ejecutar dentro de `satt-app/`)
- Instalar: `npm install`
- Desarrollo: `npm start`
- Build: `npm run build`
- Tests: `npm test`

## Contexto obligatorio
@AGENTS.md
@promt-front.md
@promt-front-.md

Reparto de los documentos (no repetir contenido entre ellos):
- `AGENTS.md`: mapa real de rutas, servicios y reglas de negocio vigentes, estándares de interfaz y datos, estado de cada mantenimiento.
- `promt-front.md`: prompt maestro visual y de arquitectura (estructura original; no se reescribe).
- `promt-front-.md`: lineamientos de frontend vigentes y plantillas de instrucciones para pedir cambios.
- `CLAUDE.md` (este archivo): cómo trabajar en el repo. El estado funcional detallado vive en `AGENTS.md`.

## Cómo trabajar
1. **Antes de editar**: lee `.ts`, `.html`, `.scss`, el servicio/modelo y los consumidores externos de lo que vas a tocar. No inventes campos, rutas ni acciones; el código actual es la fuente de verdad.
2. **Exploración**: toda auditoría o búsqueda amplia se delega primero al subagente `explorador` (Haiku, solo lectura) antes de leer archivos grandes.
3. **Alcance**: cambios mínimos y quirúrgicos; no refactorices ni crees pantallas, archivos o dependencias no pedidos.
4. **Verificación**: `npm run build` dentro de `satt-app/` antes de dar un cambio por terminado; informa si algo no se pudo verificar (p. ej. no se probó en navegador).
5. **Documentación**: si un cambio altera una regla o pantalla descrita en `AGENTS.md`/`promt-front-.md`, actualízalos en la misma tarea. Si una instrucción del usuario contradice estos documentos, prevalece la instrucción del usuario.
6. Idioma: responde y comenta en español; identificadores de código en su forma original.

## Reglas de código
- Componentes visuales: tres archivos (`.ts`, `.html`, `.scss`), standalone, control flow `@if/@for/@switch`; sin `template:`/`styles:` inline, sin NgModules nuevos, sin `any` nuevos. No habilitar `strict` globalmente.
- Propuestas: única fuente `ProposalReviewService`; no leer/escribir `satt-proposals` desde componentes.
- No guardar archivos en base64 en almacenamiento local. No añadir autorización solo en cliente (la seguridad real requiere backend) ni llamadas HTTP reales sin solicitud.
- Mantenimientos: patrón DTOs + repositorio (mock `localStorage` / `provideHttp...Repository(endpoint)`); sin campos de auditoría ni seguridad; migrar datos guardados con modelos anteriores al leerlos.

## Interfaz
- Primario `#ff0a41` con tonalidades de azul; minimalista; tablas paginadas con columna `N°`; `Seleccionar` en desplegables sin opción global (nunca preseleccionar el primer dato) y `Todos`/`Todas` en filtros globales; errores por campo; foco visible.
- Detalle de estándares: sección «Estándares de interfaz y datos» de `AGENTS.md`.

## No reintroducir
- Retirados: `/configuracion/grados-programas`, `/configuracion/plazos-sla` (el SLA se administra en Requisitos), pantallas `/tesistas`, `/docentes`, `/escuela`, `/grados`, `/graduacion`, `/expediente`, `/ciei`, `/actas`, `/defensa`, secciones de menú por rol y la pestaña Revisiones (la bandeja es única).
- Formulario de Requisitos sin Descripción, Fecha base del control, Formato oficial, Nombre de formato ni Configurar plantilla.
- Formulario de Designación sin expediente (las propuestas se asignan desde la bandeja).
- Tesista nunca recibe configuración de notificaciones ni permisos administrativos; `Eliminar` e `Inactivar` son permisos distintos.

## Estado funcional
Ver `AGENTS.md` (secciones «Cambios funcionales añadidos» y «Lineamientos añadidos»). Las configuraciones son prototipos locales; el envío de correo real requiere backend.
