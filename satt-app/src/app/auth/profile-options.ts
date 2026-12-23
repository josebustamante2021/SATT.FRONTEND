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
    initialPath: '/bandeja-solicitudes',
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
    key: 'grados',
    label: 'Grados y Títulos',
    description:
      'Validación pre/post-sustentación, biblioteca y SUNEDU.',
    initials: 'GT',
    initialPath: '/home',
  },
  {
    key: 'administrativo',
    label: 'Administrador Maestro',
    description:
      'Administración integral del aplicativo, perfiles y permisos.',
    initials: 'AD',
    initialPath: '/home',
  },
] as const;

export type ProfileKey = string;
