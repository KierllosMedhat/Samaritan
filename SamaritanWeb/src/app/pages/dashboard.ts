import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { I18n } from '../core/i18n';
import { AssistanceRequest, Donor, Patient, isOpen, units } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, Icon],
  template: `
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{i18n.t('dashboard.eyebrow')}}</span>
        <h1>{{i18n.t('dashboard.title')}}</h1>
        <p class="muted">{{i18n.t('dashboard.subtitle')}}</p>
      </div>
      <a class="button primary" routerLink="/requests/new"><app-icon name="plus" />{{i18n.t('common.newRequest')}}</a>
    </div>
    @if (error()) {
      <div class="alert error" role="alert">
        {{error()}}<button class="text-button" (click)="load()">{{i18n.t('common.tryAgain')}}</button>
      </div>
    }
    <section class="hero-band">
      <div>
        <span class="eyebrow light">{{i18n.t('dashboard.heroEyebrow')}}</span>
        <h2>{{i18n.t('dashboard.heroTitle1')}}<br>{{i18n.t('dashboard.heroTitle2')}}</h2>
        <p>{{i18n.t('dashboard.heroBody')}}</p>
        <a routerLink="/requests">{{i18n.t('dashboard.heroCta')}}<app-icon name="arrow" /></a>
      </div>
      <div class="hero-illustration" aria-hidden="true">
        <div class="hero-ring"></div>
        <span class="hero-symbol"><app-icon name="heart" /></span>
        <span class="hero-tag tag-one"><app-icon name="drop" />{{i18n.t('dashboard.tagHope')}}</span>
        <span class="hero-tag tag-two"><app-icon name="people" />{{i18n.t('dashboard.tagConnected')}}</span>
        <span class="hero-spark">✦</span>
      </div>
    </section>
    <section class="stats" [attr.aria-label]="i18n.t('dashboard.statsAria')">
      @for (stat of stats(); track stat.label) {
        <a class="stat-card" [routerLink]="stat.path">
          <div><span>{{stat.label}}</span><app-icon [name]="stat.icon" /></div>
          <strong>{{loading() || error() ? '—' : stat.value}}</strong>
          <small>{{stat.caption}}</small>
        </a>
      }
    </section>
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>{{i18n.t('dashboard.followUpTitle')}}</h2>
            <p class="muted">{{i18n.t('dashboard.followUpSubtitle')}}</p>
          </div>
          <a class="text-link" routerLink="/requests">{{i18n.t('common.viewAll')}} <app-icon name="arrow" /></a>
        </div>
        @if (loading()) {
          <div class="empty" role="status">{{i18n.t('dashboard.loading')}}</div>
        } @else if (error()) {
          <div class="empty">{{i18n.t('dashboard.unavailable')}}</div>
        } @else if (!open().length) {
          <div class="empty">
            <span class="empty-icon"><app-icon name="clipboard" /></span>
            <h3>{{i18n.t('dashboard.emptyTitle')}}</h3>
            <p>{{i18n.t('dashboard.emptyBody')}}</p>
            <a routerLink="/requests/new" class="button secondary">{{i18n.t('dashboard.emptyCta')}}</a>
          </div>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{{i18n.t('dashboard.col.patient')}}</th>
                  <th>{{i18n.t('dashboard.col.donation')}}</th>
                  <th>{{i18n.t('dashboard.col.status')}}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (request of open().slice(0, 5); track request.id) {
                  <tr>
                    <td>
                      <a class="person-link" [routerLink]="['/requests', request.id]">{{request.patientFullName}}</a>
                      <small>#REQ-{{request.id}} · {{request.donationLocation}}</small>
                    </td>
                    <td>
                      {{i18n.formatDate(request.donationDate, 'short')}}
                      <small>{{i18n.t('dashboard.unitsRequested', { count: units(request) })}}</small>
                    </td>
                    <td>
                      <span class="badge" [class.warning]="request.requestStatus === 0 || request.requestStatus === 5">
                        {{i18n.statusLabel(request.requestStatus)}}
                      </span>
                    </td>
                    <td>
                      <a [routerLink]="['/requests', request.id]" [attr.aria-label]="i18n.t('dashboard.viewRequestFor', { name: request.patientFullName })">
                        <app-icon name="arrow" />
                      </a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
      <section class="panel next-steps">
        <span class="eyebrow">{{i18n.t('dashboard.stepsEyebrow')}}</span>
        <h2>{{i18n.t('dashboard.stepsTitle')}}</h2>
        <a routerLink="/patients">
          <span class="step-icon"><app-icon name="people" /></span>
          <div><strong>{{i18n.t('dashboard.step.patient')}}</strong><small>{{i18n.t('dashboard.step.patientSub')}}</small></div>
          <app-icon name="arrow" />
        </a>
        <a routerLink="/donors">
          <span class="step-icon peach"><app-icon name="drop" /></span>
          <div><strong>{{i18n.t('dashboard.step.donor')}}</strong><small>{{i18n.t('dashboard.step.donorSub')}}</small></div>
          <app-icon name="arrow" />
        </a>
        <a routerLink="/companions">
          <span class="step-icon lavender"><app-icon name="heart" /></span>
          <div><strong>{{i18n.t('dashboard.step.companion')}}</strong><small>{{i18n.t('dashboard.step.companionSub')}}</small></div>
          <app-icon name="arrow" />
        </a>
        <div class="kindness-note">{{i18n.t('dashboard.quote')}}<small>{{i18n.t('dashboard.quoteAuthor')}}</small></div>
      </section>
    </div>
  `
})
export class Dashboard {
  private readonly api = inject(Api);
  readonly i18n = inject(I18n);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly requests = signal<AssistanceRequest[]>([]);
  readonly donors = signal<Donor[]>([]);
  readonly patients = signal<Patient[]>([]);
  readonly units = units;
  readonly open = computed(() => this.requests().filter(isOpen).sort((a, b) => a.donationDate.localeCompare(b.donationDate)));
  readonly stats = computed(() => [
    { label: this.i18n.t('dashboard.stat.open'), value: this.open().length, caption: this.i18n.t('dashboard.stat.openCaption'), icon: 'clipboard', path: '/requests' },
    { label: this.i18n.t('dashboard.stat.donors'), value: this.donors().length, caption: this.i18n.t('dashboard.stat.donorsCaption'), icon: 'drop', path: '/donors' },
    { label: this.i18n.t('dashboard.stat.patients'), value: this.patients().length, caption: this.i18n.t('dashboard.stat.patientsCaption'), icon: 'people', path: '/patients' },
    { label: this.i18n.t('dashboard.stat.completed'), value: this.requests().filter(r => r.requestStatus === 6).length, caption: this.i18n.t('dashboard.stat.completedCaption'), icon: 'check', path: '/requests' }
  ]);
  constructor() { void this.load(); }
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [requests, donors, patients] = await Promise.all([
        this.api.get<AssistanceRequest[]>('Request'),
        this.api.get<Donor[]>('Donor'),
        this.api.get<Patient[]>('Patient')
      ]);
      this.requests.set(requests);
      this.donors.set(donors);
      this.patients.set(patients);
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.loading.set(false);
    }
  }
}
