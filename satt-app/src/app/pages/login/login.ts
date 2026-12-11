import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import {
  ProfileKey,
  SessionService,
  profileOptions,
} from '../../auth/session.service';

import { AccessControlService } from '../../services/access-control.service';

interface LoginProfile {
  key: ProfileKey;
  label: string;
  description: string;
  initials: string;
  initialPath: string;
}

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginPage {
  private readonly accessControl = inject(AccessControlService);
  private readonly sessionService = inject(SessionService);
  private readonly router = inject(Router);

  readonly currentYear = new Date().getFullYear();

  // Estado de la pantalla.
  step: 'credentials' | 'profile' = 'credentials';

  // Credenciales.
  email = '';
  password = '';

  // Perfil seleccionado.
  selectedProfile: ProfileKey | null = null;

  // Evita envíos duplicados.
  isSubmitting = false;

  /**
   * Normaliza textos para comparar nombres de perfiles.
   */
  private normalize(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .trim()
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ');
  }

  /**
   * Iniciales del usuario.
   */
  get userInitials(): string {
    const username = this.email.split('@')[0] ?? '';

    const initials = username
      .split(/[._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toLocaleUpperCase();

    return initials || 'US';
  }

  /**
   * Nombre mostrado a partir del correo institucional.
   */
  get userName(): string {
    const username = this.email.split('@')[0] ?? '';

    return username
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());
  }

  /**
   * Nombre del perfil seleccionado.
   */
  get userRole(): string {
    return (
      this.profiles.find(
        (profile) => profile.key === this.selectedProfile
      )?.label ?? 'Cuenta institucional'
    );
  }

  /**
   * Perfiles disponibles.
   *
   * - Solo muestra perfiles activos.
   * - Excluye Secretaría y los perfiles independientes
   *   de Director de Escuela Profesional y Escuela Profesional.
   * - Elimina duplicados por nombre normalizado.
   * - Prioriza los identificadores de profileOptions.
   * - Conserva las rutas configuradas.
   */
  get profiles(): LoginProfile[] {
  const excludedProfiles = new Set([
    'secretaria',
    'director de escuela profesional',
    'escuela profesional',
    'director de escuela',
  ]);

  // Nombres alternativos que representan el mismo perfil.
  const aliases: Record<string, string> = {
    'coordinacion': 'coordinador',
    'coordinador de escuela': 'coordinador',
    'coordinador de escuela profesional': 'coordinador',
    'administrador': 'administrativo',
    'administrador maestro': 'administrativo',
    'comite de etica': 'ciei',
    'comite de etica ciei': 'ciei',
    'docente del ciei': 'workflow-docente-ciei',
  };

  const canonicalKeys = new Set<string>(
    profileOptions.map((option) => option.key)
  );

  const optionsByKey = new Map<
    string,
    (typeof profileOptions)[number]
  >(
    profileOptions.map((option) => [option.key, option])
  );

  const configuredProfiles = this.accessControl
    .profiles()
    .filter((profile) => profile.active && !!this.accessControl.firstAccessiblePath(String(profile.id)));

  // Primero normalizamos y agrupamos los perfiles por su rol canónico.
  const uniqueProfiles = new Map<string, LoginProfile>();

  for (const profile of configuredProfiles) {
    const normalizedName = this.normalize(profile.name);
    const normalizedId = this.normalize(profile.id);

    if (
      excludedProfiles.has(normalizedName) ||
      excludedProfiles.has(normalizedId)
    ) {
      continue;
    }

    const normalizedIdKey = aliases[normalizedId] ?? normalizedId;
    const normalizedNameKey =
      aliases[normalizedName] ?? normalizedName;

    // Preferimos el identificador canónico cuando existe.
    const canonicalKey = canonicalKeys.has(profile.id)
      ? profile.id
      : canonicalKeys.has(normalizedIdKey)
        ? normalizedIdKey
        : canonicalKeys.has(normalizedNameKey)
          ? normalizedNameKey
          : null;

    const key = canonicalKey ?? profile.id;

    const option = optionsByKey.get(key);

    const label = option?.label ?? profile.name;
    const deduplicationKey = canonicalKey ?? normalizedNameKey;

    if (uniqueProfiles.has(deduplicationKey)) {
      // Si encontramos el identificador canónico, este tiene prioridad.
      if (canonicalKey) {
        const existing = uniqueProfiles.get(deduplicationKey)!;

        uniqueProfiles.set(deduplicationKey, {
          ...existing,
          key,
          label,
          description:
            option?.description ?? existing.description,
          initials:
            option?.initials ?? existing.initials,
          initialPath:
            option?.initialPath ?? existing.initialPath,
        });
      }

      continue;
    }

    uniqueProfiles.set(deduplicationKey, {
      key,
      label,
      description:
        option?.description ??
        'Acceso según las funciones asignadas a este perfil.',
      initials:
        option?.initials ??
        profile.name.slice(0, 2).toLocaleUpperCase(),
      initialPath: this.initialPathFor(key, option?.initialPath ?? '/home'),
    });
  }

  return Array.from(uniqueProfiles.values());
}

private initialPathFor(profileId: string, preferred: string): string {
  if (this.accessControl.canAccessPath(profileId, preferred)) return preferred;
  const firstItem = this.accessControl.menuFor(profileId, []).flatMap((section) => section.items)[0];
  return firstItem?.path ?? '/home';
}

  /**
   * Paso 1: validar el formulario y mostrar los perfiles.
   */
  continueToProfile(isValid: boolean): void {
    if (!isValid || this.isSubmitting) {
      return;
    }

    this.selectedProfile = null;
    this.step = 'profile';
  }

  /**
   * Regresar al formulario de credenciales.
   */
  backToCredentials(): void {
    if (this.isSubmitting) {
      return;
    }

    this.selectedProfile = null;
    this.step = 'credentials';
  }

  /**
   * Seleccionar un perfil disponible.
   */
  selectProfile(profileKey: ProfileKey): void {
    const profile = this.profiles.find(
      (item) => item.key === profileKey
    );

    if (!profile || this.isSubmitting) {
      return;
    }

    this.selectedProfile = profile.key;
  }

  /**
   * Ingresar con el perfil seleccionado.
   */
  async enterWithProfile(): Promise<void> {
    if (!this.selectedProfile || this.isSubmitting) {
      return;
    }

    const profile = this.profiles.find(
      (item) => item.key === this.selectedProfile
    );

    if (!profile) {
      this.selectedProfile = null;
      this.step = 'profile';
      return;
    }

    this.isSubmitting = true;

    try {
      const started = this.sessionService.startSession(
        this.email.trim(),
        profile.key
      );

      if (!started) {
        this.isSubmitting = false;
        this.step = 'profile';
        return;
      }

      const navigated = await this.router.navigateByUrl(
        profile.initialPath
      );

      if (!navigated) {
        this.isSubmitting = false;
      }
    } catch (error) {
      console.error(
        'Error al ingresar con el perfil seleccionado:',
        error
      );

      this.isSubmitting = false;
    }
  }

  /**
   * Recuperación de contraseña.
   */
  forgotPassword(): void {
    window.alert(
      'Para recuperar tu contraseña, contacta con soporte académico.'
    );
  }
}
