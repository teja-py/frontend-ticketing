import { Injectable, computed, signal } from '@angular/core';
import { Observable, map, of, tap, throwError } from 'rxjs';
import { EffectivePermissions } from '../models/access-control.model';
import { AccessControlService } from './api-services';
import { AuthStore } from './auth-store.service';

@Injectable({ providedIn: 'root' })
export class PermissionStore {
  private readonly loaded = signal<EffectivePermissions | null>(null);
  readonly effective = computed(() => {
    const effective = this.loaded();
    const session = this.auth.session();
    return effective && session && effective.userId === session.userId && effective.organizationId === session.organizationId
      ? effective : null;
  });
  readonly platformSuperAdmin = computed(() => this.effective()?.platformSuperAdmin ?? false);
  readonly organizationPermissions = computed(() => this.platformSuperAdmin() ? [] : this.effective()?.organizationPermissions ?? []);
  readonly projectRoles = computed(() => this.platformSuperAdmin() ? {} : this.effective()?.projectRoles ?? {});

  constructor(private access: AccessControlService, private auth: AuthStore) {}

  ensureLoaded(): Observable<EffectivePermissions> {
    const cached = this.effective();
    if (cached) return of(cached);
    const session = this.auth.session();
    if (!session?.userId || !session.organizationId) {
      return throwError(() => new Error('An authenticated organization session is required.'));
    }
    return this.access.getEffectivePermissions(session.userId).pipe(
      map(({ data }) => {
        const current = this.auth.session();
        if (!data || data.userId !== session.userId || data.organizationId !== session.organizationId ||
            current?.userId !== session.userId || current.organizationId !== session.organizationId) {
          throw new Error('Effective permissions do not match the authenticated organization and user.');
        }
        return data;
      }),
      tap(data => this.loaded.set(data)),
    );
  }

  clear(): void { this.loaded.set(null); }

  reload(): Observable<EffectivePermissions> {
    this.clear();
    return this.ensureLoaded();
  }

  canCreateProject(): boolean {
    return this.effective()?.organizationRole === 'ORG_ADMIN' && this.hasOrganizationPermission('ORG_CREATE_PROJECT');
  }

  canAccessProjects(): boolean {
    const effective = this.effective();
    return !!effective?.organizationId && !effective.platformSuperAdmin;
  }

  canAccessSupport(): boolean {
    return this.hasOrganizationPermission('SUPPORT_SUBMIT_REQUEST') || this.hasOrganizationPermission('SUPPORT_WORK_QUEUE');
  }

  hasOrganizationPermission(permission: string): boolean {
    return this.organizationPermissions().includes(permission);
  }

  hasPlatformPermission(permission: string): boolean {
    return this.platformSuperAdmin() && (this.effective()?.organizationPermissions.includes(permission) ?? false);
  }

  hasProjectPermission(projectId: string, permission: string): boolean {
    const project = this.projectRoles()[projectId];
    return project?.projectId === projectId && project.effectiveProjectPermissions.includes(permission);
  }

  hasAnyProjectPermission(permission: string): boolean {
    return Object.keys(this.projectRoles()).some(id => this.hasProjectPermission(id, permission));
  }

  projectSettingsAllowed(projectId: string): boolean {
    return this.hasProjectPermission(projectId, 'PROJECT_EDIT_SETTINGS');
  }

  hasAdministrationAccess(): boolean {
    if (this.platformSuperAdmin()) return true;
    return this.organizationPermissions().some(permission =>
      permission === 'ORG_EDIT_SETTINGS' ||
      permission === 'ORG_MANAGE_USERS' ||
      permission === 'ORG_MANAGE_TEAMS' ||
      permission === 'ORG_MANAGE_ROLES' ||
      permission === 'ORG_VIEW_AUDIT_LOG'
    );
  }
}
