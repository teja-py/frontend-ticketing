import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthStore } from '../../core/services/auth-store.service';
import { PermissionStore } from '../../core/services/permission-store.service';
import { MainLayoutComponent } from './main-layout.component';

describe('Project navigation', () => {
  function links(role: string, canViewProject: boolean): string[] {
    const organizationAdmin = role === 'ORG_ADMIN';
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: AuthStore, useValue: { session: () => ({ fullName: 'Fixture User', orgRole: role }) } },
      { provide: PermissionStore, useValue: {
        effective: () => ({ organizationRole: role }),
        platformSuperAdmin: () => false,
        projectRoles: () => ({}),
        hasAnyProjectPermission: () => canViewProject,
        canAccessSupport: () => true,
        hasAdministrationAccess: () => organizationAdmin,
        hasOrganizationPermission: () => organizationAdmin,
      } },
    ] });
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    const layout: HTMLElement = fixture.nativeElement;
    return Array.from(
      layout.querySelectorAll('nav > a, nav > b'),
      element => (element.textContent ?? '').replace(/^[^A-Za-z]+/, '').trim(),
    );
  }

  it('places Projects between Roles & permissions and Activity & audit for Organization Admin', () => {
    expect(links('ORG_ADMIN', true)).toEqual([
      'Workspace', 'My work', 'IT Support', 'Administration',
      'Departments', 'Teams', 'Users', 'Roles & permissions', 'Projects', 'Activity & audit', 'Organization',
    ]);
  });

  it('places Projects under Workspace for an authorized project member', () => {
    expect(links('TEAM_MEMBER', true).slice(0, 3)).toEqual(['Workspace', 'My work', 'Projects']);
  });

  it('hides Projects for an IT Support user without project permissions', () => {
    expect(links('IT_SUPPORT_AGENT', false)).toEqual(['Workspace', 'My work', 'IT Support']);
  });
});
