# Ops Utility

An internal admin SPA for CIAM (Customer Identity and Access Management) bulk operations at Equifax. Built with Angular 18 and Angular Material; communicates with the UI gateway API.

Typical use cases: bulk-create organizations from a spreadsheet, export user lists, suspend/unsuspend hundreds of users at once, reassign group memberships, and manage org–user relationships — all via CSV upload with row-by-row result tracking.

---

## Table of Contents

1. [Screens](#screens)
2. [Shared Patterns](#shared-patterns)
3. [CSV Template Reference](#csv-template-reference)
4. [How to Run](#how-to-run)
5. [Auth Flow (PKCE + Refresh Token)](#auth-flow-pkce--refresh-token)
6. [Project Structure](#project-structure)

---

## Screens

### Org Search & Export (`/org-search`)

Search organizations by name prefix. For any selected org, export its user list as a 13-column CSV. Optionally include all child organizations in the export via the **Include Child Orgs** checkbox. If the org has no users, a message is displayed instead of an empty download.

Each row in the org table has a copy-to-clipboard button for the Org ID.

---

### Create Organizations (`/create-organizations`)

Bulk-create organizations from a CSV. Each row creates either a root org (`POST /orgs`) or a child org (`POST /orgs/{parentOrgId}/children`) depending on whether `parentOrgId` is populated.

- A **409 Conflict** response is treated as "already exists" and counted separately, not as a failure.
- `alias` maps to `externalKeys.alias` in the API payload.
- **Optional collapsible panel** at the top allows searching for parent orgs, selecting multiple, and downloading a pre-filled template with one row per selected parent.

---

### Update User Status (`/update-user-status`)

Suspend or unsuspend a batch of users. Choose the operation first (no default), then upload a CSV. Only `userId` is required per row; additional columns from the org-search export are accepted for context but not sent to the API.

Results populate row-by-row as each API call completes. An **Export Results CSV** button appears when processing finishes.

---

### Update User Profile (`/update-user-profile`)

Upload a CSV matching the org-search export format. For each row the app fetches the user's live profile and diffs it against the CSV — only changed fields are sent in the PATCH request. Unchanged rows are skipped entirely.

Patchable fields: `username`, `firstName`, `lastName`, `defaultLanguage`, `scrambleEnabled`, `federated`, `roles`.
Read-only (accepted in file, not patched): `status`, `orgUserStatus`, `groups`, `lastSignIn`.

A preview table shows the first 5 rows before submission. A progress bar and per-row outcome table are shown during processing.

---

### Add Users to Groups (`/add-users-to-groups`)

Five-step workflow:

1. Search for the target organization.
2. Search for groups within that org; select one or more via checkboxes.
3. Download a pre-filled template (one row per selected group).
4. Fill in `userId` (and optionally `userEmail`) for each user, then upload.
5. Results table with running summary and export.

---

### Add Users to Org (`/add-users-to-org`)

Bulk-add existing users to organizations. Calls `POST /orgs/{orgId}/users/{userId}` with optional `roles` and `groups` arrays from the CSV row.

- **Optional collapsible panel** allows searching for orgs, selecting multiple, and downloading a pre-filled template (one row per selected org).
- `orgName` in the CSV is reference-only and is ignored on upload.
- `roles` and `groups` are pipe-delimited (e.g. `external-administrator|user`).

---

### Remove Users from Org (`/delete-users-from-org`)

Bulk-remove users from organizations. Calls `PATCH /orgs/{orgId}/users` with a single `userId` per sequential request.

- **Tip banner** on the screen directs users to Org Search & Export to obtain `orgId` and `userId` values.
- **Optional collapsible panel** for org search and pre-filled template download.
- Only `orgId` and `userId` are required. `orgName` and `username` are reference-only.
- The confirmation button is styled as a destructive action ("This action is irreversible").

---

## Shared Patterns

### CSV Upload Limits (all screens)

| Limit | Value | Behavior |
|-------|-------|----------|
| Max file size | 2 MB | Hard block — error shown, upload rejected |
| Max row count | 5,000 rows | Hard block — error shown, upload rejected |
| Warning threshold | 1,000 rows | Soft warning with Continue / Cancel buttons |

The file size is checked immediately on selection (before parsing). The row count is checked after parsing, before the confirmation step.

Constants are defined in `src/app/constants/csv-limits.ts`:

```ts
MAX_CSV_FILE_SIZE_BYTES  = 2_097_152   // 2 MB
MAX_CSV_ROW_COUNT        = 5_000
CSV_ROW_WARNING_THRESHOLD = 1_000
```

### Sequential Processing & Results Table

All bulk operations iterate rows one at a time using `firstValueFrom` + `await`. After each API call the results array is updated and a new reference is assigned (`this.results = [...this.results]`) so Angular Material's table re-renders without needing `ChangeDetectorRef`.

Every results table shows:
- A running summary: `Completed: X/Y | Succeeded: X | Failed: X`
- Per-row status: ⏳ Pending → ✅ Success / ❌ Failed
- Error detail on failed rows
- **Export Results CSV** button (appears after processing completes)

### Pipe Delimiter for Multi-Value Fields

`roles` and `groups` fields inside CSVs use `|` as the inner delimiter:

```
roles: external-administrator|user
groups: group-a|group-b|group-c
```

On upload, values are split on `|` and trimmed before being sent to the API as string arrays.

### Org Search Component

The org search UI (search bar → paginated results table → copy-ID button) is replicated across:
- Org Search & Export (primary screen)
- Add Users to Groups (org selection step)
- Create Organizations (optional parent pre-fill panel)
- Add Users to Org (optional pre-fill panel)
- Remove Users from Org (optional pre-fill panel)

Screens that support multi-org selection store selections in a `Map<string, Organization>` so they persist across multiple searches. Selected orgs are shown as removable chips.

### API Conventions

- All `HttpClient` requests are intercepted by `AuthInterceptor`, which attaches the Bearer token and the `store` query parameter.
- Base URL and gateway URL come from `environment.apiBaseUrl` / `environment.apiGatewayUrl`.
- On a `401` response the interceptor attempts a silent token refresh. If refresh fails, the user is redirected to PingOne.

---

## CSV Template Reference

### Org Search Export / Update User Status / Update User Profile

All three screens share the same 13-column format so exports can flow directly into the upload screens.

| Column | Required | Notes |
|--------|----------|-------|
| `userId` | Required (upload) | |
| `username` | Optional | Patchable in Update User Profile |
| `email` | Required for Update User Profile | Not patched |
| `firstName` | Optional | Patchable |
| `lastName` | Optional | Patchable |
| `status` | Read-only | Not patched |
| `orgUserStatus` | Read-only | Not patched |
| `defaultLanguage` | Optional | Patchable |
| `scrambleEnabled` | Optional | `true` / `false`; patchable |
| `roles` | Optional | Pipe-delimited; patchable |
| `federated` | Optional | `true` / `false`; patchable |
| `groups` | Read-only | Not patched |
| `lastSignIn` | Read-only | Not patched |

Child-org exports also include `orgId` and `orgName` columns appended at the end.

---

### Create Organizations

| Column | Required | Notes |
|--------|----------|-------|
| `parentOrgId` | Optional | Triggers child-org creation if present |
| `parentOrgName` | Optional | Reference only; ignored on upload |
| `name` | **Required** | |
| `legalName` | Optional | |
| `tempEfxId` | Optional | |
| `efxId` | Optional | |
| `addressLine1` | Optional | |
| `addressLine2` | Optional | |
| `city` | Optional | |
| `stateProvince` | Optional | |
| `postalCode` | Optional | |
| `alias` | Optional | Stored as `externalKeys.alias` |

---

### Add Users to Groups

| Column | Required | Notes |
|--------|----------|-------|
| `orgId` | **Required** | Pre-filled by template |
| `groupId` | **Required** | Pre-filled by template |
| `groupName` | Optional | Reference only; shown in results |
| `userId` | **Required** | Fill in after download |
| `userEmail` | Optional | Reference only; shown in results |

---

### Add Users to Org

| Column | Required | Notes |
|--------|----------|-------|
| `orgId` | **Required** | Pre-filled by template |
| `orgName` | Optional | Reference only; ignored on upload |
| `userId` | **Required** | Fill in after download |
| `username` | Optional | Reference only; shown in results |
| `email` | Optional | Reference only; shown in results |
| `firstName` | Optional | Sent in API body if present |
| `lastName` | Optional | Sent in API body if present |
| `defaultLanguage` | Optional | Sent in API body if present |
| `roles` | Optional | Pipe-delimited; sent as array |
| `federated` | Optional | Sent in API body if present |
| `groups` | Optional | Pipe-delimited; sent as array |

---

### Remove Users from Org

| Column | Required | Notes |
|--------|----------|-------|
| `orgId` | **Required** | Pre-filled by template |
| `orgName` | Optional | Reference only; ignored on upload |
| `userId` | **Required** | Fill in after download |
| `username` | Optional | Reference only; shown in results |

---

## How to Run

### Prerequisites

- Node.js 18+
- Angular CLI: `npm install -g @angular/cli`

### Install

```bash
cd ops-utility
npm install
```

### Configure Environment

Edit `src/environments/environment.ts` for local development:

```ts
export const environment = {
  production: false,

  // API base URL (no trailing slash)
  apiBaseUrl: 'https://your-api.internal/business/ciam-identity-management/v1',

  // UI gateway URL (used for org search views)
  apiGatewayUrl: 'https://your-api.internal/business/ciam-identity-management-ui-gateway/v1',

  // PingOne base URL
  pingAuthUrl: 'https://login-uat.equifax.com',

  // OAuth2 client registered in PingOne for this app
  pingClientId: 'your-client-id',

  // Must exactly match the redirect URI registered in PingOne
  pingRedirectUri: 'http://localhost:4200',

  // offline_access is required for refresh token support
  pingScopes: 'openid profile email user offline_access'
};
```

Edit `src/environments/environment.prod.ts` for production builds.

### Start the Mock Server (local development)

A local Express mock server is included at `mock-server/`. It implements all API endpoints used by the app and runs on port 3001.

```bash
cd mock-server
npm install      # first time only
node server.js
# Listening on http://localhost:3001
```

Or from the project root:

```bash
node mock-server/server.js
```

The mock server handles CORS automatically and requires no auth headers, so you can develop without a live PingOne session. To bypass the PingOne redirect during local development, point the environment URLs at `http://localhost:3001/...` (the default `environment.ts` already does this).

### Start the Angular Dev Server

```bash
ng serve
# Opens http://localhost:4200
```

On first load you will be redirected to PingOne to authenticate (unless using the mock server with auth bypassed). After login, PingOne redirects back to `http://localhost:4200?code=…` and the app completes the PKCE exchange.

### Proxy Configuration

`proxy.conf.json` is present at the project root and maps `/api-proxy` → `http://localhost:4300` for cases where the API runs behind a local reverse proxy. If your API is directly accessible, the proxy config is not needed.

### Production Build

```bash
ng build --configuration production
# Output → dist/ops-utility/
```

Serve `dist/ops-utility/` from any static host. Because the app uses HTML5 routing, configure the server to fall back to `index.html` for all routes:

**Nginx:**
```nginx
location / {
  root /var/www/ops-utility;
  try_files $uri $uri/ /index.html;
}
```

---

## Auth Flow (PKCE + Refresh Token)

1. On app load, `APP_INITIALIZER` calls `AuthService.initializeAuth()`.
2. If a refresh token exists in `sessionStorage` (`pkce_refresh_token`), the app silently exchanges it for a new access token before rendering.
3. Otherwise, if no `?code=` param is in the URL, the app redirects to PingOne with a PKCE challenge (`code_challenge` + `code_challenge_method=S256`).
4. PingOne redirects back to `pingRedirectUri?code=…`. The app exchanges the code for an access + refresh token pair.
5. The access token is held **in memory only** — never written to storage. The refresh token is stored in `sessionStorage` only.
6. The `code_verifier` is stored in `sessionStorage` only for the duration of the PKCE round-trip and deleted immediately after the exchange.
7. All `HttpClient` requests carry the token via `AuthInterceptor`.
8. On a `401` response the interceptor calls `tryRefreshOrRedirect()` — if a valid refresh token is available it silently refreshes and retries the original request; otherwise it redirects to PingOne. Concurrent 401s are deduplicated (only one refresh request goes out).

The `offline_access` scope must be included in `pingScopes` for PingOne to issue a refresh token.

---

## Project Structure

```
ops-utility/
├── mock-server/
│   ├── server.js          Express mock API (port 3001)
│   ├── data.js            Seed data (orgs, users, groups)
│   └── config.json        Port configuration
│
├── src/
│   ├── app/
│   │   ├── auth/
│   │   │   ├── auth.service.ts        PKCE flow, token storage, refresh logic
│   │   │   ├── auth.interceptor.ts    Attaches Bearer token; handles 401 → refresh
│   │   │   └── auth.guard.ts          CanActivate guard for all routes
│   │   │
│   │   ├── constants/
│   │   │   └── csv-limits.ts          MAX_CSV_FILE_SIZE_BYTES, MAX_CSV_ROW_COUNT, etc.
│   │   │
│   │   ├── services/
│   │   │   ├── organization.service.ts  Org search, create, add/remove users, children
│   │   │   ├── user.service.ts          Get user, patch org-user, suspend/unsuspend
│   │   │   ├── group.service.ts         Search groups, add user to group
│   │   │   └── csv.service.ts           Parse (PapaParse), download, file/row validation
│   │   │
│   │   ├── components/
│   │   │   ├── nav/                     Top navigation bar
│   │   │   ├── home/                    Dashboard / screen directory
│   │   │   ├── org-search/              Org Search & Export
│   │   │   ├── create-organizations/    Bulk create orgs from CSV
│   │   │   ├── update-user-status/      Bulk suspend / unsuspend
│   │   │   ├── update-user-profile/     Bulk profile patch
│   │   │   ├── add-users-to-groups/     Bulk add users to groups
│   │   │   ├── add-users-to-org/        Bulk add users to orgs
│   │   │   └── delete-users-from-org/   Bulk remove users from orgs
│   │   │
│   │   └── app.routes.ts               Lazy-loaded route definitions
│   │
│   ├── environments/
│   │   ├── environment.ts              Local dev config
│   │   └── environment.prod.ts         Production config
│   │
│   └── styles/
│       └── _variables.scss             EFX design tokens (colors, fonts)
│
├── proxy.conf.json                     Angular dev proxy config
└── angular.json
```
