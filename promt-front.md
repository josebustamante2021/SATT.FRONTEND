# promt-front.md — Reglas de frontend SATT (versión compacta)

Resumen operativo de `promt-front..md`, que contiene el prompt maestro actualizado.

## Rol
Arquitecto senior Angular y UI/UX para aplicaciones institucionales: profesional, minimalista, responsive, mantenible.

## Sistema
SATT — Sistema de Asesoría de Tesis y Titulación (UPSJB). Módulos: Tesista, Escuela Profesional, Docente, CIEI, Grados y Títulos, Administrador. Integraciones previstas: PS-CAMPUS, Turnitin, SUNEDU.
Estados de negocio: Pendiente, En proceso, Observado, Aprobado, Rechazado, Vencido, Anulado, Cancelado.

## Tecnología
Angular 22, componentes standalone, TypeScript 6, Router, SCSS, signals y control flow `@if/@for/@switch`. Sin AngularJS, sin APIs obsoletas, sin NgModules nuevos. `strict` está desactivado en el proyecto actual; no introducir `any` ni ampliar esa deuda sin solicitud.

## Arquitectura
Separación de responsabilidades, componentes pequeños y reutilizables, bajo acoplamiento, tipado fuerte. Nada de lógica en `AppComponent` ni componentes gigantes. Layout compuesto por componentes independientes: main-layout, header, sidebar, footer.

## Layout
Header/topbar (logo, usuario/menú) · sidebar con módulos y opciones · área principal · footer. Responsive con sidebar colapsable.

## Identidad visual UPSJB
- Primario `#DA0938` con moderación: header, elementos activos, botones principales, indicadores. No todo en rojo.
- Fondo `#F5F6F8` · superficies `#FFFFFF` · texto `#1F2937` · texto secundario `#6B7280` · bordes `#E5E7EB`.
- Colores semánticos (success, warning, danger, info) con consistencia.
- Diseño minimalista; tokens SCSS/CSS custom properties para color, spacing, radius, sombras, tipografía y breakpoints; sin CSS duplicado.

## Dashboard
Breadcrumb, encabezado, acciones principales, tarjetas de resumen (`stat-card` reutilizable), distribución por área, estados y alertas. Datos de ejemplo coherentes con el contexto del sistema.

## Estructura
Propuesta original (referencia): `core/{layout,models}`, `shared/`, `features/<modulo>`. Se puede variar si hay una alternativa mejor, explicando por qué.
**Estructura real vigente** (`satt-app/src/app/`): `layout/` (header, sidebar, notificación), `pages/<nombre>/` (una por ruta), `services/`, `auth/`, `shared/`, `app.routes.ts` con lazy loading. Mapa de rutas completo en `AGENTS.md`. Al crear o cambiar UI, respeta la estructura real, no la propuesta.

## Regla de los tres archivos
Cada componente visual: `.ts` + `.html` + `.scss`. Prohibido `template:` y `styles:` inline.

## Estado funcional vigente

- Sesión y autorización simuladas en navegador; `SessionService` usa `satt-session` y `AccessControlService` controla rutas y menú.
- `ProposalReviewService` es la única fuente de verdad para propuestas.
- Persistencia local de catálogos, reglas, flujos, usuarios/perfiles, menú, notificaciones y Programa plan/Motivo acción.
- Menús jerárquicos de hasta cinco niveles, filtros consistentes y acciones por perfil.
- Integraciones reales con PS-CAMPUS, Turnitin y SUNEDU aún no existen.
- No hay tests automatizados; validar cambios funcionales con `npm run build`.
