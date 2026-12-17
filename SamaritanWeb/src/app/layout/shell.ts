import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth';
import { I18n } from '../core/i18n';
import { NotificationsService } from '../core/notifications';
import { Theme } from '../core/theme';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
    <a class="skip-link" href="#main">{{i18n.t('shell.skip')}}</a>
    <aside class="sidebar" [class.mobile-open]="menuOpen()">
      <a class="brand" routerLink="/" (click)="menuOpen.set(false)">
        <span class="brand-mark"><app-icon name="heart" /></span>
        <span>{{i18n.t('brand.name')}}<small>{{i18n.t('brand.tagline')}}</small></span>
      </a>
      <div class="workspace-label">{{i18n.t('shell.workspaceLabel')}}</div>
      <nav [attr.aria-label]="i18n.t('shell.navAria')">
        @for (link of visibleLinks(); track link.path) {
          <a [routerLink]="link.path" routerLinkActive="active" [routerLinkActiveOptions]="{exact: link.path === '/'}" ariaCurrentWhenActive="page" (click)="menuOpen.set(false)">
            <app-icon [name]="link.icon" />
            <span>{{i18n.t(link.labelKey)}}</span>
            @if (link.path === '/notifications' && notifications.unreadCount() > 0) {
              <span class="nav-badge">{{notifications.unreadCount() > 99 ? '99+' : notifications.unreadCount()}}</span>
            }
          </a>
        }
      </nav>
      <div class="sidebar-message">
        <span class="mini-label">{{i18n.t('shell.messageLabel')}}</span>
        <p>{{i18n.t('shell.messageBody')}}</p>
        <app-icon name="heart" />
      </div>
      <div class="profile">
        <span class="avatar">{{auth.identity()?.name?.slice(0, 1)?.toUpperCase()}}</span>
        <div>
          <strong>{{auth.identity()?.name}}</strong>
          <small>{{rolesDisplay()}}</small>
        </div>
        <button class="icon-button" [attr.aria-label]="i18n.t('shell.signOut')" [title]="i18n.t('shell.signOut')" (click)="auth.logout()">
          <app-icon name="logout" />
        </button>
      </div>
    </aside>
    @if (menuOpen()) {
      <button class="nav-scrim" [attr.aria-label]="i18n.t('shell.closeNav')" (click)="menuOpen.set(false)"></button>
    }
    <div class="workspace">
      <header class="topbar">
        <div class="breadcrumb">
          <button class="icon-button mobile-menu" [attr.aria-label]="i18n.t('shell.toggleNav')" [attr.aria-expanded]="menuOpen()" (click)="menuOpen.set(!menuOpen())">
            <app-icon name="menu" />
          </button>
          <span>{{i18n.t('brand.full')}}</span>
          <span class="slash">/</span>
          <strong>{{i18n.t('shell.breadcrumb')}}</strong>
        </div>
        <div class="topbar-actions">
          <span class="today">{{i18n.formatDate(today, 'today')}}</span>
          <a
            class="icon-button bell-button"
            routerLink="/notifications"
            data-testid="alerts-bell"
            [attr.aria-label]="i18n.t('shell.nav.alerts')"
            [title]="i18n.t('shell.nav.alerts')">
            <app-icon name="bell" />
            @if (notifications.unreadCount() > 0) {
              <span class="bell-badge">{{notifications.unreadCount() > 99 ? '99+' : notifications.unreadCount()}}</span>
            }
          </a>
          <button
            type="button"
            class="control-pill"
            data-testid="lang-toggle"
            [attr.aria-label]="i18n.t('controls.langAria')"
            (click)="i18n.toggle()">
            <app-icon name="globe" />
            <span class="pill-label">{{i18n.lang() === 'en' ? i18n.t('controls.switchToAr') : i18n.t('controls.switchToEn')}}</span>
          </button>
          <button
            type="button"
            class="control-pill"
            data-testid="theme-toggle"
            [attr.aria-label]="theme.isDark() ? i18n.t('controls.themeToLight') : i18n.t('controls.themeToDark')"
            [title]="theme.isDark() ? i18n.t('controls.themeToLight') : i18n.t('controls.themeToDark')"
            (click)="theme.toggle()">
            <app-icon [name]="theme.isDark() ? 'sun' : 'moon'" />
            <span class="pill-label">{{theme.isDark() ? i18n.t('controls.lightMode') : i18n.t('controls.darkMode')}}</span>
          </button>
        </div>
      </header>
      <main id="main" tabindex="-1"><router-outlet /></main>
      <footer>
        {{i18n.t('shell.footerLeft')}}
        <span>{{i18n.t('shell.footerRight')}}</span>
      </footer>
      <nav class="bottom-nav" [attr.aria-label]="i18n.t('shell.bottomNavAria')">
        @for (tab of mobileTabs; track tab.path) {
          <a [routerLink]="tab.path" routerLinkActive="active" [routerLinkActiveOptions]="{exact: tab.path === '/'}" ariaCurrentWhenActive="page">
            <span class="bottom-icon">
              <app-icon [name]="tab.icon" />
              @if (tab.path === '/notifications' && notifications.unreadCount() > 0) {
                <span class="bell-badge">{{notifications.unreadCount() > 9 ? '9+' : notifications.unreadCount()}}</span>
              }
            </span>
            <span>{{i18n.t(tab.labelKey)}}</span>
          </a>
        }
      </nav>
    </div>
  `
})
export class Shell {
  readonly auth = inject(Auth);
  readonly i18n = inject(I18n);
  readonly theme = inject(Theme);
  readonly notifications = inject(NotificationsService);
  readonly menuOpen = signal(false);
  readonly today = new Date();
  readonly rolesDisplay = computed(() => {
    const roles = this.auth.identity()?.roles ?? [];
    return roles.length ? roles.map(r => this.i18n.roleLabel(r)).join(', ') : this.i18n.t('shell.roleFallback');
  });
  readonly links = [
    { path: '/', labelKey: 'shell.nav.overview', icon: 'grid', adminOnly: false },
    { path: '/requests', labelKey: 'shell.nav.requests', icon: 'clipboard', adminOnly: false },
    { path: '/patients', labelKey: 'shell.nav.patients', icon: 'people', adminOnly: false },
    { path: '/donors', labelKey: 'shell.nav.donors', icon: 'drop', adminOnly: false },
    { path: '/companions', labelKey: 'shell.nav.companions', icon: 'heart', adminOnly: false },
    { path: '/calls', labelKey: 'shell.nav.calls', icon: 'phone', adminOnly: false },
    { path: '/notifications', labelKey: 'shell.nav.alerts', icon: 'bell', adminOnly: false },
    { path: '/team', labelKey: 'shell.nav.team', icon: 'userPlus', adminOnly: true },
  ];
  readonly visibleLinks = computed(() => this.links.filter(l => !l.adminOnly || this.auth.isAdmin()));
  readonly mobileTabs = [
    { path: '/', labelKey: 'shell.nav.overview', icon: 'grid' },
    { path: '/requests', labelKey: 'shell.nav.requests', icon: 'clipboard' },
    { path: '/patients', labelKey: 'shell.nav.patients', icon: 'people' },
    { path: '/donors', labelKey: 'shell.nav.donors', icon: 'drop' },
    { path: '/notifications', labelKey: 'shell.nav.alerts', icon: 'bell' },
  ];
}
