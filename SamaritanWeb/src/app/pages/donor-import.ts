import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { I18n } from '../core/i18n';
import { BLOOD_GROUPS } from '../core/models';
import { Icon } from '../shared/icon';

export interface DetectedColumn {
  index: number;
  letter: string;
  header: string;
  sampleValues: string[];
  mappedField: string;
  confidence: string;
  reason: string;
}

export interface ImportPreviewRow {
  rowNumber: number;
  name: string;
  phoneNumber: string;
  bloodGroup: number | null;
  age: number | null;
  gender: number;
  lastDonationDate: string | null;
  availability: string;
  noteText: string | null;
  status: 'ready' | 'autofixed' | 'duplicate' | 'error';
  selected: boolean;
  autoFixes: string[];
  warnings: string[];
  errors: string[];
  duplicateType: 'none' | 'database' | 'inFile';
  existingDonorId: number | null;
  existingDonorName: string | null;
}

interface ImportPreviewResponse {
  fileName: string;
  sheets: string[];
  selectedSheet: string;
  headerRowNumber: number;
  columns: DetectedColumn[];
  summary: {
    totalRows: number;
    readyCount: number;
    autoFixedCount: number;
    duplicateCount: number;
    errorCount: number;
  };
  rows: ImportPreviewRow[];
}

export interface ImportCommitResult {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  notesCreated: number;
  failures: { rowNumber: number; name: string; reason: string }[];
}

type FilterTab = 'all' | 'ready' | 'autofixed' | 'duplicate' | 'error';

const FIELD_OPTIONS = [
  'name',
  'phone',
  'altPhone',
  'bloodGroup',
  'ageOrBirth',
  'gender',
  'lastDonationDate',
  'availability',
  'notes',
  'ignore',
] as const;

@Component({
  selector: 'app-donor-import',
  imports: [FormsModule, Icon],
  template: `
    <dialog #dialog class="editor-dialog import-dialog" aria-labelledby="import-dialog-title" (cancel)="onCancel($event)">
      <div class="dialog-heading">
        <div>
          <span class="eyebrow"><app-icon name="sparkles" /> {{i18n.t('donorImport.eyebrow')}}</span>
          <h2 id="import-dialog-title">{{i18n.t('donorImport.title')}}</h2>
        </div>
        <button type="button" class="icon-button" [attr.aria-label]="i18n.t('directory.closeForm')" [disabled]="busy()" (click)="close()">
          <app-icon name="close" />
        </button>
      </div>

      <div class="dialog-body import-body">
        @if (error()) {
          <div class="alert error" role="alert">{{error()}}</div>
        }

        <!-- STEP 1: UPLOAD -->
        @if (step() === 'upload') {
          <p class="muted">{{i18n.t('donorImport.subtitle')}}</p>

          <div
            class="dropzone"
            [class.dragging]="dragging()"
            (dragover)="onDragOver($event)"
            (dragleave)="dragging.set(false)"
            (drop)="onDrop($event)">
            <span class="dropzone-icon"><app-icon name="fileSpreadsheet" /></span>
            <h3>{{i18n.t('donorImport.dropTitle')}}</h3>
            <p class="muted">{{i18n.t('donorImport.dropSubtitle')}}</p>
            <div class="dropzone-actions">
              <label class="button primary" [class.disabled]="analyzing()">
                <app-icon name="upload" />
                {{analyzing() ? i18n.t('donorImport.analyzing') : i18n.t('donorImport.chooseFile')}}
                <input
                  #fileInput
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  [disabled]="analyzing()"
                  (change)="onFilePicked($event)"
                  hidden />
              </label>
              <button type="button" class="button secondary" [disabled]="analyzing()" (click)="downloadTemplate()">
                <app-icon name="download" />{{i18n.t('donorImport.downloadTemplate')}}
              </button>
            </div>
          </div>
        }

        <!-- STEP 2: SMART PREVIEW & QUICK FIX -->
        @if (step() === 'review' && preview(); as data) {
          <div class="import-meta-bar">
            <div class="import-file-pill">
              <app-icon name="fileSpreadsheet" />
              <strong>{{data.fileName}}</strong>
              <span class="muted">· {{i18n.t('donorImport.headerDetected', { row: data.headerRowNumber })}}</span>
            </div>
            <div class="import-meta-actions">
              @if (data.sheets.length > 1) {
                <label class="inline-select">
                  <span>{{i18n.t('donorImport.sheetLabel')}}</span>
                  <select [ngModel]="selectedSheet()" (ngModelChange)="onSheetChange($event)" [disabled]="analyzing()">
                    @for (sheet of data.sheets; track sheet) {
                      <option [value]="sheet">{{sheet}}</option>
                    }
                  </select>
                </label>
              }
              <button type="button" class="button secondary small" (click)="showMapping.set(!showMapping())">
                {{i18n.t('donorImport.toggleMapping', { mapped: mappedColumnCount(), total: columns().length })}}
              </button>
              <button type="button" class="button secondary small" [disabled]="busy()" (click)="resetToUpload()">
                {{i18n.t('donorImport.changeFile')}}
              </button>
            </div>
          </div>

          @if (showMapping()) {
            <div class="mapping-panel">
              <div class="mapping-grid">
                @for (col of columns(); track col.index) {
                  <div class="mapping-card">
                    <div class="mapping-card-head">
                      <span class="col-letter">{{col.letter}}</span>
                      <strong class="mapping-header" [title]="col.header">{{col.header}}</strong>
                      <span class="confidence-pill" [attr.data-conf]="col.confidence">{{col.confidence}}</span>
                    </div>
                    <select [ngModel]="col.mappedField" (ngModelChange)="onMappingChange(col.index, $event)">
                      @for (opt of fieldOptions; track opt) {
                        <option [value]="opt">{{i18n.t('donorImport.field.' + opt)}}</option>
                      }
                    </select>
                    @if (col.sampleValues.length) {
                      <small class="muted mapping-samples" [title]="col.sampleValues.join(' · ')">
                        {{col.sampleValues.slice(0, 2).join(' · ')}}
                      </small>
                    }
                  </div>
                }
              </div>
              <div class="mapping-actions">
                <button type="button" class="button primary small" [disabled]="analyzing()" (click)="reanalyze()">
                  {{analyzing() ? i18n.t('donorImport.analyzing') : i18n.t('donorImport.reanalyze')}}
                </button>
              </div>
            </div>
          }

          <!-- SMART SUMMARY / FILTER TABS -->
          <div class="import-stats" role="tablist">
            <button type="button" class="stat-pill" [class.active]="filter() === 'all'" (click)="setFilter('all')">
              {{i18n.t('donorImport.filter.all', { count: rows().length })}}
            </button>
            <button type="button" class="stat-pill ready" [class.active]="filter() === 'ready'" (click)="setFilter('ready')">
              {{i18n.t('donorImport.filter.ready', { count: statusCounts().ready })}}
            </button>
            <button type="button" class="stat-pill autofixed" [class.active]="filter() === 'autofixed'" (click)="setFilter('autofixed')">
              <app-icon name="sparkles" />{{i18n.t('donorImport.filter.autofixed', { count: statusCounts().autofixed })}}
            </button>
            <button type="button" class="stat-pill duplicate" [class.active]="filter() === 'duplicate'" (click)="setFilter('duplicate')">
              {{i18n.t('donorImport.filter.duplicate', { count: statusCounts().duplicate })}}
            </button>
            <button type="button" class="stat-pill error" [class.active]="filter() === 'error'" (click)="setFilter('error')">
              {{i18n.t('donorImport.filter.error', { count: statusCounts().error })}}
            </button>
          </div>

          <!-- OPTIONS BAR -->
          <div class="import-options">
            <label class="inline-select">
              <span>{{i18n.t('donorImport.dupStrategyLabel')}}</span>
              <select [ngModel]="duplicateStrategy()" (ngModelChange)="onDuplicateStrategyChange($event)">
                <option value="skip">{{i18n.t('donorImport.dupSkip')}}</option>
                <option value="update">{{i18n.t('donorImport.dupUpdate')}}</option>
              </select>
            </label>
            <label class="checkbox-inline">
              <input type="checkbox" [ngModel]="attachNotes()" (ngModelChange)="attachNotes.set($event)" />
              <span>{{i18n.t('donorImport.attachNotes')}}</span>
            </label>
            <div class="import-select-btns">
              <button type="button" class="text-button" (click)="selectAllValid(true)">{{i18n.t('donorImport.selectAllValid')}}</button>
              <button type="button" class="text-button" (click)="selectAllValid(false)">{{i18n.t('donorImport.deselectAll')}}</button>
            </div>
          </div>

          <!-- PREVIEW & INLINE-FIX TABLE -->
          @if (!filteredRows().length) {
            <div class="empty compact">{{i18n.t('donorImport.noRowsInFilter')}}</div>
          } @else {
            <div class="table-wrap import-table-wrap">
              <table class="import-table">
                <thead>
                  <tr>
                    <th class="col-check"></th>
                    <th>{{i18n.t('donorImport.col.row')}}</th>
                    <th>{{i18n.t('donorImport.col.donor')}}</th>
                    <th>{{i18n.t('donorImport.col.phone')}}</th>
                    <th>{{i18n.t('donorImport.col.blood')}}</th>
                    <th>{{i18n.t('donorImport.col.age')}}</th>
                    <th>{{i18n.t('donorImport.col.gender')}}</th>
                    <th>{{i18n.t('donorImport.col.intelligence')}}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of visibleRows(); track row.rowNumber) {
                    <tr [class.row-error]="row.status === 'error'" [class.row-duplicate]="row.status === 'duplicate'">
                      <td class="col-check">
                        <input
                          type="checkbox"
                          [checked]="row.selected"
                          [disabled]="row.status === 'error' || (row.duplicateType === 'inFile')"
                          (change)="toggleRow(row, $any($event.target).checked)" />
                      </td>
                      <td><small class="muted">#{{row.rowNumber}}</small></td>
                      <td>
                        <input
                          class="inline-cell-input name-input"
                          type="text"
                          [value]="row.name"
                          (input)="updateCell(row, 'name', $any($event.target).value)" />
                      </td>
                      <td>
                        <input
                          class="inline-cell-input phone-input"
                          type="text"
                          dir="ltr"
                          [value]="row.phoneNumber"
                          (input)="updateCell(row, 'phoneNumber', $any($event.target).value)" />
                      </td>
                      <td>
                        <select
                          class="inline-cell-select"
                          dir="ltr"
                          [ngModel]="row.bloodGroup"
                          (ngModelChange)="updateCell(row, 'bloodGroup', $event)">
                          <option [ngValue]="null">—</option>
                          @for (bg of bloodOptions; track bg.value) {
                            <option [ngValue]="bg.value">{{bg.label}}</option>
                          }
                        </select>
                      </td>
                      <td>
                        <input
                          class="inline-cell-input age-input"
                          type="number"
                          min="18"
                          max="80"
                          dir="ltr"
                          [value]="row.age ?? ''"
                          (input)="updateCell(row, 'age', $any($event.target).value)" />
                      </td>
                      <td>
                        <select
                          class="inline-cell-select"
                          [ngModel]="row.gender"
                          (ngModelChange)="updateCell(row, 'gender', $event)">
                          <option [ngValue]="0">{{i18n.t('opt.gender.0')}}</option>
                          <option [ngValue]="1">{{i18n.t('opt.gender.1')}}</option>
                        </select>
                      </td>
                      <td>
                        <div class="intel-cell">
                          <span class="status-tag" [attr.data-status]="row.status">
                            {{i18n.t('donorImport.status.' + row.status)}}
                          </span>
                          @for (err of row.errors; track err) {
                            <span class="intel-chip error">{{err}}</span>
                          }
                          @for (warn of row.warnings; track warn) {
                            <span class="intel-chip warn">{{warn}}</span>
                          }
                          @for (fix of row.autoFixes.slice(0, 2); track fix) {
                            <span class="intel-chip fix">{{fix}}</span>
                          }
                          @if (row.noteText) {
                            <small class="muted note-snippet" [title]="row.noteText">
                              {{i18n.t('donorImport.notePreview', { text: row.noteText })}}
                            </small>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="pagination">
              <span>{{i18n.t('donorImport.pagination', { count: filteredRows().length, page: page() + 1, pages: pages() })}}</span>
              <div>
                <button type="button" class="button secondary small" [disabled]="page() === 0" (click)="page.set(page() - 1)">{{i18n.t('common.previous')}}</button>
                <button type="button" class="button secondary small" [disabled]="page() + 1 >= pages()" (click)="page.set(page() + 1)">{{i18n.t('common.next')}}</button>
              </div>
            </div>
          }
        }

        <!-- STEP 3: COMMIT SUMMARY -->
        @if (step() === 'done' && result(); as res) {
          <div class="import-done">
            <span class="done-badge"><app-icon name="check" /></span>
            <h3>{{i18n.t('donorImport.doneTitle')}}</h3>
            <div class="done-metrics">
              <span class="stat-pill ready">{{i18n.t('donorImport.doneCreated', { count: res.created })}}</span>
              <span class="stat-pill autofixed">{{i18n.t('donorImport.doneUpdated', { count: res.updated })}}</span>
              <span class="stat-pill duplicate">{{i18n.t('donorImport.doneSkipped', { count: res.skipped })}}</span>
              @if (res.notesCreated > 0) {
                <span class="stat-pill">{{i18n.t('donorImport.doneNotes', { count: res.notesCreated })}}</span>
              }
              @if (res.failed > 0) {
                <span class="stat-pill error">{{i18n.t('donorImport.doneFailed', { count: res.failed })}}</span>
              }
            </div>
            @if (res.failures.length) {
              <div class="alert error">
                @for (f of res.failures.slice(0, 8); track f.rowNumber) {
                  <div>#{{f.rowNumber}} {{f.name}}: {{f.reason}}</div>
                }
              </div>
            }
          </div>
        }
      </div>

      <div class="dialog-footer">
        @if (step() === 'upload') {
          <button type="button" class="button secondary" [disabled]="busy()" (click)="close()">{{i18n.t('common.cancel')}}</button>
        } @else if (step() === 'review') {
          <button type="button" class="button secondary" [disabled]="busy()" (click)="close()">{{i18n.t('common.cancel')}}</button>
          <button
            type="button"
            class="button primary"
            data-testid="commit-import-btn"
            [disabled]="busy() || selectedValidRows().length === 0"
            (click)="commit()">
            {{committing() ? i18n.t('donorImport.importing') : i18n.t('donorImport.importBtn', { count: selectedValidRows().length })}}
          </button>
        } @else {
          <button type="button" class="button primary" (click)="close()">{{i18n.t('donorImport.doneClose')}}</button>
        }
      </div>
    </dialog>
  `,
})
export class DonorImport {
  private readonly api = inject(Api);
  readonly i18n = inject(I18n);
  readonly imported = output<ImportCommitResult>();

  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly fieldOptions = FIELD_OPTIONS;
  readonly bloodOptions = BLOOD_GROUPS.slice(1).map((label, i) => ({ value: i + 1, label }));

  readonly step = signal<'upload' | 'review' | 'done'>('upload');
  readonly dragging = signal(false);
  readonly analyzing = signal(false);
  readonly committing = signal(false);
  readonly busy = computed(() => this.analyzing() || this.committing());
  readonly error = signal('');

  readonly currentFile = signal<File | null>(null);
  readonly preview = signal<ImportPreviewResponse | null>(null);
  readonly selectedSheet = signal('');
  readonly columns = signal<DetectedColumn[]>([]);
  readonly rows = signal<ImportPreviewRow[]>([]);
  readonly showMapping = signal(false);
  readonly filter = signal<FilterTab>('all');
  readonly page = signal(0);
  readonly duplicateStrategy = signal<'skip' | 'update'>('skip');
  readonly attachNotes = signal(true);
  readonly result = signal<ImportCommitResult | null>(null);

  readonly mappedColumnCount = computed(() => this.columns().filter(c => c.mappedField !== 'ignore').length);

  readonly statusCounts = computed(() => {
    const all = this.rows();
    return {
      ready: all.filter(r => r.status === 'ready').length,
      autofixed: all.filter(r => r.status === 'autofixed').length,
      duplicate: all.filter(r => r.status === 'duplicate').length,
      error: all.filter(r => r.status === 'error').length,
    };
  });

  readonly filteredRows = computed(() => {
    const f = this.filter();
    const all = this.rows();
    return f === 'all' ? all : all.filter(r => r.status === f);
  });

  readonly pages = computed(() => Math.max(1, Math.ceil(this.filteredRows().length / 25)));
  readonly visibleRows = computed(() => this.filteredRows().slice(this.page() * 25, this.page() * 25 + 25));

  readonly selectedValidRows = computed(() =>
    this.rows().filter(r => r.selected && r.status !== 'error' && r.duplicateType !== 'inFile')
  );

  open(): void {
    this.resetToUpload();
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  onCancel(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  resetToUpload(): void {
    this.step.set('upload');
    this.error.set('');
    this.currentFile.set(null);
    this.preview.set(null);
    this.columns.set([]);
    this.rows.set([]);
    this.result.set(null);
    this.showMapping.set(false);
    this.filter.set('all');
    this.page.set(0);
    this.duplicateStrategy.set('skip');
    this.attachNotes.set(true);
    const input = this.fileInput()?.nativeElement;
    if (input) input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.analyzing()) this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.analyzing()) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) void this.analyzeFile(file);
  }

  onFilePicked(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) void this.analyzeFile(file);
  }

  async downloadTemplate(): Promise<void> {
    this.error.set('');
    try {
      const blob = await this.api.getBlob('Donor/import/template');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'samaritan-donors-template.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    }
  }

  async analyzeFile(file: File, sheetName?: string, mappings?: Record<number, string>): Promise<void> {
    this.currentFile.set(file);
    this.analyzing.set(true);
    this.error.set('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (sheetName) formData.append('sheetName', sheetName);
      if (mappings) formData.append('columnMappings', JSON.stringify(mappings));

      const response = await this.api.post<ImportPreviewResponse>('Donor/import/preview', formData);
      this.preview.set(response);
      this.selectedSheet.set(response.selectedSheet);
      this.columns.set(response.columns.map(c => ({ ...c })));
      this.rows.set(response.rows.map(r => ({
        ...r,
        autoFixes: [...r.autoFixes],
        warnings: [...r.warnings],
        errors: [...r.errors],
      })));
      this.filter.set('all');
      this.page.set(0);
      this.step.set('review');
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.analyzing.set(false);
    }
  }

  onSheetChange(sheet: string): void {
    this.selectedSheet.set(sheet);
    const file = this.currentFile();
    if (file) void this.analyzeFile(file, sheet);
  }

  onMappingChange(colIndex: number, field: string): void {
    this.columns.update(cols =>
      cols.map(c => {
        if (c.index === colIndex) return { ...c, mappedField: field, confidence: 'manual' };
        if (field !== 'ignore' && field !== 'notes' && c.mappedField === field) {
          return { ...c, mappedField: 'ignore', confidence: 'none' };
        }
        return c;
      })
    );
  }

  reanalyze(): void {
    const file = this.currentFile();
    if (!file) return;
    const mappings: Record<number, string> = {};
    for (const col of this.columns()) mappings[col.index] = col.mappedField;
    void this.analyzeFile(file, this.selectedSheet(), mappings);
  }

  setFilter(tab: FilterTab): void {
    this.filter.set(tab);
    this.page.set(0);
  }

  onDuplicateStrategyChange(strategy: 'skip' | 'update'): void {
    this.duplicateStrategy.set(strategy);
    this.rows.update(rows =>
      rows.map(r =>
        r.duplicateType === 'database' && r.errors.length === 0
          ? { ...r, selected: strategy === 'update' }
          : r
      )
    );
  }

  selectAllValid(checked: boolean): void {
    const allowDbDup = this.duplicateStrategy() === 'update';
    this.rows.update(rows =>
      rows.map(r => {
        if (r.status === 'error' || r.duplicateType === 'inFile') return { ...r, selected: false };
        if (r.duplicateType === 'database' && !allowDbDup) return { ...r, selected: false };
        return { ...r, selected: checked };
      })
    );
  }

  toggleRow(target: ImportPreviewRow, checked: boolean): void {
    this.rows.update(rows =>
      rows.map(r => (r.rowNumber === target.rowNumber ? { ...r, selected: checked } : r))
    );
  }

  updateCell(target: ImportPreviewRow, field: 'name' | 'phoneNumber' | 'bloodGroup' | 'age' | 'gender', rawValue: unknown): void {
    this.rows.update(rows =>
      rows.map(r => {
        if (r.rowNumber !== target.rowNumber) return r;
        const next: ImportPreviewRow = { ...r, errors: [] };
        if (field === 'name') next.name = String(rawValue ?? '');
        else if (field === 'phoneNumber') next.phoneNumber = String(rawValue ?? '').replace(/\D/g, '');
        else if (field === 'bloodGroup') next.bloodGroup = rawValue === null || rawValue === '' ? null : Number(rawValue);
        else if (field === 'age') next.age = rawValue === '' || rawValue === null ? null : Number(rawValue);
        else if (field === 'gender') next.gender = Number(rawValue) === 1 ? 1 : 0;

        // Live client-side validation
        if (!next.name.trim()) next.errors.push('Missing donor name');
        if (!/^\d{11}$/.test(next.phoneNumber)) next.errors.push('Phone must be 11 digits');
        if (!next.bloodGroup || next.bloodGroup < 1 || next.bloodGroup > 8) next.errors.push('Blood group required');
        if (!next.age || next.age < 18 || next.age > 80) next.errors.push('Age must be 18–80');

        if (next.errors.length > 0) {
          next.status = 'error';
          next.selected = false;
        } else if (next.duplicateType !== 'none') {
          next.status = 'duplicate';
          next.selected = next.duplicateType === 'database' && this.duplicateStrategy() === 'update';
        } else {
          next.status = next.autoFixes.length > 0 ? 'autofixed' : 'ready';
          next.selected = true;
        }
        return next;
      })
    );
  }

  async commit(): Promise<void> {
    const selected = this.selectedValidRows();
    if (!selected.length || this.committing()) return;
    this.committing.set(true);
    this.error.set('');
    try {
      const payload = {
        duplicateStrategy: this.duplicateStrategy(),
        attachNotes: this.attachNotes(),
        rows: selected.map(r => ({
          rowNumber: r.rowNumber,
          name: r.name.trim(),
          phoneNumber: r.phoneNumber.trim(),
          bloodGroup: r.bloodGroup!,
          age: r.age!,
          gender: r.gender,
          lastDonationDate: r.lastDonationDate,
          availability: r.availability,
          noteText: r.noteText,
        })),
      };
      const res = await this.api.post<ImportCommitResult>('Donor/import/commit', payload);
      this.result.set(res);
      this.step.set('done');
      this.imported.emit(res);
    } catch (e) {
      this.error.set(errorMessage(e, this.i18n));
    } finally {
      this.committing.set(false);
    }
  }
}
