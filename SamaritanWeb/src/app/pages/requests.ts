import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { I18n } from '../core/i18n';
import { AssistanceRequest, isOpen, units } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-requests',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{i18n.t('requests.eyebrow')}}</span>
        <h1>{{i18n.t('requests.title')}}</h1>
        <p class="muted">{{i18n.t('requests.subtitle')}}</p>
      </div>
      <a class="button primary" routerLink="/requests/new"><app-icon name="plus" />{{i18n.t('common.newRequest')}}</a>
    </div>
    <section class="panel">
      <div class="toolbar">
        <div class="tabs" [attr.aria-label]="i18n.t('requests.filterAria')">
          @for (tab of tabs; track tab.value) {
            <button [class.selected]="filter() === tab.value" (click)="filter.set(tab.value); page.set(0)" [attr.aria-pressed]="filter() === tab.value">
              {{i18n.t(tab.labelKey)}}
            </button>
          }
        </div>
        <label class="search">
          <app-icon name="search" />
          <input [attr.aria-label]="i18n.t('requests.searchAria')" [placeholder]="i18n.t('requests.searchPlaceholder')" [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0)" />
        </label>
      </div>
      @if (error()) {
        <div class="alert error" role="alert">
          {{error()}}<button class="text-button" (click)="load()">{{i18n.t('common.tryAgain')}}</button>
        </div>
      }
      @if (loading()) {
        <div class="empty" role="status">{{i18n.t('requests.loading')}}</div>
      } @else if (!error() && !filtered().length) {
        <div class="empty">
          <span class="empty-icon"><app-icon name="clipboard" /></span>
          <h2>{{query() || filter() !== 'all' ? i18n.t('requests.emptySearchTitle') : i18n.t('requests.emptyTitle')}}</h2>
          <p>{{query() || filter() !== 'all' ? i18n.t('requests.emptySearchBody') : i18n.t('requests.emptyBody')}}</p>
        </div>
      } @else if (!error()) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{{i18n.t('requests.col.patient')}}</th>
                <th>{{i18n.t('requests.col.location')}}</th>
                <th>{{i18n.t('requests.col.neededBy')}}</th>
                <th>{{i18n.t('requests.col.units')}}</th>
                <th>{{i18n.t('requests.col.status')}}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (r of visible(); track r.id) {
                <tr>
                  <td>
                    <a class="person-link" [routerLink]="['/requests', r.id]">{{r.patientFullName}}</a>
                    <small>#REQ-{{r.id}} · {{r.medicalCondition}}</small>
                  </td>
                  <td>{{r.donationLocation}}</td>
                  <td>{{i18n.formatDate(r.donationDate, 'medium')}}</td>
                  <td>{{units(r)}}</td>
                  <td>
                    <span class="badge" [class.warning]="r.requestStatus === 0 || r.requestStatus === 3 || r.requestStatus === 5" [class.neutral]="r.requestStatus === 7">
                      {{i18n.statusLabel(r.requestStatus)}}
                    </span>
                  </td>
                  <td>
                    <a [routerLink]="['/requests', r.id]" [attr.aria-label]="i18n.t('requests.viewRequest', { id: r.id })">
                      <app-icon name="arrow" />
                    </a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <span>{{i18n.t('requests.pagination', { count: filtered().length, page: page() + 1, pages: pages() })}}</span>
          <div>
            <button class="button secondary small" [disabled]="page() === 0" (click)="page.set(page() - 1)">{{i18n.t('common.previous')}}</button>
            <button class="button secondary small" [disabled]="page() + 1 >= pages()" (click)="page.set(page() + 1)">{{i18n.t('common.next')}}</button>
          </div>
        </div>
      }
    </section>
  `
})
export class Requests {
  private readonly api = inject(Api);
  readonly i18n = inject(I18n);
  readonly rows = signal<AssistanceRequest[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly query = signal('');
  readonly filter = signal('all');
  readonly page = signal(0);
  readonly units = units;
  readonly tabs = [
    { value: 'all', labelKey: 'requests.tab.all' },
    { value: 'open', labelKey: 'requests.tab.open' },
    { value: 'completed', labelKey: 'requests.tab.completed' },
    { value: 'canceled', labelKey: 'requests.tab.canceled' },
  ];
  readonly filtered = computed(() =>
    this.rows()
      .filter(r =>
        (this.filter() === 'all'
          || (this.filter() === 'open' && isOpen(r))
          || (this.filter() === 'completed' && r.requestStatus === 6)
          || (this.filter() === 'canceled' && r.requestStatus === 7))
        && `${r.id} ${r.patientFullName} ${r.donationLocation} ${r.medicalCondition}`.toLowerCase().includes(this.query().toLowerCase())
      )
      .sort((a, b) => b.id - a.id)
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 10)));
  readonly visible = computed(() => this.filtered().slice(this.page() * 10, this.page() * 10 + 10));
  constructor() { void this.load(); }
  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.rows.set(await this.api.get<AssistanceRequest[]>('Request'));
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.loading.set(false);
    }
  }
}
