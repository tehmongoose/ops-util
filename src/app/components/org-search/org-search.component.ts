import { Component, ViewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatTooltipModule } from '@angular/material/tooltip';

import { OrganizationService, Organization, OrgUser, SubOrganization } from '../../services/organization.service';
import { CsvService } from '../../services/csv.service';

// Unified export format — matches the update-user-profile upload template exactly.
// orgId is appended as the final column only for child-org exports.
type ExportUserRow = Record<string, unknown>;

@Component({
  selector: 'app-org-search',
  standalone: true,
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatCardModule,
    MatCheckboxModule,
    MatTooltipModule
  ],
  template: `
    <div class="section-container">
      <h2>Org Search &amp; Export</h2>

      <!-- Search bar -->
      <div class="search-bar">
        <mat-form-field appearance="outline">
          <mat-label>Organization name (prefix)</mat-label>
          <input matInput
                 [(ngModel)]="searchTerm"
                 (keyup.enter)="onSearch()"
                 placeholder="e.g. Acme" />
        </mat-form-field>
        <button mat-raised-button color="primary"
                (click)="onSearch()"
                [disabled]="!searchTerm.trim() || loading">
          Search
        </button>
      </div>

      @if (error) {
        <div class="error-banner">{{ error }}</div>
      }

      @if (loading) {
        <div style="margin: 16px 0;">
          <mat-spinner diameter="36"></mat-spinner>
        </div>
      }

      <!-- Results table -->
      @if (!loading && organizations.length > 0) {
        <table mat-table [dataSource]="organizations" class="results-table">

          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>Org Name</th>
            <td mat-cell *matCellDef="let org">{{ org.name }}</td>
          </ng-container>

          <ng-container matColumnDef="id">
            <th mat-header-cell *matHeaderCellDef>Org ID</th>
            <td mat-cell *matCellDef="let org">
              <div class="id-cell">
                <span class="id-text">{{ org.id }}</span>
                <button class="copy-btn"
                        [matTooltip]="copiedOrgId === org.id ? 'Copied!' : 'Copy ID'"
                        (click)="copyOrgId(org.id, $event)">
                  <mat-icon class="copy-icon">
                    {{ copiedOrgId === org.id ? 'check' : 'content_copy' }}
                  </mat-icon>
                </button>
              </div>
            </td>
          </ng-container>

          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let org">
              <button mat-button color="primary" (click)="selectOrg(org)">Select</button>
            </td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="orgColumns"></tr>
          <tr mat-row *matRowDef="let row; columns: orgColumns;"
              [class.selected-row]="selectedOrg?.id === row.id"></tr>
        </table>

        <mat-paginator
          [length]="totalCount"
          [pageSize]="pageSize"
          [pageSizeOptions]="[10, 20, 50]"
          (page)="onPageChange($event)">
        </mat-paginator>
      }

      @if (!loading && searched && organizations.length === 0) {
        <p style="color: #666; margin-top: 8px;">No organizations found.</p>
      }

      <!-- Selected org summary + exports -->
      @if (selectedOrg) {
        <mat-card style="margin-top: 24px;">
          <mat-card-header>
            <mat-card-title>Selected Organization</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="selected-org-summary">
              <p><strong>Name:</strong> {{ selectedOrg.name }}</p>
              <p><strong>ID:</strong> <code>{{ selectedOrg.id }}</code></p>
            </div>
          </mat-card-content>
          <mat-card-actions>
            <div class="export-actions">
              <button mat-raised-button
                      (click)="exportSubOrgs()"
                      [disabled]="exportingSubOrgs">
                @if (exportingSubOrgs) {
                  <span class="inline-spinner">
                    <mat-spinner diameter="18"></mat-spinner>
                  </span>
                }
                Export Sub-Org List
              </button>

              <div class="export-user-group">
                <button mat-raised-button
                        (click)="exportUsers()"
                        [disabled]="exportingUsers">
                  @if (exportingUsers) {
                    <span class="inline-spinner">
                      <mat-spinner diameter="18"></mat-spinner>
                    </span>
                  }
                  Export User List
                </button>
                <mat-checkbox [(ngModel)]="includeChildren" [disabled]="exportingUsers">
                  Include child org users
                </mat-checkbox>
              </div>
            </div>

            @if (exportProgress) {
              <p class="export-progress">
                <mat-spinner diameter="14" class="inline-spinner"></mat-spinner>
                {{ exportProgress }}
              </p>
            }
          </mat-card-actions>

          @if (noUsersMessage) {
            <mat-card-content>
              <p class="no-users-message">{{ noUsersMessage }}</p>
            </mat-card-content>
          }

          @if (exportError) {
            <mat-card-content>
              <div class="error-banner">{{ exportError }}</div>
            </mat-card-content>
          }
        </mat-card>
      }
    </div>
  `,
  styles: [`
    .selected-row td { background: #e3f2fd; }
    mat-card-actions { padding: 8px 16px 16px; display: block; }
    code { font-size: 0.85rem; background: #f5f5f5; padding: 2px 6px; border-radius: 3px; }

    .id-cell { display: inline-flex; align-items: center; gap: 4px; vertical-align: middle; }
    .id-text { font-family: monospace; font-size: 0.85rem; line-height: 1; }
    .copy-btn {
      background: none; border: none; cursor: pointer; padding: 2px; margin: 0;
      display: inline-flex; align-items: center; justify-content: center;
      color: #757575; border-radius: 3px; flex-shrink: 0; line-height: 1;
    }
    .copy-btn:hover { color: #1A2A4A; background: rgba(0,0,0,0.06); }
    .copy-icon { font-size: 15px; width: 15px; height: 15px; line-height: 15px; }

    .export-actions {
      display: flex;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
    }
    .export-user-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .export-progress {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 10px 0 0;
      font-size: 0.875rem;
      color: #5A6478;
    }
    .no-users-message { margin: 4px 0 0; color: #5A6478; font-size: 0.9rem; }
  `]
})
export class OrgSearchComponent {
  @ViewChild(MatPaginator) paginator!: MatPaginator;

  searchTerm = '';
  organizations: Organization[] = [];
  totalCount = 0;
  pageSize = 20;
  currentPage = 0;
  loading = false;
  searched = false;
  error: string | null = null;

  selectedOrg: Organization | null = null;
  includeChildren = false;
  exportingUsers = false;
  exportingSubOrgs = false;
  exportError: string | null = null;
  exportProgress = '';
  noUsersMessage: string | null = null;

  copiedOrgId: string | null = null;

  readonly orgColumns = ['name', 'id', 'actions'];

  constructor(
    private orgService: OrganizationService,
    private csvService: CsvService
  ) {}

  onSearch(): void {
    if (!this.searchTerm.trim()) return;
    this.currentPage = 0;
    this.selectedOrg = null;
    this.error = null;
    this.performSearch();
  }

  onPageChange(event: PageEvent): void {
    this.currentPage = event.pageIndex;
    this.pageSize = event.pageSize;
    this.performSearch();
  }

  selectOrg(org: Organization): void {
    this.selectedOrg = org;
    this.exportError = null;
    this.exportProgress = '';
    this.noUsersMessage = null;
  }

  copyOrgId(id: string, event: Event): void {
    event.stopPropagation(); // prevent row select
    navigator.clipboard.writeText(id).then(() => {
      this.copiedOrgId = id;
      setTimeout(() => {
        if (this.copiedOrgId === id) this.copiedOrgId = null;
      }, 2000);
    });
  }

  async exportUsers(): Promise<void> {
    if (!this.selectedOrg) return;
    this.exportingUsers = true;
    this.exportError = null;
    this.noUsersMessage = null;
    this.exportProgress = '';

    try {
      if (!this.includeChildren) {
        const users = await firstValueFrom(this.orgService.getUsersByOrg(this.selectedOrg.id));
        if (users.length === 0) {
          this.noUsersMessage = `"${this.selectedOrg.name}" has no users to download.`;
        } else {
          this.csvService.download(
            `users_${this.selectedOrg.id}.csv`,
            users.map(u => this.toUserRow(u))
          );
        }
      } else {
        await this.exportUsersWithChildren();
      }
    } catch (err) {
      this.exportError = this.extractMessage(err, 'User export failed');
    } finally {
      this.exportingUsers = false;
      this.exportProgress = '';
    }
  }

  private async exportUsersWithChildren(): Promise<void> {
    const root = this.selectedOrg!;

    this.exportProgress = 'Fetching child orgs…';
    const children = await firstValueFrom(this.orgService.getSubOrganizations(root.id));

    const orgsToFetch: Organization[] = [
      { id: root.id, name: root.name },
      ...children
    ];

    const allRows: ExportUserRow[] = [];

    for (let i = 0; i < orgsToFetch.length; i++) {
      const org = orgsToFetch[i];
      this.exportProgress = `Fetching users for org ${i + 1} of ${orgsToFetch.length}: ${org.name}`;
      const users = await firstValueFrom(this.orgService.getUsersByOrg(org.id));
      for (const u of users) {
        allRows.push({ ...this.toUserRow(u), orgId: org.id, orgName: org.name });
      }
    }

    if (allRows.length === 0) {
      this.noUsersMessage =
        `No users found in "${root.name}" or any of its ${children.length} child org(s).`;
    } else {
      this.csvService.download(`users_${root.id}_with_children.csv`, allRows);
    }
  }

  exportSubOrgs(): void {
    if (!this.selectedOrg) return;
    this.exportingSubOrgs = true;
    this.exportError = null;

    this.orgService.getSubOrganizations(this.selectedOrg.id).subscribe({
      next: (suborgs: SubOrganization[]) => {
        const rows = suborgs.map(s => ({
          orgId: s.id,
          name: s.name,
          parentOrgId: s.parentOrgId ?? ''
        }));
        this.csvService.download(`suborgs_${this.selectedOrg!.id}.csv`, rows);
        this.exportingSubOrgs = false;
      },
      error: err => {
        this.exportError = this.extractMessage(err, 'Sub-org export failed');
        this.exportingSubOrgs = false;
      }
    });
  }

  private toUserRow(u: OrgUser): ExportUserRow {
    return {
      userId:          u.userId ?? '',
      username:        u.username ?? '',
      email:           u.email ?? '',
      firstName:       u.firstName ?? '',
      lastName:        u.lastName ?? '',
      status:          u.status ?? '',
      orgUserStatus:   u.orgUserStatus ?? '',
      defaultLanguage: u.defaultLanguage ?? '',
      scrambleEnabled: u.scrambleEnabled != null ? String(u.scrambleEnabled) : '',
      roles:           Array.isArray(u.roles) ? u.roles.join('|') : '',
      federated:       u.federated != null ? String(u.federated) : '',
      groups:          Array.isArray(u.groups) ? u.groups.join('|') : '',
      lastSignIn:      u.lastSignIn ?? ''
    };
  }

  private performSearch(): void {
    this.loading = true;
    this.error = null;

    this.orgService
      .searchOrganizations(this.searchTerm, this.currentPage, this.pageSize)
      .subscribe({
        next: res => {
          this.organizations = res.organizations;
          this.totalCount = res.totalCount;
          this.loading = false;
          this.searched = true;
        },
        error: err => {
          this.error = this.extractMessage(err, 'Search failed');
          this.loading = false;
          this.searched = true;
        }
      });
  }

  private extractMessage(err: unknown, fallback: string): string {
    if (err && typeof err === 'object') {
      const e = err as Record<string, unknown>;
      if (e['error'] && typeof e['error'] === 'object') {
        const inner = e['error'] as Record<string, unknown>;
        if (typeof inner['message'] === 'string') return inner['message'];
      }
      if (typeof e['message'] === 'string') return e['message'];
      if (typeof e['statusText'] === 'string') return `${e['status'] ?? ''} ${e['statusText']}`;
    }
    return fallback;
  }
}
