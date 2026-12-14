import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { PermissionStore } from '../../core/services/permission-store.service';
import { ProjectCreateComponent } from './project-create.component';

describe('Create project', () => {
  it('loads active users across pages and submits an explicit Project Admin separate from the lead', () => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: PermissionStore, useValue: { canCreateProject: () => true, reload: () => of({}) } },
    ] });
    const fixture = TestBed.createComponent(ProjectCreateComponent);
    const http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    http.expectOne('/api/v1/platform/templates').flush({ message: 'Unavailable' }, { status: 503, statusText: 'Unavailable' });
    http.expectOne('/api/v1/platform/templates/SOFTWARE_DEVELOPMENT').flush({ data: {
      id: 'software', templateCode: 'SOFTWARE_DEVELOPMENT', name: 'Software Development',
      projectType: 'SOFTWARE_DEVELOPMENT', defaultRoles: [
        'PROJECT_ADMIN', 'PROJECT_MANAGER', 'SCRUM_MASTER', 'PRODUCT_OWNER', 'BUSINESS_ANALYST',
        'TECHNICAL_LEAD', 'DEVELOPER', 'QA_ENGINEER', 'DEVOPS_ENGINEER', 'RELEASE_MANAGER',
        'UI_UX_DESIGNER', 'TECHNICAL_REVIEWER', 'VIEWER',
      ],
    } });
    http.expectOne('/api/v1/departments').flush({ data: [] });
    http.expectOne(request => request.url === '/api/v1/users' && request.params.get('page') === '0')
      .flush({ data: { pageNumber: 0, totalPages: 2, content: [
        { id: 'lead', fullName: 'Project Lead', email: 'lead@example.test', status: 'ACTIVE' },
      ] } });
    http.expectOne(request => request.url === '/api/v1/users' && request.params.get('page') === '1')
      .flush({ data: { pageNumber: 1, totalPages: 2, content: [
        { id: 'admin', fullName: 'Team Member', email: 'member@example.test', status: 'ACTIVE', orgRole: 'TEAM_MEMBER' },
        { id: 'tester', fullName: 'Project Tester', email: 'tester@example.test', status: 'ACTIVE' },
        { id: 'dev', fullName: 'Developer', email: 'dev@example.test', status: 'ACTIVE' },
        { id: 'inactive', fullName: 'Inactive User', email: 'inactive@example.test', status: 'DEACTIVATED' },
      ] } });
    fixture.detectChanges();

    const component = fixture.componentInstance;
    const page: HTMLElement = fixture.nativeElement;
    const submit = page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const ownership: HTMLSelectElement = fixture.nativeElement.querySelector('[formControlName="adminUserId"]');
    expect(Array.from(ownership.options, option => option.textContent)).toContain('Team Member · member@example.test');
    expect(Array.from(ownership.options, option => option.value)).not.toContain('inactive');
    expect(fixture.nativeElement.textContent).toContain('QA Engineer / Tester');
    component.userSearch.set('member@example.test');
    fixture.detectChanges();
    expect(Array.from(ownership.options, option => option.value)).toEqual(['', 'admin']);
    component.userSearch.set('');

    component.form.patchValue({ name: 'Example', projectKey: 'EX', projectType: 'SOFTWARE_DEVELOPMENT' });
    fixture.detectChanges();
    expect(submit.disabled).toBe(true);
    component.submit();
    http.expectNone({ method: 'POST', url: '/api/v1/projects' });
    component.form.controls.adminUserId.setValue('admin');
    component.submit();
    http.expectNone({ method: 'POST', url: '/api/v1/projects' });
    component.form.controls.leadUserId.setValue('lead');
    fixture.detectChanges();
    expect(submit.disabled).toBe(false);
    const [member, role] = page.querySelectorAll<HTMLSelectElement>('.member-add select');
    const add = page.querySelector<HTMLButtonElement>('.member-add button')!;
    const select = (control: HTMLSelectElement, value: string) => {
      control.value = value;
      control.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    expect(role.options.length).toBe(14);
    select(member, 'dev');
    select(role, 'DEVELOPER');
    expect(add.disabled).toBe(false);
    select(ownership, 'dev');
    expect(add.disabled).toBe(true);
    expect(member.value).toBe('');
    select(ownership, 'admin');
    select(member, 'dev');
    add.click();
    fixture.detectChanges();
    expect(member.value).toBe('');
    expect(role.value).toBe('');
    expect(Array.from(member.options, option => option.value)).not.toContain('dev');
    select(member, 'tester');
    select(role, 'QA_ENGINEER');
    add.click();
    fixture.detectChanges();
    expect(page.querySelector('.member-row')?.textContent).toContain('dev@example.test');
    const devRole = page.querySelector<HTMLSelectElement>('.member-row select')!;
    select(devRole, 'VIEWER');
    expect(component.initialMembers()[0].projectRole).toBe('VIEWER');
    page.querySelector<HTMLButtonElement>('.member-row button')!.click();
    fixture.detectChanges();
    expect(component.initialMembers().map(member => member.userId)).toEqual(['tester']);
    select(member, 'dev');
    select(role, 'DEVELOPER');
    add.click();
    fixture.detectChanges();
    http.expectNone({ method: 'POST', url: '/api/v1/projects' });
    expect(submit.disabled).toBe(false);
    submit.click();

    const request = http.expectOne({ method: 'POST', url: '/api/v1/projects' });
    expect(request.request.body).toMatchObject({
      name: 'Example', leadUserId: 'lead', projectType: 'SOFTWARE_DEVELOPMENT', visibility: 'PRIVATE',
      initialMembers: [
        { userId: 'admin', projectRole: 'PROJECT_ADMIN' },
        { userId: 'tester', projectRole: 'QA_ENGINEER' },
        { userId: 'dev', projectRole: 'DEVELOPER' },
      ],
    });
    expect(request.request.body).not.toHaveProperty('adminUserId');
    request.flush({ message: 'Project key already exists.' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Project key already exists.');
    expect(submit.disabled).toBe(false);
    page.querySelectorAll<HTMLButtonElement>('.member-row button').forEach(button => button.click());
    fixture.detectChanges();
    submit.click();
    const retry = http.expectOne({ method: 'POST', url: '/api/v1/projects' });
    expect(retry.request.body.initialMembers).toEqual([{ userId: 'admin', projectRole: 'PROJECT_ADMIN' }]);
    retry.flush({ data: { id: 'project', name: 'Example' } });
    expect(navigate).toHaveBeenCalledWith(['/projects'], { state: { createdProject: 'Example' } });
    http.verify();
  });
});
