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
import { MatCheckboxModule, MatCheckboxChange } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';

import { OrganizationService, Organization } from '../../services/organization.service';
import { GroupService, Group } from '../../services/group.service';
import { CsvService } from '../../services/csv.service';

type RowStatus = 'pending' | 'success' | 'failed';

interface CsvRow {
  userId: string;
  groupId: string;
  orgId?: string;
  groupName?: string;
  userEmail?: string;
  [key: string]: string | undefined;
}

interface ResultRow {
  rowNum:    number;
  userId:    string;
  userEmail: string;
  groupId:   string;
  groupName: string;
  rowStatus: RowStatus;
  detail:    string;
}

@Component({
  selector: 'app-add-users-to-groups',
  standalone: true,
  imports: [
    FormsModule,
    MatFormFieldModule, MatInputModule,
    MatButtonModule, MatIconModule,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatCardModule,
    MatCheckboxModule,
    MatTooltipModule
  ],
  template: `
    <div class="section-container">
      <h2>Add Users to Groups</h2>

      <!-- ── 1. Org Search ─────────────────────────────────────────────── -->
      <mat-card>
        <mat-card-header>
          <mat-card-title><span class="step-label">Step 1</span> Search Organization</mat-card-title>
        </mat-card-header>
        <mat-card-content>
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
            <div style="margin: 12px 0;"><mat-spinner diameter="36"></mat-spinner></div>
          }

          @if (!orgLoading && orgResults.length > 0) {
            <table mat-table [dataSource]="orgResults" class="results-table">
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
                            (click)="copyId(o.id, $event)">
                      <mat-icon class="copy-icon">
                        {{ copiedOrgId === o.id ? 'check' : 'content_copy' }}
                      </mat-icon>
                    </button>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef></th>
                <td mat-cell *matCellDef="let o">
                  <button mat-button color="primary" (click)="selectOrg(o)">Select</button>
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="orgCols"></tr>
              <tr mat-row *matRowDef="let r; columns: orgCols;"
                  [class.selected-row]="selectedOrg?.id === r.id"></tr>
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
        </mat-card-content>
      </mat-card>

      <!-- ── 2. Group Search ───────────────────────────────────────────── -->
      @if (selectedOrg) {
        <mat-card>
          <mat-card-header>
            <mat-card-title><span class="step-label">Step 2</span> Select Groups</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="selected-org-summary">
              <p><strong>Org:</strong> {{ selectedOrg.name }}
                 <span style="font-family:monospace; font-size:0.85rem; color:#5A6478; margin-left:8px;">{{ selectedOrg.id }}</span>
              </p>
            </div>

            <div class="search-bar" style="margin-top:12px;">
              <mat-form-field appearance="outline">
                <mat-label>Search groups by name</mat-label>
                <input matInput [(ngModel)]="groupSearchTerm"
                       (keyup.enter)="onGroupSearch()" placeholder="e.g. Admins" />
              </mat-form-field>
              <button mat-raised-button color="primary"
                      (click)="onGroupSearch()"
                      [disabled]="groupLoading">
                Search
              </button>
              <button mat-button (click)="onGroupSearch()" [disabled]="groupLoading"
                      style="margin-left:-4px;">
                Show All
              </button>
            </div>

            @if (groupError) { <div class="error-banner">{{ groupError }}</div> }

            @if (groupLoading) {
              <div style="margin:12px 0;"><mat-spinner diameter="30"></mat-spinner></div>
            }

            @if (!groupLoading && groupResults.length > 0) {
              <p class="selection-count">
                Selected: <strong>{{ selectedGroupIds.size }}</strong> group{{ selectedGroupIds.size === 1 ? '' : 's' }}
              </p>
              <table mat-table [dataSource]="groupResults" class="results-table">
                <ng-container matColumnDef="select">
                  <th mat-header-cell *matHeaderCellDef>
                    <mat-checkbox
                      [checked]="allGroupsSelected()"
                      [indeterminate]="someGroupsSelected()"
                      (change)="toggleAllGroups($event)">
                    </mat-checkbox>
                  </th>
                  <td mat-cell *matCellDef="let g">
                    <mat-checkbox
                      [checked]="selectedGroupIds.has(g.id)"
                      (change)="toggleGroup(g.id, $event)">
                    </mat-checkbox>
                  </td>
                </ng-container>
                <ng-container matColumnDef="name">
                  <th mat-header-cell *matHeaderCellDef>Group Name</th>
                  <td mat-cell *matCellDef="let g">{{ g.name }}</td>
                </ng-container>
                <ng-container matColumnDef="id">
                  <th mat-header-cell *matHeaderCellDef>Group ID</th>
                  <td mat-cell *matCellDef="let g">
                    <div class="id-cell">
                      <span class="id-text">{{ g.id }}</span>
                      <button class="copy-btn"
                              [matTooltip]="copiedGroupId === g.id ? 'Copied!' : 'Copy ID'"
                              (click)="copyGroupId(g.id, $event)">
                        <mat-icon class="copy-icon">
                          {{ copiedGroupId === g.id ? 'check' : 'content_copy' }}
                        </mat-icon>
                      </button>
                    </div>
                  </td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="groupCols"></tr>
                <tr mat-row *matRowDef="let r; columns: groupCols;"
                    [class.selected-row]="selectedGroupIds.has(r.id)"
                    (click)="toggleGroupRow(r.id)">
                </tr>
              </table>
            }

            @if (!groupLoading && groupSearched && groupResults.length === 0) {
              <p style="color:#666; margin-top:8px;">No groups found.</p>
            }
          </mat-card-content>
        </mat-card>
      }

      <!-- ── 3. Template Download + Upload ─────────────────────────────── -->
      @if (selectedGroupIds.size > 0) {
        <mat-card>
          <mat-card-header>
            <mat-card-title><span class="step-label">Step 3</span> Download Template</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <p style="font-size:0.875rem; color:#5A6478; margin-top:0;">
              Pre-filled with one row per selected group. Add <code>userId</code> (and optionally
              <code>userEmail</code>) for each user you want to add. Duplicate rows across groups as needed.
            </p>
            <button mat-raised-button (click)="downloadTemplate()">
              Download template_add_users_to_groups.csv
              ({{ selectedGroupIds.size }} group{{ selectedGroupIds.size === 1 ? '' : 's' }})
            </button>
          </mat-card-content>
        </mat-card>

        <!-- ── 4. Upload & Process ──────────────────────────────────────── -->
        <mat-card>
          <mat-card-header>
            <mat-card-title><span class="step-label">Step 4</span> Upload &amp; Process</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="file-input-wrapper">
              <label>Select completed CSV:</label>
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
                  You are about to add
                  <strong>{{ csvRows.length }}</strong> user{{ csvRows.length === 1 ? '' : 's' }}
                  across <strong>{{ uniqueGroupCount }}</strong> group{{ uniqueGroupCount === 1 ? '' : 's' }}.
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
      }

      <!-- ── 5. Results ─────────────────────────────────────────────────── -->
      @if (confirmed) {
        <mat-card>
          <mat-card-header>
            <mat-card-title>
              <span class="step-label">Step 5</span> Results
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
              <ng-container matColumnDef="userId">
                <th mat-header-cell *matHeaderCellDef>User ID</th>
                <td mat-cell *matCellDef="let r" style="font-family:monospace; font-size:0.82rem;">{{ r.userId }}</td>
              </ng-container>
              @if (hasUserEmail) {
                <ng-container matColumnDef="userEmail">
                  <th mat-header-cell *matHeaderCellDef>User Email</th>
                  <td mat-cell *matCellDef="let r">{{ r.userEmail }}</td>
                </ng-container>
              }
              <ng-container matColumnDef="groupId">
                <th mat-header-cell *matHeaderCellDef>Group ID</th>
                <td mat-cell *matCellDef="let r" style="font-family:monospace; font-size:0.82rem;">{{ r.groupId }}</td>
              </ng-container>
              @if (hasGroupName) {
                <ng-container matColumnDef="groupName">
                  <th mat-header-cell *matHeaderCellDef>Group Name</th>
                  <td mat-cell *matCellDef="let r">{{ r.groupName }}</td>
                </ng-container>
              }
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
              <tr mat-header-row *matHeaderRowDef="resultCols"></tr>
              <tr mat-row *matRowDef="let r; columns: resultCols;"></tr>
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

    .selected-row td { background: #e3f2fd; }
    mat-card-actions { padding: 8px 16px 16px; }

    .id-cell { display: inline-flex; align-items: center; gap: 4px; vertical-align: middle; }
    .id-text { font-family: monospace; font-size: 0.85rem; line-height: 1; }
    .copy-btn {
      background: none; border: none; cursor: pointer; padding: 2px; margin: 0;
      display: inline-flex; align-items: center; justify-content: center;
      color: #757575; border-radius: 3px; flex-shrink: 0; line-height: 1;
    }
    .copy-btn:hover { color: #1A2A4A; background: rgba(0,0,0,0.06); }
    .copy-icon { font-size: 15px; width: 15px; height: 15px; line-height: 15px; }

    .selection-count {
      font-size: 0.875rem;
      color: #1A2A4A;
      font-weight: 600;
      margin: 8px 0 4px;
    }

    .confirm-block { margin-top: 16px; }
    .confirm-message { font-size: 1rem; color: #1A2A4A; margin: 0 0 12px; }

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

    .status-pending { color: #5A6478; }
    .status-success { color: #2e7d32; }
    .status-failed  { color: #c62828; }
  `]
})
export class AddUsersToGroupsComponent {

  // ── Org search state ──────────────────────────────────────────────────────
  orgSearchTerm = '';
  orgResults:    Organization[] = [];
  orgTotalCount  = 0;
  orgPageSize    = 20;
  orgCurrentPage = 0;
  orgLoading     = false;
  orgSearched    = false;
  orgError:      string | null = null;
  selectedOrg:   Organization | null = null;
  copiedOrgId:   string | null = null;
  readonly orgCols = ['name', 'id', 'actions'];

  // ── Group search state ────────────────────────────────────────────────────
  groupSearchTerm = '';
  groupResults:    Group[] = [];
  groupLoading     = false;
  groupSearched    = false;
  groupError:      string | null = null;
  selectedGroupIds = new Set<string>();
  copiedGroupId:   string | null = null;
  readonly groupCols = ['select', 'name', 'id'];

  // ── Upload / process state ────────────────────────────────────────────────
  csvRows:       CsvRow[] = [];
  uploadErrors:  string[] = [];
  csvWarning:    string | null = null;
  hasUserEmail   = false;
  hasGroupName   = false;
  confirmed      = false;
  processing     = false;
  done           = false;

  results:        ResultRow[] = [];
  completedCount  = 0;
  succeededCount  = 0;
  failedCount     = 0;

  get uniqueGroupCount(): number {
    return new Set(this.csvRows.map(r => r.groupId)).size;
  }

  get resultCols(): string[] {
    const cols = ['rowNum', 'userId'];
    if (this.hasUserEmail) cols.push('userEmail');
    cols.push('groupId');
    if (this.hasGroupName) cols.push('groupName');
    cols.push('rowStatus', 'detail');
    return cols;
  }

  constructor(
    private orgService:   OrganizationService,
    private groupService: GroupService,
    private csvService:   CsvService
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

  selectOrg(org: Organization): void {
    this.selectedOrg     = org;
    this.groupResults    = [];
    this.selectedGroupIds = new Set();
    this.groupSearched   = false;
    this.groupError      = null;
    // Auto-load all groups for this org
    this.onGroupSearch();
  }

  copyId(id: string, event: Event): void {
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
          this.orgError   = this.extractMsg(err, 'Search failed');
          this.orgLoading = false;
          this.orgSearched = true;
        }
      });
  }

  // ── Group search ───────────────────────────────────────────────────────────
  onGroupSearch(): void {
    if (!this.selectedOrg) return;
    this.groupLoading = true;
    this.groupError   = null;
    this.groupService.searchGroups(this.selectedOrg.id, this.groupSearchTerm)
      .subscribe({
        next: groups => {
          this.groupResults  = groups;
          this.groupLoading  = false;
          this.groupSearched = true;
        },
        error: err => {
          this.groupError   = this.extractMsg(err, 'Group search failed');
          this.groupLoading = false;
          this.groupSearched = true;
        }
      });
  }

  toggleGroup(groupId: string, event: MatCheckboxChange): void {
    const next = new Set(this.selectedGroupIds);
    if (event.checked) next.add(groupId); else next.delete(groupId);
    this.selectedGroupIds = next;
  }

  toggleGroupRow(groupId: string): void {
    const next = new Set(this.selectedGroupIds);
    if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
    this.selectedGroupIds = next;
  }

  allGroupsSelected(): boolean {
    return this.groupResults.length > 0 &&
           this.groupResults.every(g => this.selectedGroupIds.has(g.id));
  }

  someGroupsSelected(): boolean {
    return this.groupResults.some(g => this.selectedGroupIds.has(g.id)) && !this.allGroupsSelected();
  }

  toggleAllGroups(event: MatCheckboxChange): void {
    if (event.checked) {
      this.selectedGroupIds = new Set(this.groupResults.map(g => g.id));
    } else {
      this.selectedGroupIds = new Set();
    }
  }

  copyGroupId(id: string, event: Event): void {
    event.stopPropagation();
    navigator.clipboard.writeText(id).then(() => {
      this.copiedGroupId = id;
      setTimeout(() => { if (this.copiedGroupId === id) this.copiedGroupId = null; }, 2000);
    });
  }

  // ── Template download ──────────────────────────────────────────────────────
  downloadTemplate(): void {
    const selectedGroups = this.groupResults.filter(g => this.selectedGroupIds.has(g.id));
    const rows = selectedGroups.map(g => ({
      orgId:     this.selectedOrg!.id,
      groupId:   g.id,
      groupName: g.name,
      userId:    '',
      userEmail: ''
    }));
    this.csvService.download('template_add_users_to_groups.csv', rows);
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
    if (!cols.includes('userId'))  missing.push('userId');
    if (!cols.includes('groupId')) missing.push('groupId');
    if (missing.length) { this.uploadErrors = [`Missing required column(s): ${missing.join(', ')}`]; return; }

    const rowErrors: string[] = [];
    data.forEach((r, i) => {
      if (!r.userId?.trim())  rowErrors.push(`Row ${i + 2}: userId is empty.`);
      if (!r.groupId?.trim()) rowErrors.push(`Row ${i + 2}: groupId is empty.`);
    });
    if (rowErrors.length) { this.uploadErrors = rowErrors; return; }

    const rowCheck = this.csvService.checkRowCount(data.length);
    if (rowCheck.error) { this.uploadErrors = [rowCheck.error]; return; }

    this.hasUserEmail = cols.includes('userEmail');
    this.hasGroupName = cols.includes('groupName');
    this.csvRows = data;

    if (rowCheck.warning) { this.csvWarning = rowCheck.warning; }
  }

  acknowledgeWarning(): void { this.csvWarning = null; }

  cancelWarning(): void { this.csvWarning = null; this.clearUpload(); }

  clearUpload(): void {
    this.csvRows = []; this.uploadErrors = []; this.csvWarning = null;
    this.hasUserEmail = false; this.hasGroupName = false;
  }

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
      userId:    row.userId.trim(),
      userEmail: row.userEmail ?? '',
      groupId:   row.groupId.trim(),
      groupName: row.groupName ?? '',
      rowStatus: 'pending',
      detail:    ''
    }));

    const orgId = this.selectedOrg?.id ?? '';

    for (let i = 0; i < this.csvRows.length; i++) {
      const row = this.csvRows[i];
      const effectiveOrgId = row.orgId?.trim() || orgId;
      try {
        await firstValueFrom(
          this.groupService.addUserToGroup(effectiveOrgId, row.groupId.trim(), row.userId.trim())
        );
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
    const filename = `add-users-to-groups-results-${ts}.csv`;
    const rows = this.results.map(r => ({
      row:       r.rowNum,
      userId:    r.userId,
      userEmail: r.userEmail,
      groupId:   r.groupId,
      groupName: r.groupName,
      status:    r.rowStatus === 'success' ? 'Success' : 'Failed',
      detail:    r.detail
    }));
    this.csvService.download(filename, rows);
  }

  reset(): void {
    this.selectedOrg      = null;
    this.groupResults     = [];
    this.selectedGroupIds  = new Set();
    this.groupSearched     = false;
    this.csvRows           = [];
    this.uploadErrors      = [];
    this.csvWarning        = null;
    this.hasUserEmail      = false;
    this.hasGroupName      = false;
    this.confirmed         = false;
    this.processing        = false;
    this.done              = false;
    this.results           = [];
    this.completedCount    = 0;
    this.succeededCount    = 0;
    this.failedCount       = 0;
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
