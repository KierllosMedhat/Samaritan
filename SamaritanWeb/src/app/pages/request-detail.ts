import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { I18n } from '../core/i18n';
import { AssistanceRequest, Donor, BLOOD_GROUPS, isOpen } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-request-detail',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <a class="back-link" routerLink="/requests">{{i18n.t('common.backToRequests')}}</a>
    @if (loading()) {
      <div class="panel empty" role="status">{{i18n.t('requestDetail.loading')}}</div>
    }
    @if (error()) {
      <div class="alert error" role="alert">
        {{error()}}<button class="text-button" (click)="load()">{{i18n.t('common.reload')}}</button>
      </div>
    }
    @if (success()) {
      <div class="alert success" role="status">{{success()}}</div>
    }
    @if (request(); as r) {
      <div class="page-heading">
        <div>
          <span class="eyebrow">{{i18n.t('requestDetail.eyebrow', { id: r.id })}}</span>
          <h1>{{r.patientFullName}}</h1>
          <p class="muted">{{r.medicalCondition}}</p>
        </div>
        <span class="badge large" [class.warning]="r.requestStatus === 0 || r.requestStatus === 5">
          {{i18n.statusLabel(r.requestStatus)}}
        </span>
      </div>
      <div class="detail-grid">
        <div>
          <section class="panel form-section">
            <h2>{{i18n.t('requestDetail.arrangements')}}</h2>
            <dl class="detail-list">
              <div><dt>{{i18n.t('requestDetail.location')}}</dt><dd>{{r.donationLocation}}</dd></div>
              <div><dt>{{i18n.t('requestDetail.donationDate')}}</dt><dd>{{i18n.formatDate(r.donationDate, 'full')}}</dd></div>
              <div>
                <dt>{{i18n.t('requestDetail.patientContact')}}</dt>
                <dd>{{r.patientCompanionName}}<small><a [href]="'tel:' + r.patientCompanionPhone1">{{r.patientCompanionPhone1}}</a></small></dd>
              </div>
              <div><dt>{{i18n.t('requestDetail.hemoglobin')}}</dt><dd>{{r.hemoglobinLevel}} {{i18n.t('requestDetail.hemoglobinUnit')}}</dd></div>
              <div><dt>{{i18n.t('requestDetail.canAfford')}}</dt><dd>{{r.canAfford ? i18n.t('common.yes') : i18n.t('common.no')}}</dd></div>
            </dl>
            <div class="product-counts">
              <div><strong>{{r.nBloodBagsReq}}</strong><small>{{i18n.t('requestDetail.product.blood')}}</small></div>
              <div><strong>{{r.nFreshBloodBagsReq}}</strong><small>{{i18n.t('requestDetail.product.fresh')}}</small></div>
              <div><strong>{{r.nPlateletsReq}}</strong><small>{{i18n.t('requestDetail.product.platelets')}}</small></div>
              <div><strong>{{r.nPlasmaReq}}</strong><small>{{i18n.t('requestDetail.product.plasma')}}</small></div>
            </div>
          </section>
          <section class="panel form-section timeline-panel">
            <h2>{{i18n.t('requestDetail.timelineTitle')}}</h2>
            <p class="muted">{{i18n.t('requestDetail.timelineSub')}}</p>
            @if (r.timeline) {
              <pre class="timeline" dir="ltr">{{r.timeline}}</pre>
            } @else {
              <p class="muted">{{i18n.t('requestDetail.noTimeline')}}</p>
            }
          </section>
        </div>
        <section class="panel form-section">
          <h2>{{i18n.t('requestDetail.coordinateTitle')}}</h2>
          <p class="muted">{{i18n.t('requestDetail.coordinateSub')}}</p>
          <p class="current-donor">{{i18n.t('requestDetail.currentDonor')}} <strong>{{donorName(r.donorId)}}</strong></p>
          @if (isOpen(r)) {
            <form (ngSubmit)="action('assign-donor/' + r.id + '/' + donorId, 'requestDetail.msgDonorAssigned')">
              <label>
                {{i18n.t('requestDetail.assignDonorLabel')}}
                <select name="donor" [(ngModel)]="donorId" required>
                  <option [ngValue]="0" disabled>{{i18n.t('requestForm.selectDonor')}}</option>
                  @for (d of donors(); track d.id) {
                    <option [ngValue]="d.id">{{d.name}} · {{blood[d.bloodGroup]}}</option>
                  }
                </select>
              </label>
              <button class="button primary full" [disabled]="busy() || !donorId">{{i18n.t('requestDetail.assignDonorBtn')}}</button>
            </form>
            @if (auth.isLeader()) {
              <div class="divider"></div>
              <form (ngSubmit)="assignTeam(r.id)">
                <label>
                  {{i18n.t('requestDetail.teamRole')}}
                  <select name="role" [(ngModel)]="teamRole">
                    <option value="subleader">{{i18n.t('requestDetail.roleSubleader')}}</option>
                    <option value="dialler">{{i18n.t('requestDetail.roleDialler')}}</option>
                  </select>
                </label>
                <label>
                  {{i18n.t('requestDetail.teamMember')}}
                  <input name="teamMember" [(ngModel)]="teamMember" required [placeholder]="i18n.t('requestDetail.teamMemberPlaceholder')" />
                </label>
                <button class="button secondary full" [disabled]="busy() || !teamMember.trim()">{{i18n.t('requestDetail.assignTeamBtn')}}</button>
              </form>
            }
            <div class="divider"></div>
            <button class="button secondary full" [disabled]="busy()" (click)="action(r.id + '/no-donor-found', 'requestDetail.msgNoDonor')">
              {{i18n.t('requestDetail.escalateNoDonor')}}
            </button>
            @if (auth.isLeader()) {
              <button class="button secondary full spaced" [disabled]="busy()" (click)="action(r.id + '/no-dialler-found', 'requestDetail.msgNoDialler')">
                {{i18n.t('requestDetail.escalateNoDialler')}}
              </button>
            }
            @if (auth.isAdmin()) {
              <div class="divider"></div>
              <button class="button primary full" [disabled]="busy()" (click)="action(r.id + '/close-request', 'requestDetail.msgCompleted')">
                <app-icon name="check" />{{i18n.t('requestDetail.markComplete')}}
              </button>
            }
          } @else {
            <div class="alert">{{r.requestStatus === 6 ? i18n.t('requestDetail.closedComplete') : i18n.t('requestDetail.closedCanceled')}}</div>
          }
        </section>
      </div>
    }
  `
})
export class RequestDetail {
  private readonly api = inject(Api);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly auth = inject(Auth);
  readonly i18n = inject(I18n);
  readonly request = signal<AssistanceRequest | null>(null);
  readonly donors = signal<Donor[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly blood = BLOOD_GROUPS;
  readonly isOpen = isOpen;
  donorId = 0;
  teamRole = 'subleader';
  teamMember = '';

  constructor() { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [r, d] = await Promise.all([
        this.api.get<AssistanceRequest>(`Request/id?id=${this.id}`),
        this.api.get<Donor[]>('Donor')
      ]);
      this.request.set(r);
      this.donors.set(d);
      this.donorId = r.donorId;
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.loading.set(false);
    }
  }

  donorName(id: number): string {
    return this.donors().find(d => d.id === id)?.name || this.i18n.t('common.notAssigned');
  }

  async action(path: string, messageKey: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.success.set('');
    try {
      await this.api.put(`Request/${path}`);
      this.success.set(this.i18n.t(messageKey));
      await this.load();
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.busy.set(false);
    }
  }

  assignTeam(id: number): void {
    if (this.teamMember.trim()) {
      void this.action(`assign-${this.teamRole}/${id}/${encodeURIComponent(this.teamMember.trim())}`, 'requestDetail.msgTeamAssigned');
    }
  }
}
