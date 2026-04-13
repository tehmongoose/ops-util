import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatRadioModule } from '@angular/material/radio';

import { CsvService } from '../../services/csv.service';
import { UserService } from '../../services/user.service';

type Operation  = 'suspend' | 'unsuspend';
type RowStatus  = 'pending' | 'success' | 'failed';

interface CsvRow {
  userId: string;
  [key: string]: string;
}

interface ResultRow {
  rowNum:    number;
  userId:    string;
  username:  string;
  email:     string;
  operation: string;
  rowStatus: RowStatus;
  detail:    string;
}

@Component({
  selector: 'app-update-user-status',
  standalone: true,
  imports: [FormsModule, MatCardModule, MatButtonModule, MatTableModule, MatRadioModule],
  template: `
    <div class="section-container">
      <h2>Update User Status</h2>

      <!-- Step 1: Operation + Template -->
      <mat-card>
        <mat-card-header>
          <mat-card-title><span class="step-label">Step 1</span> Choose Operation &amp; Download Template</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <mat-radio-group [(ngModel)]="operation" [disabled]="processing" class="operation-group">
            <mat-radio-button value="suspend">Suspend users</mat-radio-button>
            <mat-radio-button value="unsuspend">Unsuspend users</mat-radio-button>
          </mat-radio-group>

          <p class="template-note" style="margin-top: 16px;">
            Only <code>userId</code> is required. All other columns from the org-search export
            are accepted and displayed for context but are not sent to the API.
          </p>
          <button mat-raised-button (click)="downloadTemplate()">
            Download template_update_user_status.csv
          </button>
        </mat-card-content>
      </mat-card>

      <!-- Step 2: Upload -->
      @if (operation) {
        <mat-card>
          <mat-card-header>
            <mat-card-title>
              <span class="step-label">Step 2</span>
              Upload CSV — {{ operation === 'suspend' ? 'Suspend' : 'Unsuspend' }} batch
            </mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="file-input-wrapper">
              <label>Select CSV file:</label>
              <input type="file" accept=".csv" [disabled]="processing || confirmed"
                     (change)="onFileSelected($event)" />
            </div>

            @if (schemaErrors.length > 0) {
              <div class="error-banner">
                <strong>Fix and re-upload:</strong>
                <ul>@for (e of schemaErrors; track e) { <li>{{ e }}</li> }</ul>
              </div>
            }

            @if (csvWarning) {
              <div class="warning-banner">
                <strong>⚠ Warning:</strong> {{ csvWarning }}
                <div class="warning-actions">
                  <button mat-raised-button color="primary" (click)="acknowledgeWarning()">Continue</button>
                  <button mat-button (click)="cancelWarning()">Cancel</button>
                </div>
              </div>
            }

            @if (rows.length > 0 && schemaErrors.length === 0 && !confirmed) {
              <p style="margin: 12px 0 0; font-size: 0.9rem; color: #333;">
                <strong>{{ rows.length }}</strong> users loaded.
                @if (hasUsername) { <span style="color:#5A6478; margin-left:8px;">username column detected.</span> }
                @if (hasEmail)    { <span style="color:#5A6478; margin-left:8px;">email column detected.</span> }
              </p>
            }
          </mat-card-content>
        </mat-card>
      }

      <!-- Step 3: Confirmation -->
      @if (rows.length > 0 && schemaErrors.length === 0 && !confirmed && !csvWarning) {
        <mat-card class="confirm-card">
          <mat-card-header>
            <mat-card-title><span class="step-label">Step 3</span> Confirm</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <p class="confirm-message">
              You are about to
              <strong>{{ operation === 'suspend' ? 'suspend' : 'unsuspend' }}</strong>
              <strong>{{ rows.length }}</strong> user{{ rows.length === 1 ? '' : 's' }}.
              Proceed?
            </p>
            <button mat-raised-button color="primary" (click)="onConfirm()">
              Confirm &amp; {{ operation === 'suspend' ? 'Suspend' : 'Unsuspend' }} {{ rows.length }} user{{ rows.length === 1 ? '' : 's' }}
            </button>
            <button mat-button style="margin-left: 8px;" (click)="reset()">Cancel</button>
          </mat-card-content>
        </mat-card>
      }

      <!-- Step 4: Results -->
      @if (confirmed) {
        <mat-card>
          <mat-card-header>
            <mat-card-title>
              <span class="step-label">Step 4</span>
              Results
              @if (!done) { <span class="processing-badge">Processing…</span> }
            </mat-card-title>
          </mat-card-header>
          <mat-card-content>

            <!-- Running summary -->
            <div class="running-summary">
              <span>Completed: <strong>{{ completedCount }}/{{ rows.length }}</strong></span>
              <span class="stat-ok">Succeeded: <strong>{{ succeededCount }}</strong></span>
              <span class="stat-failed-label">Failed: <strong>{{ failedCount }}</strong></span>
            </div>

            <!-- Export button -->
            @if (done) {
              <button mat-raised-button style="margin-bottom: 12px;" (click)="exportResults()">
                Export Results CSV
              </button>
            }

            <table mat-table [dataSource]="results" class="results-table">
              <ng-container matColumnDef="rowNum">
                <th mat-header-cell *matHeaderCellDef>#</th>
                <td mat-cell *matCellDef="let r" style="color: #5A6478; width: 40px;">{{ r.rowNum }}</td>
              </ng-container>

              <ng-container matColumnDef="userId">
                <th mat-header-cell *matHeaderCellDef>User ID</th>
                <td mat-cell *matCellDef="let r" style="font-family: monospace; font-size: 0.82rem;">{{ r.userId }}</td>
              </ng-container>

              @if (hasUsername) {
                <ng-container matColumnDef="username">
                  <th mat-header-cell *matHeaderCellDef>Username</th>
                  <td mat-cell *matCellDef="let r">{{ r.username }}</td>
                </ng-container>
              }

              @if (hasEmail) {
                <ng-container matColumnDef="email">
                  <th mat-header-cell *matHeaderCellDef>Email</th>
                  <td mat-cell *matCellDef="let r">{{ r.email }}</td>
                </ng-container>
              }

              <ng-container matColumnDef="operation">
                <th mat-header-cell *matHeaderCellDef>Operation</th>
                <td mat-cell *matCellDef="let r">{{ r.operation }}</td>
              </ng-container>

              <ng-container matColumnDef="rowStatus">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let r" class="status-cell">
                  @if (r.rowStatus === 'pending')  { <span class="status-pending">⏳ Pending</span> }
                  @if (r.rowStatus === 'success')  { <span class="status-success">✅ Success</span> }
                  @if (r.rowStatus === 'failed')   { <span class="status-failed">❌ Failed</span> }
                </td>
              </ng-container>

              <ng-container matColumnDef="detail">
                <th mat-header-cell *matHeaderCellDef>Detail</th>
                <td mat-cell *matCellDef="let r" class="cell-error">{{ r.detail }}</td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="resultCols"></tr>
              <tr mat-row *matRowDef="let r; columns: resultCols;"></tr>
            </table>

            <div style="margin-top: 16px;">
              <button mat-button (click)="reset()" [disabled]="processing">Start Over</button>
            </div>
          </mat-card-content>
        </mat-card>
      }
    </div>
  `,
  styles: [`
    code { font-size: 0.85rem; background: #f5f5f5; padding: 2px 6px; border-radius: 3px; }

    .operation-group {
      display: flex;
      gap: 24px;
    }

    .template-note {
      font-size: 0.875rem;
      color: #5A6478;
      margin: 0 0 12px;
    }

    .confirm-card { border-left: 4px solid #C8102E; }

    .confirm-message {
      font-size: 1rem;
      margin: 0 0 16px;
      color: #1A2A4A;
    }

    .processing-badge {
      font-size: 0.75rem;
      font-weight: 600;
      background: #FFF3E0;
      color: #E65100;
      padding: 2px 8px;
      border-radius: 10px;
      margin-left: 10px;
      vertical-align: middle;
    }

    .running-summary {
      display: flex;
      gap: 24px;
      font-size: 0.9rem;
      color: #333;
      margin-bottom: 14px;
    }

    .stat-ok { color: #2e7d32; }
    .stat-failed-label { color: #c62828; }

    .status-cell { white-space: nowrap; }
    .status-pending { color: #5A6478; }
    .status-success { color: #2e7d32; }
    .status-failed  { color: #c62828; }
  `]
})
export class UpdateUserStatusComponent {
  operation: Operation | null = null;

  rows: CsvRow[] = [];
  schemaErrors: string[] = [];
  csvWarning: string | null = null;
  hasUsername = false;
  hasEmail    = false;

  confirmed = false;
  processing = false;
  done       = false;

  results:       ResultRow[] = [];
  completedCount = 0;
  succeededCount = 0;
  failedCount    = 0;

  get resultCols(): string[] {
    const cols = ['rowNum', 'userId'];
    if (this.hasUsername) cols.push('username');
    if (this.hasEmail)    cols.push('email');
    cols.push('operation', 'rowStatus', 'detail');
    return cols;
  }

  constructor(private csvService: CsvService, private userService: UserService) {}

  downloadTemplate(): void {
    // Full org-search export headers — only userId is required for this screen.
    this.csvService.download('template_update_user_status.csv', [{
      userId:          'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
      username:        'jdoe@example.com',
      email:           'jdoe@example.com',
      firstName:       'Jane',
      lastName:        'Doe',
      status:          'INVITATION_SENT',
      orgUserStatus:   'ACTIVE',
      defaultLanguage: 'en-US',
      scrambleEnabled: 'false',
      roles:           'external-administrator|user',
      federated:       '',
      groups:          '',
      lastSignIn:      ''
    }]);
  }

  async onFileSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.rows = []; this.schemaErrors = []; this.csvWarning = null;

    const sizeError = this.csvService.checkFileSize(file);
    if (sizeError) { this.schemaErrors = [sizeError]; return; }

    const { data, errors } = await this.csvService.parseCsv<CsvRow>(file);
    if (errors.length) {
      this.schemaErrors = errors.map(e => `Parse error row ${e.row}: ${e.message}`);
      return;
    }
    if (!data.length) { this.schemaErrors = ['File is empty.']; return; }

    const cols = Object.keys(data[0]);
    if (!cols.includes('userId')) {
      this.schemaErrors = ['Missing required column: userId']; return;
    }

    const emptyIds = data.filter(r => !r.userId?.trim()).length;
    if (emptyIds) {
      this.schemaErrors = [`${emptyIds} row(s) have an empty userId.`]; return;
    }

    const rowCheck = this.csvService.checkRowCount(data.length);
    if (rowCheck.error) { this.schemaErrors = [rowCheck.error]; return; }

    this.hasUsername = cols.includes('username');
    this.hasEmail    = cols.includes('email');
    this.rows = data;

    if (rowCheck.warning) { this.csvWarning = rowCheck.warning; }
  }

  acknowledgeWarning(): void { this.csvWarning = null; }

  cancelWarning(): void { this.csvWarning = null; this.rows = []; }

  async onConfirm(): Promise<void> {
    if (!this.operation || !this.rows.length) return;

    this.confirmed      = true;
    this.processing     = true;
    this.done           = false;
    this.completedCount = 0;
    this.succeededCount = 0;
    this.failedCount    = 0;

    const opLabel = this.operation === 'suspend' ? 'Suspend' : 'Unsuspend';
    const apiStatus = this.operation === 'suspend' ? 'DISABLED' : 'ENABLED';

    // Populate all rows as pending up-front so the table renders immediately.
    this.results = this.rows.map((row, i) => ({
      rowNum:    i + 1,
      userId:    row.userId.trim(),
      username:  row['username'] ?? '',
      email:     row['email'] ?? '',
      operation: opLabel,
      rowStatus: 'pending',
      detail:    ''
    }));

    for (let i = 0; i < this.rows.length; i++) {
      const userId = this.rows[i].userId.trim();
      try {
        await firstValueFrom(this.userService.modifyStatus(userId, apiStatus));
        this.results[i] = { ...this.results[i], rowStatus: 'success' };
        this.succeededCount++;
      } catch (err) {
        this.results[i] = { ...this.results[i], rowStatus: 'failed', detail: this.extractDetail(err) };
        this.failedCount++;
      }
      this.completedCount++;
      this.results = [...this.results]; // new reference so the table re-renders
    }

    this.processing = false;
    this.done = true;
  }

  exportResults(): void {
    const op = this.operation === 'suspend' ? 'suspend' : 'unsuspend';
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `user-status-results-${op}-${ts}.csv`;

    const csvRows = this.results.map(r => ({
      row:       r.rowNum,
      userId:    r.userId,
      username:  r.username,
      email:     r.email,
      operation: r.operation,
      status:    r.rowStatus === 'success' ? 'Success' : 'Failed',
      detail:    r.detail
    }));

    this.csvService.download(filename, csvRows);
  }

  reset(): void {
    this.operation     = null;
    this.rows          = [];
    this.schemaErrors  = [];
    this.csvWarning    = null;
    this.hasUsername   = false;
    this.hasEmail      = false;
    this.confirmed     = false;
    this.processing    = false;
    this.done          = false;
    this.results       = [];
    this.completedCount = 0;
    this.succeededCount = 0;
    this.failedCount    = 0;
  }

  private extractDetail(err: unknown): string {
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      const status = e['status'] as number | undefined;
      const inner = e['error'];
      let message = '';
      if (inner && typeof inner === 'object') {
        message = ((inner as Record<string, unknown>)['message'] as string) ?? '';
      }
      if (!message && typeof e['message'] === 'string') message = e['message'];
      if (!message && typeof e['statusText'] === 'string') message = e['statusText'] as string;
      return status ? `${status}${message ? ` - ${message}` : ''}` : message || 'Unknown error';
    }
    return 'Unknown error';
  }
}
