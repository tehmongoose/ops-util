# CLAUDE.md — Project Context for AI Assistants

This file is for AI coding assistants (Claude Code, Copilot, etc.) to understand the project and continue work without re-reading the entire codebase. Keep it up to date as new screens or patterns are added.

---

## Project Architecture

**Stack:** Angular 18 · Angular Material · TypeScript · PapaParse · PingOne PKCE OAuth2

**Key Angular choices:**
- All components are **standalone** (`standalone: true`). No NgModule anywhere.
- Routes are **lazy-loaded** via `loadComponent` in `src/app/app.routes.ts`.
- Auth uses `APP_INITIALIZER` (in `app.config.ts`) so the token is available before any component renders.
- `provideAnimations()` (not `provideAnimationsAsync()`) — required to avoid NG0203 on lazy-loaded Material components.
- Functional `authInterceptor` and `authGuard` — no class-based providers.
- Change detection is zone.js default. To force a Material table re-render mid-loop, assign a new array reference: `this.results = [...this.results]`.

**Folder layout:**
```
src/app/
  auth/
    auth.service.ts          — PKCE + refresh token logic
    auth.interceptor.ts      — attaches token + store param; handles 401 → refresh
    auth.guard.ts            — CanActivate; calls authService.isAuthenticated()
  constants/
    csv-limits.ts            — MAX_CSV_FILE_SIZE_BYTES, MAX_CSV_ROW_COUNT, CSV_ROW_WARNING_THRESHOLD
  services/
    organization.service.ts  — org search, create, add/remove users, get children
    user.service.ts          — get user, patch profile, suspend/unsuspend
    group.service.ts         — search groups, add user to group
    csv.service.ts           — parseCsv(), download(), downloadTemplate(), checkFileSize(), checkRowCount()
  components/
    nav/                     — top navbar with routerLinkActive
    home/                    — dashboard card grid
    org-search/              — org search + user export (main screen)
    create-organizations/    — bulk create orgs from CSV
    update-user-status/      — bulk suspend/unsuspend
    update-user-profile/     — bulk profile patch (diff-only)
    add-users-to-groups/     — org search → group search → template → upload → results
    add-users-to-org/        — optional org search → template → upload → results
    delete-users-from-org/   — optional org search → template → upload → results
src/
  environments/
    environment.ts           — dev: points to localhost:3001 mock server
    environment.prod.ts      — prod: real API URLs
  styles/
    _variables.scss          — EFX design tokens ($efx-red, $efx-navy, $efx-bg, badge colors, font)
  styles.scss                — global Material overrides, layout helpers, shared banner/table styles
```

---

## Routing

All routes are in `src/app/app.routes.ts` and use `canActivate: [authGuard]`.

| Path | Component |
|------|-----------|
| `/` | HomeComponent |
| `/org-search` | OrgSearchComponent |
| `/create-organizations` | CreateOrganizationsComponent |
| `/update-user-status` | UpdateUserStatusComponent |
| `/update-user-profile` | UpdateUserProfileComponent |
| `/add-users-to-groups` | AddUsersToGroupsComponent |
| `/add-users-to-org` | AddUsersToOrgComponent |
| `/delete-users-from-org` | DeleteUsersFromOrgComponent |
| `/bulk-add-existing-users` | BulkAddExistingUsersComponent (legacy, not in nav) |
| `/bulk-add-new-users` | BulkAddNewUsersComponent (legacy, not in nav) |
| `/bulk-modify-status` | BulkModifyStatusComponent (legacy, not in nav) |

---

## API Service Layer

### Base URLs (from environment)

```ts
environment.apiBaseUrl     // e.g. .../business/ciam-identity-management/v1
environment.apiGatewayUrl  // e.g. .../business/ciam-identity-management-ui-gateway/v1
```

`OrganizationService` and `UserService` use `apiBaseUrl`.
`GroupService` and the org-search *view* endpoint use `apiGatewayUrl`.

### Auth Interceptor (`auth.interceptor.ts`)

Every outgoing `HttpClient` request is intercepted by `authInterceptor` (functional, registered in `app.config.ts`):

1. Appends `?store={selectedStore}` query param (from `AuthService.selectedStore` signal).
2. Appends `Authorization: Bearer {token}` header.
3. On **401**: calls `authService.tryRefreshOrRedirect()`. If refresh succeeds, retries the original request once. If it fails, browser navigates to PingOne. Concurrent 401s are deduplicated — only one refresh request fires.

The `store` value is parsed from the JWT `stores[]` claim on login and stored as an Angular signal. It is sent on every API call. Always pass it via the interceptor — never manually add `?store=` to service methods.

### Auth Service key methods

| Method | Purpose |
|--------|---------|
| `initializeAuth()` | Called by `APP_INITIALIZER`. Checks for `?code=`, then stored refresh token, then redirects to PingOne. |
| `getToken()` | Returns in-memory access token (null if not authed). |
| `tryRefreshOrRedirect()` | Called by interceptor on 401. Returns `Promise<boolean>`. |
| `performRefresh()` | Deduplicates concurrent refreshes via `refreshInProgress` promise. |

**Token storage:**
- Access token: in memory (`this.accessToken`), never persisted.
- Refresh token: `sessionStorage` key `pkce_refresh_token`.
- PKCE verifier: `sessionStorage` key `pkce_code_verifier`, deleted immediately after code exchange.

---

## All API Endpoints Used

### OrganizationService (`apiBaseUrl`)

| Method | Path | Used by |
|--------|------|---------|
| GET | `/views/orgs-search/orgs-data?searchTerm=&page=&size=&sort=NAME&order=ASC` | org-search, create-organizations, add-users-to-org, delete-users-from-org, add-users-to-groups *(all via `apiGatewayUrl`)* |
| GET | `/orgs/{orgId}/users?page=0&size=1000` | org-search export |
| GET | `/orgs/{orgId}/children?page=0&size=1000` | org-search "Include Child Orgs" |
| POST | `/orgs/{orgId}/users/{userId}` body `{ roles?, groups?, type? }` | add-users-to-org |
| POST | `/orgs/{orgId}/users` body `{ firstName, lastName, email, roles }` | bulk-add-new-users (legacy) |
| PATCH | `/orgs/{orgId}/users` body `{ userIds: [...] }` | delete-users-from-org (single userId per call) |
| POST | `/orgs/{orgId}/users/{userId}/lifecycle/activate` | (available; not used by current main screens) |
| POST | `/orgs/{orgId}/users/{userId}/lifecycle/deactivate` | (available; not used by current main screens) |
| POST | `/orgs` body `{ name, ... }` | create-organizations (root org) |
| POST | `/orgs/{parentOrgId}/children` body `{ name, ... }` | create-organizations (child org) |

### UserService (`apiBaseUrl`)

| Method | Path | Used by |
|--------|------|---------|
| GET | `/users/{userId}` | update-user-profile (diff fetch) |
| PATCH | `/orgs/{orgId}/users/{userId}` body `{ changed fields only }` | update-user-profile |
| POST | `/users/{userId}/lifecycle/unsuspend` | update-user-status (ENABLED) |
| POST | `/users/{userId}/lifecycle/suspend` | update-user-status (DISABLED) |

### GroupService (`apiGatewayUrl`)

| Method | Path | Used by |
|--------|------|---------|
| GET | `/{orgId}/groups?search=&page=0&size=100` | add-users-to-groups |
| PUT | `/{orgId}/groups/{groupId}/users/{userId}` | add-users-to-groups |

---

## Conventions and Patterns

### Pipe Delimiter for Multi-Value Fields

`roles` and `groups` are stored pipe-delimited in CSVs:
```
roles: external-administrator|user
groups: group-a|group-b
```

**Why:** Avoids quoting hell in CSVs where commas are the field delimiter. Simple to parse (`value.split('|').map(s => s.trim()).filter(Boolean)`). Consistent with what the org-search export produces.

On upload: split on `|`, trim, filter empty → string[]. If the field is blank, skip it entirely (don't overwrite with empty array).

### Global CSV Upload Limits

Constants live in **`src/app/constants/csv-limits.ts`**:
```ts
MAX_CSV_FILE_SIZE_BYTES   = 2_097_152  // 2 MB
MAX_CSV_ROW_COUNT         = 5_000
CSV_ROW_WARNING_THRESHOLD = 1_000
```

Validation methods are on **`CsvService`**:
- `checkFileSize(file: File): string | null` — call *before* `parseCsv()`.
- `checkRowCount(count: number): { error?: string; warning?: string }` — call *after* `parseCsv()`, *before* showing the confirm step.

**Why these values:** 2 MB / 5k rows keeps individual batch jobs under ~5-10 minutes of sequential API calls. The 1k-row warning is a UX courtesy — no hard reasons for that exact number.

Every upload screen must call both checks in `onFileSelected()`. The standard sequence:
```ts
const sizeError = this.csvService.checkFileSize(file);
if (sizeError) { this.errors = [sizeError]; return; }

const { data, errors } = await this.csvService.parseCsv<Row>(file);
// ... column validation ...

const rowCheck = this.csvService.checkRowCount(data.length);
if (rowCheck.error) { this.errors = [rowCheck.error]; return; }
this.rows = data;
if (rowCheck.warning) { this.csvWarning = rowCheck.warning; }
```

Soft warning uses `csvWarning: string | null` state. Template shows a `.warning-banner` (defined globally in `styles.scss`) with Continue / Cancel buttons. Confirm step is hidden while `csvWarning` is set (`&& !csvWarning` in the `@if` condition).

### Row-by-Row Sequential Processing

**Why sequential over parallel:** The API gateway has rate limits and some operations are order-sensitive. Parallel batches also make it harder to report which specific row failed.

Every processing loop follows this pattern:
```ts
async onConfirm(): Promise<void> {
  this.confirmed = true; this.processing = true;

  // Pre-populate all rows as 'pending' so the table renders immediately
  this.results = this.rows.map((row, i) => ({ rowNum: i + 1, ..., rowStatus: 'pending', detail: '' }));

  for (let i = 0; i < this.rows.length; i++) {
    try {
      await firstValueFrom(this.someService.doThing(...));
      this.results[i] = { ...this.results[i], rowStatus: 'success' };
      this.succeededCount++;
    } catch (err) {
      this.results[i] = { ...this.results[i], rowStatus: 'failed', detail: this.extractDetail(err) };
      this.failedCount++;
    }
    this.completedCount++;
    this.results = [...this.results]; // new reference forces Material table re-render
  }

  this.processing = false; this.done = true;
}
```

Results table always has: running summary (`Completed: X/Y | Succeeded: X | Failed: X`), status column (⏳/✅/❌), detail column, and an Export Results button that appears when `done === true`.

### CsvService

```ts
parseCsv<T>(file: File): Promise<{ data: T[]; errors: PapaParseError[] }>
download(filename: string, rows: Record<string, unknown>[]): void      // column order = Object.keys(rows[0])
downloadTemplate(filename: string, headers: string[]): void            // header-only, no data rows
checkFileSize(file: File): string | null
checkRowCount(count: number): { error?: string; warning?: string }
```

Column order in exported CSVs is controlled by JavaScript object property insertion order. Use explicit object literals (not spread from unknown shapes) when column order matters.

### Optional Org Search Pre-fill Panel

Used by: **create-organizations**, **add-users-to-org**, **delete-users-from-org**

Pattern:
- Collapsible `<mat-card class="optional-card">` with a toggle button (`collapse-toggle` class, `expand_more`/`expand_less` icon, `optional-label` badge).
- State: `searchPanelOpen = false`, `orgSearchTerm`, `orgResults`, pagination state, `orgLoading`, `orgSearched`, `orgError`.
- Selections stored in `Map<string, Organization>` (not a plain object) so they persist across multiple searches.
- `selectedOrgsList` getter: `Array.from(this.selectedOrgs.values())`.
- Selected orgs rendered as `.org-chip` / `.parent-chip` elements with a remove button.
- `downloadTemplate()` method: if selections exist, produces pre-filled rows (one per org); if empty, calls `csvService.downloadTemplate()` for a header-only file.

The org search table uses native `<input type="checkbox">` (not `<mat-checkbox>`) to avoid the `MatCheckboxChange` type in the `toggleOrg(org, event)` method — that keeps the handler signature as `(org: Organization, event: Event)`.

### orgName / parentOrgName Pattern

Many CSVs include `orgName` or `parentOrgName` columns pre-filled by the template download. These are **always for human reference only**. On upload they are parsed into the row interface but never included in API payloads. Document this clearly in component-level comments and in template hint text.

Screens that do this: create-organizations (`parentOrgName`), add-users-to-org (`orgName`), delete-users-from-org (`orgName`), add-users-to-groups (`groupName`).

### Unified 13-Column User Export Format

The org-search export and the templates for update-user-status and update-user-profile all use the same column order:
```
userId, username, email, firstName, lastName, status, orgUserStatus,
defaultLanguage, scrambleEnabled, roles, federated, groups, lastSignIn
```
Child-org exports append `orgId, orgName` at the end. This lets org-search exports flow directly into both update screens without reformatting.

---

## Current Screen Status

| Screen | Route | Status | Notes |
|--------|-------|--------|-------|
| Home | `/` | Complete | Card grid; EFX badge tags per category |
| Org Search & Export | `/org-search` | Complete | Sub-org list export, include-children user export, copy-ID buttons, no-users message |
| Create Organizations | `/create-organizations` | Complete | Root + child org creation, 409-as-conflict, optional parent search pre-fill panel |
| Update User Status | `/update-user-status` | Complete | Operation selector, 13-col template, row-by-row results, export CSV |
| Update User Profile | `/update-user-profile` | Complete | Diff-only PATCH, preview table, failures export |
| Add Users to Groups | `/add-users-to-groups` | Complete | 5-step: org → groups (multi-select) → template → upload → results |
| Add Users to Org | `/add-users-to-org` | Complete | Optional org search, roles/groups pipe-split, sequential results |
| Remove Users from Org | `/delete-users-from-org` | Complete | Optional org search, irreversible warning on confirm button |

**Legacy screens** (routes exist, not in primary nav):
- `/bulk-add-existing-users`, `/bulk-add-new-users`, `/bulk-modify-status` — old implementations superseded by the screens above. Routes preserved to avoid broken bookmarks.

### Known Issues / TODOs

- **No remove-from-group screen yet.** There is no `DELETE /orgs/{orgId}/groups/{groupId}/users/{userId}` screen. The `GroupService` does not currently have a remove method.
- **Update User Profile does not handle `orgUserStatus` changes.** The field is in the CSV (read-only column) but there is no lifecycle endpoint wired up for it.
- **No pagination on results tables.** All results tables are unbounded — for very large batches the DOM will have thousands of rows. Consider adding virtual scrolling if batches regularly exceed ~500 rows.
- **`activateUserInOrg` / `deactivateUserInOrg` are implemented in `OrganizationService` but unused** by any current primary screen. They were scaffolded for a future org-level status screen.

---

## Key Decisions and Rationale

| Decision | Rationale |
|----------|-----------|
| **Pipe `\|` delimiter for multi-value fields** | CSV fields are comma-separated; embedding arrays as quoted comma-lists is fragile and hard to edit in Excel. Pipe is readable, unambiguous, and consistent with what the API exports. |
| **Sequential processing, not parallel** | The API has rate limits. Parallel requests at scale risk throttling that's hard to recover from mid-batch. Sequential processing gives clean per-row attribution of errors and a predictable runtime. |
| **`firstValueFrom` over `subscribe` in loops** | Makes async/await work naturally in for-loops without callback nesting. RxJS `subscribe` in a loop creates race conditions and leaks subscriptions. |
| **2 MB / 5,000 row hard limits** | Keeps worst-case batch time under ~10 minutes (at ~100ms per API call). Above this, users should split files. Values are constants so they can be adjusted centrally. |
| **1,000-row soft warning** | Large batches benefit from a "are you sure?" pause. 1k rows ≈ 1-2 minutes — long enough to warrant a heads-up, short enough that it's not a hard block. |
| **Access token in memory only** | Mitigates XSS token theft. `sessionStorage` is used only for the refresh token (scoped to the tab, cleared on close) and the transient PKCE verifier. |
| **Refresh token deduplication via `refreshInProgress` promise** | If multiple requests 401 simultaneously (e.g. parallel Material component initializations), only one token refresh goes to PingOne. Others await the same promise. |
| **`Map<string, Organization>` for multi-org selection** | Preserves insertion order (for predictable CSV row order), enables O(1) has/delete, and survives multiple search result updates without losing prior selections. |
| **`this.results = [...this.results]` to trigger table re-render** | Angular Material's `MatTable` is backed by an array datasource. Mutating elements in-place does not trigger change detection. A new array reference does, without needing `ChangeDetectorRef`. |
| **Native `<input type="checkbox">` in org-search multi-select** | `MatCheckboxChange` in a template `(change)` handler requires importing Angular types that add noise. Native checkbox `change` events carry `event.target.checked` which is sufficient and avoids the type-import. |
