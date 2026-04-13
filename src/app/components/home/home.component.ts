import { Component } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';

interface Action {
  route: string;
  title: string;
  description: string;
  tag: string; // short category label
}

const ACTIONS: Action[] = [
  {
    route: '/org-search',
    title: 'Org Search & Export',
    tag: 'Orgs',
    description:
      'Search organizations by name. Select an org to export its full user list or sub-org list as CSV.'
  },
  {
    route: '/create-organizations',
    title: 'Create Organizations',
    tag: 'Orgs',
    description:
      'Bulk-create organizations from a CSV file. Supports root orgs and child orgs (via parentOrgId). ' +
      '409 conflicts are flagged as "already exists" without stopping the batch.'
  },
  {
    route: '/update-user-status',
    title: 'Update User Status',
    tag: 'Users',
    description:
      'Upload a CSV of target statuses. Each user\'s live status is fetched and compared — ' +
      'suspend/unsuspend is only called when the target differs from the current value. ' +
      'Results show unchanged vs updated vs failed per row.'
  },
  {
    route: '/update-user-profile',
    title: 'Update User Profile',
    tag: 'Users',
    description:
      'Upload a CSV with desired username, first name, and last name. Each user\'s live profile ' +
      'is fetched and diffed — only changed fields are included in the PATCH request. ' +
      'No-change rows are skipped without an API call.'
  },
  {
    route: '/add-users-to-groups',
    title: 'Add Users to Groups',
    tag: 'Groups',
    description:
      'Search an org, select one or more user groups, download a pre-populated CSV template, ' +
      'fill in user IDs, then upload to bulk-add users to those groups in a single batch.'
  },
  {
    route: '/add-users-to-org',
    title: 'Add Users to Org',
    tag: 'Relations',
    description:
      'Bulk-add existing users to organizations. Optionally search orgs to download a ' +
      'pre-filled CSV template. Supports roles and groups (pipe-delimited) per row. ' +
      'Results show success/failure per row with export.'
  },
  {
    route: '/delete-users-from-org',
    title: 'Remove Users from Org',
    tag: 'Relations',
    description:
      'Bulk-remove users from organizations. Optionally search orgs to download a ' +
      'pre-filled CSV template. Only orgId and userId are required per row. ' +
      'Results show success/failure per row with export.'
  }
];

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [NgClass, MatCardModule, MatButtonModule],
  template: `
    <div class="home-container">
      <div class="home-header">
        <h1>Operations Dashboard</h1>
        <p>Select an operation to begin.</p>
      </div>

      <div class="action-grid">
        @for (action of actions; track action.route) {
          <mat-card class="action-card" (click)="go(action.route)" tabindex="0"
                    (keyup.enter)="go(action.route)">
            <mat-card-header>
              <span class="action-tag" [ngClass]="'tag-' + action.tag.toLowerCase()">{{ action.tag }}</span>
              <mat-card-title>{{ action.title }}</mat-card-title>
            </mat-card-header>
            <mat-card-content>
              <p class="action-desc">{{ action.description }}</p>
            </mat-card-content>
            <mat-card-actions>
              <button mat-button color="primary">Open →</button>
            </mat-card-actions>
          </mat-card>
        }
      </div>
    </div>
  `,
  styles: [`
    .home-container {
      max-width: 1100px;
    }
    .home-header {
      margin-bottom: 28px;
    }
    .home-header h1 {
      margin: 0 0 6px;
      font-size: 1.75rem;
      font-weight: 700;
      color: #1A2A4A;
      font-family: 'Open Sans', sans-serif;
      letter-spacing: -0.01em;
    }
    .home-header p {
      margin: 0;
      color: #5A6478;
      font-size: 0.95rem;
    }
    .action-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 20px;
    }
    .action-card {
      cursor: pointer;
      transition: box-shadow 0.18s, border-left-color 0.18s;
      display: flex;
      flex-direction: column;
      border-left: 4px solid transparent;
    }
    .action-card:hover {
      box-shadow: 0 4px 20px rgba(26,42,74,0.13);
      border-left-color: #C8102E;
    }
    .action-tag {
      display: inline-block;
      font-size: 0.68rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      padding: 2px 8px;
      border-radius: 3px;
      margin-bottom: 6px;
    }
    .action-tag.tag-orgs {
      background: #E3F0FF;
      color: #003087;
    }
    .action-tag.tag-users {
      background: #FFF3E0;
      color: #E65100;
    }
    .action-tag.tag-relations {
      background: #E8F5E9;
      color: #2E7D32;
    }
    .action-tag.tag-groups {
      background: #F3E5F5;
      color: #6A1B9A;
    }
    mat-card-content {
      flex: 1;
    }
    .action-desc {
      font-size: 0.875rem;
      color: #5A6478;
      line-height: 1.6;
      margin: 4px 0 0;
    }
    mat-card-actions {
      padding: 4px 16px 12px !important;
    }
  `]
})
export class HomeComponent {
  readonly actions = ACTIONS;

  constructor(private router: Router) {}

  go(route: string): void {
    this.router.navigate([route]);
  }
}
