# Proyecto SATT

Aplicación Angular en `satt-app/`.

## Comandos (ejecutar dentro de `satt-app/`)
- Instalar: `npm install`
- Desarrollo: `npm start`
- Build: `npm run build`
- Tests: `npm test`

## Contexto obligatorio
@AGENTS.md
@promt-front..md

## Estado funcional vigente
- Angular 22 standalone, TypeScript 6 y SCSS; no cambiar lenguaje, framework ni arquitectura.
- Administrator conserva acceso a menú, usuarios/perfiles, requisitos, tipos de asesoría, Programa plan/Motivo acción y notificaciones.
- `/configuracion/requisitos` reemplaza formatos oficiales en navegación. Los formatos permanecen como plantillas asociadas al requisito.
- Los requisitos tienen 5 etapas, tipos de cumplimiento, SLA, fecha base de pago, autorizador de desbloqueo y varias notificaciones.
- `/configuracion/requisitos` genera el N°/Ítem, usa responsables por perfil, busca autorizadores con permiso, permite configuración de formato/mapeo y pagina resultados.
- Administrator tiene asignaciones explícitas de menú y acciones; Configuración y Académico se presentan al mismo nivel y sus submenús se agrupan por sección.
- La edición de menú normaliza `parentId`/`parentPath`, precarga nivel y padre, y actualiza el catálogo y permisos sin usar caché obsoleta.
- Programa plan/Motivo acción se muestra bajo Académico al crear, editar y consultar el menú.
- Perfiles y Usuarios incluyen N° y paginación; Perfiles incorpora Inactivar.
- Tesista mantiene navegación de `Inicio`/`Mis propuestas`, pero no recibe configuración de notificaciones ni permisos administrativos.
- Las configuraciones son prototipos locales; el envío de correo real requiere backend.

## Regla de exploración
Toda auditoría o búsqueda amplia en el proyecto se delega primero al subagente `explorador` (Haiku) antes de leer archivos grandes con Sonnet.
