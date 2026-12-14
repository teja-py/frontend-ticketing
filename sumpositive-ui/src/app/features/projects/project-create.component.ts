import { PermissionStore } from '../../core/services/permission-store.service';
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, FormControl, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, from, of, switchMap, tap } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { Department } from '../../core/models/department.model';
import { CreateProjectRequest, ProjectMemberRequest, ProjectRole, ProjectTemplate, ProjectType, ProjectVisibility, TicketPriority, projectRoleLabel, projectTypes } from '../../core/models/project.model';
import { DepartmentService, PlatformService, ProjectService, UserService } from '../../core/services/api-services';

interface UserOption { id: string; fullName: string; email: string; status: string; }

const dateRangeValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const start = control.get('startDate')?.value;
  const end = control.get('targetEndDate')?.value;
  return start && end && start > end ? { invalidDateRange: true } : null;
};

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="page">
      <header><div><nav><a routerLink="/projects">Projects</a> / Create</nav><h1>Create project</h1></div></header>
      @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }
      @if (loading()) { <p role="status">Loading active organization users…</p> }
      @if (usersError()) { <p role="alert">{{usersError()}} <button type="button" class="secondary" (click)="loadUsers()">Retry</button></p> }
      @if (optionsError()) { <p role="status">{{optionsError()}}</p> }
      @if (created()) { <p role="status">{{created()}} was created. <a routerLink="/projects">Open Projects</a></p> }
      @if (serverErrors().length) { <ul class="field-error">@for(message of serverErrors(); track $index){<li>{{message}}</li>}</ul> }
      <form [formGroup]="form" (ngSubmit)="submit()">
        <fieldset [disabled]="submitting() || !!created()" class="project-fields">
        <section class="section"><h2>Project details</h2><div class="fields">
          <label>Project name *<input formControlName="name" maxlength="120" autocomplete="off">@if(form.controls.name.touched && form.controls.name.invalid){<small class="field-error">Enter a project name with at least two non-space characters.</small>}</label>
          <label>Project key *<input formControlName="projectKey" maxlength="10" autocapitalize="characters" (input)="normalizeKey($event)" placeholder="e.g. NORTHWIND"><small>2–10 uppercase letters or numbers; must start with a letter.</small>@if(form.controls.projectKey.touched && form.controls.projectKey.invalid){<small class="field-error">Use 2–10 uppercase alphanumeric characters starting with a letter.</small>}</label>
          <label>Project type *<select formControlName="projectType" (change)="form.controls.templateId.reset()"><option value="">Select project type</option>@for(type of projectTypes;track type.value){<option [value]="type.value">{{type.label}}</option>}</select>@if(form.controls.projectType.touched && form.controls.projectType.invalid){<small class="field-error">Select a project type.</small>}</label>
          <label>Project template<select formControlName="templateId"><option value="">No template</option>@for(template of availableTemplates();track template.id){<option [value]="template.id">{{template.name}} · {{template.templateCode}}</option>}</select></label>
          <label>Department<select formControlName="departmentId"><option value="">No department</option>@for(department of departments();track department.id){<option [value]="department.id">{{department.name}}</option>}</select></label>
          <label class="wide">Description<textarea formControlName="description" maxlength="1000" rows="4"></textarea>@if(form.controls.description.touched && form.controls.description.invalid){<small class="field-error">Use at most 1000 characters.</small>}</label>
          <label>Project visibility<select formControlName="visibility"><option value="PRIVATE">Private</option><option value="ORG_VISIBLE">Organization Visible</option></select></label>
          <label>Default ticket priority<select formControlName="defaultPriority"><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>CRITICAL</option></select></label>
          <label>Start date<input type="date" formControlName="startDate"></label>
          <label>Target end date<input type="date" formControlName="targetEndDate"></label>
        </div>@if(form.hasError('invalidDateRange')){<p class="field-error">Target end date must be on or after the start date.</p>}</section>
        <section class="section"><h2>Project ownership</h2><div class="fields">
          <label class="wide">Find organization users<input type="search" placeholder="Search by name or email" [value]="userSearch()" (input)="userSearch.set($any($event.target).value)"></label>
          <label>Project Admin *<select formControlName="adminUserId" (change)="onAdminChanged()">
            <option value="">Select Project Admin</option>
            @for(user of matchingUsers(form.controls.adminUserId.value);track user.id){<option [value]="user.id">{{user.fullName}} · {{user.email}}</option>}
          </select>@if(form.controls.adminUserId.touched && form.controls.adminUserId.invalid){<small class="field-error">Select an active Project Admin.</small>}</label>
          <label>Project Lead *<select formControlName="leadUserId">
            <option value="">Select Project Lead</option>
            @for(user of matchingUsers(form.controls.leadUserId.value);track user.id){<option [value]="user.id">{{user.fullName}} · {{user.email}}</option>}
          </select>@if(form.controls.leadUserId.touched && form.controls.leadUserId.invalid){<small class="field-error">Select an active Project Lead.</small>}</label>
        </div></section>
        <section class="section"><div class="section-heading"><div><h2>Initial project members</h2><p>Only active users from this organization are available.</p></div></div>
          @if (rolesError()) { <p class="field-error" role="alert">{{rolesError()}} <button type="button" class="secondary" (click)="loadRoles()">Retry</button></p> }
          <div class="member-add">
            <label>Member<select [formControl]="memberUserId"><option value="">Select member</option>@for(user of availableMembers();track user.id){<option [value]="user.id">{{user.fullName}} · {{user.email}}</option>}</select></label>
            <label>Project role<select [formControl]="memberRole"><option value="">Select role</option>@for(role of projectRoles();track role){<option [value]="role">{{roleLabel(role)}}</option>}</select></label>
            <button class="secondary" type="button" (click)="addInitialMember()" [disabled]="!canAddMember()">Add member</button>
          </div>
          @for(member of initialMembers();track member.userId){<div class="member-row"><span>{{userName(member.userId)}}</span><select [attr.aria-label]="'Project role for ' + userName(member.userId)" (change)="changeInitialRole(member.userId, $any($event.target).value)">
              @for(role of projectRoles();track role){<option [value]="role" [selected]="role === member.projectRole">{{roleLabel(role)}}</option>}
            </select><button type="button" (click)="removeInitialMember(member.userId)" aria-label="Remove initial member">Remove</button></div>}@empty{<p class="empty">No additional members selected.</p>}
        </section>
        </fieldset>
        <div class="actions"><a class="secondary link-button" routerLink="/projects">Cancel</a>@if (permissions.canCreateProject()) { <button class="primary" type="submit" [disabled]="form.invalid || loading() || !activeUsers().length || submitting() || !!created()">{{ submitting() ? 'Creating...' : 'Create project' }}</button> } @else { <p role="alert">You do not have permission to create projects.</p> }</div>
      </form>
    </section>`,
  styles: [`
    .page header{margin-bottom:20px}.page nav{font-size:12px;color:var(--text-secondary)}.page nav a{color:inherit;text-decoration:none}h1{font-size:26px;margin:6px 0}.section{padding:20px 0;border-top:1px solid var(--border-color)}.section h2{font-size:16px;margin:0 0 16px}.section-heading p{margin:5px 0 0;color:var(--text-secondary);font-size:13px}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.fields label,.member-add label{display:grid;gap:6px;font-size:13px;font-weight:650}.fields input,.fields select,.fields textarea,.member-add select{height:42px;width:100%;border:1px solid var(--input-border-color);border-radius:var(--radius);padding:0 10px;background:var(--surface-color)}.fields textarea{height:auto;padding:10px;resize:vertical}.project-fields{border:0;padding:0;margin:0;min-width:0}.member-row select{min-width:0;width:100%;padding:6px;border:1px solid var(--input-border-color);border-radius:var(--radius);background:var(--surface-color)}.fields small{font-size:11px;color:var(--text-secondary);font-weight:400}.wide{grid-column:1/-1}.field-error{font-size:12px;color:var(--error-color)}.member-add{display:grid;grid-template-columns:minmax(200px,1fr) minmax(180px,.7fr) auto;gap:12px;align-items:end}.member-row{display:grid;grid-template-columns:1fr 180px 100px;align-items:center;padding:10px 0;border-bottom:1px solid var(--surface-muted);font-size:13px}.member-row button{border:0;background:none;color:var(--error-color);text-align:right}.empty{color:var(--text-secondary);font-size:13px}.actions{display:flex;justify-content:flex-end;gap:10px;padding:20px 0}.primary,.secondary{height:42px;padding:0 16px;border-radius:var(--radius);font-weight:700}.primary{border:0;background:var(--primary-color);color:#fff}.primary:disabled{opacity:.55}.secondary{display:inline-flex;align-items:center;border:1px solid var(--input-border-color);background:var(--surface-color);color:var(--text-secondary);text-decoration:none}.notice{padding:12px;border-radius:var(--radius);margin:12px 0}.error{background:var(--error-bg);color:var(--error-color)}
    @media(max-width:700px){.fields{grid-template-columns:1fr}.wide{grid-column:auto}.member-add{grid-template-columns:1fr}.member-row{grid-template-columns:1fr auto}.member-row button{grid-column:2}}
  `]
})
export class ProjectCreateComponent implements OnInit {
  readonly templates = signal<ProjectTemplate[]>([]);
  readonly departments = signal<Department[]>([]);
  readonly activeUsers = signal<UserOption[]>([]);
  readonly initialMembers = signal<ProjectMemberRequest[]>([]);
  readonly memberUserId = new FormControl('', { nonNullable: true });
  readonly memberRole = new FormControl<ProjectRole | ''>('', { nonNullable: true });
  readonly userSearch = signal('');
  readonly loading = signal(true);
  readonly rolesError = signal('');
  readonly usersError = signal('');
  readonly optionsError = signal('');
  readonly serverErrors = signal<string[]>([]);
  readonly created = signal('');
  readonly projectTypes = projectTypes;
  readonly roleLabel = projectRoleLabel;
  readonly submitting = signal(false);
  readonly error = signal('');
  readonly projectRoles = signal<ProjectRole[]>([]);
  readonly form;

  constructor(
    fb: FormBuilder,
    private router: Router,
    private projects: ProjectService,
    private platform: PlatformService,
    private departmentsApi: DepartmentService,
    private usersApi: UserService,
    readonly permissions: PermissionStore,
  ) {
    this.form = fb.nonNullable.group({
      name: ['', [Validators.required, Validators.pattern(/.*\S.*\S.*/), Validators.maxLength(120)]],
      projectKey: ['', [Validators.required, Validators.pattern(/^[A-Z][A-Z0-9]{1,9}$/)]],
      description: ['', Validators.maxLength(1000)],
      departmentId: [''],
      templateId: [''],
      projectType: ['' as ProjectType | '', Validators.required],
      visibility: ['PRIVATE' as ProjectVisibility, Validators.required],
      adminUserId: ['', Validators.required],
      leadUserId: ['', Validators.required],
      defaultPriority: ['MEDIUM' as TicketPriority, Validators.required],
      startDate: [''],
      targetEndDate: [''],
    }, { validators: dateRangeValidator });
  }

  ngOnInit(): void {
    this.loadUsers();
    this.loadRoles();
    this.platform.getTemplates().subscribe({
      next: ({ data }) => this.templates.set(data ?? []),
      error: () => this.optionsError.set('Project templates are unavailable. You can continue without a template.'),
    });
    this.departmentsApi.getDepartments().subscribe({
      next: ({ data }) => this.departments.set(data ?? []),
      error: () => this.optionsError.set('Some optional project settings could not be loaded.'),
    });
  }

  loadUsers(): void {
    this.loading.set(true);
    this.usersError.set('');
    this.usersApi.getActiveUsers().pipe(finalize(() => this.loading.set(false))).subscribe({
      next: users => {
        this.activeUsers.set(users);
        if (!users.length) this.usersError.set('No active organization users are available for project ownership.');
      },
      error: () => this.usersError.set('Unable to load active organization users.'),
    });
  }

  loadRoles(): void {
    this.rolesError.set('');
    this.platform.getTemplate('SOFTWARE_DEVELOPMENT').subscribe({
      next: ({ data }) => {
        this.projectRoles.set(data?.defaultRoles ?? []);
        if (!this.projectRoles().length) this.rolesError.set('Project roles are unavailable.');
      },
      error: () => this.rolesError.set('Unable to load roles for additional project members.'),
    });
  }

  normalizeKey(event: Event): void {
    const input = event.target as HTMLInputElement;
    const normalized = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    input.value = normalized;
    this.form.controls.projectKey.setValue(normalized);
  }

  availableTemplates(): ProjectTemplate[] {
    return this.templates().filter(template => template.projectType === this.form.controls.projectType.value);
  }

  matchingUsers(selectedId = ''): UserOption[] {
    const query = this.userSearch().trim().toLowerCase();
    return this.activeUsers().filter(user =>
      user.id === selectedId || `${user.fullName} ${user.email}`.toLowerCase().includes(query));
  }

  availableMembers(): UserOption[] {
    const selected = new Set(this.initialMembers().map(member => member.userId));
    selected.add(this.form.controls.adminUserId.value);
    return this.activeUsers().filter(user => !selected.has(user.id));
  }

  userName(userId: string): string {
    const user = this.activeUsers().find(item => item.id === userId);
    return user ? `${user.fullName} · ${user.email}` : userId;
  }

  addInitialMember(): void {
    const userId = this.memberUserId.value;
    const projectRole = this.memberRole.value;
    if (!projectRole || !this.canAddMember()) return;
    this.initialMembers.update(members => [...members, { userId, projectRole }]);
    this.memberUserId.reset();
    this.memberRole.reset();
  }

  canAddMember(): boolean {
    const role = this.memberRole.value;
    return !!role && this.projectRoles().includes(role)
      && this.availableMembers().some(user => user.id === this.memberUserId.value);
  }

  changeInitialRole(userId: string, role: ProjectRole): void {
    if (!this.projectRoles().includes(role)) return;
    this.initialMembers.update(members => members.map(member =>
      member.userId === userId ? { ...member, projectRole: role } : member));
  }

  removeInitialMember(userId: string): void { this.initialMembers.update(members => members.filter(member => member.userId !== userId)); }

  onAdminChanged(): void {
    const adminId = this.form.controls.adminUserId.value;
    this.removeInitialMember(adminId);
    if (this.memberUserId.value === adminId) this.memberUserId.reset();
  }

  submit(): void {
    if (!this.permissions.canCreateProject() || this.form.invalid || this.loading() || this.submitting() || !!this.created()) {
      this.form.markAllAsTouched();
      return;
    }
    const { adminUserId, projectType, ...value } = this.form.getRawValue();
    if (!projectType || ![adminUserId, value.leadUserId].every(id => this.activeUsers().some(user => user.id === id))) {
      this.error.set('Select an active Project Admin and Project Lead.');
      return;
    }
    this.submitting.set(true);
    this.error.set('');
    this.serverErrors.set([]);
    const request: CreateProjectRequest = {
      ...value,
      projectType,
      name: value.name.trim(),
      description: value.description || undefined,
      departmentId: value.departmentId || undefined,
      templateId: value.templateId || undefined,
      startDate: value.startDate || undefined,
      targetEndDate: value.targetEndDate || undefined,
      initialMembers: [
        { userId: adminUserId, projectRole: 'PROJECT_ADMIN' },
        ...this.initialMembers().filter(member => member.userId !== adminUserId),
      ],
    };
    this.projects.create(request).pipe(
      tap(({ data }) => this.created.set(data.name)),
      switchMap(() => this.permissions.reload().pipe(catchError(() => of(null)))),
      switchMap(() => from(this.router.navigate(['/projects'], { state: { createdProject: this.created() } }))),
      finalize(() => this.submitting.set(false)),
    ).subscribe({
      error: (error: HttpErrorResponse) => {
        if (this.created()) {
          this.error.set('Project created. Open Projects to view it.');
          return;
        }
        const body = error.error;
        this.error.set(typeof body?.message === 'string' ? body.message :
          error.status === 0 ? 'Unable to reach the server. Check your connection and try again.' :
          error.status === 403 ? 'You do not have permission to create projects.' : 'Unable to create project. Please try again.');
        if (error.status === 400 && body?.data && typeof body.data === 'object') {
          this.serverErrors.set(Object.values(body.data).filter((value): value is string => typeof value === 'string'));
        }
      },
    });
  }
}
