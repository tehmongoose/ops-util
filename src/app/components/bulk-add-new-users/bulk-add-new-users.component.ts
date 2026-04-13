import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { CsvService } from '../../services/csv.service';
import { OrganizationService } from '../../services/organization.service';

interface NewUserRow {
  firstName: string;
  lastName: string;
  email: string;
  roles: string;   // comma-separated, e.g. "external-administrator"
  orgId: string;
  orgName: string;
}

interface AnnotatedNewUserRow extends NewUserRow {
  _rowValid: boolean;
  _error: string;
}

interface FailureRow extends NewUserRow {
  errorMessage: string;
}

const REQUIRED_COLUMNS: (keyof NewUserRow)[] = ['firstName', 'lastName', 'email', 'roles', 'orgId', 'orgName'];
const PREVIEW_COLUMNS = ['firstName', 'lastName', 'email', 'roles', 'orgId', 'orgName', '_status'];
const FAILURE_COLUMNS = ['firstName', 'lastName', 'email', 'roles', 'orgId', 'orgName', 'errorMessage'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-bulk-add-new-users',
  standalone: true,
  imports: [MatCardModule, MatButtonModule, MatTableModule, MatProgressBarModule],
  template: `
    <div class="section-container">
      <h2>Bulk Add — New Users</h2>

      <!-- Step 1 -->
      <mat-card>
        <mat-card-header>
          <mat-card-title>
            <span class="step-label">Step 1</span>
            Download Template
          </mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p>Download the template, fill in all columns, then upload below.</p>
          <button mat-raised-button (click)="downloadTemplate()">
            Download template_add_new_users.csv
          </button>
        </mat-card-content>
      </mat-card>

      <!-- Step 2 -->
      <mat-card>
        <mat-card-header>
          <mat-card-title>
            <span class="step-label">Step 2</span>
            Upload &amp; Validate
          </mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <div class="file-input-wrapper">
            <label>Select CSV file:</label>
            <input type="file"
                   accept=".csv"
                   [disabled]="processing"
                   (change)="onFileSelected($event)" />
          </div>

          @if (schemaErrors.length > 0) {
            <div class="error-banner">
              <strong>File errors — fix and re-upload:</strong>
              <ul>
                @for (e of schemaErrors; track e) {
                  <li>{{ e }}</li>
                }
              </ul>
            </div>
          }

          @if (annotatedRows.length > 0 && schemaErrors.length === 0) {
            <p style="margin: 12px 0 4px;">
              <strong>{{ annotatedRows.length }}</strong> rows loaded.
              @if (invalidRowCount > 0) {
                <span style="color: #b71c1c; margin-left: 8px;">
                  {{ invalidRowCount }} row(s) have validation errors (highlighted below).
                </span>
              }
              Preview (first 5):
            </p>

            <table mat-table [dataSource]="previewRows" class="preview-table">
              <ng-container matColumnDef="firstName">
                <th mat-header-cell *matHeaderCellDef>First Name</th>
                <td mat-cell *matCellDef="let row">{{ row.firstName }}</td>
              </ng-container>
              <ng-container matColumnDef="lastName">
                <th mat-header-cell *matHeaderCellDef>Last Name</th>
                <td mat-cell *matCellDef="let row">{{ row.lastName }}</td>
              </ng-container>
              <ng-container matColumnDef="email">
                <th mat-header-cell *matHeaderCellDef>Email</th>
                <td mat-cell *matCellDef="let row">{{ row.email }}</td>
              </ng-container>
              <ng-container matColumnDef="roles">
                <th mat-header-cell *matHeaderCellDef>Roles</th>
                <td mat-cell *matCellDef="let row">{{ row.roles }}</td>
              </ng-container>
              <ng-container matColumnDef="orgId">
                <th mat-header-cell *matHeaderCellDef>Org ID</th>
                <td mat-cell *matCellDef="let row">{{ row.orgId }}</td>
              </ng-container>
              <ng-container matColumnDef="orgName">
                <th mat-header-cell *matHeaderCellDef>Org Name</th>
                <td mat-cell *matCellDef="let row">{{ row.orgName }}</td>
              </ng-container>
              <ng-container matColumnDef="_status">
                <th mat-header-cell *matHeaderCellDef>Validation</th>
                <td mat-cell *matCellDef="let row"
                    [class.cell-error]="!row._rowValid">
                  {{ row._rowValid ? '✓ OK' : row._error }}
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="PREVIEW_COLUMNS"></tr>
              <tr mat-row *matRowDef="let row; columns: PREVIEW_COLUMNS;"
                  [class.row-invalid]="!row._rowValid"></tr>
            </table>
          }
        </mat-card-content>
      </mat-card>

      <!-- Step 3 -->
      @if (annotatedRows.length > 0 && schemaErrors.length === 0 && invalidRowCount === 0 && step < 4) {
        <mat-card>
          <mat-card-header>
            <mat-card-title>
              <span class="step-label">Step 3</span>
              Submit
            </mat-card-title>
          </mat-card-header>
          <mat-card-content>
            @if (processing) {
              <div class="progress-section">
                <p class="progress-label">{{ progressMessage }}</p>
                <mat-progress-bar mode="determinate" [value]="progressValue"></mat-progress-bar>
              </div>
            } @else {
              <button mat-raised-button color="primary" (click)="onSubmit()">
                Confirm &amp; Submit {{ annotatedRows.length }} row(s)
              </button>
            }
          </mat-card-content>
        </mat-card>
      }

      @if (annotatedRows.length > 0 && invalidRowCount > 0 && step < 4) {
        <div class="error-banner">
          Submission blocked: {{ invalidRowCount }} row(s) have validation errors.
          Fix the CSV and re-upload.
        </div>
      }

      <!-- Step 4 -->
      @if (step === 4) {
        <mat-card>
          <mat-card-header>
            <mat-card-title>
              <span class="step-label">Step 4</span>
              Results
            </mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="result-summary">
              <span>
                <span class="stat-label">Total: </span>
                <span class="stat-value">{{ totalRows }}</span>
              </span>
              <span>
                <span class="stat-label">Succeeded: </span>
                <span class="stat-value stat-ok">{{ succeeded }}</span>
              </span>
              <span>
                <span class="stat-label">Failed: </span>
                <span class="stat-value" [class.stat-failed]="failed > 0">{{ failed }}</span>
              </span>
            </div>

            @if (failures.length > 0) {
              <p><strong>Failed rows:</strong></p>
              <table mat-table [dataSource]="failures" class="failures-table">
                <ng-container matColumnDef="firstName">
                  <th mat-header-cell *matHeaderCellDef>First Name</th>
                  <td mat-cell *matCellDef="let row">{{ row.firstName }}</td>
                </ng-container>
                <ng-container matColumnDef="lastName">
                  <th mat-header-cell *matHeaderCellDef>Last Name</th>
                  <td mat-cell *matCellDef="let row">{{ row.lastName }}</td>
                </ng-container>
                <ng-container matColumnDef="email">
                  <th mat-header-cell *matHeaderCellDef>Email</th>
                  <td mat-cell *matCellDef="let row">{{ row.email }}</td>
                </ng-container>
                <ng-container matColumnDef="roles">
                  <th mat-header-cell *matHeaderCellDef>Roles</th>
                  <td mat-cell *matCellDef="let row">{{ row.roles }}</td>
                </ng-container>
                <ng-container matColumnDef="orgId">
                  <th mat-header-cell *matHeaderCellDef>Org ID</th>
                  <td mat-cell *matCellDef="let row">{{ row.orgId }}</td>
                </ng-container>
                <ng-container matColumnDef="orgName">
                  <th mat-header-cell *matHeaderCellDef>Org Name</th>
                  <td mat-cell *matCellDef="let row">{{ row.orgName }}</td>
                </ng-container>
                <ng-container matColumnDef="errorMessage">
                  <th mat-header-cell *matHeaderCellDef>Error</th>
                  <td mat-cell *matCellDef="let row" class="cell-error">{{ row.errorMessage }}</td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="FAILURE_COLUMNS"></tr>
                <tr mat-row *matRowDef="let row; columns: FAILURE_COLUMNS;"></tr>
              </table>
              <button mat-raised-button style="margin-top: 12px;" (click)="downloadFailures()">
                Download Failures CSV
              </button>
            }
            <div style="margin-top: 16px;">
              <button mat-button (click)="reset()">Start Over</button>
            </div>
          </mat-card-content>
        </mat-card>
      }
    </div>
  `,
  styles: [`
    mat-card-actions { padding: 8px 16px 16px; }
  `]
})
export class BulkAddNewUsersComponent {
  readonly PREVIEW_COLUMNS = PREVIEW_COLUMNS;
  readonly FAILURE_COLUMNS = FAILURE_COLUMNS;

  step = 1;
  annotatedRows: AnnotatedNewUserRow[] = [];
  previewRows: AnnotatedNewUserRow[] = [];
  schemaErrors: string[] = [];
  invalidRowCount = 0;

  processing = false;
  progressMessage = '';
  progressValue = 0;

  totalRows = 0;
  succeeded = 0;
  failed = 0;
  failures: FailureRow[] = [];

  constructor(
    private csvService: CsvService,
    private orgService: OrganizationService
  ) {}

  downloadTemplate(): void {
    this.csvService.downloadTemplate(
      'template_add_new_users.csv',
      ['firstName', 'lastName', 'email', 'roles', 'orgId', 'orgName']
    );
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.annotatedRows = [];
    this.previewRows = [];
    this.schemaErrors = [];
    this.step = 1;

    const { data, errors: parseErrors } = await this.csvService.parseCsv<NewUserRow>(file);

    if (parseErrors.length > 0) {
      this.schemaErrors = parseErrors.map(e => `Parse error row ${e.row}: ${e.message}`);
      return;
    }

    if (data.length === 0) {
      this.schemaErrors = ['File is empty or contains no data rows.'];
      return;
    }

    const headers = Object.keys(data[0]);
    const missing = REQUIRED_COLUMNS.filter(c => !headers.includes(c));
    if (missing.length) {
      this.schemaErrors = [`Missing required columns: ${missing.join(', ')}`];
      return;
    }

    this.annotatedRows = data.map((row, i) => this.annotate(row, i));
    this.invalidRowCount = this.annotatedRows.filter(r => !r._rowValid).length;
    this.previewRows = this.annotatedRows.slice(0, 5);
    this.step = 2;
  }

  async onSubmit(): Promise<void> {
    this.processing = true;
    this.step = 3;
    this.totalRows = this.annotatedRows.length;
    this.succeeded = 0;
    this.failed = 0;
    this.failures = [];

    for (let i = 0; i < this.annotatedRows.length; i++) {
      const row = this.annotatedRows[i];
      this.progressMessage = `Processing row ${i + 1} of ${this.annotatedRows.length}…`;
      this.progressValue = ((i + 1) / this.annotatedRows.length) * 100;

      try {
        await firstValueFrom(
          this.orgService.addNewUserToOrg(row.orgId, {
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            roles: row.roles.split(',').map(r => r.trim()).filter(Boolean)
          })
        );
        this.succeeded++;
      } catch (err) {
        this.failed++;
        this.failures.push({ ...row, errorMessage: this.extractMessage(err) });
      }
    }

    this.processing = false;
    this.step = 4;
  }

  downloadFailures(): void {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    this.csvService.download(
      `failures_add_new_users_${ts}.csv`,
      this.failures as unknown as Record<string, unknown>[]
    );
  }

  reset(): void {
    this.step = 1;
    this.annotatedRows = [];
    this.previewRows = [];
    this.schemaErrors = [];
    this.invalidRowCount = 0;
    this.processing = false;
    this.progressMessage = '';
    this.progressValue = 0;
    this.failures = [];
    this.succeeded = 0;
    this.failed = 0;
  }

  private annotate(row: NewUserRow, index: number): AnnotatedNewUserRow {
    const rowNum = index + 2;
    const errors: string[] = [];

    if (!row.firstName?.trim()) errors.push('firstName is empty');
    if (!row.lastName?.trim()) errors.push('lastName is empty');
    if (!row.email?.trim()) {
      errors.push('email is empty');
    } else if (!EMAIL_RE.test(row.email.trim())) {
      errors.push(`invalid email format: "${row.email}"`);
    }
    if (!row.roles?.trim()) errors.push('roles is empty');
    if (!row.orgId?.trim()) errors.push('orgId is empty');

    return {
      ...row,
      _rowValid: errors.length === 0,
      _error: errors.length ? `Row ${rowNum}: ${errors.join('; ')}` : ''
    };
  }

  private extractMessage(err: unknown): string {
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      const inner = e['error'];
      if (inner && typeof inner === 'object') {
        const msg = (inner as Record<string, unknown>)['message'];
        if (typeof msg === 'string') return msg;
      }
      if (typeof e['message'] === 'string') return e['message'];
      if (typeof e['status'] === 'number') return `HTTP ${e['status']} ${e['statusText'] ?? ''}`;
    }
    return 'Unknown error';
  }
}
