import { Injectable, inject, signal } from '@angular/core';

import { type ProfileKey } from './profile-options';
import { AccessControlService } from '../services/access-control.service';
export { profileOptions, type ProfileKey } from './profile-options';

export interface ActiveSession {
  email: string;
  displayName: string;
  profile: ProfileKey;
}

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly access = inject(AccessControlService);
  readonly activeSession = signal<ActiveSession | null>(
    this.restoreSession()
  );

  /**
   * Inicia una sesión para el perfil seleccionado.
   */
  startSession(email: string, profile: ProfileKey, directoryGroups?: string[]): boolean {
    if (!this.access.isProfileUsable(profile)) return false;
    if (directoryGroups && !this.access.matchesDirectoryGroups(profile, directoryGroups)) return false;
    const normalizedEmail = email.trim().toLocaleLowerCase();

    const displayName = normalizedEmail
      .split('@')[0]
      .split(/[._-]+/)
      .filter(Boolean)
      .map(
        (part) =>
          part.charAt(0).toLocaleUpperCase() + part.slice(1)
      )
      .join(' ');

    const session: ActiveSession = {
      email: normalizedEmail,
      displayName,
      profile,
    };

    this.activeSession.set(session);

    try {
      sessionStorage.setItem(
        'satt-session',
        JSON.stringify(session)
      );
    } catch {
      // La sesión permanece en memoria si el almacenamiento falla.
    }
    return true;
  }

  /**
   * Cambia el perfil de la sesión actual.
   */
  switchProfile(profile: ProfileKey): void {
    const current = this.activeSession();

    if (!current) {
      return;
    }

    this.startSession(current.email, profile);
  }

  /**
   * Finaliza la sesión actual.
   */
  endSession(): void {
    this.activeSession.set(null);

    try {
      sessionStorage.removeItem('satt-session');
    } catch {
      // La sesión en memoria ya fue eliminada.
    }
  }

  /**
   * Recupera una sesión guardada y migra identificadores antiguos.
   */
  private restoreSession(): ActiveSession | null {
    try {
      const savedSession = sessionStorage.getItem('satt-session');

      if (!savedSession) {
        return null;
      }

      const saved = JSON.parse(savedSession) as Partial<ActiveSession>;

      if (
        typeof saved.email !== 'string' ||
        typeof saved.displayName !== 'string' ||
        typeof saved.profile !== 'string'
      ) {
        sessionStorage.removeItem('satt-session');
        return null;
      }

      // Compatibilidad con identificadores anteriores.
      // Coordinador nunca se convierte en Administrador Maestro.
      const migrations: Record<string, string> = {
        coordinacion: 'coordinador',
        escuela: 'coordinador',
      };

      const profile = migrations[saved.profile] ?? saved.profile;

      if (
        !saved.email.trim() ||
        !saved.displayName.trim() ||
        !this.access.isProfileUsable(profile)
      ) {
        sessionStorage.removeItem('satt-session');
        return null;
      }

      const session: ActiveSession = {
        email: saved.email,
        displayName: saved.displayName,
        profile,
      };

      if (profile !== saved.profile) {
        sessionStorage.setItem(
          'satt-session',
          JSON.stringify(session)
        );
      }

      return session;
    } catch {
      return null;
    }
  }
}
