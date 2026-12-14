import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { EMPTY, expand, map, reduce } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PagedResponse, PageResponse } from '../models/api.model';
import {
  OrganizationCreationRequest,
  OrganizationDetail,
  UpdateOrganizationRequest,
  UpdateOrganizationSettingsRequest,
} from '../models/organization.model';
import { AcceptInvitationRequest } from '../models/auth.model';
import { Department, DepartmentRequest } from '../models/department.model';
import { AddTeamMemberRequest, Team, TeamRequest } from '../models/team.model';
import {
  ChangeUserStatusRequest,
  InviteUserRequest,
  OrganizationRole,
  UpdateUserProfileRequest,
  UserDetail,
  UserDirectoryStats,
  UserSummary,
} from '../models/user.model';
import { ProjectAnalytics } from '../models/dashboard.model';
import { AuditLog } from '../models/audit.model';
import { EffectivePermissions, RoleMatrix } from '../models/access-control.model';
import {
  CreateProjectRequest,
  ProjectCard,
  ProjectDetail,
  ProjectMember,
  ProjectMemberRequest,
  ProjectTemplate,
  UpdateProjectMemberRoleRequest,
  UpdateProjectRequest,
} from '../models/project.model';
import { PlatformAuditSummary, PlatformDefaults } from '../models/platform.model';
import {
  AddSupportCommentRequest,
  UpdateSupportStatusRequest,
  AssignSupportAgentRequest,
  CreateSupportRequest,
  ResolveSupportRequest,
  SupportQueueMetrics,
  SupportRequestDetail,
  SupportRequestSummary,
} from '../models/support.model';
import {
  AddTicketCommentRequest,
  AssignTicketRequest,
  ChangeTicketStatusRequest,
  CreateTicketRequest,
  TicketActivity,
  TicketDetail,
  TicketSummary,
  UpdateTicketCommentRequest,
  UpdateTicketRequest,
} from '../models/ticket.model';

const url = (path: string) => `${environment.apiUrl}${path}`;
const params = (values: Record<string, string | number | boolean | undefined>) => {
  let httpParams = new HttpParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined) httpParams = httpParams.set(key, String(value));
  });
  return httpParams;
};

@Injectable({ providedIn: 'root' })
export class PlatformService {
  constructor(private http: HttpClient) {}
  createOrganization(body: OrganizationCreationRequest) {
    return this.http.post<ApiResponse<unknown>>(url('/platform/organizations'), body);
  }
  getTemplates() {
    return this.http.get<ApiResponse<ProjectTemplate[]>>(url('/platform/templates'));
  }
  getTemplate(code: string) {
    return this.http.get<ApiResponse<ProjectTemplate>>(
      url(`/platform/templates/${encodeURIComponent(code)}`),
    );
  }
  getDefaults() {
    return this.http.get<ApiResponse<PlatformDefaults>>(url('/platform/defaults'));
  }
  updateDefaults(body: PlatformDefaults) {
    return this.http.put<ApiResponse<unknown>>(url('/platform/defaults'), body);
  }
  getAuditSummary() {
    return this.http.get<ApiResponse<PlatformAuditSummary>>(url('/platform/audit-summary'));
  }
}
@Injectable({ providedIn: 'root' })
export class DashboardService {
  constructor(private http: HttpClient) {}
  getMyWork(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<unknown>>(url('/dashboard/me'), { params: params(query) });
  }
  getProject(projectId: string, query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<ProjectAnalytics>>(
      url(`/dashboard/projects/${encodeURIComponent(projectId)}`),
      { params: params(query) },
    );
  }
}
@Injectable({ providedIn: 'root' })
export class OrganizationService {
  constructor(private http: HttpClient) {}
  get() {
    return this.http.get<ApiResponse<OrganizationDetail>>(url('/organization'));
  }
  patch(body: UpdateOrganizationRequest) {
    return this.http.patch<ApiResponse<OrganizationDetail>>(url('/organization'), body);
  }
  updateSettings(body: UpdateOrganizationSettingsRequest) {
    return this.http.put<ApiResponse<OrganizationDetail>>(url('/organization/settings'), body);
  }
}
@Injectable({ providedIn: 'root' })
export class UserService {
  constructor(private http: HttpClient) {}
  getMe() {
    return this.http.get<ApiResponse<UserDetail>>(url('/users/me'));
  }
  getStats() {
    return this.http.get<ApiResponse<UserDirectoryStats>>(url('/users/stats'));
  }
  getUsers(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<PageResponse<UserSummary>>>(url('/users'), {
      params: params(query),
    });
  }
  getActiveUsers() {
    const getPage = (page: number) =>
      this.getUsers({ status: 'ACTIVE', page, size: 100, sort: 'id,asc' });
    return getPage(0).pipe(
      expand(({ data }) =>
        data.pageNumber + 1 < data.totalPages ? getPage(data.pageNumber + 1) : EMPTY,
      ),
      map(({ data }) => data.content),
      reduce((users, page) => users.concat(page), [] as UserSummary[]),
      map(users =>
        users.filter(user => user.status === 'ACTIVE')
          .sort((first, second) => first.fullName.localeCompare(second.fullName)),
      ),
    );
  }
  getUser(id: string) {
    return this.http.get<ApiResponse<UserDetail>>(url(`/users/${encodeURIComponent(id)}`));
  }
  updateUser(id: string, body: UpdateUserProfileRequest) {
    return this.http.put<ApiResponse<UserDetail>>(url(`/users/${encodeURIComponent(id)}`), body);
  }
  updateStatus(id: string, body: ChangeUserStatusRequest) {
    return this.http.patch<ApiResponse<UserDetail>>(
      url(`/users/${encodeURIComponent(id)}/status`),
      body,
    );
  }
}
@Injectable({ providedIn: 'root' })
export class InvitationService {
  constructor(private http: HttpClient) {}
  create(body: InviteUserRequest) {
    return this.http.post<ApiResponse<unknown>>(url('/invitations'), body);
  }
  accept(body: AcceptInvitationRequest) {
    return this.http.post<ApiResponse<unknown>>(url('/invitations/accept'), body);
  }
  decline(token: string) {
    return this.http.post<ApiResponse<unknown>>(
      url('/invitations/decline'),
      {},
      { params: { token } },
    );
  }
  getResendableInvitation(userId: string) {
    return this.http.get<ApiResponse<string | null>>(
      url(`/invitations/users/${encodeURIComponent(userId)}/resendable`),
    );
  }
  resend(id: string) {
    return this.http.post<ApiResponse<unknown>>(
      url(`/invitations/${encodeURIComponent(id)}/resend`),
      {},
    );
  }
}
@Injectable({ providedIn: 'root' })
export class AccessControlService {
  constructor(private http: HttpClient) {}
  getRoles() {
    return this.http.get<ApiResponse<RoleMatrix>>(url('/access-control/roles'));
  }
  updateOrgRolePermissions(role: string, body: { permissions: string[] }) {
    return this.http.put<ApiResponse<RoleMatrix>>(
      url(`/access-control/roles/organization/${encodeURIComponent(role)}/permissions`),
      body,
    );
  }
  assignOrgRole(userId: string, body: { orgRole: OrganizationRole }) {
    return this.http.put<ApiResponse<unknown>>(
      url(`/access-control/users/${encodeURIComponent(userId)}/organization-role`),
      body,
    );
  }
  assignProjectRole(projectId: string, body: unknown) {
    return this.http.put<ApiResponse<unknown>>(
      url(`/access-control/projects/${encodeURIComponent(projectId)}/members/role`),
      body,
    );
  }
  removeProjectMember(projectId: string, userId: string) {
    return this.http.delete<ApiResponse<unknown>>(
      url(
        `/access-control/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
      ),
    );
  }
  getEffectivePermissions(userId: string, projectId?: string) {
    return this.http.get<ApiResponse<EffectivePermissions>>(
      url(`/access-control/users/${encodeURIComponent(userId)}/effective-permissions`),
      { params: params({ projectId }) },
    );
  }
}
@Injectable({ providedIn: 'root' })
export class DepartmentService {
  constructor(private http: HttpClient) {}
  getDepartments(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<Department[]>>(url('/departments'), { params: params(query) });
  }
  getDepartment(id: string) {
    return this.http.get<ApiResponse<Department>>(url(`/departments/${encodeURIComponent(id)}`));
  }
  create(body: DepartmentRequest) {
    return this.http.post<ApiResponse<Department>>(url('/departments'), body);
  }
  update(id: string, body: DepartmentRequest) {
    return this.http.put<ApiResponse<Department>>(
      url(`/departments/${encodeURIComponent(id)}`),
      body,
    );
  }
  delete(id: string) {
    return this.http.delete<ApiResponse<unknown>>(url(`/departments/${encodeURIComponent(id)}`));
  }
}
@Injectable({ providedIn: 'root' })
export class TeamService {
  constructor(private http: HttpClient) {}
  getTeams(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<Team[]>>(url('/teams'), { params: params(query) });
  }
  getTeam(id: string) {
    return this.http.get<ApiResponse<Team>>(url(`/teams/${encodeURIComponent(id)}`));
  }
  create(body: TeamRequest) {
    return this.http.post<ApiResponse<Team>>(url('/teams'), body);
  }
  update(id: string, body: TeamRequest) {
    return this.http.put<ApiResponse<Team>>(url(`/teams/${encodeURIComponent(id)}`), body);
  }
  addMember(id: string, body: AddTeamMemberRequest) {
    return this.http.post<ApiResponse<Team>>(url(`/teams/${encodeURIComponent(id)}/members`), body);
  }
  removeMember(id: string, userId: string) {
    return this.http.delete<ApiResponse<Team>>(
      url(`/teams/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`),
    );
  }
}
@Injectable({ providedIn: 'root' })
export class ProjectService {
  constructor(private http: HttpClient) {}
  getProjects(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<PageResponse<ProjectCard>>>(url('/projects'), {
      params: params(query),
    });
  }
  getProject(id: string) {
    return this.http.get<ApiResponse<ProjectDetail>>(url(`/projects/${encodeURIComponent(id)}`));
  }
  create(body: CreateProjectRequest) {
    return this.http.post<ApiResponse<ProjectDetail>>(url('/projects'), body);
  }
  update(id: string, body: UpdateProjectRequest) {
    return this.http.put<ApiResponse<ProjectDetail>>(
      url(`/projects/${encodeURIComponent(id)}`),
      body,
    );
  }
  archive(id: string) {
    return this.http.patch<ApiResponse<ProjectDetail>>(
      url(`/projects/${encodeURIComponent(id)}/archive`),
      {},
    );
  }
  restore(id: string) {
    return this.http.patch<ApiResponse<ProjectDetail>>(
      url(`/projects/${encodeURIComponent(id)}/restore`),
      {},
    );
  }
}
@Injectable({ providedIn: 'root' })
export class ProjectMemberService {
  constructor(private http: HttpClient) {}
  getMembers(projectId: string) {
    return this.http.get<ApiResponse<ProjectMember[]>>(
      url(`/projects/${encodeURIComponent(projectId)}/members`),
    );
  }
  addMember(projectId: string, body: ProjectMemberRequest) {
    return this.http.post<ApiResponse<ProjectMember>>(
      url(`/projects/${encodeURIComponent(projectId)}/members`),
      body,
    );
  }
  updateRole(projectId: string, userId: string, body: UpdateProjectMemberRoleRequest) {
    return this.http.patch<ApiResponse<ProjectMember>>(
      url(`/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}/role`),
      body,
    );
  }
  removeMember(projectId: string, userId: string) {
    return this.http.delete<ApiResponse<unknown>>(
      url(`/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`),
    );
  }
}
@Injectable({ providedIn: 'root' })
export class TicketService {
  constructor(private http: HttpClient) {}
  getTickets(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<PageResponse<TicketSummary>>>(url('/tickets'), {
      params: params(query),
    });
  }
  getTicket(id: string) {
    return this.http.get<ApiResponse<TicketDetail>>(url(`/tickets/${encodeURIComponent(id)}`));
  }
  getTicketByKey(key: string) {
    return this.http.get<ApiResponse<TicketDetail>>(url(`/tickets/key/${encodeURIComponent(key)}`));
  }
  create(body: CreateTicketRequest) {
    return this.http.post<ApiResponse<TicketDetail>>(url('/tickets'), body);
  }
  update(id: string, body: UpdateTicketRequest) {
    return this.http.put<ApiResponse<TicketDetail>>(
      url(`/tickets/${encodeURIComponent(id)}`),
      body,
    );
  }
  updateStatus(id: string, body: ChangeTicketStatusRequest) {
    return this.http.patch<ApiResponse<TicketDetail>>(
      url(`/tickets/${encodeURIComponent(id)}/status`),
      body,
    );
  }
  assign(id: string, body: AssignTicketRequest) {
    return this.http.patch<ApiResponse<TicketDetail>>(
      url(`/tickets/${encodeURIComponent(id)}/assign`),
      body,
    );
  }
  delete(id: string) {
    return this.http.delete<ApiResponse<unknown>>(url(`/tickets/${encodeURIComponent(id)}`));
  }
}
@Injectable({ providedIn: 'root' })
export class TicketCollaborationService {
  constructor(private http: HttpClient) {}
  getComments(ticketId: string) {
    return this.http.get<ApiResponse<TicketDetail['comments']>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/comments`),
    );
  }
  addComment(ticketId: string, body: AddTicketCommentRequest) {
    return this.http.post<ApiResponse<unknown>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/comments`),
      body,
    );
  }
  updateComment(ticketId: string, commentId: string, body: UpdateTicketCommentRequest) {
    return this.http.put<ApiResponse<unknown>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/comments/${encodeURIComponent(commentId)}`),
      body,
    );
  }
  deleteComment(ticketId: string, commentId: string) {
    return this.http.delete<ApiResponse<unknown>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/comments/${encodeURIComponent(commentId)}`),
    );
  }
  uploadAttachment(ticketId: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<ApiResponse<unknown>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/attachments`),
      form,
    );
  }
  deleteAttachment(ticketId: string, attachmentId: string) {
    return this.http.delete<ApiResponse<unknown>>(
      url(
        `/tickets/${encodeURIComponent(ticketId)}/attachments/${encodeURIComponent(attachmentId)}`,
      ),
    );
  }
  watch(ticketId: string) {
    return this.http.post<ApiResponse<unknown>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/watch`),
      {},
    );
  }
  unwatch(ticketId: string) {
    return this.http.delete<ApiResponse<unknown>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/watch`),
    );
  }
  getActivity(ticketId: string) {
    return this.http.get<ApiResponse<TicketActivity[]>>(
      url(`/tickets/${encodeURIComponent(ticketId)}/activity`),
    );
  }
}
@Injectable({ providedIn: 'root' })
export class ItSupportService {
  constructor(private http: HttpClient) {}
  getStats() {
    return this.http.get<ApiResponse<SupportQueueMetrics>>(url('/it-support/stats'));
  }
  getRequests(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<PageResponse<SupportRequestSummary>>>(
      url('/it-support/requests'),
      { params: params(query) },
    );
  }
  getRequest(id: string) {
    return this.http.get<ApiResponse<SupportRequestDetail>>(
      url(`/it-support/requests/${encodeURIComponent(id)}`),
    );
  }
  create(body: CreateSupportRequest) {
    return this.http.post<ApiResponse<SupportRequestDetail>>(url('/it-support/requests'), body);
  }
  addComment(id: string, body: AddSupportCommentRequest) {
    return this.http.post<ApiResponse<SupportRequestDetail>>(
      url(`/it-support/requests/${encodeURIComponent(id)}/comments`),
      body,
    );
  }
  updateStatus(id: string, body: UpdateSupportStatusRequest) {
    return this.http.patch<ApiResponse<SupportRequestDetail>>(
      url(`/it-support/requests/${encodeURIComponent(id)}/status`),
      body,
    );
  }
  assign(id: string, body: AssignSupportAgentRequest) {
    return this.http.patch<ApiResponse<SupportRequestDetail>>(
      url(`/it-support/requests/${encodeURIComponent(id)}/assign`),
      body,
    );
  }
  resolve(id: string, body: ResolveSupportRequest) {
    return this.http.patch<ApiResponse<SupportRequestDetail>>(
      url(`/it-support/requests/${encodeURIComponent(id)}/resolve`),
      body,
    );
  }
  close(id: string) {
    return this.http.patch<ApiResponse<SupportRequestDetail>>(
      url(`/it-support/requests/${encodeURIComponent(id)}/close`),
      {},
    );
  }
  escalate(id: string, targetProjectId: string) {
    return this.http.post<ApiResponse<SupportRequestDetail>>(
      url(`/it-support/requests/${encodeURIComponent(id)}/escalate`),
      null,
      { params: { targetProjectId } },
    );
  }
}
@Injectable({ providedIn: 'root' })
export class AuditService {
  constructor(private http: HttpClient) {}
  getAuditLogs(query: Record<string, string | number | boolean | undefined> = {}) {
    return this.http.get<ApiResponse<PageResponse<AuditLog>>>(url('/audit-logs'), {
      params: params(query),
    });
  }
  getAuditLog(id: string) {
    return this.http.get<ApiResponse<AuditLog>>(url(`/audit-logs/${encodeURIComponent(id)}`));
  }
  getEntityActivity(entityType: string, entityId: string) {
    return this.http.get<ApiResponse<AuditLog[]>>(
      url(`/audit-logs/entities/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`),
    );
  }
}
