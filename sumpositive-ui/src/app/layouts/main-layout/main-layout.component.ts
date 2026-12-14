import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet, Router } from '@angular/router';
import { AuthStore } from '../../core/services/auth-store.service';
import { PermissionStore } from '../../core/services/permission-store.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      <aside id="workspace-navigation" class="sidebar" [class.open]="sidebarOpen()">
        <a class="brand" [routerLink]="isPlatformAdmin()?'/platform/organizations':'/my-work'"><img class="brand-lockup" src="/assets/sumpositive-wordmark-v2-300x58.png" alt="SumPositive, greater value by expertise"><img class="brand-mark" src="/assets/sumpositive-logo-v2-300x58-clean.png" alt=""></a>
        <nav aria-label="Main navigation" (click)="sidebarOpen.set(false)">
          @if (isPlatformAdmin()) {
            <b>Platform administration</b>
            @if (permissions.hasPlatformPermission('PLATFORM_VIEW_AUDIT')) { <a routerLink="/platform/dashboard" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">▦</span>Dashboard</a> }
            @if (permissions.hasPlatformPermission('PLATFORM_ONBOARD_ORG') || permissions.hasPlatformPermission('PLATFORM_VIEW_AUDIT')) { <a routerLink="/platform/organizations" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">◫</span>Organizations</a> }
            <a routerLink="/platform/templates" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">▤</span>Templates</a>
            @if (permissions.hasPlatformPermission('PLATFORM_MANAGE_DEFAULTS')) { <a routerLink="/platform/defaults" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">⚙</span>Defaults</a> }
            @if (permissions.hasPlatformPermission('PLATFORM_VIEW_AUDIT')) { <a routerLink="/platform/audit" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">◷</span>Activity & audit</a> }
          } @else {
            <b>Workspace</b>
            <a routerLink="/my-work" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">◷</span>My work</a>
            @if (!isOrganizationAdmin() && permissions.hasAnyProjectPermission('PROJECT_VIEW')) { <a routerLink="/projects" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">▦</span>Projects</a> }
            @if (!isOrganizationAdmin() && permissions.hasAnyProjectPermission('TICKET_VIEW')) { <a routerLink="/tickets" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">▤</span>Tickets</a> }
            @if (permissions.canAccessSupport()) { <a routerLink="/it-support" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">✳</span>IT Support</a> }
          }
          @if (!isPlatformAdmin() && permissions.hasAdministrationAccess()) {
            <b>Administration</b>
            @if (permissions.hasOrganizationPermission('ORG_MANAGE_TEAMS')) { <a routerLink="/departments" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">▥</span>Departments</a> }
            @if (permissions.hasOrganizationPermission('ORG_MANAGE_TEAMS')) { <a routerLink="/teams" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">♧</span>Teams</a> }
            @if (permissions.hasOrganizationPermission('ORG_MANAGE_USERS') || permissions.hasOrganizationPermission('ORG_MANAGE_ROLES')) { <a routerLink="/users" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">♙</span>Users</a> }
            @if (permissions.hasOrganizationPermission('ORG_MANAGE_ROLES')) { <a routerLink="/roles" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">⬡</span>Roles & permissions</a> }
            @if (isOrganizationAdmin()) { <a routerLink="/projects" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">&#9638;</span>Projects</a> }
            @if (permissions.hasOrganizationPermission('ORG_VIEW_AUDIT_LOG')) { <a routerLink="/activity" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">◷</span>Activity & audit</a> }
            @if (permissions.hasOrganizationPermission('ORG_EDIT_SETTINGS')) { <a routerLink="/organization" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">⚙</span>Organization</a> }
          }
        </nav>
      </aside>
      @if(sidebarOpen()){<button type="button" class="sidebar-backdrop" aria-label="Close navigation" (click)="sidebarOpen.set(false)"></button>}
      <section class="workspace">
        <header class="topbar">
          <button type="button" class="menu" aria-label="Toggle navigation" aria-controls="workspace-navigation" [attr.aria-expanded]="sidebarOpen()" (click)="sidebarOpen.set(!sidebarOpen())">☰</button>
          <a class="header-brand" [routerLink]="isPlatformAdmin()?'/platform/organizations':'/my-work'"><img src="/assets/sumpositive-logo-v2-300x58-clean.png" alt="SumPositive, greater value by expertise"></a>
          @if (!isPlatformAdmin()) { <div class="search"><span aria-hidden="true">⌕</span><input aria-label="Search workspace" placeholder="Search tickets, projects, users..."></div> }
          <button type="button" class="profile" aria-label="Account menu" [attr.aria-expanded]="profileOpen()" (click)="profileOpen.set(!profileOpen())"><span class="avatar">{{initials()}}</span><span><strong>{{auth.session()?.fullName}}</strong><small>{{headerRole()}}</small></span></button>
          @if(profileOpen()){<div class="profile-menu" (click)="profileOpen.set(false)"><a routerLink="/profile">My profile</a><a routerLink="/change-password">Change password</a><button (click)="logout()">Logout</button></div>}
        </header>
        <main><router-outlet /></main>
      </section>
    </div>`,
  styleUrl: './main-layout.component.scss'
})
export class MainLayoutComponent {
  readonly sidebarOpen = signal(false);
  readonly profileOpen = signal(false);
  constructor(readonly auth: AuthStore, readonly permissions: PermissionStore, private router: Router) {}
  initials(): string { const name = this.auth.session()?.fullName ?? 'User'; return name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase(); }
  headerRole(): string { const roles = Object.values(this.permissions.projectRoles()); return roles[0]?.projectRole || this.auth.session()?.orgRole || 'User'; }
  isOrganizationAdmin(): boolean { return this.permissions.effective()?.organizationRole === 'ORG_ADMIN'; }
  isPlatformAdmin(): boolean { return this.permissions.platformSuperAdmin(); }
  logout(): void { this.permissions.clear(); this.auth.clearSession(); void this.router.navigate(['/login']); }
}
