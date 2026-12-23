/** Perfil del frontend → código de ROL en SATT.API. Los demás roles usan su código en minúsculas como id de perfil. */
export const PROFILE_ROLE_CODES: Readonly<Record<string, string>> = {
  tesista: 'TESISTA',
  asesor: 'DOCENTE_ASESOR',
  revisor: 'DOCENTE_REVISOR',
  coordinador: 'COORDINADOR',
  grados: 'GRADOS_TITULOS',
  administrativo: 'ADMINISTRADOR',
  jurado: 'JURADO',
  escuela: 'ESCUELA_PROFESIONAL',
};

export function profileIdForRoleCode(code: string): string {
  return Object.entries(PROFILE_ROLE_CODES).find(([, roleCode]) => roleCode === code)?.[0] ?? code.toLocaleLowerCase();
}

export function roleCodeForProfileId(profileId: string): string {
  return PROFILE_ROLE_CODES[profileId] ?? profileId.toLocaleUpperCase().replace(/[^A-Z0-9_]/g, '_');
}
