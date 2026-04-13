import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { CsvService } from '../../services/csv.service';
import { UserService } from '../../services/user.service';

// Matches the unified export format from org-search exactly.
// orgId is optional — present only in child-org exports.
interface ProfileRow {
  userId: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;          // read-only context; not sent in PATCH
  orgUserStatus: string;   // read-only context; not sent in PATCH
  defaultLanguage: string;
  scrambleEnabled: string; // "true" | "false" | ""
  roles: string;           // pipe-delimited, e.g. "external-administrator|user"
  federated: string;       // "true" | "false" | ""
  groups: string;          // pipe-delimited; read-only context; not sent in PATCH
  lastSignIn: string;      // read-only context; not sent in PATCH
  orgId?: string;          // optional routing hint; present in child-org exports
}

type Outcome = 'updated' | 'unchanged' | 'failed';

interface ResultRow {
  userId: string;
  username: string;
  email: string;
  changedFields: string;
  outcome: Outcome;
  errorMessage?: string;
}

const REQUIRED_COLS = ['userId', 'email'] as const;
const PREVIEW_COLS  = ['userId', 'email', 'firstName', 'lastName', 'username'];
const RESULT_COLS   = ['userId', 'username', 'email', 'changedFields', 'outcome', 'errorMessage'];

// Fields diffed and sent in the PATCH request.
// status / orgUserStatus / groups / lastSignIn are accepted but not patched.
const TEXT_PATCH_FIELDS = ['username', 'firstName', 'lastName', 'defaultLanguage'] as const;
const BOOL_PATCH_FIELDS = ['scrambleEnabled', 'federated'] as const;

@Component({
  selector: 'app-update-user-profile',
  standalone: true,
  imports: [MatCardModule, MatButtonModule, MatTableModule, MatProgressBarModule],
  template: `
    <div class="section-container">
      <h2>Update User Profile</h2>
      <p style="color:#555; margin-top:0;">
        Upload a CSV exported from <em>Org Search</em> (or matching its format).
        Each user's live profile is fetched and diffed — only changed fields are sent.
        Unchanged rows are skipped. Read-only columns (<code>status</code>,
        <code>orgUserStatus</code>, <code>groups</code>, <code>lastSignIn</code>)
        are accepted in the file but not patched.
      </p>

      <!-- Step 1 -->
      <mat-card>
        <mat-card-header>
          <mat-card-title><span class="step-label">Step 1</span> Download Template</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p style="font-size:0.875rem; color:#555; margin-top:0;">
            Includes one example row. Columns match the Org Search export exactly.
          </p>
          <button mat-raised-button (click)="downloadTemplate()">
            Download template_update_user_profile.csv
          </button>
        </mat-card-content>
      </mat-card>

      <!-- Step 2 -->
      <mat-card>
        <mat-card-header>
          <mat-card-title><span class="step-label">Step 2</span> Upload &amp; Validate</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <div class="file-input-wrapper">
            <label>Select CSV file:</label>
            <input type="file" accept=".csv" [disabled]="processing" (change)="onFileSelected($event)" />
          </div>

          @if (schemaErrors.length > 0) {
            <div class="error-banner">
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

          @if (rows.length > 0 && schemaErrors.length === 0) {
            <p style="margin:12px 0 4px;"><strong>{{ rows.length }}</strong> rows loaded. Preview (first 5):</p>
            <table mat-table [dataSource]="previewRows" class="preview-table">
              <ng-container matColumnDef="userId">
                <th mat-header-cell *matHeaderCellDef>User ID</th>
                <td mat-cell *matCellDef="let r">{{ r.userId }}</td>
              </ng-container>
              <ng-container matColumnDef="email">
                <th mat-header-cell *matHeaderCellDef>Email</th>
                <td mat-cell *matCellDef="let r">{{ r.email }}</td>
              </ng-container>
              <ng-container matColumnDef="firstName">
                <th mat-header-cell *matHeaderCellDef>First Name</th>
                <td mat-cell *matCellDef="let r">{{ r.firstName }}</td>
              </ng-container>
              <ng-container matColumnDef="lastName">
                <th mat-header-cell *matHeaderCellDef>Last Name</th>
                <td mat-cell *matCellDef="let r">{{ r.lastName }}</td>
              </ng-container>
              <ng-container matColumnDef="username">
                <th mat-header-cell *matHeaderCellDef>Username</th>
                <td mat-cell *matCellDef="let r">{{ r.username }}</td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="PREVIEW_COLS"></tr>
              <tr mat-row *matRowDef="let r; columns: PREVIEW_COLS;"></tr>
            </table>
          }
        </mat-card-content>
      </mat-card>

      <!-- Step 3 -->
      @if (rows.length > 0 && schemaErrors.length === 0 && step < 4 && !csvWarning) {
        <mat-card>
          <mat-card-header>
            <mat-card-title><span class="step-label">Step 3</span> Submit</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <p style="color:#555; font-size:0.875rem;">
              Patchable fields: <code>username</code>, <code>firstName</code>,
              <code>lastName</code>, <code>defaultLanguage</code>,
              <code>scrambleEnabled</code>, <code>federated</code>, <code>roles</code>.
              Only changed values are sent.
            </p>
            @if (processing) {
              <div class="progress-section">
                <p class="progress-label">{{ progressMessage }}</p>
                <mat-progress-bar mode="determinate" [value]="progressValue"></mat-progress-bar>
              </div>
            } @else {
              <button mat-raised-button color="primary" (click)="onSubmit()">
                Confirm &amp; Submit {{ rows.length }} row(s)
              </button>
            }
          </mat-card-content>
        </mat-card>
      }

      <!-- Step 4 -->
      @if (step === 4) {
        <mat-card>
          <mat-card-header>
            <mat-card-title><span class="step-label">Step 4</span> Results</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="result-summary">
              <span><span class="stat-label">Total: </span><span class="stat-value">{{ results.length }}</span></span>
              <span><span class="stat-label">Updated: </span><span class="stat-value stat-ok">{{ countOf('updated') }}</span></span>
              <span><span class="stat-label">Unchanged: </span><span class="stat-value">{{ countOf('unchanged') }}</span></span>
              <span><span class="stat-label">Failed: </span><span class="stat-value" [class.stat-failed]="countOf('failed') > 0">{{ countOf('failed') }}</span></span>
            </div>

            <table mat-table [dataSource]="results" class="results-table">
              <ng-container matColumnDef="userId">
                <th mat-header-cell *matHeaderCellDef>User ID</th>
                <td mat-cell *matCellDef="let r">{{ r.userId }}</td>
              </ng-container>
              <ng-container matColumnDef="username">
                <th mat-header-cell *matHeaderCellDef>Username</th>
                <td mat-cell *matCellDef="let r">{{ r.username }}</td>
              </ng-container>
              <ng-container matColumnDef="email">
                <th mat-header-cell *matHeaderCellDef>Email</th>
                <td mat-cell *matCellDef="let r">{{ r.email }}</td>
              </ng-container>
              <ng-container matColumnDef="changedFields">
                <th mat-header-cell *matHeaderCellDef>Changed Fields</th>
                <td mat-cell *matCellDef="let r" style="color:#1565c0;">{{ r.changedFields || '—' }}</td>
              </ng-container>
              <ng-container matColumnDef="outcome">
                <th mat-header-cell *matHeaderCellDef>Outcome</th>
                <td mat-cell *matCellDef="let r"
                    [class.cell-error]="r.outcome === 'failed'"
                    [style.color]="r.outcome === 'updated' ? '#2e7d32' : ''">
                  {{ r.outcome }}
                </td>
              </ng-container>
              <ng-container matColumnDef="errorMessage">
                <th mat-header-cell *matHeaderCellDef>Error</th>
                <td mat-cell *matCellDef="let r" class="cell-error">{{ r.errorMessage }}</td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="RESULT_COLS"></tr>
              <tr mat-row *matRowDef="let r; columns: RESULT_COLS;"></tr>
            </table>

            @if (failures.length > 0) {
              <button mat-raised-button style="margin-top:12px;" (click)="downloadFailures()">
                Download Failures CSV
              </button>
            }
            <div style="margin-top:16px;">
              <button mat-button (click)="reset()">Start Over</button>
            </div>
          </mat-card-content>
        </mat-card>
      }
    </div>
  `,
  styles: [`code { font-size:0.85rem; background:#f5f5f5; padding:2px 6px; border-radius:3px; }`]
})
export class UpdateUserProfileComponent {
  readonly PREVIEW_COLS = PREVIEW_COLS;
  readonly RESULT_COLS  = RESULT_COLS;

  step = 1;
  rows: ProfileRow[] = [];
  previewRows: ProfileRow[] = [];
  schemaErrors: string[] = [];
  csvWarning: string | null = null;

  processing = false;
  progressMessage = '';
  progressValue = 0;

  results: ResultRow[] = [];
  get failures() { return this.results.filter(r => r.outcome === 'failed'); }

  constructor(private csvService: CsvService, private userService: UserService) {}

  downloadTemplate(): void {
    // One example row so users see the expected format and delimiter conventions.
    this.csvService.download('template_update_user_profile.csv', [{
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
    this.rows = []; this.schemaErrors = []; this.csvWarning = null; this.step = 1;

    const sizeError = this.csvService.checkFileSize(file);
    if (sizeError) { this.schemaErrors = [sizeError]; return; }

    const { data, errors } = await this.csvService.parseCsv<ProfileRow>(file);
    if (errors.length) {
      this.schemaErrors = errors.map(e => `Parse error row ${e.row}: ${e.message}`);
      return;
    }
    if (!data.length) { this.schemaErrors = ['File is empty.']; return; }

    const cols = Object.keys(data[0]);
    const missing = REQUIRED_COLS.filter(c => !cols.includes(c));
    if (missing.length) {
      this.schemaErrors = [`Missing required column(s): ${missing.join(', ')}`];
      return;
    }

    const rowErrors: string[] = [];
    data.forEach((r, i) => {
      if (!r.userId?.trim()) rowErrors.push(`Row ${i + 2}: userId is empty.`);
      if (!r.email?.trim())  rowErrors.push(`Row ${i + 2}: email is empty.`);
    });
    if (rowErrors.length) { this.schemaErrors = rowErrors; return; }

    const rowCheck = this.csvService.checkRowCount(data.length);
    if (rowCheck.error) { this.schemaErrors = [rowCheck.error]; return; }

    this.rows = data;
    this.previewRows = data.slice(0, 5);
    this.step = 2;

    if (rowCheck.warning) { this.csvWarning = rowCheck.warning; }
  }

  acknowledgeWarning(): void { this.csvWarning = null; }

  cancelWarning(): void {
    this.csvWarning = null;
    this.rows = []; this.previewRows = []; this.step = 1;
  }

  async onSubmit(): Promise<void> {
    this.processing = true;
    this.step = 3;
    this.results = [];

    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i];
      this.progressMessage = `Processing row ${i + 1} of ${this.rows.length}: ${row.email}`;
      this.progressValue = ((i + 1) / this.rows.length) * 100;

      try {
        const user = await firstValueFrom(this.userService.getUser(row.userId.trim()));

        const payload: Record<string, unknown> = {};
        const changed: string[] = [];

        // Text fields: skip if CSV value is blank; diff otherwise
        for (const field of TEXT_PATCH_FIELDS) {
          const csvVal = (row[field as keyof ProfileRow] as string ?? '').trim();
          if (csvVal && csvVal !== ((user[field as keyof typeof user] as string | undefined) ?? '')) {
            payload[field] = csvVal;
            changed.push(field);
          }
        }

        // Boolean fields: skip if blank; diff on "true"/"false"
        for (const field of BOOL_PATCH_FIELDS) {
          const csvStr = (row[field as keyof ProfileRow] as string ?? '').trim().toLowerCase();
          if (csvStr === 'true' || csvStr === 'false') {
            const csvBool = csvStr === 'true';
            if (csvBool !== (user[field as keyof typeof user] as boolean | undefined)) {
              payload[field] = csvBool;
              changed.push(field);
            }
          }
        }

        // roles: pipe-delimited; skip if blank
        const csvRoles = this.parsePipe(row.roles);
        if (csvRoles !== null) {
          const liveRoles = user.roles ?? [];
          if (!this.arraysEqual(csvRoles, liveRoles)) {
            payload['roles'] = csvRoles;
            changed.push('roles');
          }
        }

        if (Object.keys(payload).length === 0) {
          this.results.push({ userId: row.userId, username: row.username, email: row.email, changedFields: '', outcome: 'unchanged' });
          continue;
        }

        // Prefer the orgId column (child-org exports include it); fall back to user's first org
        const orgId = row.orgId?.trim() || user.orgs?.[0]?.id;
        if (!orgId) {
          throw new Error('Cannot determine orgId for PATCH (user has no org memberships and no orgId column).');
        }

        await firstValueFrom(this.userService.patchOrgUser(orgId, row.userId.trim(), payload));
        this.results.push({ userId: row.userId, username: row.username, email: row.email, changedFields: changed.join(', '), outcome: 'updated' });

      } catch (err) {
        this.results.push({ userId: row.userId, username: row.username ?? '', email: row.email, changedFields: '', outcome: 'failed', errorMessage: this.msg(err) });
      }
    }

    this.processing = false;
    this.step = 4;
  }

  countOf(outcome: Outcome): number {
    return this.results.filter(r => r.outcome === outcome).length;
  }

  downloadFailures(): void {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    this.csvService.download(`failures_update_profile_${ts}.csv`,
      this.failures as unknown as Record<string, unknown>[]);
  }

  reset(): void {
    this.step = 1; this.rows = []; this.previewRows = [];
    this.schemaErrors = []; this.csvWarning = null; this.processing = false; this.results = [];
  }

  // Returns trimmed string[] if input is non-blank, null if blank (meaning "skip")
  private parsePipe(value: string | undefined): string[] | null {
    if (!value?.trim()) return null;
    return value.split('|').map(s => s.trim()).filter(Boolean);
  }

  private arraysEqual(a: string[], b: string[]): boolean {
    return [...a].sort().join('\x00') === [...b].sort().join('\x00');
  }

  private msg(err: unknown): string {
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      const inner = e['error'];
      if (inner && typeof inner === 'object') {
        const m = (inner as Record<string, unknown>)['message'];
        if (typeof m === 'string') return m;
      }
      if (typeof e['message'] === 'string') return e['message'];
      if (typeof e['status'] === 'number') return `HTTP ${e['status']}`;
    }
    return 'Unknown error';
  }
}
