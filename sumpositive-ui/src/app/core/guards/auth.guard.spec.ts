import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { EffectivePermissions } from '../models/access-control.model';
import { AuthResponse } from '../models/auth.model';
import { AuthStore } from '../services/auth-store.service';
import { PermissionStore } from '../services/permission-store.service';
import { projectCreateGuard, projectPermissionGuard, ticketCreateGuard } from './auth.guard';

@Component({ template: '' })
class TestPage {}

describe('workspace permission guards', () => {
  const session: AuthResponse = {
    userId: 'user', organizationId: 'org', organizationName: 'Organization', fullName: 'User',
    email: 'user@example.test', orgRole: 'ORG_ADMIN', permissions: ['ORG_CREATE_PROJECT'],
    accessToken: 'test-token', tokenType: 'Bearer', mustResetPassword: false,
  };

  async function navigate(path: string, changes: Partial<EffectivePermissions> = {}) {
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(path);
    const http = TestBed.inject(HttpTestingController);
    const request = await vi.waitFor(() => http.expectOne('/api/v1/access-control/users/user/effective-permissions'));
    request.flush({
      data: {
        userId: 'user', organizationId: 'org', organizationRole: 'ORG_ADMIN',
        organizationPermissions: ['ORG_CREATE_PROJECT'], platformSuperAdmin: false,
        projectRoles: {
          alpha: { projectId: 'alpha', projectRole: 'PROJECT_ADMIN', effectiveProjectPermissions: ['PROJECT_VIEW', 'PROJECT_EDIT_SETTINGS', 'TICKET_CREATE'] },
          beta: { projectId: 'beta', projectRole: 'VIEWER', effectiveProjectPermissions: ['PROJECT_VIEW'] },
        },
        ...changes,
      },
    });
    await navigation;
    http.verify();
    return TestBed.inject(Router).url;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      provideRouter([
        { path: 'projects/create', component: TestPage, canActivate: [projectCreateGuard] },
        { path: 'projects/:projectId/settings', component: TestPage, canActivate: [projectPermissionGuard('PROJECT_EDIT_SETTINGS')] },
        { path: 'tickets/create', component: TestPage, canActivate: [ticketCreateGuard] },
        { path: 'access-denied', component: TestPage },
      ]),
    ] });
    TestBed.inject(AuthStore).setSession(session);
  });

  afterEach(() => TestBed.inject(AuthStore).clearSession());

  it('restores effective grants on direct navigation and admits an authorized Organization Admin', async () => {
    expect(await navigate('/projects/create')).toBe('/projects/create');
  });

  it('allows an Organization Admin to create the first project', async () => {
    expect(await navigate('/projects/create', { projectRoles: {} })).toBe('/projects/create');
  });

  it('refreshes a cached creation grant before opening the Create Project page', async () => {
    TestBed.inject(PermissionStore).ensureLoaded().subscribe();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/access-control/users/user/effective-permissions').flush({
      data: {
        userId: 'user', organizationId: 'org', organizationRole: 'ORG_ADMIN',
        organizationPermissions: ['ORG_CREATE_PROJECT'], platformSuperAdmin: false, projectRoles: {},
      },
    });
    expect(await navigate('/projects/create', { organizationPermissions: [], projectRoles: {} })).toBe('/access-denied');
  });

  it('denies a Project Admin without an explicit creation grant', async () => {
    expect(await navigate('/projects/create', { organizationRole: 'TEAM_MEMBER', organizationPermissions: [] })).toBe('/access-denied');
  });

  it('denies a Team Member with Project Admin membership even if a legacy creation grant is present', async () => {
    expect(await navigate('/projects/create', { organizationRole: 'TEAM_MEMBER' })).toBe('/access-denied');
  });

  it('denies platform access to project creation even with both grants', async () => {
    expect(await navigate('/projects/create', { platformSuperAdmin: true })).toBe('/access-denied');
  });

  it('rejects permissions from a different organization', async () => {
    expect(await navigate('/projects/create', { organizationId: 'another-org' })).toBe('/access-denied');
  });

  it('denies settings access using a grant from another project', async () => {
    expect(await navigate('/projects/beta/settings')).toBe('/access-denied');
  });

  it('denies ticket creation using a grant from another project', async () => {
    expect(await navigate('/tickets/create?projectId=beta')).toBe('/access-denied');
  });

  it('allows a Project Manager to create tickets in their project without an organization ticket grant', async () => {
    expect(await navigate('/tickets/create?projectId=alpha', {
      organizationPermissions: [],
      projectRoles: {
        alpha: { projectId: 'alpha', projectKey: 'ALPHA', projectName: 'Alpha', projectRole: 'PROJECT_MANAGER', effectiveProjectPermissions: ['TICKET_CREATE'] },
      },
    })).toBe('/tickets/create?projectId=alpha');
  });
});
