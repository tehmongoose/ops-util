import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCardModule } from '@angular/material/card';
import { MatTooltipModule } from '@angular/material/tooltip';

import { OrganizationService, Organization } from '../../services/organization.service';
import { CsvService } from '../../services/csv.service';

type RowStatus = 'pending' | 'success' | 'failed';

interface CsvRow {
  orgId:           string;
  orgName?:        string;
  userId:          string;
  username?:       string;
  email?:          string;
  firstName?:      string;
  lastName?:       string;
  defaultLanguage?: string;
  roles?:          string; // pipe-delimited
  federated?:      string;
  groups?:         string; // pipe-delimited
  [key: string]: string | undefined;
}

interface ResultRow {
  rowNum:    number;
  orgId:     string;
  orgName:   string;
  userId:    string;
  username:  string;
  email:     string;
  rowStatus: RowStatus;
  detail:    string;
}

const RESULT_COLS = ['rowNum', 'orgId', 'orgName', 'userId', 'username', 'email', 'rowStatus', 'detail'];

@Component({
  selector: 'app-add-users-to-org',
  standalone: true,
  imports: [
    FormsModule,
    MatFormFieldModule, MatInputModule,
    MatButtonModule, MatIconModule,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatCardModule,
    MatTooltipModule
  ],
  template: `
    <div class="section-container">
      <h2>Add Users to Organizations</h2>

      <!-- ── Optional: Pre-fill from Org Search ──────────────────────────── -->
      <mat-card class="optional-card">
        <mat-card-header>
          <mat-card-title>
            <button class="collapse-toggle" (click)="searchPanelOpen = !searchPanelOpen">
              <mat-icon class="collapse-icon">{{ searchPanelOpen ? 'expand_less' : 'expand_more' }}</mat-icon>
              <span class="optional-label">Optional</span>
              Pre-fill template from org search
            </button>
          </mat-card-title>
        </mat-card-header>

        @if (searchPanelOpen) {
          <mat-card-content>
            <p style="font-size:0.875rem; color:#5A6478; margin-top:0;">
              Search for target orgs and select them. Then download a pre-filled template with
              one row per selected org. You can search multiple times — selections persist.
            </p>

            <div class="search-bar">
              <mat-form-field appearance="outline">
                <mat-label>Organization name (prefix)</mat-label>
                <input matInput [(ngModel)]="orgSearchTerm"
                       (keyup.enter)="onOrgSearch()" placeholder="e.g. Acme" />
              </mat-form-field>
              <button mat-raised-button color="primary"
                      (click)="onOrgSearch()"
                      [disabled]="!orgSearchTerm.trim() || orgLoading">
                Search
              </button>
            </div>

            @if (orgError) { <div class="error-banner">{{ orgError }}</div> }

            @if (orgLoading) {
              <div style="margin:12px 0;"><mat-spinner diameter="32"></mat-spinner></div>
            }

            @if (!orgLoading && orgResults.length > 0) {
              <table mat-table [dataSource]="orgResults" class="results-table">
                <ng-container matColumnDef="select">
                  <th mat-header-cell *matHeaderCellDef></th>
                  <td mat-cell *matCellDef="let o">
                    <input type="checkbox"
                           [checked]="selectedOrgs.has(o.id)"
                           (change)="toggleOrg(o, $event)" />
                  </td>
                </ng-container>
                <ng-container matColumnDef="name">
                  <th mat-header-cell *matHeaderCellDef>Org Name</th>
                  <td mat-cell *matCellDef="let o">{{ o.name }}</td>
                </ng-container>
                <ng-container matColumnDef="id">
                  <th mat-header-cell *matHeaderCellDef>Org ID</th>
                  <td mat-cell *matCellDef="let o">
                    <div class="id-cell">
                      <span class="id-text">{{ o.id }}</span>
                      <button class="copy-btn"
                              [matTooltip]="copiedOrgId === o.id ? 'Copied!' : 'Copy ID'"
                              (click)="copyOrgId(o.id, $event)">
                        <mat-icon class="copy-icon">
                          {{ copiedOrgId === o.id ? 'check' : 'content_copy' }}
                        </mat-icon>
                      </button>
                    </div>
                  </td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="orgCols"></tr>
                <tr mat-row *matRowDef="let r; columns: orgCols;"></tr>
              </table>

              <mat-paginator
                [length]="orgTotalCount"
                [pageSize]="orgPageSize"
                [pageSizeOptions]="[10, 20, 50]"
                (page)="onOrgPageChange($event)">
              </mat-paginator>
            }

            @if (!orgLoading && orgSearched && orgResults.length === 0) {
              <p style="color:#666; margin-top:8px;">No organizations found.</p>
            }

            @if (selectedOrgsList.length > 0) {
              <div class="selected-orgs">
                <span class="selected-orgs-label">Selected ({{ selectedOrgsList.length }}):</span>
                @for (org of selectedOrgsList; track org.id) {
                  <span class="org-chip">
                    {{ org.name }}
                    <button class="chip-remove" (click)="removeOrg(org.id)"
                            [matTooltip]="org.id">✕</button>
                  </span>
                }
              </div>
            }

            <div style="margin-top:14px;">
              <button mat-raised-button (click)="downloadTemplate()">
                Download Template
                @if (selectedOrgsList.length > 0) {
                  ({{ selectedOrgsList.length }} org{{ selectedOrgsList.length === 1 ? '' : 's' }} pre-filled)
                }
              </button>
              @if (selectedOrgsList.length === 0) {
                <span style="font-size:0.8rem; color:#5A6478; margin-left:10px;">
                  No orgs selected — downloads header-only template.
                </span>
              }
            </div>
          </mat-card-content>
        }
      </mat-card>

      <!-- ── Step 1: Upload & Process ─────────────────────────────────────── -->
      <mat-card>
        <mat-card-header>
          <mat-card-title><span class="step-label">Step 1</span> Upload &amp; Process</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p style="font-size:0.875rem; color:#5A6478; margin-top:0;">
            Required columns: <code>orgId</code>, <code>userId</code>.
            <code>orgName</code> is reference-only and ignored on upload.
            <code>roles</code> and <code>groups</code> use <code>|</code> as delimiter
            (e.g. <code>external-administrator|user</code>).
          </p>

          <div class="file-input-wrapper">
            <label>Select CSV file:</label>
            <input type="file" accept=".csv"
                   [disabled]="processing || confirmed"
                   (change)="onFileSelected($event)" />
          </div>

          @if (uploadErrors.length > 0) {
            <div class="error-banner">
              <strong>Fix and re-upload:</strong>
              <ul>@for (e of uploadErrors; track e) { <li>{{ e }}</li> }</ul>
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

          @if (csvRows.length > 0 && uploadErrors.length === 0 && !confirmed && !csvWarning) {
            <div class="confirm-block">
              <p class="confirm-message">
                You are about to add users across
                <strong>{{ uniqueOrgCount }}</strong> org{{ uniqueOrgCount === 1 ? '' : 's' }}
                (<strong>{{ csvRows.length }}</strong> row{{ csvRows.length === 1 ? '' : 's' }} total).
                Proceed?
              </p>
              <button mat-raised-button color="primary" (click)="onConfirm()">
                Confirm &amp; Add {{ csvRows.length }} row{{ csvRows.length === 1 ? '' : 's' }}
              </button>
              <button mat-button style="margin-left:8px;" (click)="clearUpload()">Cancel</button>
            </div>
          }
        </mat-card-content>
      </mat-card>

      <!-- ── Step 2: Results ────────────────────────────────────────────────── -->
      @if (confirmed) {
        <mat-card>
          <mat-card-header>
            <mat-card-title>
              <span class="step-label">Step 2</span> Results
              @if (!done) { <span class="processing-badge">Processing…</span> }
            </mat-card-title>
          </mat-card-header>
          <mat-card-content>

            <div class="running-summary">
              <span>Completed: <strong>{{ completedCount }}/{{ results.length }}</strong></span>
              <span class="stat-ok">Succeeded: <strong>{{ succeededCount }}</strong></span>
              <span class="stat-failed-label">Failed: <strong>{{ failedCount }}</strong></span>
            </div>

            @if (done) {
              <button mat-raised-button style="margin-bottom:12px;" (click)="exportResults()">
                Export Results CSV
              </button>
            }

            <table mat-table [dataSource]="results" class="results-table">
              <ng-container matColumnDef="rowNum">
                <th mat-header-cell *matHeaderCellDef>#</th>
                <td mat-cell *matCellDef="let r" style="color:#5A6478; width:40px;">{{ r.rowNum }}</td>
              </ng-container>
              <ng-container matColumnDef="orgId">
                <th mat-header-cell *matHeaderCellDef>Org ID</th>
                <td mat-cell *matCellDef="let r" style="font-family:monospace; font-size:0.82rem;">{{ r.orgId }}</td>
              </ng-container>
              <ng-container matColumnDef="orgName">
                <th mat-header-cell *matHeaderCellDef>Org Name</th>
                <td mat-cell *matCellDef="let r">{{ r.orgName }}</td>
              </ng-container>
              <ng-container matColumnDef="userId">
                <th mat-header-cell *matHeaderCellDef>User ID</th>
                <td mat-cell *matCellDef="let r" style="font-family:monospace; font-size:0.82rem;">{{ r.userId }}</td>
              </ng-container>
              <ng-container matColumnDef="username">
                <th mat-header-cell *matHeaderCellDef>Username</th>
                <td mat-cell *matCellDef="let r">{{ r.username }}</td>
              </ng-container>
              <ng-container matColumnDef="email">
                <th mat-header-cell *matHeaderCellDef>Email</th>
                <td mat-cell *matCellDef="let r">{{ r.email }}</td>
              </ng-container>
              <ng-container matColumnDef="rowStatus">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let r" style="white-space:nowrap;">
                  @if (r.rowStatus === 'pending') { <span class="status-pending">⏳ Pending</span> }
                  @if (r.rowStatus === 'success') { <span class="status-success">✅ Success</span> }
                  @if (r.rowStatus === 'failed')  { <span class="status-failed">❌ Failed</span> }
                </td>
              </ng-container>
              <ng-container matColumnDef="detail">
                <th mat-header-cell *matHeaderCellDef>Detail</th>
                <td mat-cell *matCellDef="let r" class="cell-error">{{ r.detail }}</td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="RESULT_COLS"></tr>
              <tr mat-row *matRowDef="let r; columns: RESULT_COLS;"></tr>
            </table>

            <div style="margin-top:16px;">
              <button mat-button (click)="reset()" [disabled]="processing">Start Over</button>
            </div>
          </mat-card-content>
        </mat-card>
      }
    </div>
  `,
  styles: [`
    code { font-size: 0.85rem; background: #f5f5f5; padding: 2px 6px; border-radius: 3px; }

    .optional-card { border-left: 4px solid #9E9E9E; }

    .collapse-toggle {
      background: none; border: none; cursor: pointer; padding: 0;
      display: flex; align-items: center; gap: 6px;
      font-size: inherit; font-weight: inherit; color: inherit;
    }
    .collapse-icon { font-size: 20px; width: 20px; height: 20px; color: #5A6478; }
    .optional-label {
      font-size: 0.68rem; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.07em; padding: 2px 8px; border-radius: 3px;
      background: #EEEEEE; color: #616161;
    }

    .id-cell { display: inline-flex; align-items: center; gap: 4px; vertical-align: middle; }
    .id-text { font-family: monospace; font-size: 0.85rem; line-height: 1; }
    .copy-btn {
      background: none; border: none; cursor: pointer; padding: 2px; margin: 0;
      display: inline-flex; align-items: center; justify-content: center;
      color: #757575; border-radius: 3px; flex-shrink: 0; line-height: 1;
    }
    .copy-btn:hover { color: #1A2A4A; background: rgba(0,0,0,0.06); }
    .copy-icon { font-size: 15px; width: 15px; height: 15px; line-height: 15px; }

    .selected-orgs {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
      margin-top: 14px; padding: 10px 12px;
      background: #f0f4ff; border: 1px solid #c5cae9; border-radius: 4px;
    }
    .selected-orgs-label { font-size: 0.8rem; font-weight: 600; color: #1A2A4A; }
    .org-chip {
      display: inline-flex; align-items: center; gap: 4px;
      background: #fff; border: 1px solid #9FA8DA;
      border-radius: 12px; padding: 2px 10px;
      font-size: 0.8rem; color: #1A2A4A;
    }
    .chip-remove {
      background: none; border: none; cursor: pointer; padding: 0;
      font-size: 0.75rem; color: #9FA8DA; line-height: 1;
    }
    .chip-remove:hover { color: #C8102E; }

    .confirm-block { margin-top: 16px; }
    .confirm-message { font-size: 1rem; color: #1A2A4A; margin: 0 0 12px; }

    .processing-badge {
      font-size: 0.75rem; font-weight: 600;
      background: #FFF3E0; color: #E65100;
      padding: 2px 8px; border-radius: 10px;
      margin-left: 10px; vertical-align: middle;
    }

    .running-summary {
      display: flex; gap: 24px; font-size: 0.9rem; color: #333; margin-bottom: 14px;
    }
    .stat-ok { color: #2e7d32; }
    .stat-failed-label { color: #c62828; }

    .status-pending { color: #5A6478; }
    .status-success { color: #2e7d32; }
    .status-failed  { color: #c62828; }
  `]
})
export class AddUsersToOrgComponent {
  readonly RESULT_COLS = RESULT_COLS;

  // ── Org search state ──────────────────────────────────────────────────────
  searchPanelOpen = false;
  orgSearchTerm   = '';
  orgResults:     Organization[] = [];
  orgTotalCount   = 0;
  orgPageSize     = 20;
  orgCurrentPage  = 0;
  orgLoading      = false;
  orgSearched     = false;
  orgError:       string | null = null;
  selectedOrgs    = new Map<string, Organization>();
  copiedOrgId:    string | null = null;
  readonly orgCols = ['select', 'name', 'id'];

  get selectedOrgsList(): Organization[] { return Array.from(this.selectedOrgs.values()); }

  // ── Upload / process state ────────────────────────────────────────────────
  csvRows:       CsvRow[] = [];
  uploadErrors:  string[] = [];
  csvWarning:    string | null = null;
  confirmed      = false;
  processing     = false;
  done           = false;

  results:        ResultRow[] = [];
  completedCount  = 0;
  succeededCount  = 0;
  failedCount     = 0;

  get uniqueOrgCount(): number { return new Set(this.csvRows.map(r => r.orgId)).size; }

  constructor(
    private orgService: OrganizationService,
    private csvService: CsvService
  ) {}

  // ── Org search ─────────────────────────────────────────────────────────────
  onOrgSearch(): void {
    if (!this.orgSearchTerm.trim()) return;
    this.orgCurrentPage = 0;
    this.orgError = null;
    this.fetchOrgs();
  }

  onOrgPageChange(event: PageEvent): void {
    this.orgCurrentPage = event.pageIndex;
    this.orgPageSize    = event.pageSize;
    this.fetchOrgs();
  }

  toggleOrg(org: Organization, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = new Map(this.selectedOrgs);
    if (checked) { next.set(org.id, org); } else { next.delete(org.id); }
    this.selectedOrgs = next;
  }

  removeOrg(id: string): void {
    const next = new Map(this.selectedOrgs);
    next.delete(id);
    this.selectedOrgs = next;
  }

  copyOrgId(id: string, event: Event): void {
    event.stopPropagation();
    navigator.clipboard.writeText(id).then(() => {
      this.copiedOrgId = id;
      setTimeout(() => { if (this.copiedOrgId === id) this.copiedOrgId = null; }, 2000);
    });
  }

  private fetchOrgs(): void {
    this.orgLoading = true;
    this.orgService.searchOrganizations(this.orgSearchTerm, this.orgCurrentPage, this.orgPageSize)
      .subscribe({
        next: res => {
          this.orgResults    = res.organizations;
          this.orgTotalCount = res.totalCount;
          this.orgLoading    = false;
          this.orgSearched   = true;
        },
        error: err => {
          this.orgError    = this.extractMsg(err, 'Search failed');
          this.orgLoading  = false;
          this.orgSearched = true;
        }
      });
  }

  // ── Template download ──────────────────────────────────────────────────────
  downloadTemplate(): void {
    const headers = ['orgId', 'orgName', 'userId', 'username', 'email',
                     'firstName', 'lastName', 'defaultLanguage', 'roles', 'federated', 'groups'];
    if (this.selectedOrgsList.length === 0) {
      this.csvService.downloadTemplate('template_add_users_to_org.csv', headers);
      return;
    }
    const rows = this.selectedOrgsList.map(org => ({
      orgId: org.id, orgName: org.name,
      userId: '', username: '', email: '',
      firstName: '', lastName: '', defaultLanguage: '',
      roles: '', federated: '', groups: ''
    }));
    this.csvService.download('template_add_users_to_org.csv', rows);
  }

  // ── Upload ─────────────────────────────────────────────────────────────────
  async onFileSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.csvRows = []; this.uploadErrors = []; this.csvWarning = null;

    const sizeError = this.csvService.checkFileSize(file);
    if (sizeError) { this.uploadErrors = [sizeError]; return; }

    const { data, errors } = await this.csvService.parseCsv<CsvRow>(file);
    if (errors.length) {
      this.uploadErrors = errors.map(e => `Parse error row ${e.row}: ${e.message}`); return;
    }
    if (!data.length) { this.uploadErrors = ['File is empty.']; return; }

    const cols = Object.keys(data[0]);
    const missing: string[] = [];
    if (!cols.includes('orgId'))  missing.push('orgId');
    if (!cols.includes('userId')) missing.push('userId');
    if (missing.length) { this.uploadErrors = [`Missing required column(s): ${missing.join(', ')}`]; return; }

    const rowErrors: string[] = [];
    data.forEach((r, i) => {
      if (!r.orgId?.trim())  rowErrors.push(`Row ${i + 2}: orgId is empty.`);
      if (!r.userId?.trim()) rowErrors.push(`Row ${i + 2}: userId is empty.`);
    });
    if (rowErrors.length) { this.uploadErrors = rowErrors; return; }

    const rowCheck = this.csvService.checkRowCount(data.length);
    if (rowCheck.error) { this.uploadErrors = [rowCheck.error]; return; }

    this.csvRows = data;
    if (rowCheck.warning) { this.csvWarning = rowCheck.warning; }
  }

  clearUpload(): void { this.csvRows = []; this.uploadErrors = []; this.csvWarning = null; }
  acknowledgeWarning(): void { this.csvWarning = null; }
  cancelWarning(): void { this.csvWarning = null; this.clearUpload(); }

  // ── Process ────────────────────────────────────────────────────────────────
  async onConfirm(): Promise<void> {
    this.confirmed      = true;
    this.processing     = true;
    this.done           = false;
    this.completedCount = 0;
    this.succeededCount = 0;
    this.failedCount    = 0;

    this.results = this.csvRows.map((row, i) => ({
      rowNum:    i + 1,
      orgId:     row.orgId.trim(),
      orgName:   row.orgName   ?? '',
      userId:    row.userId.trim(),
      username:  row.username  ?? '',
      email:     row.email     ?? '',
      rowStatus: 'pending',
      detail:    ''
    }));

    for (let i = 0; i < this.csvRows.length; i++) {
      const row    = this.csvRows[i];
      const orgId  = row.orgId.trim();
      const userId = row.userId.trim();

      const payload: { roles?: string[]; groups?: string[] } = {};
      const roles  = this.parsePipe(row.roles);
      const groups = this.parsePipe(row.groups);
      if (roles)  payload.roles  = roles;
      if (groups) payload.groups = groups;

      try {
        await firstValueFrom(this.orgService.addExistingUserToOrg(orgId, userId, payload));
        this.results[i] = { ...this.results[i], rowStatus: 'success' };
        this.succeededCount++;
      } catch (err) {
        this.results[i] = { ...this.results[i], rowStatus: 'failed', detail: this.extractDetail(err) };
        this.failedCount++;
      }
      this.completedCount++;
      this.results = [...this.results];
    }

    this.processing = false;
    this.done = true;
  }

  exportResults(): void {
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    this.csvService.download(`add-users-to-org-results-${ts}.csv`,
      this.results.map(r => ({
        row:      r.rowNum,
        orgId:    r.orgId,
        orgName:  r.orgName,
        userId:   r.userId,
        username: r.username,
        email:    r.email,
        status:   r.rowStatus === 'success' ? 'Success' : 'Failed',
        detail:   r.detail
      }))
    );
  }

  reset(): void {
    this.csvRows       = [];
    this.uploadErrors  = [];
    this.csvWarning    = null;
    this.confirmed     = false;
    this.processing    = false;
    this.done          = false;
    this.results       = [];
    this.completedCount = 0;
    this.succeededCount = 0;
    this.failedCount    = 0;
  }

  private parsePipe(value: string | undefined): string[] | null {
    if (!value?.trim()) return null;
    return value.split('|').map(s => s.trim()).filter(Boolean);
  }

  private extractMsg(err: unknown, fallback: string): string {
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      if (e['error'] && typeof e['error'] === 'object') {
        const m = (e['error'] as Record<string, unknown>)['message'];
        if (typeof m === 'string') return m;
      }
      if (typeof e['message'] === 'string') return e['message'];
    }
    return fallback;
  }

  private extractDetail(err: unknown): string {
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      const status = e['status'] as number | undefined;
      const inner  = e['error'];
      let message  = '';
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
