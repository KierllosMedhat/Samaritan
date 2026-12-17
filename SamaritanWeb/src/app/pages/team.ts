import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { I18n } from '../core/i18n';
import { Icon } from '../shared/icon';

interface ServantAccount {
  id: string;
  fullName: string;
  userName: string;
  email: string;
  phoneNumber: string;
  role: string;
}

@Component({
  selector: 'app-team',
  imports: [FormsModule, ReactiveFormsModule, Icon],
  template: `
    <div class="page-heading">
      <div>
        <span class="eyebrow">{{i18n.t('team.eyebrow')}}</span>
        <h1>{{i18n.t('team.title')}}</h1>
        <p class="muted">{{i18n.t('team.subtitle')}}</p>
      </div>
      <button class="button primary" data-testid="create-servant-btn" (click)="openDialog()">
        <app-icon name="userPlus" />{{i18n.t('team.addBtn')}}
      </button>
    </div>

    @if (success()) {
      <div class="alert success" role="status">{{success()}}</div>
    }

    <section class="panel">
      <div class="toolbar">
        <div>
          <strong>{{loading() || error() ? '—' : i18n.t('team.countLabel', { count: accounts().length })}}</strong>
          <span class="muted toolbar-subtitle">{{i18n.t('team.countSub')}}</span>
        </div>
        <label class="search">
          <app-icon name="search" />
          <input [attr.aria-label]="i18n.t('team.searchAria')" [placeholder]="i18n.t('team.searchPlaceholder')" [ngModel]="query()" (ngModelChange)="query.set($event); page.set(0)" />
        </label>
      </div>

      @if (error()) {
        <div class="alert error" role="alert">
          {{error()}}<button class="text-button" (click)="load()">{{i18n.t('common.tryAgain')}}</button>
        </div>
      }

      @if (loading()) {
        <div class="empty" role="status">{{i18n.t('team.loading')}}</div>
      } @else if (!error() && !filtered().length) {
        <div class="empty">
          <span class="empty-icon"><app-icon name="userPlus" /></span>
          <h2>{{query() ? i18n.t('team.emptySearchTitle') : i18n.t('team.emptyTitle')}}</h2>
          <p>{{query() ? i18n.t('team.emptySearchBody') : i18n.t('team.emptyBody')}}</p>
        </div>
      } @else if (!error()) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{{i18n.t('team.col.servant')}}</th>
                <th>{{i18n.t('team.col.role')}}</th>
                <th>{{i18n.t('team.col.phone')}}</th>
                <th>{{i18n.t('team.col.email')}}</th>
              </tr>
            </thead>
            <tbody>
              @for (account of visible(); track account.id) {
                <tr>
                  <td>
                    <div class="person-cell">
                      <span class="avatar soft">{{(account.fullName || account.userName).slice(0, 1).toUpperCase()}}</span>
                      <div>
                        <strong>{{account.fullName}}</strong>
                        <small dir="ltr">&#64;{{account.userName}}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span class="badge" [class.neutral]="account.role === 'ServantDialler'">
                      {{i18n.roleLabel(account.role)}}
                    </span>
                  </td>
                  <td>
                    @if (account.phoneNumber) {
                      <a [href]="'tel:' + account.phoneNumber" dir="ltr">{{account.phoneNumber}}</a>
                    } @else { — }
                  </td>
                  <td dir="ltr">{{account.email || '—'}}</td>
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

    <dialog #editor class="editor-dialog" aria-labelledby="team-dialog-title" (cancel)="onCancel($event)">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="dialog-heading">
          <div>
            <span class="eyebrow">{{i18n.t('team.dialogEyebrow')}}</span>
            <h2 id="team-dialog-title">{{i18n.t('team.dialogTitle')}}</h2>
          </div>
          <button type="button" class="icon-button" [attr.aria-label]="i18n.t('directory.closeForm')" [disabled]="saving()" (click)="close()">
            <app-icon name="close" />
          </button>
        </div>
        <div class="dialog-body">
          <p class="muted">{{i18n.t('directory.requiredNote')}}</p>
          <div class="form-grid">
            <label>
              <span>{{i18n.t('team.fullName')}}</span>
              <input formControlName="fullName" autocomplete="name" />
            </label>
            <label>
              <span>{{i18n.t('team.userName')}}</span>
              <input formControlName="userName" autocomplete="username" dir="ltr" />
              <small class="field-hint">{{i18n.t('team.userNameHint')}}</small>
            </label>
            <label>
              <span>{{i18n.t('team.email')}}</span>
              <input formControlName="email" type="email" autocomplete="email" dir="ltr" />
            </label>
            <label>
              <span>{{i18n.t('team.phone')}}</span>
              <input formControlName="phoneNumber" type="tel" dir="ltr" />
              <small class="field-hint">{{i18n.t('team.phoneHint')}}</small>
            </label>
            <label>
              <span>{{i18n.t('team.role')}}</span>
              <select formControlName="role">
                @for (role of roles; track role) {
                  <option [value]="role">{{i18n.roleLabel(role)}}</option>
                }
              </select>
            </label>
            <label>
              <span>{{i18n.t('team.password')}}</span>
              <input formControlName="password" type="password" autocomplete="new-password" dir="ltr" />
              <small class="field-hint">{{i18n.t('team.passwordHint')}}</small>
            </label>
          </div>
          @if (saveError()) {
            <div class="alert error" role="alert">{{saveError()}}</div>
          }
        </div>
        <div class="dialog-footer">
          <button type="button" class="button secondary" [disabled]="saving()" (click)="close()">{{i18n.t('common.cancel')}}</button>
          <button class="button primary" [disabled]="saving()">
            {{saving() ? i18n.t('team.submitting') : i18n.t('team.submit')}}
          </button>
        </div>
      </form>
    </dialog>
  `
})
export class Team {
  private readonly api = inject(Api);
  private readonly fb = inject(FormBuilder);
  readonly i18n = inject(I18n);

  readonly accounts = signal<ServantAccount[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly success = signal('');
  readonly saveError = signal('');
  readonly saving = signal(false);
  readonly query = signal('');
  readonly page = signal(0);
  readonly editor = viewChild.required<ElementRef<HTMLDialogElement>>('editor');

  readonly roles = ['ServantDialler', 'SubLeader', 'Administrator'] as const;

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.pattern(/\S/)]],
    userName: ['', [Validators.required, Validators.pattern(/^\S+$/)]],
    email: ['', [Validators.required, Validators.email]],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^[0-9]{11}$/)]],
    role: ['ServantDialler', Validators.required],
    password: ['', [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).{6,}$/)]],
  });

  readonly filtered = computed(() =>
    this.accounts().filter(a =>
      `${a.fullName} ${a.userName} ${a.email} ${a.phoneNumber} ${a.role} ${this.i18n.roleLabel(a.role)}`
        .toLowerCase()
        .includes(this.query().toLowerCase())
    )
  );
  readonly pages = computed(() => Math.max(1, Math.ceil(this.filtered().length / 10)));
  readonly visible = computed(() => this.filtered().slice(this.page() * 10, this.page() * 10 + 10));

  constructor() { void this.load(); }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.accounts.set(await this.api.get<ServantAccount[]>('Account/users'));
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.loading.set(false);
    }
  }

  openDialog(): void {
    this.saveError.set('');
    this.form.reset({
      fullName: '',
      userName: '',
      email: '',
      phoneNumber: '',
      role: 'ServantDialler',
      password: '',
    });
    this.editor().nativeElement.showModal();
  }

  close(): void { this.editor().nativeElement.close(); }
  onCancel(event: Event): void { if (this.saving()) event.preventDefault(); }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    this.saveError.set('');
    if (this.saving()) return;
    if (this.form.invalid) {
      if (this.form.controls.userName.invalid) this.saveError.set(this.i18n.t('team.errUserName'));
      else if (this.form.controls.email.invalid) this.saveError.set(this.i18n.t('team.errEmail'));
      else if (this.form.controls.phoneNumber.invalid) this.saveError.set(this.i18n.t('team.errPhone'));
      else if (this.form.controls.password.invalid) this.saveError.set(this.i18n.t('team.errPassword'));
      else this.saveError.set(this.i18n.t('team.errRequired'));
      return;
    }

    const v = this.form.getRawValue();
    this.saving.set(true);
    this.success.set('');
    try {
      await this.api.post('Account/register', {
        fullName: v.fullName.trim(),
        userName: v.userName.trim(),
        email: v.email.trim(),
        phoneNumber: v.phoneNumber.trim(),
        role: v.role,
        password: v.password,
      });
      this.close();
      this.success.set(this.i18n.t('team.created', { name: v.fullName.trim(), userName: v.userName.trim() }));
      await this.load();
    } catch (e) {
      this.saveError.set(errorMessage(e, this.i18n));
    } finally {
      this.saving.set(false);
    }
  }
}
