import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { PermissionStore } from '../../core/services/permission-store.service';
import { WorkspaceListComponent } from './workspace-list.component';

describe('Projects list', () => {
  it('renders a project returned by the API even when the Organization Admin has no project membership', () => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { data: { title: 'Projects' } } } },
      { provide: PermissionStore, useValue: {
        effective: () => ({ organizationRole: 'ORG_ADMIN' }),
        canCreateProject: () => true,
        projectSettingsAllowed: () => false,
      } },
    ] });
    const fixture = TestBed.createComponent(WorkspaceListComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(request => request.url === '/api/v1/projects' && request.params.get('page') === '0')
      .flush({ data: { totalPages: 1, totalElements: 1, content: [{
        id: 'project-id', name: 'New project', projectKey: 'NEW', projectType: 'GENERAL',
        projectAdminNames: ['Assigned Admin'], leadFullName: 'Assigned Lead', status: 'ACTIVE',
        visibility: 'PRIVATE', currentUserRole: null,
      }] } });
    fixture.detectChanges();

    const page: HTMLElement = fixture.nativeElement;
    const row = page.querySelector('tbody tr');
    expect(row?.textContent).toContain('New project');
    expect(row?.textContent).toContain('Assigned Admin');
    expect(row?.querySelector('a')?.getAttribute('href')).toBe('/projects/project-id');
    expect(row?.textContent).not.toContain('Settings');
    expect(page.querySelector('.project-empty')).toBeNull();
    http.verify();
  });
});
