import { Routes } from '@angular/router';
import { authGuard, projectCreateGuard, projectsGuard, supportRequestGuard, organizationPermissionGuard, platformAdminGuard, platformPermissionGuard, projectPermissionGuard, supportAccessGuard, temporaryPasswordGuard, ticketCreateGuard, ticketPermissionGuard, ticketWorkspaceGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./features/auth/login.component').then(m => m.LoginComponent) },
  { path: 'reset-temporary-password', canActivate: [temporaryPasswordGuard], loadComponent: () => import('./features/auth/reset-temporary-password.component').then(m => m.ResetTemporaryPasswordComponent) },
  { path: 'forgot-password', loadComponent: () => import('./features/auth/password.component').then(m => m.PasswordComponent), data: { mode: 'forgot' } },
  { path: 'reset-password', loadComponent: () => import('./features/auth/password.component').then(m => m.PasswordComponent), data: { mode: 'reset' } },
  { path: 'invitations/accept', loadComponent: () => import('./features/auth/invitation.component').then(m => m.InvitationComponent), data: { mode: 'accept' } },
  { path: 'invitations/decline', loadComponent: () => import('./features/auth/invitation.component').then(m => m.InvitationComponent), data: { mode: 'decline' } },
  {
    path: '', loadComponent: () => import('./layouts/main-layout/main-layout.component').then(m => m.MainLayoutComponent), canActivate: [authGuard],
    children: [
      { path: 'change-password', loadComponent: () => import('./features/auth/password.component').then(m => m.PasswordComponent), data: { mode: 'change' } },
      { path: 'my-work', loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'projects', canActivate: [projectsGuard], loadComponent: () => import('./features/shared/workspace-list.component').then(m => m.WorkspaceListComponent), data: { title: 'Projects' } },
      { path: 'projects/create', canActivate: [projectCreateGuard], loadComponent: () => import('./features/projects/project-create.component').then(m => m.ProjectCreateComponent) },
      { path: 'projects/:projectId', canActivate: [projectsGuard], loadComponent: () => import('./features/projects/project-detail.component').then(m => m.ProjectDetailComponent) },
      { path: 'projects/:projectId/settings', canActivate: [projectPermissionGuard('PROJECT_EDIT_SETTINGS')], loadComponent: () => import('./features/projects/project-settings.component').then(m => m.ProjectSettingsComponent) },
      { path: 'projects/:projectId/members', canActivate: [projectPermissionGuard('PROJECT_MANAGE_MEMBERS')], loadComponent: () => import('./features/projects/project-detail.component').then(m => m.ProjectDetailComponent), data: { tab: 'Members' } },
      { path: 'projects/:projectId/board', canActivate: [projectPermissionGuard('PROJECT_VIEW', 'TICKET_VIEW')], loadComponent: () => import('./features/projects/project-detail.component').then(m => m.ProjectDetailComponent), data: { tab: 'Board' } },
      { path: 'projects/:projectId/tickets', canActivate: [projectPermissionGuard('PROJECT_VIEW', 'TICKET_VIEW')], loadComponent: () => import('./features/projects/project-detail.component').then(m => m.ProjectDetailComponent), data: { tab: 'Tickets' } },
      { path: 'tickets', canActivate: [ticketWorkspaceGuard], loadComponent: () => import('./features/shared/workspace-list.component').then(m => m.WorkspaceListComponent), data: { title: 'Tickets' } },
      { path: 'tickets/create', canActivate: [ticketCreateGuard], runGuardsAndResolvers: 'paramsOrQueryParamsChange', loadComponent: () => import('./features/tickets/ticket-create.component').then(m => m.TicketCreateComponent) },
      { path: 'tickets/:ticketId/edit', canActivate: [ticketPermissionGuard('TICKET_EDIT')], loadComponent: () => import('./features/tickets/ticket-edit.component').then(m => m.TicketEditComponent) },
      { path: 'tickets/:ticketId', canActivate: [ticketPermissionGuard('TICKET_VIEW')], loadComponent: () => import('./features/tickets/ticket-detail.component').then(m => m.TicketDetailComponent) },
      { path: 'it-support', canActivate: [supportAccessGuard], loadComponent: () => import('./features/shared/workspace-list.component').then(m => m.WorkspaceListComponent), data: { title: 'IT Support' } },
      { path: 'it-support/create', canActivate: [organizationPermissionGuard('SUPPORT_SUBMIT_REQUEST')], loadComponent: () => import('./features/support/support-create.component').then(m => m.SupportCreateComponent) },
      { path: 'it-support/:requestId', canActivate: [supportRequestGuard], loadComponent: () => import('./features/support/support-detail.component').then(m => m.SupportDetailComponent) },
      { path: 'departments', canActivate: [organizationPermissionGuard('ORG_MANAGE_TEAMS')], loadComponent: () => import('./features/organization/departments.component').then(m => m.DepartmentsComponent) },
      { path: 'departments/:departmentId', canActivate: [organizationPermissionGuard('ORG_MANAGE_TEAMS')], loadComponent: () => import('./features/organization/departments.component').then(m => m.DepartmentsComponent) },
      { path: 'teams', canActivate: [organizationPermissionGuard('ORG_MANAGE_TEAMS')], loadComponent: () => import('./features/organization/teams.component').then(m => m.TeamsComponent) },
      { path: 'teams/:teamId', canActivate: [organizationPermissionGuard('ORG_MANAGE_TEAMS')], loadComponent: () => import('./features/organization/teams.component').then(m => m.TeamsComponent) },
      { path: 'users', canActivate: [organizationPermissionGuard('ORG_MANAGE_USERS', 'ORG_MANAGE_ROLES')], loadComponent: () => import('./features/organization/users.component').then(m => m.UsersComponent) },
      { path: 'users/:userId', canActivate: [organizationPermissionGuard('ORG_MANAGE_USERS', 'ORG_MANAGE_ROLES')], loadComponent: () => import('./features/organization/users.component').then(m => m.UsersComponent) },
      { path: 'roles', canActivate: [organizationPermissionGuard('ORG_MANAGE_ROLES')], loadComponent: () => import('./features/organization/roles.component').then(m => m.RolesComponent) },
      { path: 'activity', canActivate: [organizationPermissionGuard('ORG_VIEW_AUDIT_LOG')], loadComponent: () => import('./features/organization/audit.component').then(m => m.AuditComponent) },
      { path: 'activity/:auditLogId', canActivate: [organizationPermissionGuard('ORG_VIEW_AUDIT_LOG')], loadComponent: () => import('./features/organization/audit.component').then(m => m.AuditComponent) },
      { path: 'organization', canActivate: [organizationPermissionGuard('ORG_EDIT_SETTINGS')], loadComponent: () => import('./features/organization/organization-profile.component').then(m => m.OrganizationProfileComponent) },
      { path: 'profile', loadComponent: () => import('./features/account/profile.component').then(m => m.ProfileComponent) },
      { path: 'access-denied', loadComponent: () => import('./features/shared/access-denied.component').then(m => m.AccessDeniedComponent) },
      { path: 'platform/dashboard', canActivate: [platformPermissionGuard('PLATFORM_VIEW_AUDIT')], loadComponent: () => import('./features/platform/platform-dashboard.component').then(m => m.PlatformDashboardComponent) },
      { path: 'platform/organizations', canActivate: [platformPermissionGuard('PLATFORM_ONBOARD_ORG', 'PLATFORM_VIEW_AUDIT')], loadComponent: () => import('./features/platform/platform-organizations.component').then(m => m.PlatformOrganizationsComponent) },
      { path: 'platform/organizations/create', canActivate: [platformPermissionGuard('PLATFORM_ONBOARD_ORG')], loadComponent: () => import('./features/platform/platform-organizations.component').then(m => m.PlatformOrganizationsComponent) },
      { path: 'platform/templates/:templateCode', canActivate: [platformAdminGuard], loadComponent: () => import('./features/platform/platform-templates.component').then(m => m.PlatformTemplatesComponent) },
      { path: 'platform/templates', canActivate: [platformAdminGuard], loadComponent: () => import('./features/platform/platform-templates.component').then(m => m.PlatformTemplatesComponent) },
      { path: 'platform/defaults', canActivate: [platformPermissionGuard('PLATFORM_MANAGE_DEFAULTS')], loadComponent: () => import('./features/platform/platform-defaults.component').then(m => m.PlatformDefaultsComponent) },
      { path: 'platform/audit', canActivate: [platformPermissionGuard('PLATFORM_VIEW_AUDIT')], loadComponent: () => import('./features/platform/platform-audit.component').then(m => m.PlatformAuditComponent) },
      { path: '', pathMatch: 'full', redirectTo: 'my-work' }
    ]
  },
  { path: 'not-found', loadComponent: () => import('./features/shared/placeholder.component').then(m => m.PlaceholderComponent), data: { title: 'Page not found' } },
  { path: '**', redirectTo: 'not-found' }
];
