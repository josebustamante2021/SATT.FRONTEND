import { NavSection } from '../layout/app-sidebar';

export const defaultProfileMenus: Record<string, NavSection[]> = {
  tesista: [{ title: 'MI TITULACIÓN', items: [
    { label: 'Inicio', icon: 'home', path: '/tesista', queryParams: { section: 'home' }, isMain: true },
    { label: 'Mis propuestas', icon: 'file-edit', path: '/tesista', queryParams: { section: 'propuestas' } },
    { label: 'Documentos', icon: 'file', path: '/tesista', queryParams: { section: 'documentos' } },
    { label: 'Mi perfil', icon: 'user', path: '/perfil' }, { label: 'Alertas', icon: 'bell', path: '/alertas', badge: '4' },
  ] }],
  asesor: [{ title: 'GESTIÓN', items: [
    { label: 'Mi panel', icon: 'dashboard', path: '/home', isMain: true },
    { label: 'Bandeja de solicitudes', icon: 'inbox', path: '/bandeja-solicitudes' },
    { label: 'Documentos', icon: 'file', path: '/documentos' },
    { label: 'Alertas', icon: 'bell', path: '/alertas' },
  ] }],
  revisor: [{ title: 'GESTIÓN', items: [
    { label: 'Mi panel', icon: 'dashboard', path: '/home', isMain: true },
    { label: 'Bandeja de solicitudes', icon: 'inbox', path: '/bandeja-solicitudes' },
    { label: 'Documentos', icon: 'file', path: '/documentos' },
    { label: 'Alertas', icon: 'bell', path: '/alertas' },
  ] }],
  jurado: [{ title: 'GESTIÓN', items: [
    { label: 'Mi panel', icon: 'dashboard', path: '/home', isMain: true },
    { label: 'Bandeja de solicitudes', icon: 'inbox', path: '/bandeja-solicitudes' },
    { label: 'Documentos', icon: 'file', path: '/documentos' },
    { label: 'Alertas', icon: 'bell', path: '/alertas' },
  ] }],
  escuela: [{ title: 'GESTIÓN', items: [
    { label: 'Mi panel', icon: 'dashboard', path: '/home', isMain: true },
    { label: 'Bandeja de solicitudes', icon: 'inbox', path: '/bandeja-solicitudes' },
    { label: 'Documentos', icon: 'file', path: '/documentos' },
    { label: 'Alertas', icon: 'bell', path: '/alertas' },
  ] }],
  grados: [{ title: 'GESTIÓN', items: [
    { label: 'Mi panel', icon: 'dashboard', path: '/home', isMain: true },
    { label: 'Bandeja de solicitudes', icon: 'inbox', path: '/bandeja-solicitudes' },
    { label: 'Documentos', icon: 'file', path: '/documentos' },
    { label: 'Alertas', icon: 'bell', path: '/alertas' },
  ] }],

  administrativo: [{ title: 'GESTIÓN', items: [
    { label: 'Mi panel', icon: 'dashboard', path: '/home', isMain: true },
    { label: 'Bandeja de solicitudes', icon: 'inbox', path: '/bandeja-solicitudes' },
    { label: 'Documentos', icon: 'file', path: '/documentos' },
    { label: 'Alertas globales', icon: 'bell', path: '/alertas', badge: '4' },
  ] }, { title: 'Configuración', items: [
    { label: 'Configuración', icon: 'settings', path: '/configuracion', children: [
      { label: 'Flujos de propuestas por etapas', icon: 'home', path: '/configuracion/flujos-propuesta' },
      { label: 'Requisitos', icon: 'clipboard', path: '/configuracion/requisitos' },
      { label: 'Modalidades de titulación', icon: 'award', path: '/configuracion/modalidades-titulacion' },
      { label: 'Designación', icon: 'users', path: '/configuracion/designacion' },
      { label: 'Rol docente', icon: 'users', path: '/configuracion/rol-docente' },
      { label: 'Políticas e incompatibilidades', icon: 'settings', path: '/configuracion/reglas-negocio' },
      { label: 'Tipos de asesoría', icon: 'clipboard', path: '/configuracion/tipos-asesoria' },
      { label: 'Etapas del flujo', icon: 'clipboard', path: '/configuracion/etapas' },
      { label: 'Estados de Expediente', icon: 'clipboard', path: '/configuracion/estados-expediente' },
      { label: 'Líneas de investigación (LIA)', icon: 'research', path: '/configuracion/lineas-investigacion' },
      { label: 'Áreas de investigación', icon: 'research', path: '/configuracion/areas-investigacion' },
      { label: 'Mantenimiento para ODS', icon: 'research', path: '/configuracion/ods' },
      { label: 'Fuente de financiamiento', icon: 'research', path: '/configuracion/fuentes-financiamiento' },
      { label: 'Enmienda', icon: 'research', path: '/configuracion/enmiendas' },
      { label: 'Académico', icon: 'school', path: '/configuracion/academico', children: [
        { label: 'Sede y locales', icon: 'campus', path: '/configuracion/sedes-locales' },
        { label: 'Facultades y carreras', icon: 'school', path: '/configuracion/facultades' },
        { label: 'Programa plan / Motivo acción', icon: 'settings', path: '/configuracion/programa-plan-motivo-accion' },
      ] },
      { label: 'Menús', icon: 'settings', path: '/configuracion/menu' },
      { label: 'Botones', icon: 'settings', path: '/configuracion/botones' },
      { label: 'Perfiles y usuarios', icon: 'users', path: '/configuracion/usuarios-perfiles' },
      { label: 'Notificaciones', icon: 'bell', path: '/configuracion/notificaciones' },
    ] },
  ] }],
};
