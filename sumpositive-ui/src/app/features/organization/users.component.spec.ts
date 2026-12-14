import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { UserSummary } from '../../core/models/user.model';
import { AuthStore } from '../../core/services/auth-store.service';
import { PermissionStore } from '../../core/services/permission-store.service';
import { UsersComponent } from './users.component';

describe('Organization user directory', () => {
  const employee: UserSummary = {
    id: 'employee', fullName: 'Example Employee', email: 'employee@example.test',
    jobTitle: null, departmentId: null, departmentName: null, orgRole: 'TEAM_MEMBER',
    status: 'ACTIVE', lastLoginAt: null,
  };
  const counts = { activeUsers: 2, pendingInvites: 0, deactivatedUsers: 0, orgAdmins: 1 };

  function setup(role = 'ORG_ADMIN', canManage = true, rows = [employee]) {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      { provide: AuthStore, useValue: { session: () => ({ userId: 'admin', orgRole: role }) } },
      { provide: PermissionStore, useValue: { hasOrganizationPermission: (permission: string) => canManage && permission === 'ORG_MANAGE_USERS' } },
    ] });
    const fixture = TestBed.createComponent(UsersComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/departments').flush({ data: [] });
    if (canManage) http.expectOne('/api/v1/users/stats').flush({ data: counts });
    http.expectOne(request => request.url === '/api/v1/users').flush({ data: { content: rows, totalPages: 1 } });
    fixture.detectChanges();
    return { fixture, http };
  }

  afterEach(() => vi.restoreAllMocks());

  it('offers only assignable roles for invitations and defaults to Team Member', () => {
    const { fixture, http } = setup();
    fixture.componentInstance.showInvite.set(true);
    fixture.detectChanges();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select[formControlName="orgRole"]');
    expect(Array.from(select.options, option => option.textContent)).toEqual([
      'Organization Admin', 'IT Support Admin', 'IT Support Agent', 'Team Member',
    ]);
    expect(select.value).toBe('TEAM_MEMBER');

    fixture.componentInstance.inviteForm.patchValue({
      fullName: 'Example Employee', email: 'employee@example.test', orgRole: 'PROJECT_MANAGER',
    });
    fixture.componentInstance.invite();
    http.expectNone('/api/v1/invitations');
    http.verify();
  });

  it('confirms deactivation, refreshes the directory and reports success after the response', () => {
    const { fixture, http } = setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const menu = fixture.nativeElement.querySelector('details');
    menu.open = true;
    menu.querySelector('button').click();

    expect(confirm).toHaveBeenCalledWith('Are you sure you want to remove this user from the organization?');
    const removal = http.expectOne({ method: 'PATCH', url: '/api/v1/users/employee/status' });
    expect(removal.request.body).toEqual({ status: 'DEACTIVATED' });
    expect(fixture.componentInstance.notice()).toBe('');
    const deactivated = { ...employee, status: 'DEACTIVATED' };
    removal.flush({ success: true, data: deactivated });
    http.expectOne(request => request.url === '/api/v1/users').flush({ data: { content: [deactivated], totalPages: 1 } });
    http.expectOne('/api/v1/users/stats').flush({ data: { ...counts, activeUsers: 1, deactivatedUsers: 1 } });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role=status]').textContent).toContain('Example Employee was deactivated.');
    expect(fixture.nativeElement.textContent).toContain('DEACTIVATED');
    expect(fixture.nativeElement.querySelector('details button').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.removal-reason').textContent).toContain('already deactivated');
    http.verify();
  });

  it('does not submit a cancelled removal', () => {
    const { fixture, http } = setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    fixture.componentInstance.removeUser(employee);
    http.expectNone('/api/v1/users/employee/status');
    http.verify();
  });

  it('shows backend policy errors without reporting success', () => {
    const { fixture, http } = setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fixture.componentInstance.removeUser(employee);
    http.expectOne('/api/v1/users/employee/status').flush({ message: 'Removal denied by policy' }, {
      status: 403, statusText: 'Forbidden',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Removal denied by policy');
    expect(fixture.componentInstance.notice()).toBe('');
    http.verify();
  });

  it.each([['TEAM_MEMBER', true], ['ORG_ADMIN', false]] as const)(
    'requires the Organization Admin role and user-management permission (%s, %s)',
    (role, permission) => {
      const { fixture, http } = setup(role, permission);
      expect(fixture.nativeElement.querySelector('details button')).toBeNull();
      fixture.componentInstance.removeUser(employee);
      http.expectNone('/api/v1/users/employee/status');
      http.verify();
    },
  );

  it('protects the signed-in admin, platform admins and the last active organization admin', () => {
    const { fixture, http } = setup('ORG_ADMIN', true, [
      { ...employee, id: 'admin' },
      { ...employee, id: 'platform', orgRole: 'PLATFORM_ADMIN' },
      { ...employee, id: 'last-admin', orgRole: 'ORG_ADMIN' },
    ]);
    expect(fixture.nativeElement.querySelectorAll('details button:disabled').length).toBe(3);
    expect(fixture.nativeElement.textContent).toContain('You cannot remove your own account.');
    http.verify();
  });
});

describe('Change organization role', () => {
  it('shows the legacy role in the summary and requires an explicit replacement', () => {
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: {
        paramMap: { get: () => 'employee' }, queryParamMap: { get: () => 'edit' },
      } } },
      { provide: AuthStore, useValue: { session: () => ({ userId: 'admin', orgRole: 'ORG_ADMIN' }) } },
      { provide: PermissionStore, useValue: { hasOrganizationPermission: () => true } },
    ] });
    const fixture = TestBed.createComponent(UsersComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/departments').flush({ data: [] });
    http.expectOne('/api/v1/users/employee').flush({ data: {
      id: 'employee', fullName: 'Example Employee', email: 'employee@example.test',
      status: 'ACTIVE', orgRole: 'PROJECT_MANAGER', teams: [], projects: [],
    } });
    http.expectOne('/api/v1/invitations/users/employee/resendable').flush({ data: null });
    fixture.detectChanges();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('.role-form select');
    expect(fixture.nativeElement.querySelector('.summary').textContent).toContain('Project Manager');
    expect(select.value).toBe('');
    expect(Array.from(select.options, option => option.value)).not.toContain('PROJECT_MANAGER');
    expect(fixture.nativeElement.querySelector('.role-form button').disabled).toBe(true);

    fixture.componentInstance.roleForm.controls.orgRole.setValue('PROJECT_MANAGER');
    fixture.componentInstance.saveRole();
    http.expectNone('/api/v1/access-control/users/employee/organization-role');
    http.verify();
  });
});

describe('Employee team transfer', () => {
  it('adds the destination first and reports a failed source removal as partial', () => {
    const user = {
      id: 'employee', fullName: 'Example Employee', status: 'ACTIVE', departmentId: 'original-department',
      teams: [{ teamId: 'origin', teamName: 'Original Team', teamLead: false }],
      projects: [{ projectId: 'project', projectKey: 'PROJ', projectName: 'Example Project', projectRole: 'DEVELOPER' }],
    };
    const target = { id: 'destination', name: 'Destination Team', departmentName: 'Other department' };
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: {
        paramMap: { get: () => 'employee' }, queryParamMap: { get: () => 'teams' },
      } } },
      { provide: AuthStore, useValue: { session: () => ({ userId: 'admin', orgRole: 'ORG_ADMIN' }) } },
      { provide: PermissionStore, useValue: {
        hasOrganizationPermission: (permission: string) => ['ORG_MANAGE_USERS', 'ORG_MANAGE_TEAMS'].includes(permission),
      } },
    ] });
    const fixture = TestBed.createComponent(UsersComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/departments').flush({ data: [] });
    http.expectOne('/api/v1/teams').flush({ data: [target] });
    http.expectOne('/api/v1/users/employee').flush({ data: user });
    http.expectOne(request => request.url.includes('resendable')).flush({ data: null });

    const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      const current = fixture.componentInstance.user();
      expect(current).toBeTruthy();
      fixture.componentInstance.updateTeamMembership(current!, 'destination', 'origin');
      const addition = http.expectOne({ method: 'POST', url: '/api/v1/teams/destination/members' });
      expect(addition.request.body).toEqual({ userId: 'employee', teamLead: false });
      http.expectNone('/api/v1/teams/origin/members/employee');
      addition.flush({ data: target });
      http.expectOne({ method: 'DELETE', url: '/api/v1/teams/origin/members/employee' })
        .flush({ message: 'Source could not be updated' }, { status: 409, statusText: 'Conflict' });
      http.expectOne('/api/v1/users/employee').flush({ data: {
        ...user, teams: [...user.teams, { teamId: 'destination', teamName: target.name }],
      } });
      http.expectOne(request => request.url.includes('resendable')).flush({ data: null });

      expect(fixture.componentInstance.error()).toContain('Transfer incomplete');
      expect(fixture.componentInstance.notice()).toBe('');
      expect(fixture.componentInstance.user()?.projects).toEqual(user.projects);
      expect(fixture.componentInstance.user()?.departmentId).toBe(user.departmentId);
      http.verify();
    } finally {
      confirmation.mockRestore();
    }
  });
});
