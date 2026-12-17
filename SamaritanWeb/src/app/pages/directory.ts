import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { I18n } from '../core/i18n';
import { BLOOD_GROUPS } from '../core/models';
import { Icon } from '../shared/icon';
import { DIRECTORY_CONFIG, Field } from './directory-config';
import { DonorImport, ImportCommitResult } from './donor-import';

interface DirectoryRecord { id: number; name: string; phoneNumber: string; [key: string]: unknown; }

@Component({
  selector: 'app-directory',
  imports: [FormsModule, ReactiveFormsModule, Icon, DonorImport],
  template: `
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{i18n.t('directory.eyebrow')}}</span>
        <h1>{{i18n.t(config.titleKey)}}</h1>
        <p class="muted">{{i18n.t(config.descriptionKey)}}</p>
      </div>
      <div class="heading-actions">
        @if (kind === 'donors' && auth.isAdmin()) {
          <button class="button secondary" data-testid="open-excel-import-btn" (click)="openImport()">
            <app-icon name="upload" />{{i18n.t('donorImport.button')}}
          </button>
        }
        <button class="button primary" (click)="edit()">
          <app-icon name="plus" />{{i18n.t('directory.add', { entity: i18n.t(config.singularKey) })}}
        </button>
      </div>
    </div>
    @if (success()) {
      <div class="alert success" role="status">{{success()}}</div>
    }
    <section class="panel">
      <div class="toolbar">
        <div>
          <strong>{{loading() || error() ? '—' : records().length}} {{i18n.t(config.titleKey)}}</strong>
          <span class="muted toolbar-subtitle">{{i18n.t('directory.everyPerson')}}</span>
        </div>
        <label class="search">
          <app-icon name="search" />
          <input [attr.aria-label]="i18n.t('directory.searchAria')" [placeholder]="i18n.t('directory.searchPlaceholder')" [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0)" />
        </label>
      </div>
      @if (error()) {
        <div class="alert error" role="alert">
          {{error()}}<button class="text-button" (click)="load()">{{i18n.t('common.tryAgain')}}</button>
        </div>
      }
      @if (loading()) {
        <div class="empty" role="status">{{i18n.t('directory.loading', { title: i18n.t(config.titleKey) })}}</div>
      } @else if (!error() && !filtered().length) {
        <div class="empty">
          <span class="empty-icon"><app-icon [name]="config.icon" /></span>
          <h2>{{query() ? i18n.t('directory.emptySearchTitle') : i18n.t('directory.emptyTitle')}}</h2>
          <p>{{query() ? i18n.t('directory.emptySearchBody') : i18n.t('directory.emptyBody', { entity: i18n.t(config.singularKey) })}}</p>
        </div>
      } @else if (!error()) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{{i18n.t('directory.col.name')}}</th>
                <th>{{i18n.t('directory.col.phone')}}</th>
                <th>{{kind === 'companions' ? i18n.t('directory.col.education') : i18n.t('directory.col.bloodGroup')}}</th>
                <th>{{kind === 'patients' ? i18n.t('directory.col.careLocation') : kind === 'donors' ? i18n.t('directory.col.availableFrom') : i18n.t('directory.col.transport')}}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (person of visible(); track person.id) {
                <tr>
                  <td>
                    <div class="person-cell">
                      <span class="avatar soft">{{person.name.slice(0, 1).toUpperCase()}}</span>
                      <div>
                        <strong>{{person.name}}</strong>
                        <small>#{{person.id}}{{kind === 'patients' ? ' · ' + person['medicalCondition'] : ''}}</small>
                      </div>
                    </div>
                  </td>
                  <td><a [href]="'tel:' + person.phoneNumber" dir="ltr">{{person.phoneNumber}}</a></td>
                  <td>
                    @if (kind === 'companions') {
                      {{person['degree'] === 0 ? i18n.t('opt.degree.0') : i18n.t('opt.degree.1')}}
                    } @else {
                      <span class="blood-badge" dir="ltr">{{bloodLabel(person)}}</span>
                    }
                  </td>
                  <td>{{detail(person)}}</td>
                  <td>
                    <button class="text-button" (click)="edit(person)" [attr.aria-label]="i18n.t('directory.editPerson', { name: person.name })">
                      {{i18n.t('common.edit')}}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <span>{{i18n.t('directory.pagination', { count: filtered().length, page: page() + 1, pages: pages() })}}</span>
          <div>
            <button class="button secondary small" [disabled]="page() === 0" (click)="page.set(page() - 1)">{{i18n.t('common.previous')}}</button>
            <button class="button secondary small" [disabled]="page() + 1 >= pages()" (click)="page.set(page() + 1)">{{i18n.t('common.next')}}</button>
          </div>
        </div>
      }
    </section>

    <dialog #editor class="editor-dialog" aria-labelledby="editor-title" (cancel)="onCancel($event)">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="dialog-heading">
          <div>
            <span class="eyebrow">{{i18n.t('directory.dialogEyebrow')}}</span>
            <h2 id="editor-title">{{i18n.t(editing ? 'directory.dialogEdit' : 'directory.dialogAdd', { entity: i18n.t(config.singularKey) })}}</h2>
          </div>
          <button type="button" class="icon-button" [attr.aria-label]="i18n.t('directory.closeForm')" [disabled]="saving()" (click)="close()">
            <app-icon name="close" />
          </button>
        </div>
        <div class="dialog-body">
          <p class="muted">{{i18n.t('directory.requiredNote')}}</p>
          <div class="form-grid">
            @for (field of config.fields; track field.key) {
              <label [class.wide]="field.type === 'textarea'" [class.checkbox-label]="field.type === 'checkbox'">
                @if (field.type === 'checkbox') {
                  <input type="checkbox" [formControlName]="field.key" />{{i18n.t(field.labelKey)}}
                } @else {
                  <span>{{i18n.t(field.labelKey)}}{{field.required ? ' *' : ''}}</span>
                  @switch (field.type) {
                    @case ('select') {
                      <select [formControlName]="field.key">
                        <option [ngValue]="null" disabled>{{i18n.t('common.select')}}</option>
                        @for (option of field.options; track option.value) {
                          <option [ngValue]="option.value">{{option.labelKey ? i18n.t(option.labelKey) : option.label}}</option>
                        }
                      </select>
                    }
                    @case ('textarea') {
                      <textarea rows="3" [formControlName]="field.key"></textarea>
                    }
                    @default {
                      <input [type]="field.type || 'text'" [formControlName]="field.key" [attr.min]="field.min ?? null" [attr.max]="field.max ?? null" [attr.step]="field.type === 'number' ? 1 : null" />
                    }
                  }
                  @if (field.hintKey) {
                    <small class="field-hint">{{i18n.t(field.hintKey)}}</small>
                  }
                  @if (form.controls[field.key].touched && form.controls[field.key].invalid) {
                    <small class="field-error">{{validationMessage(field)}}</small>
                  }
                }
              </label>
            }
          </div>
          @if (saveError()) {
            <div class="alert error" role="alert">{{saveError()}}</div>
          }
        </div>
        <div class="dialog-footer">
          <button type="button" class="button secondary" [disabled]="saving()" (click)="close()">{{i18n.t('common.cancel')}}</button>
          <button class="button primary" [disabled]="saving()">
            {{saving() ? i18n.t('directory.saving') : i18n.t('directory.save', { entity: i18n.t(config.singularKey) })}}
          </button>
        </div>
      </form>
    </dialog>

    @if (kind === 'donors' && auth.isAdmin()) {
      <app-donor-import #donorImport (imported)="onImported($event)" />
    }
  `
})
export class Directory {
  private readonly api = inject(Api);
  readonly auth = inject(Auth);
  readonly i18n = inject(I18n);
  readonly kind = inject(ActivatedRoute).snapshot.data['kind'] as string;
  readonly config = DIRECTORY_CONFIG[this.kind];
  readonly records = signal<DirectoryRecord[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly success = signal('');
  readonly saveError = signal('');
  readonly saving = signal(false);
  readonly query = signal('');
  readonly page = signal(0);
  readonly editor = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  readonly donorImport = viewChild<DonorImport>('donorImport');
  editing: DirectoryRecord | null = null;
  readonly form = new FormGroup<Record<string, FormControl<string | number | boolean | null>>>({});
  readonly filtered = computed(() =>
    this.records().filter(p => `${p.name} ${p.phoneNumber} ${p['nationalId'] ?? ''}`.toLowerCase().includes(this.query().toLowerCase()))
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 10)));
  readonly visible = computed(() => this.filtered().slice(this.page() * 10, this.page() * 10 + 10));

  constructor() {
    for (const field of this.config.fields) {
      const validators = [];
      if (field.required) validators.push(Validators.required);
      if (field.required && (!field.type || field.type === 'textarea')) validators.push(Validators.pattern(/\S/));
      if (field.pattern) validators.push(Validators.pattern(field.pattern));
      if (field.min !== undefined) validators.push(Validators.min(field.min));
      if (field.max !== undefined) validators.push(Validators.max(field.max));
      if (field.type === 'number') validators.push(Validators.pattern(/^\d+$/));
      this.form.addControl(field.key, new FormControl<string | number | boolean | null>(field.initial ?? null, validators));
    }
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.records.set(await this.api.get<DirectoryRecord[]>(this.config.endpoint));
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.loading.set(false);
    }
  }

  bloodLabel(person: DirectoryRecord): string {
    const idx = Number(person['bloodGroup']);
    return idx > 0 && BLOOD_GROUPS[idx] ? BLOOD_GROUPS[idx] : this.i18n.t('common.unknown');
  }

  detail(person: DirectoryRecord): string {
    if (this.kind === 'patients') return String(person['quarantineLocation'] || '—');
    if (this.kind === 'companions') return person['haveACar'] ? this.i18n.t('directory.carAvailable') : this.i18n.t('directory.noCar');
    const value = String(person['availability'] || '');
    return value && !value.startsWith('0001') ? this.i18n.formatDate(value, 'medium') : this.i18n.t('common.notRecorded');
  }

  edit(record: DirectoryRecord | null = null): void {
    this.editing = record;
    this.saveError.set('');
    const values: Record<string, string | number | boolean | null> = {};
    for (const field of this.config.fields) {
      const value = record?.[field.key] ?? field.initial ?? null;
      values[field.key] = field.type === 'date' && typeof value === 'string'
        ? (value.startsWith('0001') ? null : value.slice(0, 10))
        : value as string | number | boolean | null;
    }
    this.form.reset(values);
    this.editor().nativeElement.showModal();
  }

  close(): void { this.editor().nativeElement.close(); }
  onCancel(event: Event): void { if (this.saving()) event.preventDefault(); }
  openImport(): void { this.donorImport()?.open(); }

  async onImported(res: ImportCommitResult): Promise<void> {
    this.success.set(this.i18n.t('donorImport.doneBanner', { created: res.created, updated: res.updated }));
    await this.load();
  }

  validationMessage(field: Field): string {
    if (field.pattern) return field.hintKey ? this.i18n.t(field.hintKey) : this.i18n.t('directory.errInvalidValue');
    if (field.min !== undefined) return this.i18n.t('directory.errRange', { min: field.min, max: field.max ?? '' });
    return this.i18n.t('directory.errRequired', { label: this.i18n.t(field.labelKey) });
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const values = this.form.getRawValue();
    const payload: Record<string, unknown> = { ...(this.editing ?? {}), ...values };
    for (const field of this.config.fields) {
      if (typeof payload[field.key] === 'string') payload[field.key] = (payload[field.key] as string).trim();
      if (field.type === 'date') payload[field.key] = values[field.key] ? `${values[field.key]}T00:00:00` : '0001-01-01T00:00:00';
      else if (!field.required && payload[field.key] === '') payload[field.key] = null;
    }
    if (this.kind === 'patients' && this.records().some(p => p['nationalId'] === payload['nationalId'] && p.id !== this.editing?.id)) {
      this.saveError.set(this.i18n.t('directory.duplicateNationalId'));
      return;
    }
    // Navigation graphs belong to the server and are never posted back by the editor.
    for (const key of ['requests', 'notes', 'callLogs']) delete payload[key];
    this.saving.set(true);
    this.saveError.set('');
    this.success.set('');
    try {
      if (this.editing) await this.api.put(`${this.config.endpoint}/${this.editing.id}`, payload);
      else await this.api.post(this.config.endpoint, payload);
      this.close();
      this.success.set(this.i18n.t('directory.saved', { entity: this.i18n.t(this.config.singularCapKey) }));
      await this.load();
    } catch (e) {
      this.saveError.set(errorMessage(e, this.i18n));
    } finally {
      this.saving.set(false);
    }
  }
}
