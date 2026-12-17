import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { I18n } from '../core/i18n';
import { CallLog, Donor } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-calls',
  imports: [FormsModule, Icon],
  template: `
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{i18n.t('calls.eyebrow')}}</span>
        <h1>{{i18n.t('calls.title')}}</h1>
        <p class="muted">{{i18n.t('calls.subtitle')}}</p>
      </div>
      <button class="button secondary" (click)="load()" [disabled]="loading()">{{i18n.t('common.refresh')}}</button>
    </div>
    <section class="panel">
      <div class="toolbar">
        <strong>{{i18n.t('calls.toolbarTitle')}}</strong>
        <label class="search">
          <app-icon name="search" />
          <input [attr.aria-label]="i18n.t('calls.searchAria')" [placeholder]="i18n.t('calls.searchPlaceholder')" [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0)" />
        </label>
      </div>
      @if (error()) {
        <div class="alert error" role="alert">
          {{error()}}<button class="text-button" (click)="load()">{{i18n.t('common.tryAgain')}}</button>
        </div>
      }
      @if (loading()) {
        <div class="empty" role="status">{{i18n.t('calls.loading')}}</div>
      } @else if (!error() && !filtered().length) {
        <div class="empty">
          <span class="empty-icon"><app-icon name="phone" /></span>
          <h2>{{query() ? i18n.t('calls.emptySearchTitle') : i18n.t('calls.emptyTitle')}}</h2>
          <p>{{query() ? i18n.t('calls.emptySearchBody') : i18n.t('calls.emptyBody')}}</p>
        </div>
      } @else if (!error()) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{{i18n.t('calls.col.donor')}}</th>
                <th>{{i18n.t('calls.col.dateTime')}}</th>
                <th>{{i18n.t('calls.col.response')}}</th>
                <th>{{i18n.t('calls.col.willDonate')}}</th>
                <th>{{i18n.t('calls.col.notes')}}</th>
              </tr>
            </thead>
            <tbody>
              @for (call of visible(); track call.id) {
                <tr>
                  <td><strong>{{name(call.donorId)}}</strong></td>
                  <td>{{i18n.formatDate(call.dateTime, 'datetime')}}</td>
                  <td>
                    <span class="badge" [class.neutral]="call.callResponse !== 0">
                      {{i18n.callResponseLabel(call.callResponse)}}
                    </span>
                  </td>
                  <td>{{call.willDonate ? i18n.t('common.yes') : i18n.t('common.no')}}</td>
                  <td class="notes-cell">{{call.note || '—'}}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <span>{{i18n.t('calls.pagination', { count: filtered().length, page: page() + 1, pages: pages() })}}</span>
          <div>
            <button class="button secondary small" [disabled]="page() === 0" (click)="page.set(page() - 1)">{{i18n.t('common.previous')}}</button>
            <button class="button secondary small" [disabled]="page() + 1 >= pages()" (click)="page.set(page() + 1)">{{i18n.t('common.next')}}</button>
          </div>
        </div>
      }
    </section>
  `
})
export class Calls {
  private readonly api = inject(Api);
  readonly i18n = inject(I18n);
  readonly calls = signal<CallLog[]>([]);
  readonly donors = signal<Donor[]>([]);
  readonly query = signal('');
  readonly page = signal(0);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly filtered = computed(() =>
    this.calls()
      .filter(c => `${this.name(c.donorId)} ${c.note || ''}`.toLowerCase().includes(this.query().toLowerCase()))
      .sort((a, b) => b.dateTime.localeCompare(a.dateTime))
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 10)));
  readonly visible = computed(() => this.filtered().slice(this.page() * 10, this.page() * 10 + 10));

  constructor() { void this.load(); }

  name(id: number): string {
    return this.donors().find(d => d.id === id)?.name || this.i18n.t('calls.donorFallback', { id });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [calls, donors] = await Promise.all([
        this.api.get<CallLog[]>('Call'),
        this.api.get<Donor[]>('Donor')
      ]);
      this.calls.set(calls);
      this.donors.set(donors);
      this.page.set(0);
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.loading.set(false);
    }
  }
}
