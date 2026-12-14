import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, switchMap, tap } from 'rxjs';
import { Team } from '../../core/models/team.model';
import { Department } from '../../core/models/department.model';
import { OrganizationRole, UserDetail, UserDirectoryStats, UserStatus, UserSummary } from '../../core/models/user.model';
import { AccessControlService, DepartmentService, InvitationService, TeamService, UserService } from '../../core/services/api-services';
import { AuthStore } from '../../core/services/auth-store.service';
import { PermissionStore } from '../../core/services/permission-store.service';

const organizationRoles: OrganizationRole[] = ['ORG_ADMIN', 'IT_SUPPORT_ADMIN', 'IT_SUPPORT_AGENT', 'PROJECT_MANAGER', 'TEAM_MEMBER'];
const assignableOrganizationRoles = organizationRoles.filter(role => role !== 'PROJECT_MANAGER');
const assignableOrganizationRole = (control: AbstractControl) =>
  assignableOrganizationRoles.some(role => role === control.value) ? null : { organizationRole: true };
const userStatuses: UserStatus[] = ['ACTIVE', 'DEACTIVATED'];

@Component({
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <section class="page">
      <header><div><nav><a routerLink="/organization">Organization</a> / Users</nav><h1>{{ user() ? user()?.fullName : 'Users' }}</h1></div>@if(!userId && canManageUsers()){<button class="primary" type="button" (click)="showInvite.set(!showInvite())">{{showInvite()?'Close':'Invite user'}}</button>}</header>
      @if (loading()) { <p class="muted">Loading users...</p> }
      @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }
      @if (notice()) { <div class="notice success" role="status">{{ notice() }}</div> }
      @if (!userId) {
        @if (stats(); as counts) { <div class="stats"><article><span>Active</span><strong>{{counts.activeUsers}}</strong></article><article><span>Pending invites</span><strong>{{counts.pendingInvites}}</strong></article><article><span>Deactivated</span><strong>{{counts.deactivatedUsers}}</strong></article><article><span>Organization admins</span><strong>{{counts.orgAdmins}}</strong></article></div> }
        @if (showInvite() && canManageUsers()) {
          <form class="form-panel" [formGroup]="inviteForm" (ngSubmit)="invite()"><h2>Invite organization user</h2><p class="muted">The backend creates an active account, generates temporary credentials, and emails them. No password is entered or shown here.</p><div class="fields"><label>Full name<input formControlName="fullName" maxlength="100"></label><label>Email<input type="email" formControlName="email" autocomplete="email"></label><label>Organization role<select formControlName="orgRole">@for(role of assignableRoles;track role){<option [value]="role">{{roleLabel(role)}}</option>}</select></label><label>Department<select formControlName="departmentId"><option value="">No department</option>@for(dept of departments();track dept.id){<option [value]="dept.id">{{dept.name}}</option>}</select></label><label class="wide">Job title<input formControlName="jobTitle" maxlength="100"></label></div><div class="actions"><button class="secondary" type="button" (click)="showInvite.set(false)">Cancel</button><button class="primary" type="submit" [disabled]="inviteForm.invalid || saving()">{{saving()?'Sending...':'Invite user'}}</button></div></form>
        }
        <div class="toolbar"><input [value]="search()" (input)="search.set($any($event.target).value)" placeholder="Search name or email"><select [value]="statusFilter()" (change)="statusFilter.set($any($event.target).value)"><option value="">All statuses</option><option>ACTIVE</option><option>INVITED</option><option>DEACTIVATED</option></select><select [value]="roleFilter()" (change)="roleFilter.set($any($event.target).value)"><option value="">All roles</option>@for(role of roles;track role){<option [value]="role">{{roleLabel(role)}}</option>}</select><button class="secondary" type="button" (click)="loadUsers()">Apply</button></div>
        <section class="table-panel">
          <div class="table-head"><span>User</span><span>Department</span><span>Role</span><span>Status</span><span>Last sign in</span><span>Actions</span></div>
          @for (item of users(); track item.id) {
            <div class="row">
              <a class="employee" [routerLink]="['/users', item.id]"><strong>{{ item.fullName }}</strong><small>{{ item.email }} @if (item.jobTitle) { &middot; {{ item.jobTitle }} }</small></a>
              <span>{{ item.departmentName || "—" }}</span>
              <span>{{ item.orgRole ? roleLabel(item.orgRole) : "Unassigned" }}</span>
              <span class="status" [class.disabled]="item.status === 'DEACTIVATED'">{{ item.status }}</span>
              <span>{{ item.lastLoginAt ? (item.lastLoginAt | date:'medium') : "Never" }}</span>
              <details class="row-actions" #actions>
                <summary [attr.aria-label]="'Actions for ' + item.fullName">Actions</summary>
                <div class="action-options">
                  <a [routerLink]="['/users', item.id]">View User Details</a>
                  @if (canManageUsers()) {
                    <a [routerLink]="['/users', item.id]" [queryParams]="{ section: 'edit' }">Edit User</a>
                    <a [routerLink]="['/users', item.id]" [queryParams]="{ section: 'department' }">Change Department</a>
                    @if (canManageTeams()) { <a [routerLink]="['/users', item.id]" [queryParams]="{ section: 'teams' }">Manage Teams</a> }
                  }
                  @if (canAccessRemoval()) {
                    <button type="button" [disabled]="!!removalBlock(item) || saving() || loading()" (click)="actions.open = false; removeUser(item)">Remove User</button>
                    @if (removalBlock(item); as reason) { <small class="removal-reason">{{ reason }}</small> }
                  }
                </div>
              </details>
            </div>
          } @empty { <p class="empty">No users match these filters.</p> }
        </section>
        <div class="pagination"><button type="button" class="secondary" (click)="changePage(-1)" [disabled]="page()===0">Previous</button><span>Page {{page()+1}} of {{totalPages()}}</span><button type="button" class="secondary" (click)="changePage(1)" [disabled]="page()+1>=totalPages()">Next</button></div>
      } @else if (user(); as current) {
        <section class="detail">
          <div class="summary"><div><span>Email</span><strong>{{current.email}}</strong></div><div><span>Organization role</span><strong>{{current.orgRole ? roleLabel(current.orgRole) : 'Unassigned'}}</strong></div><div><span>Status</span><strong>{{current.status}}</strong></div><div><span>Department</span><strong>{{current.departmentName || 'None'}}</strong></div></div>
          @if(canManageUsers() && (!section || section === "edit")){<form [formGroup]="profileForm" (ngSubmit)="saveProfile()"><h2>Profile details</h2><div class="fields"><label>Full name<input formControlName="fullName" maxlength="100"></label><label>Department<select formControlName="departmentId"><option value="">No department</option>@for(dept of departments();track dept.id){<option [value]="dept.id">{{dept.name}}</option>}</select></label><label>Job title<input formControlName="jobTitle" maxlength="100"></label><label>Phone number<input formControlName="phoneNumber" maxlength="30"></label></div><div class="actions"><button class="primary" type="submit" [disabled]="profileForm.invalid || saving()">Save profile</button></div></form>}
          @if(canManageRoles()){<form class="role-form" [formGroup]="roleForm" (ngSubmit)="saveRole()"><h2>Organization role</h2><label>Assigned role<select formControlName="orgRole"><option value="" disabled>Select an organization role</option>@for(role of assignableRoles;track role){<option [value]="role">{{roleLabel(role)}}</option>}</select></label><button class="secondary" type="submit" [disabled]="roleForm.invalid || saving()">Update role</button></form>}
          @if (canManageUsers()) {
            <div class="status-actions">
              <h2>Account access</h2>
              @if (canAccessRemoval() && current.status !== 'DEACTIVATED') {
                <button class="secondary" type="button" [disabled]="!!removalBlock(current) || saving() || loading()" (click)="removeUser(current)">Remove User</button>
                @if (removalBlock(current); as reason) { <p>{{ reason }}</p> }
              } @else if (current.id !== auth.session()?.userId) {
                <button class="secondary" type="button" [disabled]="saving()" (click)="toggleStatus(current)">{{ current.status === 'DEACTIVATED' ? 'Activate account' : 'Deactivate account' }}</button>
              }
              @if (resendableInvitation()) {
                <button class="secondary" type="button" [disabled]="saving()" (click)="resendCredentials()">Resend temporary credentials</button>
              }
            </div>
          }
          @if (canManageUsers() && section === "department") {
            <section class="form-panel">
              <h2>Change department</h2><p>{{ current.fullName }} &middot; {{ current.departmentName || "No department" }}</p>
              <div class="fields"><label>New department<select #newDepartment><option value="">No department</option>
                @for (item of departments(); track item.id) { <option [value]="item.id" [selected]="item.id === current.departmentId">{{ item.name }}</option> }
              </select></label></div>
            <div class="actions"><button class="primary" type="button" [disabled]="saving()" (click)="changeDepartment(current, newDepartment.value)">Change department</button></div>
            </section>
          }
          @if (canManageUsers() && canManageTeams() && section === "teams") {
            <section class="form-panel">
              <h2>Manage teams</h2>
              <div class="fields">
                <label>Destination team<select #destination><option value="">Select a team</option>
                  @for (team of availableTeams(current); track team.id) { <option [value]="team.id">{{ team.name }} ({{ team.departmentName }})</option> }
                </select></label>
              </div>
              <div class="actions"><button class="secondary" type="button" [disabled]="saving() || current.status !== 'ACTIVE'" (click)="updateTeamMembership(current, destination.value, null)">Add to team</button></div>
              @for (team of current.teams; track team.teamId) {
                <div class="team-membership"><span>{{ team.teamName }} @if (team.teamLead) { &middot; Team lead }</span>
                  <button class="secondary" type="button" [disabled]="saving() || current.status !== 'ACTIVE'" (click)="updateTeamMembership(current, destination.value, team.teamId)">Transfer from this team</button>
                  <button class="secondary" type="button" [disabled]="saving()" (click)="updateTeamMembership(current, null, team.teamId)">Remove from team</button>
                </div>
              } @empty { <p>No team memberships.</p> }
            </section>
          }
          <section class="memberships"><h2>Memberships</h2><div class="membership-grid"><div><h3>Teams</h3>@for(team of current.teams;track team.teamId){<p>{{team.teamName}} @if(team.teamLead){<small>Team lead</small>}</p>}@empty{<p class="muted">No team memberships.</p>}</div><div><h3>Projects</h3>@for(project of current.projects;track project.projectId){<p><b>{{project.projectKey}}</b> · {{project.projectName}} <small>{{project.projectRole}}</small></p>}@empty{<p class="muted">No project memberships.</p>}</div></div></section>
          <a class="back" routerLink="/users">Back to directory</a>
        </section>
      }
    </section>`,
  styles: [`
    .page header{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:20px}.page nav{font-size:12px;color:var(--text-secondary)}.page nav a{color:inherit;text-decoration:none}h1{font-size:26px;margin:6px 0}.primary,.secondary{height:40px;padding:0 15px;border-radius:var(--radius);font-weight:700}.primary{border:0;background:var(--primary-color);color:#fff}.secondary{border:1px solid var(--input-border-color);background:var(--surface-color);color:var(--text-secondary)}.primary:disabled,.secondary:disabled{opacity:.55}
    .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:14px 0 20px}.stats article{padding:14px 0;border-bottom:1px solid var(--border-color);display:grid;gap:6px}.stats span,.muted{font-size:12px;color:var(--text-secondary)}.stats strong{font-size:22px}.form-panel,.table-panel,.detail{border-top:1px solid var(--border-color);padding:20px 0;margin-bottom:18px}.form-panel h2,.detail h2{font-size:16px;margin:0 0 12px}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.fields label,.role-form label{display:grid;gap:7px;font-size:13px;font-weight:650}.fields input,.fields select,.role-form select{width:100%;height:42px;border:1px solid var(--input-border-color);border-radius:var(--radius);padding:0 10px;background:var(--surface-color)}.wide{grid-column:1/-1}.actions{display:flex;justify-content:flex-end;margin-top:14px}.toolbar{display:flex;gap:8px;margin-bottom:12px}.toolbar input,.toolbar select{height:40px;border:1px solid var(--input-border-color);border-radius:var(--radius);padding:0 10px}.toolbar input{flex:1;min-width:160px}.table-head,.row{display:grid;grid-template-columns:minmax(210px,2fr) minmax(120px,1fr) minmax(120px,1fr) minmax(90px,1fr) minmax(110px,1fr) minmax(95px,auto);gap:12px;align-items:center}.table-head{padding:10px 12px;background:var(--surface-muted);color:var(--text-secondary);font-size:12px;font-weight:700}.row{min-height:62px;padding:10px 12px;border-bottom:1px solid var(--border-color);text-decoration:none;color:var(--text-primary)}.row div{display:grid;gap:4px}.row strong{color:var(--success-color)}.row small{font-size:12px;color:var(--text-secondary)}.status{font-size:11px}.status.disabled{color:var(--error-color)}.empty{padding:30px;text-align:center;color:var(--text-secondary)}.pagination{display:flex;align-items:center;justify-content:flex-end;gap:12px;margin-top:12px;font-size:12px}.notice{padding:12px;border-radius:var(--radius);margin:12px 0}.error{background:var(--error-bg);color:var(--error-color)}.success{background:var(--success-bg);color:var(--success-color)}.detail{max-width:980px}.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;padding-bottom:20px;border-bottom:1px solid var(--border-color)}.summary div{display:grid;gap:5px}.summary span,.status-actions p{font-size:12px;color:var(--text-secondary)}.summary strong{font-size:13px}.detail form,.status-actions,.memberships{padding:20px 0;border-bottom:1px solid var(--border-color)}.role-form{display:grid;grid-template-columns:minmax(200px,1fr) auto;align-items:end;gap:14px}.status-actions p{margin:4px 0 12px}.membership-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}.membership-grid h3{font-size:13px}.membership-grid p{padding:8px 0;border-bottom:1px solid var(--surface-muted);font-size:13px}.membership-grid small{display:block;color:var(--text-secondary)}.back{display:inline-block;margin-top:18px}
    .employee { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; text-decoration: none; }
    .employee:hover strong { text-decoration: underline; }
    .team-membership { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; } .team-membership span { margin-inline-end: auto; }
    .row-actions { position: relative; justify-self: start; }
    .row-actions summary { cursor: pointer; padding: 7px 10px; border: 1px solid var(--input-border-color); border-radius: var(--radius); background: var(--surface-color); color: var(--text-primary); font-size: 13px; }
    .row .action-options { position: absolute; z-index: 2; inset-inline-end: 0; top: calc(100% + 4px); min-width: max-content; padding: 4px; border: 1px solid var(--border-color); border-radius: var(--radius); background: var(--surface-color); box-shadow: var(--card-shadow); }
    .action-options a, .action-options button { display: block; padding: 7px 10px; border: 0; border-radius: 4px; background: transparent; font: inherit; font-size: 13px; text-align: start; text-decoration: none; }
    .action-options button { color: var(--error-color); }
    .action-options button:disabled { color: var(--text-secondary); cursor: not-allowed; }
    .action-options .removal-reason { max-width: 190px; padding: 0 10px 6px; }
    .action-options :is(a, button):hover { background: var(--surface-muted); }
    @media(max-width:900px){.employee{grid-column:1/-1}.row .action-options{inset-inline-start:0;inset-inline-end:auto}}
    @media(max-width:900px){.table-head{display:none}.row{grid-template-columns:1fr 1fr}.row div{grid-column:1/-1}.stats{grid-template-columns:repeat(2,1fr)}}@media(max-width:700px){.fields,.summary,.membership-grid{grid-template-columns:1fr}.wide{grid-column:auto}.toolbar{flex-wrap:wrap}.role-form{grid-template-columns:1fr}}
  `]
})
export class UsersComponent implements OnInit {
  readonly roles = organizationRoles;
  readonly assignableRoles = assignableOrganizationRoles;
  readonly statuses = userStatuses;
  readonly users = signal<UserSummary[]>([]);
  readonly stats = signal<UserDirectoryStats | null>(null);
  readonly departments = signal<Department[]>([]);
  readonly user = signal<UserDetail | null>(null);
  readonly userId: string;
  readonly section: string;
  readonly teams = signal<Team[]>([]);
  readonly search = signal('');
  readonly statusFilter = signal('');
  readonly roleFilter = signal('');
  readonly page = signal(0);
  readonly totalPages = signal(1);
  readonly showInvite = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly resendableInvitation = signal<string | null>(null);
  readonly error = signal('');
  readonly notice = signal('');
  readonly inviteForm;
  readonly profileForm;
  readonly roleForm;

  constructor(
    fb: FormBuilder,
    route: ActivatedRoute,
    private usersApi: UserService,
    private invitations: InvitationService,
    private departmentsApi: DepartmentService,
    private teamsApi: TeamService,
    private accessControl: AccessControlService,
    readonly permissions: PermissionStore,
    readonly auth: AuthStore,
  ) {
    this.userId = route.snapshot.paramMap.get('userId') || '';
    this.section = route.snapshot.queryParamMap?.get('section') || '';
    this.inviteForm = fb.nonNullable.group({
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email]],
      orgRole: ['TEAM_MEMBER' as OrganizationRole, assignableOrganizationRole],
      departmentId: [''],
      jobTitle: ['', Validators.maxLength(100)],
    });
    this.profileForm = fb.nonNullable.group({
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      departmentId: [''],
      jobTitle: ['', Validators.maxLength(100)],
      phoneNumber: ['', Validators.maxLength(30)],
    });
    this.roleForm = fb.nonNullable.group({ orgRole: ['' as OrganizationRole | '', assignableOrganizationRole] });
  }

  ngOnInit(): void {
    this.departmentsApi.getDepartments().subscribe({ next: response => this.departments.set(response.data || []) });
    if (this.userId) {
      this.loadUser();
      if (this.section === "teams" && this.canManageUsers() && this.canManageTeams()) {
        this.teamsApi.getTeams().subscribe({ next: ({ data }) => this.teams.set(data),
          error: error => this.error.set(error?.error?.message || "Unable to load organization teams.") });
      }
    }
    else {
      if (this.canManageUsers()) this.loadStats();
      this.loadUsers();
    }
  }

  canManageTeams(): boolean { return this.permissions.hasOrganizationPermission("ORG_MANAGE_TEAMS"); }
  canManageUsers(): boolean { return this.permissions.hasOrganizationPermission('ORG_MANAGE_USERS'); }
  canManageRoles(): boolean { return this.permissions.hasOrganizationPermission('ORG_MANAGE_ROLES'); }
  roleLabel(role: string): string {
    if (role === 'ORG_ADMIN') return 'Organization Admin';
    if (role === 'IT_SUPPORT_ADMIN') return 'IT Support Admin';
    if (role === 'IT_SUPPORT_AGENT') return 'IT Support Agent';
    return role.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
  }

  canAccessRemoval(): boolean {
    return this.auth.session()?.orgRole === 'ORG_ADMIN' && this.canManageUsers();
  }

  removalBlock(user: UserSummary): string {
    if (user.id === this.auth.session()?.userId) return 'You cannot remove your own account.';
    if (user.orgRole === 'PLATFORM_ADMIN') return 'Platform Admin accounts are protected.';
    if (user.status === 'DEACTIVATED') return 'This user is already deactivated.';
    if (user.orgRole === 'ORG_ADMIN' && user.status === 'ACTIVE' && this.stats()?.orgAdmins === 1) {
      return 'The organization must retain an active admin.';
    }
    return '';
  }

  removeUser(user: UserSummary): void {
    if (!this.canAccessRemoval() || this.removalBlock(user) || this.saving() || this.loading() ||
        !confirm('Are you sure you want to remove this user from the organization?')) return;

    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    this.usersApi.updateStatus(user.id, { status: 'DEACTIVATED' })
      .pipe(finalize(() => this.saving.set(false))).subscribe({
        next: response => {
          if (!response.success || response.data?.status !== 'DEACTIVATED') {
            this.error.set(response.message || 'Unable to remove this user.');
            return;
          }
          this.users.update(users => users.map(item => item.id === user.id ? response.data : item));
          this.notice.set(user.fullName + ' was deactivated.');
          if (this.userId) {
            this.user.set(response.data);
            this.resendableInvitation.set(null);
          } else {
            this.loadUsers();
            this.loadStats();
          }
        },
        error: error => this.error.set(error?.error?.message || 'Unable to remove this user.'),
      });
  }

  private loadStats(): void {
    this.usersApi.getStats().subscribe({
      next: response => this.stats.set(response.data),
      error: error => this.error.set(error?.error?.message || 'Unable to load user statistics.'),
    });
  }

  loadUsers(): void {
    this.loading.set(true);
    this.error.set('');
    this.usersApi.getUsers({
      search: this.search() || undefined,
      role: this.roleFilter() || undefined,
      status: this.statusFilter() || undefined,
      page: this.page(),
      size: 20,
      sort: 'fullName,asc',
    }).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: response => { this.users.set(response.data?.content || []); this.totalPages.set(Math.max(response.data?.totalPages || 1, 1)); },
      error: error => this.error.set(error?.error?.message || 'Unable to load organization users.'),
    });
  }

  changePage(delta: number): void { this.page.update(page => Math.max(0, page + delta)); this.loadUsers(); }

  invite(): void {
    if (!this.canManageUsers() || this.inviteForm.invalid || this.saving()) {
      this.inviteForm.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const value = this.inviteForm.getRawValue();
    this.invitations.create({
      fullName: value.fullName,
      email: value.email,
      orgRole: value.orgRole,
      departmentId: value.departmentId || undefined,
      jobTitle: value.jobTitle || undefined,
    }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.showInvite.set(false);
        this.inviteForm.reset({ fullName: '', email: '', orgRole: 'TEAM_MEMBER', departmentId: '', jobTitle: '' });
        this.notice.set('User account created and active. Temporary credentials were emailed to the user.');
        this.loadUsers();
        if (this.canManageUsers()) this.usersApi.getStats().subscribe({ next: response => this.stats.set(response.data) });
      },
      error: error => this.error.set(error?.error?.message || 'Unable to invite this user.'),
    });
  }

  loadUser(): void {
    this.loading.set(true);
    this.usersApi.getUser(this.userId).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: response => {
        const user = response.data;
        this.user.set(user);
        this.loadResendableInvitation();
        this.profileForm.patchValue({ fullName: user.fullName, departmentId: user.departmentId || '', jobTitle: user.jobTitle || '', phoneNumber: user.phoneNumber || '' });
        this.roleForm.reset({ orgRole: user.orgRole && this.assignableRoles.some(role => role === user.orgRole) ? user.orgRole : '' });
      },
      error: error => this.error.set(error?.error?.message || 'Unable to load user details.'),
    });
  }

  private loadResendableInvitation(): void {
    this.resendableInvitation.set(null);
    if (!this.canManageUsers() || this.user()?.status !== 'ACTIVE' || this.userId === this.auth.session()?.userId) return;
    this.invitations.getResendableInvitation(this.userId).subscribe({
      next: response => this.resendableInvitation.set(response.data),
      error: error => this.error.set(error?.error?.message || 'Unable to check whether temporary credentials can be resent.'),
    });
  }

  resendCredentials(): void {
    const invitationId = this.resendableInvitation();
    if (!invitationId || !this.canManageUsers() || this.saving() ||
        !confirm('Generate a new temporary password and email it to this user?')) return;
    this.saving.set(true);
    this.error.set('');
    this.invitations.resend(invitationId).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => this.notice.set('New temporary credentials were emailed to the user.'),
      error: error => this.error.set(error?.error?.message || 'Unable to resend temporary credentials.'),
    });
  }

  changeDepartment(user: UserDetail, departmentId: string): void {
    const department = this.departments().find(item => item.id === departmentId);
    if (!this.canManageUsers() || this.saving() || user.id !== this.userId ||
        (departmentId && !department) || (departmentId || null) === user.departmentId) return;
    if (!confirm("Move " + user.fullName + " from " + (user.departmentName || "no department") +
        " to " + (department?.name || "no department") + "?")) return;
    this.saving.set(true);
    this.error.set("");
    this.notice.set("");
    this.usersApi.updateUser(user.id, { fullName: user.fullName, departmentId: departmentId || null,
      jobTitle: user.jobTitle || undefined, phoneNumber: user.phoneNumber || undefined }).pipe(
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: ({ data }) => { this.user.set(data); this.notice.set("Employee department updated."); this.loadUser(); },
      error: error => this.error.set(error?.error?.message || "Unable to update the employee department."),
    });
  }

  availableTeams(user: UserDetail): Team[] {
    return this.teams().filter(team => !user.teams.some(membership => membership.teamId === team.id));
  }

  updateTeamMembership(user: UserDetail, destinationId: string | null, sourceId: string | null): void {
    if (!this.canManageUsers() || !this.canManageTeams() || this.saving() || this.loading() || user.id !== this.userId) return;
    const destination = this.availableTeams(user).find(team => team.id === destinationId);
    const source = user.teams.find(team => team.teamId === sourceId);
    if (destinationId === "" || (destinationId && (!destination || user.status !== "ACTIVE")) ||
        (sourceId && !source) || (!destination && !source)) return;
    if (source) {
      const message = destination ? "Transfer " + user.fullName + " from " + source.teamName + " to " + destination.name + "?"
        : "Remove " + user.fullName + " from " + source.teamName + "?";
      if (!confirm(message)) return;
    }
    this.saving.set(true);
    this.notice.set("");
    this.error.set("");
    let destinationAdded = false;
    const add = destination ? this.teamsApi.addMember(destination.id, { userId: user.id, teamLead: false }).pipe(
      tap(() => destinationAdded = true),
    ) : null;
    const removeFrom = (teamId: string) => this.teamsApi.removeMember(teamId, user.id);
    const operation = source ? (add ? add.pipe(switchMap(() => removeFrom(source.teamId))) : removeFrom(source.teamId)) : add;
    if (!operation) { this.saving.set(false); return; }
    operation.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.notice.set(source && destination ? "Employee transferred between teams." : destination ? "Employee added to the team." : "Employee removed from the team.");
        this.loadUser();
      },
      error: error => {
        const message = error?.error?.message;
        this.error.set(destinationAdded && source && destination
          ? "Transfer incomplete. Added to " + destination.name + " but could not remove from " + source.teamName + "." + (message ? " " + message : "")
          : message || "Unable to update team membership. Review the refreshed memberships before retrying.");
        this.loadUser();
      },
    });
  }

  saveProfile(): void {
    if (!this.canManageUsers() || this.profileForm.invalid || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    const value = this.profileForm.getRawValue();
    const current = this.user();
    if (current && (value.departmentId || null) !== current.departmentId &&
        !confirm("Change the department for " + current.fullName + "?")) { this.saving.set(false); return; }
    this.usersApi.updateUser(this.userId, { ...value, departmentId: value.departmentId || null }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: response => { this.user.set(response.data); this.notice.set('User profile updated.'); },
      error: error => this.error.set(error?.error?.message || 'Unable to update user profile.'),
    });
  }

  saveRole(): void {
    const orgRole = this.roleForm.controls.orgRole.value;
    if (!this.canManageRoles() || !this.userId || !orgRole || this.roleForm.invalid || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.accessControl.assignOrgRole(this.userId, { orgRole }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.notice.set('Organization role updated.');
        this.loadUser();
        if (this.userId === this.auth.session()?.userId) {
          this.permissions.reload().subscribe({ error: () => this.error.set('Unable to refresh effective permissions.') });
        }
      },
      error: error => this.error.set(error?.error?.message || 'Unable to update organization role.'),
    });
  }

  toggleStatus(user: UserDetail): void {
    if (!this.canManageUsers() || user.id === this.auth.session()?.userId) return;
    const nextStatus: UserStatus = user.status === 'DEACTIVATED' ? 'ACTIVE' : 'DEACTIVATED';
    if (!confirm(`${nextStatus === 'DEACTIVATED' ? 'Deactivate' : 'Activate'} ${user.fullName}?`)) return;
    const reason = nextStatus === 'DEACTIVATED' ? prompt('Reason for deactivation (optional):') || undefined : undefined;
    this.saving.set(true);
    this.usersApi.updateStatus(user.id, { status: nextStatus, reason }).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: response => { this.user.set(response.data); this.notice.set(`User ${nextStatus === 'ACTIVE' ? 'activated' : 'deactivated'}.`); },
      error: error => this.error.set(error?.error?.message || 'Unable to update account status.'),
    });
  }
}
