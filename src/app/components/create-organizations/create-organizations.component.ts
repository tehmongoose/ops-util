import { Component } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

import { CsvService } from '../../services/csv.service';
import { OrganizationService, Organization } from '../../services/organization.service';

interface OrgRow {
  name: string;
  legalName: string;
  tempEfxId: string;
  efxId: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateProvince: string;
  postalCode: string;
  parentOrgId: string;
  parentOrgName: string; // accepted on upload, ignored in API call
  alias: string;
}

type Outcome = 'created' | 'conflict' | 'failed';

interface ResultRow extends OrgRow {
  createdId?: string;
  outcome: Outcome;
  errorMessage?: string;
}

const PREVIEW_COLS = ['name', 'legalName', 'parentOrgId', 'efxId'];
const RESULT_COLS  = ['createdId', 'name', 'parentOrgId', 'outcome', 'errorMessage'];

@Component({
  selector: 'app-create-organizations',
  standalone: true,
  imports: [
    FormsModule,
    MatCardModule, MatButtonModule, MatTableModule, MatProgressBarModule,
    MatFormFieldModule, MatInputModule, MatIconModule,
    MatPaginatorModule, MatProgressSpinnerModule, MatTooltipModule
  ],
  template: `
    <div class="section-container">
      <h2>Create Organizations</h2>
      <p style="color:#555; margin-top:0;">
        Creates each org from the CSV. If a <code>parentOrgId</code> is provided the org
        is created as a child (<code>POST /orgs/&#123;parentOrgId&#125;/children</code>); otherwise
        it is created at the root level (<code>POST /orgs</code>).
        A <strong>409 Conflict</strong> response is treated as "already exists" and counted
        separately — not as a failure.
        <br>
        Note: <code>alias</code> is not a native API field; if provided it is stored in
        <code>externalKeys.alias</code>.
      </p>

      <!-- ── Optional: Search for Parent Orgs ──────────────────────────── -->
      <mat-card class="optional-card">
        <mat-card-header>
          <mat-card-title>
            <button class="collapse-toggle" (click)="searchPanelOpen = !searchPanelOpen">
              <mat-icon class="collapse-icon">{{ searchPanelOpen ? 'expand_less' : 'expand_more' }}</mat-icon>
              <span class="optional-label">Optional</span>
              Pre-fill parent orgs from search
            </button>
          </mat-card-title>
        </mat-card-header>

        @if (searchPanelOpen) {
          <mat-card-content>
            <p style="font-size:0.875rem; color:#5A6478; margin-top:0;">
              Search for parent orgs and select them. Then download a pre-filled template
              with one row per selected parent. You can search multiple times — selections
              persist across searches.
            </p>

            <!-- Search bar -->
            <div class="search-bar">
              <mat-form-field appearance="outline">
                <mat-label>Organization name (prefix)</mat-label>
                <input matInput [(ngModel)]="orgSearchTerm"
                       (keyup.enter)="onOrgSearch()"
                       placeholder="e.g. Acme" />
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
                           [checked]="selectedParents.has(o.id)"
                           (change)="toggleParent(o, $event)" />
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
                              [matTooltip]="copiedId === o.id ? 'Copied!' : 'Copy ID'"
                              (click)="copyId(o.id, $event)">
                        <mat-icon class="copy-icon">
                          {{ copiedId === o.id ? 'check' : 'content_copy' }}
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

            <!-- Selected parent orgs summary -->
            @if (selectedParentsList.length > 0) {
              <div class="selected-parents">
                <span class="selected-parents-label">
                  Selected ({{ selectedParentsList.length }}):
                </span>
                @for (org of selectedParentsList; track org.id) {
                  <span class="parent-chip">
                    {{ org.name }}
                    <button class="chip-remove" (click)="removeParent(org.id)"
                            [matTooltip]="org.id">✕</button>
                  </span>
                }
              </div>
            }

            <div style="margin-top:14px;">
              <button mat-raised-button (click)="downloadParentTemplate()">
                Download Pre-filled Template
                @if (selectedParentsList.length > 0) {
                  ({{ selectedParentsList.length }} parent org{{ selectedParentsList.length === 1 ? '' : 's' }})
                }
              </button>
              @if (selectedParentsList.length === 0) {
                <span style="font-size:0.8rem; color:#5A6478; margin-left:10px;">
                  No parents selected — downloads header-only template.
                </span>
              }
            </div>
          </mat-card-content>
        }
      </mat-card>

      <!-- Step 1 -->
      <mat-card>
        <mat-card-header>
          <mat-card-title><span class="step-label">Step 1</span> Download Template</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p>Required: <code>name</code>. All other fields are optional.</p>
          <button mat-raised-button (click)="downloadTemplate()">
            Download template_create_organizations.csv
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

          @if (rows.length > 0 && schemaErrors.length === 0) {
            <p style="margin:12px 0 4px;">
              <strong>{{ rows.length }}</strong> rows loaded.
              @if (withParent > 0) {
                <span style="color:#555; margin-left:8px;">
                  {{ withParent }} will be created as child orgs.
                </span>
              }
              Preview (first 5):
            </p>
            <table mat-table [dataSource]="previewRows" class="preview-table">
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Name</th>
                <td mat-cell *matCellDef="let r"
                    [class.cell-error]="!r.name?.trim()">
                  {{ r.name || '⚠ empty' }}
                </td>
              </ng-container>
              <ng-container matColumnDef="legalName">
                <th mat-header-cell *matHeaderCellDef>Legal Name</th>
                <td mat-cell *matCellDef="let r">{{ r.legalName }}</td>
              </ng-container>
              <ng-container matColumnDef="parentOrgId">
                <th mat-header-cell *matHeaderCellDef>Parent Org ID</th>
                <td mat-cell *matCellDef="let r">{{ r.parentOrgId || '(root)' }}</td>
              </ng-container>
              <ng-container matColumnDef="efxId">
                <th mat-header-cell *matHeaderCellDef>EFX ID</th>
                <td mat-cell *matCellDef="let r">{{ r.efxId }}</td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="PREVIEW_COLS"></tr>
              <tr mat-row *matRowDef="let r; columns: PREVIEW_COLS;"></tr>
            </table>
          }
        </mat-card-content>
      </mat-card>

      <!-- Step 3 -->
      @if (rows.length > 0 && schemaErrors.length === 0 && invalidCount === 0 && step < 4) {
        <mat-card>
          <mat-card-header>
            <mat-card-title><span class="step-label">Step 3</span> Submit</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            @if (processing) {
              <div class="progress-section">
                <p class="progress-label">{{ progressMessage }}</p>
                <mat-progress-bar mode="determinate" [value]="progressValue"></mat-progress-bar>
              </div>
            } @else {
              <button mat-raised-button color="primary" (click)="onSubmit()">
                Confirm &amp; Create {{ rows.length }} org(s)
              </button>
            }
          </mat-card-content>
        </mat-card>
      }

      @if (rows.length > 0 && invalidCount > 0 && step < 4) {
        <div class="error-banner">
          Submission blocked: {{ invalidCount }} row(s) are missing a required <code>name</code>.
        </div>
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
              <span><span class="stat-label">Created: </span><span class="stat-value stat-ok">{{ countOf('created') }}</span></span>
              <span><span class="stat-label">Already existed (409): </span><span class="stat-value" style="color:#e65100;">{{ countOf('conflict') }}</span></span>
              <span><span class="stat-label">Failed: </span><span class="stat-value" [class.stat-failed]="countOf('failed') > 0">{{ countOf('failed') }}</span></span>
            </div>

            <table mat-table [dataSource]="results" class="results-table">
              <ng-container matColumnDef="createdId">
                <th mat-header-cell *matHeaderCellDef>Created ID</th>
                <td mat-cell *matCellDef="let r">{{ r.createdId || '—' }}</td>
              </ng-container>
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Name</th>
                <td mat-cell *matCellDef="let r">{{ r.name }}</td>
              </ng-container>
              <ng-container matColumnDef="parentOrgId">
                <th mat-header-cell *matHeaderCellDef>Parent</th>
                <td mat-cell *matCellDef="let r">{{ r.parentOrgId || '(root)' }}</td>
              </ng-container>
              <ng-container matColumnDef="outcome">
                <th mat-header-cell *matHeaderCellDef>Outcome</th>
                <td mat-cell *matCellDef="let r"
                    [class.cell-error]="r.outcome === 'failed'"
                    [style.color]="r.outcome === 'created' ? '#2e7d32' : r.outcome === 'conflict' ? '#e65100' : ''">
                  {{ r.outcome === 'conflict' ? 'conflict (already exists)' : r.outcome }}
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
  styles: [`
    code { font-size:0.85rem; background:#f5f5f5; padding:2px 6px; border-radius:3px; }

    /* Optional panel */
    .optional-card { border-left: 4px solid #DDE1E7; }

    .collapse-toggle {
      background: none; border: none; cursor: pointer; padding: 0;
      display: flex; align-items: center; gap: 6px;
      font-size: inherit; font-weight: inherit; color: inherit;
      font-family: inherit;
    }
    .collapse-icon { font-size: 20px; width: 20px; height: 20px; color: #5A6478; }
    .optional-label {
      font-size: 0.68rem; font-weight: 700; text-transform: uppercase;
      letter-spacing: 0.07em; background: #E3F0FF; color: #003087;
      padding: 2px 7px; border-radius: 3px;
    }

    /* Org ID cell */
    .id-cell { display: inline-flex; align-items: center; gap: 4px; vertical-align: middle; }
    .id-text { font-family: monospace; font-size: 0.85rem; line-height: 1; }
    .copy-btn {
      background: none; border: none; cursor: pointer; padding: 2px; margin: 0;
      display: inline-flex; align-items: center; justify-content: center;
      color: #757575; border-radius: 3px; flex-shrink: 0; line-height: 1;
    }
    .copy-btn:hover { color: #1A2A4A; background: rgba(0,0,0,0.06); }
    .copy-icon { font-size: 15px; width: 15px; height: 15px; line-height: 15px; }

    /* Selected parents chips */
    .selected-parents {
      display: flex; flex-wrap: wrap; align-items: center;
      gap: 6px; margin-top: 12px;
    }
    .selected-parents-label {
      font-size: 0.8rem; font-weight: 600; color: #1A2A4A; white-space: nowrap;
    }
    .parent-chip {
      display: inline-flex; align-items: center; gap: 4px;
      background: #E3F0FF; color: #003087;
      padding: 3px 8px 3px 10px; border-radius: 12px;
      font-size: 0.8rem; font-weight: 500;
    }
    .chip-remove {
      background: none; border: none; cursor: pointer; padding: 0;
      color: #003087; font-size: 0.75rem; line-height: 1;
      opacity: 0.7;
    }
    .chip-remove:hover { opacity: 1; }
  `]
})
export class CreateOrganizationsComponent {
  readonly PREVIEW_COLS = PREVIEW_COLS;
  readonly RESULT_COLS  = RESULT_COLS;
  readonly orgCols = ['select', 'name', 'id'];

  // ── Optional parent-org search state ──────────────────────────────────────
  searchPanelOpen  = false;
  orgSearchTerm    = '';
  orgResults:       Organization[] = [];
  orgTotalCount     = 0;
  orgPageSize       = 20;
  orgCurrentPage    = 0;
  orgLoading        = false;
  orgSearched       = false;
  orgError:         string | null = null;
  selectedParents   = new Map<string, Organization>(); // id → org
  copiedId:         string | null = null;

  get selectedParentsList(): Organization[] {
    return Array.from(this.selectedParents.values());
  }

  // ── Upload / process state ────────────────────────────────────────────────
  step = 1;
  rows: OrgRow[] = [];
  previewRows: OrgRow[] = [];
  schemaErrors: string[] = [];
  invalidCount = 0;
  withParent = 0;

  processing = false;
  progressMessage = '';
  progressValue = 0;

  results: ResultRow[] = [];
  get failures() { return this.results.filter(r => r.outcome === 'failed'); }

  constructor(private csvService: CsvService, private orgService: OrganizationService) {}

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

  toggleParent(org: Organization, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const next = new Map(this.selectedParents);
    if (checked) next.set(org.id, org); else next.delete(org.id);
    this.selectedParents = next;
  }

  removeParent(id: string): void {
    const next = new Map(this.selectedParents);
    next.delete(id);
    this.selectedParents = next;
  }

  copyId(id: string, event: Event): void {
    event.stopPropagation();
    navigator.clipboard.writeText(id).then(() => {
      this.copiedId = id;
      setTimeout(() => { if (this.copiedId === id) this.copiedId = null; }, 2000);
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
          this.orgError   = this.extractMsg(err);
          this.orgLoading = false;
          this.orgSearched = true;
        }
      });
  }

  // ── Template downloads ─────────────────────────────────────────────────────
  downloadTemplate(): void {
    // Blank template — all columns, no data rows
    this.csvService.downloadTemplate('template_create_organizations.csv',
      ['parentOrgId', 'parentOrgName', 'name', 'legalName', 'tempEfxId', 'efxId',
       'addressLine1', 'addressLine2', 'city', 'stateProvince', 'postalCode', 'alias']);
  }

  downloadParentTemplate(): void {
    const parents = this.selectedParentsList;
    if (parents.length === 0) {
      // Header-only when nothing selected
      this.csvService.downloadTemplate('template_create_organizations.csv',
        ['parentOrgId', 'parentOrgName', 'name', 'legalName', 'tempEfxId', 'efxId',
         'addressLine1', 'addressLine2', 'city', 'stateProvince', 'postalCode', 'alias']);
      return;
    }
    const rows = parents.map(p => ({
      parentOrgId:   p.id,
      parentOrgName: p.name,
      name:          '',
      legalName:     '',
      tempEfxId:     '',
      efxId:         '',
      addressLine1:  '',
      addressLine2:  '',
      city:          '',
      stateProvince: '',
      postalCode:    '',
      alias:         ''
    }));
    this.csvService.download('template_create_organizations.csv', rows);
  }

  // ── Upload ─────────────────────────────────────────────────────────────────
  async onFileSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.rows = []; this.schemaErrors = []; this.step = 1;

    const { data, errors } = await this.csvService.parseCsv<OrgRow>(file);
    if (errors.length) { this.schemaErrors = errors.map(e => `Parse error row ${e.row}: ${e.message}`); return; }
    if (!data.length) { this.schemaErrors = ['File is empty.']; return; }

    if (!Object.keys(data[0]).includes('name')) {
      this.schemaErrors = ['Missing required column: name']; return;
    }

    this.rows = data;
    this.invalidCount = data.filter(r => !r.name?.trim()).length;
    this.withParent   = data.filter(r => r.parentOrgId?.trim()).length;
    this.previewRows  = data.slice(0, 5);
    this.step = 2;
  }

  // ── Submit ─────────────────────────────────────────────────────────────────
  async onSubmit(): Promise<void> {
    this.processing = true;
    this.step = 3;
    this.results = [];

    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i];
      this.progressMessage = `Processing row ${i + 1} of ${this.rows.length}: ${row.name}`;
      this.progressValue = ((i + 1) / this.rows.length) * 100;

      const payload = this.buildPayload(row);

      try {
        let response: Record<string, unknown>;
        if (row.parentOrgId?.trim()) {
          response = await firstValueFrom(this.orgService.createChildOrganization(row.parentOrgId.trim(), payload)) as Record<string, unknown>;
        } else {
          response = await firstValueFrom(this.orgService.createOrganization(payload)) as Record<string, unknown>;
        }
        const createdId = (response?.['id'] ?? response?.['orgId'] ?? '') as string;
        this.results.push({ ...row, outcome: 'created', createdId: createdId || undefined });
      } catch (err) {
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.results.push({ ...row, outcome: 'conflict', errorMessage: 'Organization already exists.' });
        } else {
          this.results.push({ ...row, outcome: 'failed', errorMessage: this.msg(err) });
        }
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
    this.csvService.download(`failures_create_orgs_${ts}.csv`,
      this.failures as unknown as Record<string, unknown>[]);
  }

  reset(): void {
    this.step = 1; this.rows = []; this.previewRows = [];
    this.schemaErrors = []; this.invalidCount = 0; this.withParent = 0;
    this.processing = false; this.results = [];
  }

  private buildPayload(row: OrgRow): Record<string, unknown> {
    const p: Record<string, unknown> = {};
    if (row.name?.trim())      p['name']      = row.name.trim();
    if (row.legalName?.trim()) p['legalName'] = row.legalName.trim();
    if (row.tempEfxId?.trim()) p['tempEfxId'] = row.tempEfxId.trim();
    if (row.efxId?.trim())     p['efxId']     = row.efxId.trim();

    const hasAddress = row.addressLine1?.trim() || row.addressLine2?.trim() ||
                       row.city?.trim() || row.stateProvince?.trim() || row.postalCode?.trim();
    if (hasAddress) {
      const addr: Record<string, string> = {};
      if (row.addressLine1?.trim())  addr['addressLine1']  = row.addressLine1.trim();
      if (row.addressLine2?.trim())  addr['addressLine2']  = row.addressLine2.trim();
      if (row.city?.trim())          addr['city']          = row.city.trim();
      if (row.stateProvince?.trim()) addr['stateProvince'] = row.stateProvince.trim();
      if (row.postalCode?.trim())    addr['postalCode']    = row.postalCode.trim();
      p['address'] = [{ type: 'ORG', address: addr }];
    }

    if (row.alias?.trim()) {
      p['externalKeys'] = { alias: row.alias.trim() };
    }
    return p;
    // parentOrgName is intentionally excluded — it's a display hint only
  }

  private extractMsg(err: unknown): string {
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      if (e['error'] && typeof e['error'] === 'object') {
        const m = (e['error'] as Record<string, unknown>)['message'];
        if (typeof m === 'string') return m;
      }
      if (typeof e['message'] === 'string') return e['message'];
    }
    return 'Search failed';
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
