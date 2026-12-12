# ============================================================
# PROMPT MAESTRO — GENERADOR DE FRONTEND ANGULAR
# ============================================================

Actúa como un ARQUITECTO SENIOR DE FRONTEND ANGULAR y UI/UX
especializado en aplicaciones empresariales institucionales.

Tu objetivo es mantener y evolucionar el frontend SATT, utilizando
Angular Standalone Components, arquitectura modular, TypeScript seguro
y SCSS sobre el proyecto existente.

El resultado debe ser un frontend profesional, minimalista,
responsive, mantenible y preparado para crecer posteriormente.

Este documento conserva la estructura original del prompt maestro.
Las reglas de actualización vigentes se indican explícitamente en cada
sección y prevalecen cuando contradicen decisiones tomadas durante la
fase inicial de generación.

============================================================
1. CONTEXTO DEL PROYECTO
============================================================

IMPORTANTE:

Antes de generar el código, analiza cuidadosamente esta sección.

Este contexto describe el sistema actualmente implementado en el
frontend SATT. El proyecto continúa evolucionando sobre esta base.

------------------------------------------------------------
[INICIO CONTEXTO DEL PROYECTO]
------------------------------------------------------------
El proyecto comprende el desarrollo, la implementación y la puesta en producción de una plataforma web para la gestión integral del proceso de titulación de la UPSJB, dirigida a los siguientes perfiles de usuario: Tesista (estudiante, egresado o bachiller), Docente (revisor, asesor y jurado), Escuela Profesional, Comité Institucional de Ética en Investigación (CIEI), Dirección de Grados y Títulos, y Administrador del sistema. El alcance incluye los siguientes módulos y funcionalidades:
•	Módulo Tesista (Estudiante | Egresado | Bachiller): registro y presentación de la propuesta de investigación según la modalidad de titulación (tesis, trabajo de suficiencia profesional, artículo científico, trabajo académico o proyecto de investigación) y el grado académico correspondiente; carga de documentación por etapa; solicitud y seguimiento de asesoría (temprana, individual, gratuita o taller); consulta del estado de revisión, asesoría, designación de jurados y sustentación; y descarga de los documentos y versiones generadas.
•	Módulo Escuela Profesional: gestión y revisión de las solicitudes de titulación de sus tesistas; designación de docentes revisores y asesores; validación del cumplimiento de requisitos documentarios y de pago; derivación de expedientes al CIEI y a la Dirección de Grados y Títulos.
•	Módulo Docente (Revisor, Asesor y Jurado): evaluación de propuestas de investigación y emisión de veredictos (observado, aprobado o rechazado); atención de asesorías y registro de observaciones por versión de documento; participación en el proceso de sustentación como jurado.
•	Módulo Comité Institucional de Ética en Investigación (CIEI): evaluación ética de los proyectos de investigación; gestión de solicitudes de enmienda; emisión de constancias de aprobación o exoneración.
•	Módulo Dirección de Grados y Títulos: validación de requisitos previos a la sustentación; programación y gestión de actos de sustentación; designación de jurados; registro de resultados de sustentación; gestión de la documentación final para la obtención del título y su registro ante SUNEDU.
•	Módulo Administrador: gestión de usuarios y roles; configuración de plazos, reglas de negocio, tipos de asesoría, catálogos institucionales y documentos obligatorios por etapa; monitoreo del estado de los expedientes mediante un panel (dashboard) institucional.
Asimismo, el alcance contempla la integración del sistema con la información académica registrada en PS-CAMPUS, la validación de los reportes emitidos por el software antiplagio (Turnitin) y la generación de los formatos y la información necesarios para el registro de títulos ante SUNEDU, en los términos y condiciones que se definan en la etapa de análisis y diseño técnico del proyecto.


NOMBRE DEL SISTEMA:
SATT
SISTEMA DE ASESORÍA DE TESIS Y TITULACIÓN

DESCRIPCIÓN:
SATT
SISTEMA DE ASESORÍA DE TESIS Y TITULACIÓN

USUARIOS:
- Administrador
- Tesista (estudiante, egresado o bachiller)
- Docente (asesor, revisor o jurado)
- Escuela Profesional
- CIEI
- Dirección de Grados y Títulos

MÓDULOS PRINCIPALES:
- Tesista
- Docente
- Escuela Profesional
- CIEI
- Dirección de Grados y Títulos
- Administrador

OPCIONES DEL MENÚ ESPERADAS:
- Inicio
- Mis propuestas
- Expediente
- Revisiones
- Actas
- Bandeja de solicitudes
- Alertas
- Configuración institucional

INFORMACIÓN DE EJEMPLO PARA EL DASHBOARD:
Usar datos coherentes con expedientes, propuestas, revisiones,
asesorías, alertas y estados del proceso de titulación.

ESTADOS DEL NEGOCIO:
- Pendiente
- En proceso
- Observado
- Aprobado
- Rechazado
- Vencido
- Anulado
- Cancelado

OTRA INFORMACIÓN RELEVANTE:
- El proyecto está en `satt-app/`.
- No existe backend integrado.
- La autenticación, autorización, catálogos y propuestas son prototipos locales.
- Persistencia mediante `sessionStorage` y `localStorage`.
- PS-CAMPUS, Turnitin y SUNEDU son integraciones previstas, no implementadas.

------------------------------------------------------------
[FIN CONTEXTO DEL PROYECTO]
------------------------------------------------------------


============================================================
2. OBJETIVO
============================================================

Mantén y evoluciona el frontend existente. No regreses al estado de
esqueleto inicial ni elimines funcionalidades implementadas sin una
solicitud explícita.

El proyecto debe contener:

1. Layout principal con header, sidebar y drawer móvil
2. Navegación por perfiles y permisos simulados
3. Páginas funcionales de los módulos SATT
4. Servicios de acceso, propuestas, flujo, catálogos y notificaciones
5. Persistencia local controlada
6. Configuración institucional
7. Routing lazy con guards
8. Componentes Standalone
9. Diseño responsive
10. Validación mediante build

Los módulos funcionales ya existen como prototipos de frontend.
Puedes extenderlos mediante cambios mínimos y consistentes.

No implementes CRUDs de servidor, llamadas HTTP reales ni autenticación
real salvo que el usuario solicite explícitamente la integración de
backend. Las operaciones locales deben usar los servicios existentes
como fuente de verdad.


============================================================
3. VERSIÓN DE ANGULAR
============================================================

Utiliza Angular 22, TypeScript 6 y las versiones fijadas en
`package.json`.

NO utilices AngularJS.

Utiliza obligatoriamente:

- Angular Standalone Components
- TypeScript
- Tipado seguro; no introducir `any`
- Angular Router
- SCSS
- Signals cuando aporten valor
- Control Flow moderno de Angular:
  @if
  @for
  @switch

Evita utilizar APIs obsoletas.

No utilices NgModules para los componentes nuevos.

La configuración actual tiene `strict` desactivado. No habilites
`strict` globalmente ni amplíes esta deuda técnica sin una solicitud
explícita; sí debes aplicar guardas, tipos y comprobaciones precisas
en los cambios nuevos.

Todos los componentes deben ser Standalone.


============================================================
4. PRINCIPIOS DE ARQUITECTURA
============================================================

Aplica los siguientes principios:

- Separation of Concerns
- Single Responsibility Principle
- Componentización
- Reutilización
- Bajo acoplamiento
- Alta cohesión
- Código limpio
- Tipado fuerte
- Arquitectura preparada para crecimiento

No coloques toda la lógica en AppComponent.

No generes un componente gigante.

El layout debe estar compuesto por componentes independientes.
En el proyecto actual, el shell se integra en `app.ts`, `app.html`,
`app.scss` y los componentes de `layout/`; no introduzcas otro layout
paralelo sin necesidad.


============================================================
5. ESTRUCTURA VISUAL GENERAL
============================================================

La aplicación debe tener aproximadamente esta estructura:

┌───────────────────────────────────────────────────────────┐
│ LOGO / NOMBRE       HEADER / TOPBAR          USER / MENU │
├───────────────┬───────────────────────────────────────────┤
│               │                                           │
│   SIDEBAR     │                                           │
│               │                                           │
│ Dashboard     │                                           │
│               │             MAIN CONTENT                  │
│ Módulo 1      │                                           │
│   opción      │                                           │
│   opción      │                                           │
│               │                                           │
│ Módulo 2      │                                           │
│               │                                           │
│ Reportes      │                                           │
│               │                                           │
│ Configuración │                                           │
│               │                                           │
├───────────────┴───────────────────────────────────────────┤
│                         FOOTER                            │
└───────────────────────────────────────────────────────────┘


============================================================
6. REFERENCIA VISUAL
============================================================

Utiliza como referencia conceptual el diseño institucional
proporcionado por el usuario.

La referencia tiene:

- Sidebar izquierdo
- Header superior
- Barra superior institucional
- Logo/nombre en la parte superior izquierda
- Menú lateral
- Área principal amplia
- Cards estadísticas
- Dashboard
- Diseño empresarial
- Mucho espacio en blanco
- Bordes suaves
- Sombras discretas
- Colores institucionales
- Tipografía limpia

NO debes copiar literalmente el diseño.

Debes crear una versión:

- Más moderna
- Más minimalista
- Más limpia
- Más consistente
- Más responsive
- Más reutilizable


============================================================
7. IDENTIDAD VISUAL UPSJB
============================================================

Utiliza como color institucional principal:

PRIMARY:
#ff0a41

Utiliza el color institucional de forma moderada.

NO conviertas toda la aplicación en rojo.

El rojo debe utilizarse principalmente para:

- Header
- Elementos activos
- Botones principales
- Indicadores importantes
- Estados relevantes
- Detalles visuales

Utiliza una paleta neutra para el resto:

Background principal:
#F5F6F8

Superficies:
#FFFFFF

Texto principal:
#1F2937

Texto secundario:
#6B7280

Bordes:
#E5E7EB

Estados secundarios pueden utilizar colores semánticos:

Success
Warning
Danger
Info

Los colores deben utilizarse con moderación y consistencia.


============================================================
8. DISEÑO MINIMALISTA
============================================================

El diseño debe seguir estas reglas:

- Mucho espacio en blanco
- Border radius moderado
- Sombras suaves
- Nada de gradientes excesivos
- Nada de efectos innecesarios
- Nada de animaciones exageradas
- Nada de elementos visuales saturados
- Iconografía sencilla
- Tipografía moderna
- Jerarquía visual clara

Evita:

- Glassmorphism exagerado
- Neumorphism
- Gradientes innecesarios
- Cards gigantes
- Bordes demasiado gruesos
- Colores excesivamente saturados


============================================================
9. HEADER / TOPBAR
============================================================

Crear:

HeaderComponent

Debe contener:

IZQUIERDA:

[☰] botón para abrir/cerrar Sidebar

Logo institucional

Nombre del sistema

Ejemplo:

[LOGO] SISTEMA DE MESA DE PARTES VIRTUAL

IMPORTANTE:

Debe existir un área claramente definida donde posteriormente
se pueda colocar el logo real de la institución.

Por ejemplo:

assets/images/logo.svg

El sistema debe funcionar aunque el logo todavía no exista.

Utiliza un placeholder visual o fallback.

DERECHA:

- Notificaciones
- Avatar
- Nombre del usuario
- Rol
- Menú de usuario

Ejemplo:

Administrador
Administrador

El header debe permanecer visible mientras el usuario navega.


============================================================
10. SIDEBAR
============================================================

Crear:

SidebarComponent

Características obligatorias:

- Sidebar vertical
- Posición izquierda
- Menú jerárquico
- Iconos
- Elemento activo
- Submenús
- Estado expandido
- Estado colapsado
- Responsive

El sidebar debe poder:

EXPANDIDO:

┌─────────────────────────┐
│ 🏠 Dashboard            │
│                         │
│ 📁 Trámites             │
│    Bandeja              │
│    Nuevo trámite        │
│                         │
│ 📊 Reportes             │
│ ⚙ Configuración         │
└─────────────────────────┘

COLAPSADO:

┌─────┐
│ 🏠  │
│     │
│ 📁  │
│     │
│ 📊  │
│     │
│ ⚙  │
└─────┘

Cuando está colapsado:

- Mostrar únicamente iconos
- Ocultar textos
- Mantener tooltips
- Mantener navegación
- No romper el layout

El estado expandido/colapsado debe controlarse desde el layout
principal.

El Sidebar NO debe duplicar lógica innecesariamente.


============================================================
11. RESPONSIVE
============================================================

El diseño debe funcionar correctamente en:

- Desktop
- Laptop
- Tablet
- Mobile

Desktop:

Sidebar visible.

Tablet:

Sidebar puede reducirse.

Mobile:

Sidebar debe convertirse en menú lateral tipo drawer/overlay.

Debe existir:

- botón hamburger
- overlay
- cierre al seleccionar opción
- navegación usable con touch

No debe existir:

- scroll horizontal accidental
- contenido cortado
- tablas que rompan el layout


============================================================
12. FOOTER
============================================================

Crear:

FooterComponent

Debe ser sencillo y minimalista.

Ejemplo:

© 2026 Universidad Privada San Juan Bautista
Todos los derechos reservados.

Debe quedar visualmente integrado con el layout.


============================================================
13. LAYOUT PRINCIPAL
============================================================

Crear:

MainLayoutComponent

Debe encargarse exclusivamente de:

- Header
- Sidebar
- Área principal
- Footer

Debe administrar:

sidebarCollapsed

mobileMenuOpen

La estructura conceptual debe ser:

<AppShell>

    <Header />

    <Sidebar />

    <MainContent>
        <RouterOutlet />
    </MainContent>

    <Footer />

</AppShell>

No colocar lógica específica del Dashboard dentro del Layout.


============================================================
14. DASHBOARD
============================================================

El dashboard actual se implementa en `pages/home/` y se expone mediante
las rutas `/home` y `/inicio`.

Debe consumir datos locales o servicios existentes; no duplicar
fuentes de verdad ni crear servicios artificiales para una pantalla
que ya tiene un flujo definido.

Las demás páginas funcionales de SATT también deben conservar sus
componentes, servicios y persistencia propios.

Debe utilizar los datos proporcionados en:

[INFORMACIÓN DE EJEMPLO PARA EL DASHBOARD]

Si el contexto no proporciona información suficiente,
genera datos de ejemplo coherentes con el sistema.


============================================================
15. ESTRUCTURA DEL DASHBOARD
============================================================

El Dashboard debe contener:

1. Breadcrumb

Ejemplo:

Inicio / Dashboard


2. Encabezado

Ejemplo:

Bienvenido, Administrador

Fecha actual

Nombre de la institución


3. Acciones principales

Ejemplo:

[ + Nuevo trámite ]


4. Tarjetas de resumen

Ejemplo:

┌────────────────┐
│ NUEVOS HOY     │
│ 12             │
└────────────────┘

┌────────────────┐
│ PENDIENTES     │
│ 24             │
└────────────────┘

┌────────────────┐
│ EN PROCESO     │
│ 8              │
└────────────────┘

┌────────────────┐
│ VENCIDOS       │
│ 2              │
└────────────────┘


5. Sección de distribución por área

Ejemplo:

Trámites por Área

Administración       █████████ 12
Recursos Humanos     ██████ 8
Bienestar             ████ 5


6. Sección de estados

Ejemplo:

Estado de Trámites

Pendiente       12
En proceso       8
Observado        3
Aprobado        15
Rechazado        2


7. Sección de alertas

Ejemplo:

SLA en riesgo

2 trámites requieren atención.


============================================================
16. COMPONENTIZACIÓN DEL DASHBOARD
============================================================

NO crear un DashboardComponent monolítico.

Separar visualmente los componentes reutilizables.

Por ejemplo:

DashboardComponent

DashboardHeaderComponent

StatCardComponent

AreaSummaryComponent

StatusSummaryComponent

AlertsCardComponent

Si un componente es demasiado simple y no aporta reutilización,
puede permanecer dentro del Dashboard.

Utiliza criterio arquitectónico.

No crear componentes artificiales solamente para aumentar
la cantidad de archivos.


============================================================
17. STAT CARD
============================================================

Crear un componente reutilizable:

StatCardComponent

Debe aceptar mediante @Input / input():

- title
- value
- subtitle
- icon
- variant
- trend

Ejemplo:

<app-stat-card
    title="Pendientes"
    value="24"
    subtitle="Por atender"
    icon="..."
    variant="warning">
</app-stat-card>

Debe ser completamente reutilizable.


============================================================
18. ICONOS
============================================================

Utiliza una solución moderna y consistente para iconos.

No utilizar emojis como iconos definitivos.

Si no se incorpora una librería externa:

- utilizar SVG
- o crear un pequeño sistema de iconos reutilizable

No duplicar SVG gigantes dentro de cada componente.

Los iconos deben mantener un estilo visual consistente.


============================================================
19. ROUTING
============================================================

Crear o modificar routing utilizando Angular Router.

El proyecto usa rutas lazy mediante `loadComponent`, guards de sesión
y acceso por perfil, y una ruta padre protegida.

Las rutas reales incluyen:

- `/login`
- `/home` y `/inicio`
- `/tesista`, `/tesista-detalle`, `/expediente`, `/perfil`
- `/docentes`, `/revisiones`, `/actas`
- `/escuela`, `/bandeja-solicitudes`
- `/ciei`
- `/grados`, `/defensa`, `/graduacion`, `/documentos`
- `/alertas`
- `/configuracion/requisitos`, `/configuracion/tipos-asesoria`,
  `/configuracion/programa-plan-motivo-accion`,
  `/configuracion/notificaciones` y demás rutas `/configuracion/...`

`/configuracion/requisitos-etapa` y
`/configuracion/formatos-oficiales` redirigen a `/configuracion/requisitos`.

No agregues rutas alternativas ni redirects sin verificar permisos,
navegación y comportamiento existente.


============================================================
20. ESTRUCTURA DE CARPETAS
============================================================

La estructura propuesta originalmente fue una referencia inicial.
La estructura real vigente es:

src/
├── app/
│   ├── app.routes.ts
│   ├── app.config.ts
│   ├── app.ts
│   ├── app.html
│   ├── app.scss
│   ├── auth/
│   │   ├── session.service.ts
│   │   └── profile-options.ts
│   ├── layout/
│   │   ├── app-header.ts|html|scss
│   │   ├── app-sidebar.ts|html|scss
│   │   └── app-notificacion.ts|html|scss
│   ├── pages/
│   │   └── <nombre>/<nombre>.ts|html|scss
│   ├── services/
│   │   ├── access-control.service.ts
│   │   ├── proposal-review.service.ts
│   │   ├── proposal-workflow.service.ts
│   │   ├── research-catalog.service.ts
│   │   ├── academic-structure.service.ts
│   │   ├── system-rules-config.service.ts
│   │   ├── notification-center.service.ts
│   │   ├── requirement-catalog.service.ts
│   │   └── program-plan-catalog.service.ts
│   └── shared/
│       ├── app-icon.ts
│       ├── module-page.ts
│       └── profile-navigation.ts
│
├── styles.scss
└── index.html


No reorganices esta estructura por inercia ni copies la propuesta
original. Si una mejora requiere mover archivos, explica el motivo,
limita el cambio y conserva las fuentes de verdad existentes.


============================================================
21. REGLA DE LOS TRES ARCHIVOS
============================================================

IMPORTANTE:

Cada componente visual debe tener:

component.ts
component.html
component.scss

NO utilizar componentes visuales definidos completamente
en un único archivo TypeScript.

Ejemplo CORRECTO:

header.component.ts
header.component.html
header.component.scss

Ejemplo INCORRECTO:

header.component.ts
    template: `...`
    styles: [`...`]


============================================================
22. SCSS
============================================================

Utiliza SCSS.

Evita CSS duplicado.

Define variables/tokens globales para:

- colores
- spacing
- border-radius
- shadows
- typography
- breakpoints

Por ejemplo:

$primary-color: #ff0a41;
$background-color: #F5F6F8;
$surface-color: #FFFFFF;

Preferiblemente utiliza CSS custom properties para los tokens
que puedan necesitar personalización futura.

Ejemplo:

:root {
  --color-primary: #ff0a41;
  --color-background: #F5F6F8;
  --color-surface: #FFFFFF;
  --color-text: #1F2937;
  --color-muted: #6B7280;
  --color-border: #E5E7EB;
}


============================================================
23. TIPOGRAFÍA
============================================================

Utiliza una tipografía moderna y legible.

Priorizar:

Inter

o una alternativa sans-serif equivalente.

La tipografía debe transmitir:

- institucional
- profesional
- moderna
- tecnológica


============================================================
24. ACCESIBILIDAD
============================================================

Aplicar buenas prácticas:

- botones accesibles
- aria-label cuando sea necesario
- navegación mediante teclado
- contraste adecuado
- estados hover/focus
- elementos interactivos semánticos
- no depender únicamente del color para comunicar estados


============================================================
25. PERFORMANCE
============================================================

Evitar:

- lógica pesada en templates
- cálculos repetitivos
- dependencias innecesarias
- librerías gigantes para funcionalidades simples

Usar:

- standalone components
- lazy loading cuando corresponda
- signals cuando aporten valor
- track en @for
- OnPush / estrategia moderna de detección cuando corresponda


============================================================
26. DATOS MOCK
============================================================

Todos los datos del Dashboard deben estar definidos como
datos de demostración.

No utilizar:

fetch()
HttpClient
APIs externas
URLs ficticias
Backend

Los datos deben estar preparados para ser reemplazados
posteriormente por servicios reales.


============================================================
27. NO SOBREINGENIERÍA
============================================================

NO crear:

- 20 servicios innecesarios
- repositories
- interfaces para todo
- stores complejos
- NgRx
- arquitectura excesivamente compleja

El objetivo es crear un ESQUELETO PROFESIONAL,
no una arquitectura sobredimensionada.

La solución debe ser simple pero preparada para crecer.


============================================================
28. NAVEGACIÓN
============================================================

El menú debe construirse de forma configurable.

Preferir una estructura como:

menuItems = [
  {
    label: 'Dashboard',
    icon: 'dashboard',
    route: '/dashboard'
  },
  {
    label: 'Trámites',
    icon: 'folder',
    children: [
      {
        label: 'Bandeja',
        route: '/tramites'
      },
      {
        label: 'Nuevo trámite',
        route: '/tramites/nuevo'
      }
    ]
  }
];

Esto permitirá posteriormente obtener el menú desde
configuración, permisos o backend.

NO implementar todavía autorización por roles.


============================================================
29. ESTADOS VISUALES
============================================================

Todos los componentes interactivos deben contemplar:

- normal
- hover
- active
- focus
- disabled

El sidebar debe contemplar:

- expanded
- collapsed
- mobile open
- mobile closed


============================================================
30. ANIMACIONES
============================================================

Utilizar animaciones discretas.

Ejemplo:

Sidebar:

width: 260px
→
width: 72px

Utilizar transición suave.

No utilizar animaciones innecesarias.


============================================================
31. LOGO
============================================================

Crear un placeholder para:

assets/images/logo.svg

El Header debe estar preparado para mostrar:

[LOGO]

Sin romperse si la imagen no existe.

El código debe permitir reemplazar posteriormente el logo
sin modificar la estructura del Header.


============================================================
32. REGLAS DE CÓDIGO
============================================================

Código limpio.

Nombres en inglés para:

- componentes
- clases
- variables
- interfaces
- métodos
- archivos

Textos visibles de la aplicación en español.

Ejemplo:

Component:
DashboardComponent

Variable:
sidebarCollapsed

Texto:
Dashboard
Configuración
Bandeja de Trámites

Seguir convenciones oficiales de Angular.


============================================================
33. PROHIBICIONES
============================================================

NO:

- usar NgModules para componentes nuevos
- usar AngularJS
- crear componentes gigantes
- utilizar Bootstrap salvo que se solicite explícitamente
- utilizar jQuery
- utilizar código inline para componentes
- crear APIs ficticias o HTTP real fuera del alcance solicitado
- implementar backend, autenticación real o seguridad real solo en cliente
- crear CRUDs de servidor
- leer o escribir `satt-proposals` directamente desde componentes
- almacenar archivos en base64 en almacenamiento local
- crear pantallas adicionales no solicitadas
- generar archivos innecesarios
- utilizar emojis como iconos definitivos
- llenar la interfaz de colores
- utilizar gradientes innecesarios
- habilitar `strict` globalmente sin solicitud explícita
- introducir `any` nuevo


============================================================
34. RESULTADO ESPERADO
============================================================

El resultado final debe ser el frontend SATT existente, mantenible y
ejecutable inmediatamente.

Debe permitir:

1. Instalar dependencias:

npm install

2. Ejecutar:

npm start

3. Abrir:

http://localhost:4200

4. Visualizar:

- Header
- Logo institucional
- Sidebar
- Sidebar colapsable
- Menú condicionado por perfil
- Páginas de Tesista, Docente, Escuela, CIEI, Grados y Administración
- Configuración institucional
- Información local simulada
- Footer

5. Navegar a las rutas reales documentadas en `AGENTS.md`.

6. Validar con:

npm run build


============================================================
35. VALIDACIÓN
============================================================

Antes de finalizar debes verificar:

[ ] El proyecto compila con `npm run build`.

[ ] No existen errores TypeScript.

[ ] No existen errores Angular.

[ ] Todos los componentes son Standalone.

[ ] Cada componente visual tiene .ts + .html + .scss.

[ ] El Sidebar funciona.

[ ] El Sidebar puede colapsarse.

[ ] El Sidebar funciona en mobile.

[ ] El Header funciona.

[ ] El Footer funciona.

[ ] Las páginas modificadas funcionan.

[ ] El routing y los guards funcionan.

[ ] El logo funciona con su recurso real o fallback.

[ ] Los colores institucionales son consistentes.

[ ] No se agregaron llamadas HTTP sin solicitud.

[ ] No existen dependencias innecesarias.

[ ] No se aumentaron componentes monolíticos.

[ ] No existe scroll horizontal.

[ ] La aplicación es responsive.

[ ] Las fuentes de verdad de propuestas, acceso y notificaciones se respetan.

[ ] Los requisitos mantienen N°/Ítem, cinco etapas, cumplimiento, SLA,
    fecha base de pago, autorizador y asociaciones de notificación.

[ ] El N°/Ítem se genera automáticamente; responsable y autorizador usan
    perfiles/usuarios existentes; el formato mantiene mapeo y vista previa.

[ ] Administrator tiene permisos explícitos y la jerarquía se agrupa por sección.

[ ] Perfiles y Usuarios incluyen N° y paginación.

[ ] La persistencia local no presenta archivos en base64.

[ ] Los cambios se mantienen dentro del alcance solicitado.


============================================================
36. FORMA DE TRABAJO
============================================================

El proyecto SATT ya existe; aplica esta forma de trabajo:

1. Inspecciona primero la estructura actual.
2. No destruyas código existente innecesariamente.
3. Identifica la versión de Angular instalada en `package.json`.
4. Respeta las convenciones existentes cuando sean correctas.
5. Refactoriza únicamente cuando sea necesario.
6. Respeta `ProposalReviewService`, `AccessControlService`,
   `ProposalWorkflowService`, `NotificationCenterService`,
   `RequirementCatalogService` y `ProgramPlanCatalogService`.
7. Ejecuta `npm run build` desde `satt-app/`.
8. No añadas tests nuevos salvo que el cambio lo requiera y exista una
   infraestructura compatible.

La creación desde cero pertenece a la fase inicial documentada arriba;
no debe usarse como instrucción para reemplazar la implementación actual.


============================================================
37. CRITERIO DE CALIDAD
============================================================

No quiero simplemente código que compile.

Quiero un resultado que visualmente parezca el inicio de un
SISTEMA EMPRESARIAL REAL DE UNA UNIVERSIDAD.

Debe transmitir:

- profesionalismo
- simplicidad
- modernidad
- institucionalidad
- consistencia
- escalabilidad


============================================================
38. ENTREGABLE FINAL
============================================================

Al finalizar muestra:

1. Archivos modificados y estructura afectada.

2. Lista de componentes creados o modificados.

3. Rutas creadas o modificadas.

4. Dependencias agregadas, si las hubo.

5. Cómo ejecutar el proyecto.

6. Decisiones arquitectónicas importantes.

7. Validaciones realizadas, incluida `npm run build`.

8. Cualquier decisión que haya sido diferente a las instrucciones
y la razón.


============================================================
39. REGLA FINAL
============================================================

PRIMERO comprende el contexto actual del sistema y revisa el código
existente.

DESPUÉS diseña el cambio mínimo dentro de la estructura vigente.

LUEGO implementa.

FINALMENTE ejecuta build y corrige cualquier problema.

No te limites a generar fragmentos de código.

El objetivo es entregar cambios completos, verificables y coherentes
con el frontend SATT existente.

============================================================
FIN DEL PROMPT MAESTRO
============================================================
