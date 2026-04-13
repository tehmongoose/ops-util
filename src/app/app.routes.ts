import { Routes } from '@angular/router';
import { authGuard } from './auth/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./components/home/home.component').then(m => m.HomeComponent),
    canActivate: [authGuard]
  },
  {
    path: 'org-search',
    loadComponent: () =>
      import('./components/org-search/org-search.component').then(m => m.OrgSearchComponent),
    canActivate: [authGuard]
  },
  {
    path: 'create-organizations',
    loadComponent: () =>
      import('./components/create-organizations/create-organizations.component').then(
        m => m.CreateOrganizationsComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'update-user-status',
    loadComponent: () =>
      import('./components/update-user-status/update-user-status.component').then(
        m => m.UpdateUserStatusComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'update-user-profile',
    loadComponent: () =>
      import('./components/update-user-profile/update-user-profile.component').then(
        m => m.UpdateUserProfileComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'add-users-to-groups',
    loadComponent: () =>
      import('./components/add-users-to-groups/add-users-to-groups.component').then(
        m => m.AddUsersToGroupsComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'add-users-to-org',
    loadComponent: () =>
      import('./components/add-users-to-org/add-users-to-org.component').then(
        m => m.AddUsersToOrgComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'delete-users-from-org',
    loadComponent: () =>
      import('./components/delete-users-from-org/delete-users-from-org.component').then(
        m => m.DeleteUsersFromOrgComponent
      ),
    canActivate: [authGuard]
  },
  // Legacy bulk operations — routes preserved, removed from primary nav
  {
    path: 'bulk-add-existing-users',
    loadComponent: () =>
      import('./components/bulk-add-existing-users/bulk-add-existing-users.component').then(
        m => m.BulkAddExistingUsersComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'bulk-add-new-users',
    loadComponent: () =>
      import('./components/bulk-add-new-users/bulk-add-new-users.component').then(
        m => m.BulkAddNewUsersComponent
      ),
    canActivate: [authGuard]
  },
  {
    path: 'bulk-modify-status',
    loadComponent: () =>
      import('./components/bulk-modify-status/bulk-modify-status.component').then(
        m => m.BulkModifyStatusComponent
      ),
    canActivate: [authGuard]
  }
];
