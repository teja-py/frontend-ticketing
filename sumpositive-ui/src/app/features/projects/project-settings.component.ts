import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Department } from '../../core/models/department.model';
import { ProjectDetail, ProjectVisibility, TicketPriority, UpdateProjectRequest } from '../../core/models/project.model';
import { DepartmentService, ProjectService, UserService } from '../../core/services/api-services';

interface UserOption { id: string; fullName: string; email: string; status: string; }
const dateRangeValidator: ValidatorFn = control => {
  const start = control.get('startDate')?.value;
  const end = control.get('targetEndDate')?.value;
  return start && end && start > end ? { invalidDateRange: true } satisfies ValidationErrors : null;
};

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="page">
      <header><div><nav><a routerLink="/projects">Projects</a> / <a [routerLink]="['/projects',projectId]">{{project()?.projectKey || 'Project'}}</a> / Settings</nav><h1>Project settings</h1></div>@if(project(); as current){<button class="secondary" type="button" (click)="toggleArchive(current)">{{current.status==='ARCHIVED'?'Restore project':'Archive project'}}</button>}</header>
      @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }
      @if (notice()) { <div class="notice success" role="status">{{ notice() }}</div> }
      @if (project(); as current) {
        <section class="section"><p class="muted">{{current.projectKey}} · {{current.status}}</p><form [formGroup]="form" (ngSubmit)="save()"><div class="fields">
          <label>Project name<input formControlName="name" maxlength="120"></label>
          <label>Project key<input [value]="current.projectKey" disabled></label>
          <label>Department<select formControlName="departmentId"><option value="">No department</option>@for(department of departments();track department.id){<option [value]="department.id">{{department.name}}</option>}</select></label>
          <label>Project lead<select formControlName="leadUserId"><option value="">Select active lead</option>@for(user of activeUsers();track user.id){<option [value]="user.id">{{user.fullName}} · {{user.email}}</option>}</select></label>
          <label>Project visibility<select formControlName="visibility"><option value="PRIVATE">Private</option><option value="ORG_VISIBLE">Organization Visible</option></select></label>
          <label>Default ticket priority<select formControlName="defaultPriority"><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>CRITICAL</option></select></label>
          <label>Start date<input type="date" formControlName="startDate"></label>
          <label>Target end date<input type="date" formControlName="targetEndDate"></label>
          <label class="wide">Description<textarea formControlName="description" maxlength="1000" rows="4"></textarea></label>
        </div>@if(form.hasError('invalidDateRange')){<p class="field-error">Target end date must be on or after the start date.</p>}<div class="actions"><button class="primary" type="submit" [disabled]="form.invalid || saving()">{{saving()?'Saving...':'Save settings'}}</button></div></form>
        <p class="info">Project key and project type are set during creation.</p></section>
      }
    </section>`,
  styles: [`
    .page header{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:20px}.page nav{font-size:12px;color:var(--text-secondary)}.page nav a{color:inherit;text-decoration:none}h1{font-size:26px;margin:6px 0}.section{border-top:1px solid var(--border-color);padding:20px 0}.muted{font-size:12px;color:var(--text-secondary)}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.fields label{display:grid;gap:7px;font-size:13px;font-weight:650}.fields input,.fields select,.fields textarea{width:100%;height:42px;border:1px solid var(--input-border-color);border-radius:var(--radius);padding:0 10px;background:var(--surface-color)}.fields textarea{height:auto;padding:10px;resize:vertical}.fields input:disabled{background:var(--surface-muted)}.wide{grid-column:1/-1}.actions{display:flex;justify-content:flex-end;margin-top:16px}.primary,.secondary{height:40px;padding:0 15px;border-radius:var(--radius);font-weight:700}.primary{border:0;background:var(--primary-color);color:#fff}.secondary{border:1px solid var(--input-border-color);background:var(--surface-color);color:var(--text-secondary)}.primary:disabled{opacity:.55}.field-error{font-size:12px;color:var(--error-color)}.info{padding:12px;background:var(--success-bg);color:var(--text-secondary);font-size:12px}.notice{padding:12px;border-radius:var(--radius);margin:12px 0}.error{background:var(--error-bg);color:var(--error-color)}.success{background:var(--success-bg);color:var(--success-color)}@media(max-width:700px){.fields{grid-template-columns:1fr}.wide{grid-column:auto}}
  `]
})
export class ProjectSettingsComponent implements OnInit {
  readonly project = signal<ProjectDetail | null>(null);
  readonly departments = signal<Department[]>([]);
  readonly activeUsers = signal<UserOption[]>([]);
  readonly projectId: string;
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly form;

  constructor(fb: FormBuilder, route: ActivatedRoute, private projects: ProjectService, private departmentsApi: DepartmentService, private usersApi: UserService) {
    this.projectId = route.snapshot.paramMap.get('projectId') || '';
    this.form = fb.nonNullable.group({
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
      description: ['', Validators.maxLength(1000)],
      departmentId: [''],
      leadUserId: ['', Validators.required],
      visibility: ['PRIVATE' as ProjectVisibility, Validators.required],
      defaultPriority: ['MEDIUM' as TicketPriority, Validators.required],
      startDate: [''],
      targetEndDate: [''],
    }, { validators: dateRangeValidator });
  }

  ngOnInit(): void {
    this.projects.getProject(this.projectId).subscribe({
      next: response => { const project = response.data; this.project.set(project); this.form.patchValue({ name: project.name, description: project.description || '', departmentId: project.departmentId || '', leadUserId: project.leadUserId, visibility: project.visibility, defaultPriority: project.defaultPriority, startDate: project.startDate || '', targetEndDate: project.targetEndDate || '' }); },
      error: error => this.error.set(error?.error?.message || 'Unable to load project settings.'),
    });
    this.departmentsApi.getDepartments().subscribe({ next: response => this.departments.set(response.data || []) });
    this.usersApi.getActiveUsers().subscribe({
      next: users => this.activeUsers.set(users),
      error: error => this.error.set(error?.error?.message || 'Unable to load active organization users.'),
    });
  }

  save(): void {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    const value = this.form.getRawValue();
    const request: UpdateProjectRequest = { ...value, description: value.description || undefined, departmentId: value.departmentId || undefined, startDate: value.startDate || undefined, targetEndDate: value.targetEndDate || undefined };
    this.projects.update(this.projectId, request).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: response => { this.project.set(response.data); this.notice.set('Project settings saved.'); },
      error: error => this.error.set(error?.error?.message || 'Unable to save project settings.'),
    });
  }

  toggleArchive(project: ProjectDetail): void {
    const archiving = project.status !== 'ARCHIVED';
    if (!confirm(`${archiving ? 'Archive' : 'Restore'} ${project.name}?`)) return;
    this.saving.set(true);
    const operation = archiving ? this.projects.archive(this.projectId) : this.projects.restore(this.projectId);
    operation.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: response => { this.project.set(response.data); this.notice.set(archiving ? 'Project archived.' : 'Project restored.'); },
      error: error => this.error.set(error?.error?.message || 'Unable to change project status.'),
    });
  }
}
