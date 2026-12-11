export const profileOptions = [
  {
    key: 'tesista',
    label: 'Tesista',
    description: 'Propuestas, asesorías y avance de titulación.',
    initials: 'TE',
    initialPath: '/tesista?section=home',
  },
  {
    key: 'asesor',
    label: 'Asesor',
    description: 'Seguimiento y asesoría de tesistas.',
    initials: 'AS',
    initialPath: '/home',
  },
  {
    key: 'revisor',
    label: 'Revisor',
    description: 'Evaluación de propuestas e informes de revisión.',
    initials: 'RE',
    initialPath: '/revisiones',
  },
  {
    key: 'jurado',
    label: 'Jurado',
    description: 'Evaluación de propuestas y sustentaciones.',
    initials: 'JU',
    initialPath: '/defensa',
  },
  {
    key: 'coordinador',
    label: 'Coordinador',
    description:
      'Coordinación y supervisión de los procesos de la Escuela Profesional.',
    initials: 'CO',
    initialPath: '/home',
  },
  {
    key: 'ciei',
    label: 'Comité de Ética (CIEI)',
    description:
      'Evaluación ética institucional y solicitudes de enmienda.',
    initials: 'CE',
    initialPath: '/ciei',
  },
  {
    key: 'grados',
    label: 'Grados y Títulos',
    description:
      'Validación pre/post-sustentación, biblioteca y SUNEDU.',
    initials: 'GT',
    initialPath: '/grados',
  },
  {
    key: 'administrativo',
    label: 'Administrador Maestro',
    description:
      'Administración integral del aplicativo, perfiles y permisos.',
    initials: 'AD',
    initialPath: '/home',
  },
  {
    key: 'workflow-docente-ciei',
    label: 'Docente CIEI',
    description:
      'Funciones docentes asignadas dentro del CIEI.',
    initials: 'DC',
    initialPath: '/home',
  },
] as const;

export type ProfileKey = string;
