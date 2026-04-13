import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, MatToolbarModule, MatButtonModule, MatSelectModule, MatFormFieldModule],
  template: `
    <mat-toolbar class="nav-toolbar">
      <a class="app-title" routerLink="/">Ops Utility</a>
      <nav class="nav-links">
        <a mat-button routerLink="/org-search"               routerLinkActive="active-nav-link">Org Search</a>
        <a mat-button routerLink="/create-organizations"     routerLinkActive="active-nav-link">Create Orgs</a>
        <a mat-button routerLink="/update-user-status"       routerLinkActive="active-nav-link">User Status</a>
        <a mat-button routerLink="/update-user-profile"      routerLinkActive="active-nav-link">User Profile</a>
        <a mat-button routerLink="/add-users-to-org"        routerLinkActive="active-nav-link">Add to Org</a>
        <a mat-button routerLink="/delete-users-from-org"  routerLinkActive="active-nav-link">Remove from Org</a>
        <a mat-button routerLink="/add-users-to-groups"     routerLinkActive="active-nav-link">Groups</a>
      </nav>

      <span class="spacer"></span>

      @if (auth.availableStores().length > 0) {
        <mat-form-field class="store-selector" appearance="outline" subscriptSizing="dynamic">
          <mat-label>Store</mat-label>
          <mat-select [value]="auth.selectedStore()"
                      (selectionChange)="auth.setSelectedStore($event.value)">
            @for (store of auth.availableStores(); track store) {
              <mat-option [value]="store">{{ store }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }
    </mat-toolbar>
  `,
  styles: [`
    .nav-toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      gap: 0;
      background-color: #1A2A4A !important;
    }
    .app-title {
      font-weight: 700;
      font-size: 1rem;
      color: #fff;
      text-decoration: none;
      margin-right: 24px;
      white-space: nowrap;
      letter-spacing: 0.02em;
      font-family: 'Open Sans', sans-serif;
    }
    .nav-links {
      display: flex;
      gap: 2px;
    }
    .nav-links a {
      color: rgba(255,255,255,0.85) !important;
      font-family: 'Open Sans', sans-serif;
      font-size: 0.875rem;
      font-weight: 500;
      border-bottom: 3px solid transparent;
      border-radius: 0;
      transition: color 0.15s, border-color 0.15s;
    }
    .nav-links a:hover {
      color: #fff !important;
      background: rgba(255,255,255,0.08) !important;
    }
    .nav-links a.active-nav-link {
      color: #fff !important;
      border-bottom: 3px solid #C8102E !important;
      background: transparent !important;
    }
    .spacer {
      flex: 1;
    }
    .store-selector {
      width: 200px;
      margin-left: 16px;

      --mat-form-field-label-text-color: rgba(255,255,255,0.8);
      --mat-select-trigger-text-color: #fff;
      --mat-select-arrow-foreground-color: rgba(255,255,255,0.8);
      --mdc-outlined-text-field-outline-color: rgba(255,255,255,0.4);
      --mdc-outlined-text-field-hover-outline-color: rgba(255,255,255,0.8);
      --mdc-outlined-text-field-focus-outline-color: #C8102E;
      --mdc-outlined-text-field-label-text-color: rgba(255,255,255,0.8);
      --mdc-outlined-text-field-focus-label-text-color: rgba(255,255,255,0.9);
    }
  `]
})
export class NavComponent {
  readonly auth = inject(AuthService);
}
