import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { CsvService } from '../../services/csv.service';
import { OrganizationService } from '../../services/organization.service';

interface ExistingUserRow {
  userId: string;
  userEmail: string;
  orgId: string;
  orgName: string;
}

interface FailureRow extends ExistingUserRow {
  errorMessage: string;
}

const REQUIRED_COLUMNS: (keyof ExistingUserRow)[] = ['userId', 'userEmail', 'orgId', 'orgName'];
const PREVIEW_COLUMNS = ['userId', 'userEmail', 'orgId', 'orgName'];
const FAILURE_COLUMNS = ['userId', 'userEmail', 'orgId', 'orgName', 'errorMessage'];

@Component({
  selector: 'app-bulk-add-existing-users',
  standalone: true,
  imports: [MatCardModule, MatButtonModule, MatTableModule, MatProgressBarModule],
  template: `
    <div class="section-container">
      <h2>Bulk Add — Existing Users</h2>

      <!-- Step 1: Download template -->
      <mat-card>
        <mat-card-header>
          <mat-card-title>
            <span class="step-label">Step 1</span>
            Download Template
          </mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p>Download the template, fill in <code>userId</code>, <code>userEmail</code>,
            <code>orgId</code>, and <code>orgName</code>, then upload below.</p>
          <button mat-raised-button (click)="downloadTemplate()">
            Download template_add_existing_users.csv
          </button>
        </mat-card-content>
      </mat-card>

      <!-- Step 2: Upload & validate -->
      <mat-card>
        <mat-card-header>
          <mat-card-title>
            <span class="step-label">Step 2</span>
            Upload Filled Template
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

          @if (validationErrors.length > 0) {
            <div class="error-banner">
              <strong>Validation errors — fix the file and re-upload:</strong>
              <ul>
                @for (e of validationErrors; track e) {
                  <li>{{ e }}</li>
                }
              </ul>
            </div>
          }

          @if (rows.length > 0 && validationErrors.length === 0) {
            <p style="margin: 12px 0 4px;">
              <strong>{{ rows.length }}</strong> rows loaded. Preview (first 5):
            </p>
            <table mat-table [dataSource]="previewRows" class="preview-table">
              <ng-container matColumnDef="userId">
                <th mat-header-cell *matHeaderCellDef>User ID</th>
                <td mat-cell *matCellDef="let row">{{ row.userId }}</td>
              </ng-container>
              <ng-container matColumnDef="userEmail">
                <th mat-header-cell *matHeaderCellDef>User Email</th>
                <td mat-cell *matCellDef="let row">{{ row.userEmail }}</td>
              </ng-container>
              <ng-container matColumnDef="orgId">
                <th mat-header-cell *matHeaderCellDef>Org ID</th>
                <td mat-cell *matCellDef="let row">{{ row.orgId }}</td>
              </ng-container>
              <ng-container matColumnDef="orgName">
                <th mat-header-cell *matHeaderCellDef>Org Name</th>
                <td mat-cell *matCellDef="let row">{{ row.orgName }}</td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="PREVIEW_COLUMNS"></tr>
              <tr mat-row *matRowDef="let row; columns: PREVIEW_COLUMNS;"></tr>
            </table>
          }
        </mat-card-content>
      </mat-card>

      <!-- Step 3: Submit -->
      @if (rows.length > 0 && validationErrors.length === 0 && step < 4) {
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
              <button mat-raised-button color="primary"
                      (click)="onSubmit()"
                      [disabled]="processing">
                Confirm &amp; Submit {{ rows.length }} row(s)
              </button>
            }
          </mat-card-content>
        </mat-card>
      }

      <!-- Step 4: Results -->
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
                <ng-container matColumnDef="userId">
                  <th mat-header-cell *matHeaderCellDef>User ID</th>
                  <td mat-cell *matCellDef="let row">{{ row.userId }}</td>
                </ng-container>
                <ng-container matColumnDef="userEmail">
                  <th mat-header-cell *matHeaderCellDef>User Email</th>
                  <td mat-cell *matCellDef="let row">{{ row.userEmail }}</td>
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
    code { font-size: 0.85rem; background: #f5f5f5; padding: 2px 6px; border-radius: 3px; }
    mat-card-actions { padding: 8px 16px 16px; }
  `]
})
export class BulkAddExistingUsersComponent {
  readonly PREVIEW_COLUMNS = PREVIEW_COLUMNS;
  readonly FAILURE_COLUMNS = FAILURE_COLUMNS;

  step = 1;
  rows: ExistingUserRow[] = [];
  previewRows: ExistingUserRow[] = [];
  validationErrors: string[] = [];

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
      'template_add_existing_users.csv',
      ['userId', 'userEmail', 'orgId', 'orgName']
    );
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    // Reset prior state
    this.rows = [];
    this.previewRows = [];
    this.validationErrors = [];
    this.step = 1;

    const { data, errors: parseErrors } = await this.csvService.parseCsv<ExistingUserRow>(file);

    if (parseErrors.length > 0) {
      this.validationErrors = parseErrors.map(e => `Parse error row ${e.row}: ${e.message}`);
      return;
    }

    this.rows = data;
    this.validationErrors = this.validate(data);
    this.previewRows = data.slice(0, 5);
    this.step = 2;
  }

  async onSubmit(): Promise<void> {
    this.processing = true;
    this.step = 3;
    this.totalRows = this.rows.length;
    this.succeeded = 0;
    this.failed = 0;
    this.failures = [];

    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i];
      this.progressMessage = `Processing row ${i + 1} of ${this.rows.length}…`;
      this.progressValue = ((i + 1) / this.rows.length) * 100;

      try {
        await firstValueFrom(this.orgService.addExistingUserToOrg(row.orgId, row.userId));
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
      `failures_add_existing_users_${ts}.csv`,
      this.failures as unknown as Record<string, unknown>[]
    );
  }

  reset(): void {
    this.step = 1;
    this.rows = [];
    this.previewRows = [];
    this.validationErrors = [];
    this.processing = false;
    this.progressMessage = '';
    this.progressValue = 0;
    this.failures = [];
    this.succeeded = 0;
    this.failed = 0;
  }

  private validate(rows: ExistingUserRow[]): string[] {
    const errors: string[] = [];

    if (rows.length === 0) {
      return ['File is empty or contains no data rows.'];
    }

    const headers = Object.keys(rows[0]);
    const missing = REQUIRED_COLUMNS.filter(c => !headers.includes(c));
    if (missing.length) {
      errors.push(`Missing required columns: ${missing.join(', ')}`);
      return errors; // can't check row-level without the columns
    }

    rows.forEach((row, i) => {
      const rowNum = i + 2; // +2: 1-indexed + header row
      if (!row.userId?.trim()) errors.push(`Row ${rowNum}: userId is empty`);
      if (!row.orgId?.trim()) errors.push(`Row ${rowNum}: orgId is empty`);
    });

    return errors;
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
