import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { I18n } from '../core/i18n';
import { AppNotification, NotificationsService } from '../core/notifications';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-notifications',
  imports: [FormsModule, Icon],
  template: `
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{i18n.t('alerts.eyebrow')}}</span>
        <h1>{{i18n.t('alerts.title')}}</h1>
        <p class="muted">{{i18n.t('alerts.subtitle')}}</p>
      </div>
      <div class="heading-actions">
        @if (notifications.unreadCount() > 0) {
          <button class="button secondary" (click)="notifications.markAllRead()">{{i18n.t('alerts.markAllRead')}}</button>
        }
        <button class="button primary" [disabled]="sending()" (click)="sendTest()">
          <app-icon name="send" />{{sending() ? i18n.t('alerts.sendingTest') : i18n.t('alerts.sendTest')}}
        </button>
      </div>
    </div>

    @if (feedback()) {
      <div class="alert success" role="status">{{feedback()}}</div>
    }
    @if (error()) {
      <div class="alert error" role="alert">{{error()}}</div>
    }

    <div class="alerts-grid">
      <section class="panel form-section">
        <div class="alert-status-header">
          <div class="alert-status-title">
            <span class="step-icon"><app-icon name="smartphone" /></span>
            <div>
              <h2>{{i18n.t('alerts.deviceCardTitle')}}</h2>
              <span class="live-pill" [class.online]="notifications.connected()">
                <span class="live-dot"></span>
                {{notifications.connected() ? i18n.t('alerts.live') : i18n.t('alerts.reconnecting')}}
              </span>
            </div>
          </div>
          @if (notifications.permission() !== 'granted' && notifications.permission() !== 'unsupported') {
            <button class="button primary" data-testid="enable-alerts" (click)="enable()">
              <app-icon name="bell" />{{i18n.t('alerts.enableBtn')}}
            </button>
          }
          @if (!notifications.isNative) {
            <a class="button secondary" href="/downloads/samaritan.apk" download="Samaritan.apk">
              <app-icon name="smartphone" />{{i18n.t('login.downloadApk')}}
            </a>
          }
        </div>
        <p class="muted status-copy">
          @switch (notifications.permission()) {
            @case ('granted') { {{i18n.t('alerts.permGranted')}} }
            @case ('denied') { {{i18n.t('alerts.permDenied')}} }
            @case ('unsupported') { {{i18n.t('alerts.permUnsupported')}} }
            @default { {{i18n.t('alerts.permPrompt')}} }
          }
        </p>

        <div class="divider"></div>
        <form class="server-form" (ngSubmit)="saveServerUrl()">
          <label>
            {{i18n.t('alerts.serverTitle')}}
            <div class="server-row">
              <input name="apiUrl" [(ngModel)]="serverUrl" [placeholder]="i18n.t('alerts.serverPlaceholder')" dir="ltr" />
              <button type="submit" class="button secondary">{{i18n.t('alerts.saveServer')}}</button>
            </div>
            <small class="field-hint">{{i18n.t('alerts.serverDesc')}}</small>
          </label>
        </form>
      </section>

      <section class="panel">
        <div class="toolbar">
          <div>
            <strong>{{i18n.t('alerts.feedTitle')}}</strong>
            @if (notifications.unreadCount() > 0) {
              <span class="badge warning unread-pill">{{i18n.t('alerts.unreadCount', { count: notifications.unreadCount() })}}</span>
            }
          </div>
          <button class="button secondary small" [disabled]="notifications.loading()" (click)="notifications.refresh(false)">
            {{i18n.t('common.refresh')}}
          </button>
        </div>

        @if (!notifications.items().length) {
          <div class="empty">
            <span class="empty-icon"><app-icon name="bell" /></span>
            <h3>{{i18n.t('alerts.emptyTitle')}}</h3>
            <p>{{i18n.t('alerts.emptyBody')}}</p>
          </div>
        } @else {
          <ul class="notification-list">
            @for (item of notifications.items(); track item.id) {
              <li>
                <button type="button" class="notification-item" [class.unread]="!item.isRead" (click)="open(item)">
                  <span class="notif-dot" [class.active]="!item.isRead" aria-hidden="true"></span>
                  <div class="notif-body">
                    <div class="notif-top">
                      <strong>{{item.title}}</strong>
                      <small>{{i18n.formatDate(item.sentAt, 'datetime')}}</small>
                    </div>
                    <p>{{item.body}}</p>
                    @if (extractRequestId(item.title); as reqId) {
                      <span class="notif-link">{{i18n.t('alerts.openRequest', { id: reqId })}} <app-icon name="arrow" /></span>
                    }
                  </div>
                </button>
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `
})
export class NotificationsPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  readonly notifications = inject(NotificationsService);
  readonly i18n = inject(I18n);

  readonly sending = signal(false);
  readonly feedback = signal('');
  readonly error = signal('');
  serverUrl = this.api.baseUrl();

  async enable(): Promise<void> {
    this.feedback.set('');
    this.error.set('');
    await this.notifications.requestPermission();
  }

  async sendTest(): Promise<void> {
    if (this.sending()) return;
    this.sending.set(true);
    this.feedback.set('');
    this.error.set('');
    try {
      if (this.notifications.permission() === 'prompt') {
        await this.notifications.requestPermission();
      }
      await this.notifications.sendTestAlert(this.i18n.t('alerts.testTitle'), this.i18n.t('alerts.testBody'));
      this.feedback.set(this.i18n.t('alerts.testSent'));
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.sending.set(false);
    }
  }

  saveServerUrl(): void {
    this.api.setBaseUrl(this.serverUrl);
    this.feedback.set(this.i18n.t('alerts.serverSaved'));
  }

  extractRequestId(title: string): number | null {
    const match = title.match(/^\s*(\d+)\s*:/);
    return match ? Number(match[1]) : null;
  }

  open(item: AppNotification): void {
    if (!item.isRead) void this.notifications.markRead(item.id);
    const reqId = this.extractRequestId(item.title);
    if (reqId) void this.router.navigate(['/requests', reqId]);
  }
}
