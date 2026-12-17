import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { I18n } from '../core/i18n';
import { Patient, Donor, Companion, BLOOD_GROUPS } from '../core/models';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-request-form',
  imports: [ReactiveFormsModule, RouterLink, Icon],
  template: `
    <a class="back-link" routerLink="/requests">{{i18n.t('common.backToRequests')}}</a>
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{i18n.t('requestForm.eyebrow')}}</span>
        <h1>{{i18n.t('requestForm.title')}}</h1>
        <p class="muted">{{i18n.t('requestForm.subtitle')}}</p>
      </div>
    </div>
    @if (loadError()) {
      <div class="alert error" role="alert">
        {{loadError()}}<button class="text-button" (click)="load()">{{i18n.t('common.tryAgain')}}</button>
      </div>
    }
    @if (loading()) {
      <div class="panel empty" role="status">{{i18n.t('requestForm.loading')}}</div>
    } @else if (!loadError()) {
      <form class="request-form" [formGroup]="form" (ngSubmit)="save()">
        <section class="panel form-section">
          <div class="section-title">
            <span>01</span>
            <div>
              <h2>{{i18n.t('requestForm.sec1Title')}}</h2>
              <p class="muted">
                {{i18n.t('requestForm.sec1SubPrefix')}}
                <a routerLink="/patients">{{i18n.t('requestForm.sec1SubLink')}}</a>
                {{i18n.t('requestForm.sec1SubSuffix')}}
              </p>
            </div>
          </div>
          <div class="form-grid">
            <label class="wide">
              {{i18n.t('requestForm.patient')}}
              <select formControlName="patientId" (change)="selectPatient()">
                <option [ngValue]="0" disabled>{{i18n.t('requestForm.selectPatient')}}</option>
                @for (patient of patients(); track patient.id) {
                  <option [ngValue]="patient.id">{{patient.name}} · {{patient.phoneNumber}}</option>
                }
              </select>
            </label>
            <label class="wide">
              {{i18n.t('requestForm.medicalCondition')}}
              <textarea formControlName="medicalCondition" rows="3"></textarea>
            </label>
            <label>
              {{i18n.t('requestForm.contactName')}}
              <input formControlName="patientCompanionName" />
            </label>
            <label>
              {{i18n.t('requestForm.contactPhone')}}
              <input formControlName="patientCompanionPhone1" type="tel" />
              <small class="field-hint">{{i18n.t('requestForm.phoneHint')}}</small>
            </label>
          </div>
        </section>

        <section class="panel form-section">
          <div class="section-title">
            <span>02</span>
            <div>
              <h2>{{i18n.t('requestForm.sec2Title')}}</h2>
              <p class="muted">{{i18n.t('requestForm.sec2Sub')}}</p>
            </div>
          </div>
          <div class="form-grid">
            <label>
              {{i18n.t('requestForm.donationLocation')}}
              <input formControlName="donationLocation" [placeholder]="i18n.t('requestForm.donationLocationPlaceholder')" />
            </label>
            <label>
              {{i18n.t('requestForm.donationDate')}}
              <input formControlName="donationDate" type="date" />
            </label>
            @for (field of products; track field.key) {
              <label>
                {{i18n.t(field.labelKey)}}
                <input [formControlName]="field.key" type="number" min="0" max="100" step="1" />
              </label>
            }
            <label>
              {{i18n.t('requestForm.hemoglobin')}}
              <input formControlName="hemoglobinLevel" type="number" min="0" max="30" step="1" />
              <small class="field-hint">{{i18n.t('requestForm.hemoglobinHint')}}</small>
            </label>
            <label class="checkbox-label">
              <input type="checkbox" formControlName="canAfford" />
              {{i18n.t('requestForm.canAfford')}}
            </label>
          </div>
        </section>

        <section class="panel form-section">
          <div class="section-title">
            <span>03</span>
            <div>
              <h2>{{i18n.t('requestForm.sec3Title')}}</h2>
              <p class="muted">{{i18n.t('requestForm.sec3Sub')}}</p>
            </div>
          </div>
          <div class="form-grid">
            <label>
              {{i18n.t('requestForm.donor')}}
              <select formControlName="donorId">
                <option [ngValue]="0" disabled>{{i18n.t('requestForm.selectDonor')}}</option>
                @for (donor of donors(); track donor.id) {
                  <option [ngValue]="donor.id">{{donor.name}} · {{blood[donor.bloodGroup]}}</option>
                }
              </select>
              <small class="field-hint">{{i18n.t('requestForm.donorHint')}}</small>
            </label>
            <label>
              {{i18n.t('requestForm.companion')}}
              <select formControlName="servantCompanionId">
                <option [ngValue]="0" disabled>{{i18n.t('requestForm.selectCompanion')}}</option>
                @for (companion of companions(); track companion.id) {
                  <option [ngValue]="companion.id">{{companion.name}}</option>
                }
              </select>
            </label>
          </div>
          @if (!donors().length || !companions().length) {
            <p class="alert">
              {{i18n.t('requestForm.missingPeoplePrefix')}}
              <a routerLink="/donors">{{i18n.t('requestForm.missingDonorLink')}}</a>
              {{i18n.t('requestForm.missingPeopleMid')}}
              <a routerLink="/companions">{{i18n.t('requestForm.missingCompanionLink')}}</a>
              {{i18n.t('requestForm.missingPeopleSuffix')}}
            </p>
          }
        </section>

        @if (error()) {
          <div class="alert error" role="alert">{{error()}}</div>
        }
        <div class="form-actions">
          <a class="button secondary" routerLink="/requests">{{i18n.t('common.cancel')}}</a>
          <button class="button primary" [disabled]="saving()">
            <app-icon name="plus" />{{saving() ? i18n.t('requestForm.submitting') : i18n.t('requestForm.submit')}}
          </button>
        </div>
      </form>
    }
  `
})
export class RequestForm {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly i18n = inject(I18n);
  readonly patients = signal<Patient[]>([]);
  readonly donors = signal<Donor[]>([]);
  readonly companions = signal<Companion[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly loadError = signal('');
  readonly blood = BLOOD_GROUPS;
  readonly products = [
    { key: 'nBloodBagsReq', labelKey: 'requestForm.bloodBags' },
    { key: 'nFreshBloodBagsReq', labelKey: 'requestForm.freshBloodBags' },
    { key: 'nPlateletsReq', labelKey: 'requestForm.platelets' },
    { key: 'nPlasmaReq', labelKey: 'requestForm.plasma' },
  ] as const;
  private readonly countValidators = [Validators.required, Validators.min(0), Validators.max(100), Validators.pattern(/^\d+$/)];
  readonly form = this.fb.nonNullable.group({
    patientId: [0, Validators.min(1)],
    medicalCondition: ['', [Validators.required, Validators.pattern(/\S/)]],
    patientCompanionName: ['', [Validators.required, Validators.pattern(/\S/)]],
    patientCompanionPhone1: ['', [Validators.required, Validators.pattern(/^[0-9]{11}$/)]],
    donationLocation: ['', [Validators.required, Validators.pattern(/\S/)]],
    donationDate: ['', Validators.required],
    nBloodBagsReq: [0, this.countValidators],
    nFreshBloodBagsReq: [0, this.countValidators],
    nPlateletsReq: [0, this.countValidators],
    nPlasmaReq: [0, this.countValidators],
    hemoglobinLevel: [0, [Validators.required, Validators.min(0), Validators.max(30), Validators.pattern(/^\d+$/)]],
    canAfford: false,
    donorId: [0, Validators.min(1)],
    servantCompanionId: [0, Validators.min(1)],
  });

  constructor() { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const [p, d, c] = await Promise.all([
        this.api.get<Patient[]>('Patient'),
        this.api.get<Donor[]>('Donor'),
        this.api.get<Companion[]>('ServantCompanion')
      ]);
      this.patients.set(p);
      this.donors.set(d);
      this.companions.set(c);
    } catch (e) {
      this.loadError.set(errorMessage(e, this.i18n));
    } finally {
      this.loading.set(false);
    }
  }

  selectPatient(): void {
    const p = this.patients().find(p => p.id === this.form.controls.patientId.value);
    if (p) {
      this.form.patchValue({
        medicalCondition: p.medicalCondition,
        patientCompanionName: p.patientCompanionName || '',
        patientCompanionPhone1: p.patientCompanionPhone || '',
      });
    }
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    this.error.set('');
    if (this.saving()) return;
    if (this.form.invalid) {
      this.error.set(this.i18n.t('requestForm.errInvalid'));
      return;
    }
    const value = this.form.getRawValue();
    if (!this.products.some(p => value[p.key] > 0)) {
      this.error.set(this.i18n.t('requestForm.errUnits'));
      return;
    }
    const patient = this.patients().find(p => p.id === value.patientId);
    if (!patient) {
      this.error.set(this.i18n.t('requestForm.errPatient'));
      return;
    }
    this.saving.set(true);
    try {
      await this.api.post('Request', {
        ...value,
        donationDate: `${value.donationDate}T00:00:00`,
        patientFullName: patient.name,
        patient: { ...patient, requests: null },
        requestStatus: 0,
      });
      await this.router.navigate(['/requests']);
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.saving.set(false);
    }
  }
}
