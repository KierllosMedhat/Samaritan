import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { I18n } from '../core/i18n';
import { Theme } from '../core/theme';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-login',
  imports: [FormsModule, Icon],
  template: `
    <div class="login-layout">
      <section class="login-story">
        <div class="brand">
          <span class="brand-mark"><app-icon name="heart" /></span>
          <span>{{i18n.t('brand.name')}}<small>{{i18n.t('brand.tagline')}}</small></span>
        </div>
        <div class="story-content">
          <span class="eyebrow light">{{i18n.t('login.eyebrowStory')}}</span>
          <h1>{{i18n.t('login.headline1')}}<br>{{i18n.t('login.headline2')}}</h1>
          <p>{{i18n.t('login.storyLine1')}}<br>{{i18n.t('login.storyLine2')}}</p>
          <div class="care-art" aria-hidden="true">
            <div class="orbit orbit-one"></div>
            <div class="orbit orbit-two"></div>
            <span class="art-heart"><app-icon name="heart" /></span>
            <span class="art-node node-one"><app-icon name="people" /></span>
            <span class="art-node node-two"><app-icon name="drop" /></span>
            <span class="art-node node-three"><app-icon name="check" /></span>
          </div>
        </div>
        <small>{{i18n.t('login.storyFoot')}}</small>
      </section>
      <section class="login-form">
        <div class="login-controls">
          <button
            type="button"
            class="control-pill"
            data-testid="lang-toggle"
            [attr.aria-label]="i18n.t('controls.langAria')"
            (click)="i18n.toggle()">
            <app-icon name="globe" />
            <span>{{i18n.lang() === 'en' ? i18n.t('controls.switchToAr') : i18n.t('controls.switchToEn')}}</span>
          </button>
          <button
            type="button"
            class="control-pill"
            data-testid="theme-toggle"
            [attr.aria-label]="theme.isDark() ? i18n.t('controls.themeToLight') : i18n.t('controls.themeToDark')"
            (click)="theme.toggle()">
            <app-icon [name]="theme.isDark() ? 'sun' : 'moon'" />
            <span>{{theme.isDark() ? i18n.t('controls.lightMode') : i18n.t('controls.darkMode')}}</span>
          </button>
        </div>
        <div class="login-card">
          <span class="eyebrow">{{i18n.t('login.eyebrowForm')}}</span>
          <h2>{{i18n.t('login.heading')}}</h2>
          <p class="muted">{{i18n.t('login.subtitle')}}</p>
          <form #form="ngForm" (ngSubmit)="submit()">
            <label>
              {{i18n.t('login.username')}}
              <input name="username" [(ngModel)]="username" required autocomplete="username" [placeholder]="i18n.t('login.usernamePlaceholder')" />
            </label>
            <label>
              {{i18n.t('login.password')}}
              <input name="password" [(ngModel)]="password" type="password" required autocomplete="current-password" [placeholder]="i18n.t('login.passwordPlaceholder')" />
            </label>
            @if (error()) {
              <div class="alert error" role="alert">{{error()}}</div>
            }
            @if (serverSaved()) {
              <div class="alert success" role="status">{{serverSaved()}}</div>
            }
            <button class="button primary full" [disabled]="form.invalid || busy()">
              {{busy() ? i18n.t('login.submitting') : i18n.t('login.submit')}}<app-icon name="arrow" />
            </button>
          </form>
          <div class="login-server-box">
            <button type="button" class="text-button" (click)="showServer.set(!showServer())">
              {{i18n.t('login.serverToggle')}}
            </button>
            @if (showServer()) {
              <div class="server-inline">
                <input name="serverUrl" [(ngModel)]="serverUrl" [placeholder]="i18n.t('alerts.serverPlaceholder')" dir="ltr" />
                <button type="button" class="button secondary small" (click)="saveServer()">{{i18n.t('alerts.saveServer')}}</button>
              </div>
              <small class="field-hint">{{i18n.t('alerts.serverDesc')}}</small>
            }
          </div>
          @if (!api.isNative) {
            <div class="apk-download-wrap">
              <a class="button secondary full" href="/downloads/samaritan.apk" download="Samaritan.apk">
                <app-icon name="smartphone" />{{i18n.t('login.downloadApk')}}
              </a>
            </div>
          }
          <p class="login-help">{{i18n.t('login.help1')}}<br>{{i18n.t('login.help2')}}</p>
        </div>
        <span class="login-note"><app-icon name="heart" /> {{i18n.t('login.note')}}</span>
      </section>
    </div>
  `
})
export class Login {
  readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  readonly i18n = inject(I18n);
  readonly theme = inject(Theme);
  username = '';
  password = '';
  serverUrl = this.api.baseUrl();
  readonly showServer = signal(this.api.isNative && !!this.api.baseUrl());
  readonly serverSaved = signal('');
  readonly busy = signal(false);
  readonly error = signal('');

  saveServer(): void {
    this.api.setBaseUrl(this.serverUrl);
    this.serverSaved.set(this.i18n.t('alerts.serverSaved'));
    this.error.set('');
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    if (this.showServer()) this.api.setBaseUrl(this.serverUrl);
    this.busy.set(true);
    this.error.set('');
    this.serverSaved.set('');
    try {
      await this.auth.login(this.username.trim(), this.password);
      await this.router.navigate(['/']);
    } catch (error) {
      this.error.set(errorMessage(error, this.i18n));
    } finally {
      this.busy.set(false);
    }
  }
}
