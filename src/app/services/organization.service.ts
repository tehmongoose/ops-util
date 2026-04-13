import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

// ── Domain types used by components ─────────────────────────────────────────

export interface Organization {
  id: string;
  name: string;
}

export interface OrgUser {
  userId: string;
  username?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  status?: string;
  orgUserStatus?: string | null;
  defaultLanguage?: string;
  scrambleEnabled?: boolean;
  roles?: string[];
  federated?: boolean | null;
  groups?: string[];
  lastSignIn?: string | null;
}

export interface SubOrganization {
  id: string;
  name: string;
  parentOrgId?: string;
}

// ── API response shapes ──────────────────────────────────────────────────────

interface OrgsSearchResponse {
  content?: Array<{ id: string; name: string; [key: string]: unknown }>;
  totalElements?: number;
}

interface OrgUsersResponse {
  content?: Array<{
    userId: string;
    email: string;
    firstName?: string;
    lastName?: string;
    status?: string;
    [key: string]: unknown;
  }>;
  totalElements?: number;
}

interface ChildrenResponse {
  content?: Array<{ id: string; name: string; parentOrgId?: string; [key: string]: unknown }>;
  totalElements?: number;
}

// ── Service ──────────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class OrganizationService {
  private readonly base = environment.apiBaseUrl;
  private readonly gateway = environment.apiGatewayUrl;

  constructor(private http: HttpClient) {}

  // GET /views/orgs-search/orgs-data?searchTerm=...&page=1&size=10&sort=NAME&order=ASC
  searchOrganizations(
    searchTerm: string,
    page: number,
    size: number
  ): Observable<{ organizations: Organization[]; totalCount: number }> {
    const params = new HttpParams()
      .set('searchTerm', searchTerm)
      .set('page', String(page + 1))   // API is 1-indexed
      .set('size', String(size))
      .set('sort', 'NAME')
      .set('order', 'ASC');

    return this.http
      .get<OrgsSearchResponse>(`${this.gateway}/views/orgs-search/orgs-data`, { params })
      .pipe(
        map(res => ({
          organizations: (res.content ?? []).map(o => ({ id: o['id'] as string, name: o['name'] as string })),
          totalCount: res.totalElements ?? 0
        }))
      );
  }

  // GET /orgs/{org_id}/users?page=0&size=1000
  getUsersByOrg(orgId: string): Observable<OrgUser[]> {
    const params = new HttpParams().set('page', '0').set('size', '1000');
    return this.http
      .get<OrgUsersResponse>(`${this.base}/orgs/${orgId}/users`, { params })
      .pipe(map(res => res.content ?? []));
  }

  // GET /orgs/{orgId}/children?page=0&size=1000
  getSubOrganizations(orgId: string): Observable<SubOrganization[]> {
    const params = new HttpParams().set('page', '0').set('size', '1000');
    return this.http
      .get<ChildrenResponse>(`${this.base}/orgs/${orgId}/children`, { params })
      .pipe(
        map(res =>
          (res.content ?? []).map(o => ({
            id: o['id'] as string,
            name: o['name'] as string,
            parentOrgId: (o['parentOrgId'] as string | undefined) ?? orgId
          }))
        )
      );
  }

  // POST /orgs/{org_id}/users/{user_id} — add an existing user to an org (userId in path)
  addExistingUserToOrg(
    orgId: string,
    userId: string,
    payload: { roles?: string[]; groups?: string[]; type?: string } = {}
  ): Observable<unknown> {
    return this.http.post(`${this.base}/orgs/${orgId}/users/${userId}`, payload);
  }

  // POST /orgs/{org_id}/users — create a brand-new user within the org
  addNewUserToOrg(
    orgId: string,
    user: { firstName: string; lastName: string; email: string; roles: string[] }
  ): Observable<unknown> {
    return this.http.post(`${this.base}/orgs/${orgId}/users`, user);
  }

  // PATCH /orgs/{org_id}/users — remove users from an org { userIds: [...] }
  removeUsersFromOrg(orgId: string, userIds: string[]): Observable<unknown> {
    return this.http.patch(`${this.base}/orgs/${orgId}/users`, { userIds });
  }

  // POST /orgs/{org_id}/users/{user_id}/lifecycle/activate
  activateUserInOrg(orgId: string, userId: string): Observable<unknown> {
    return this.http.post(`${this.base}/orgs/${orgId}/users/${userId}/lifecycle/activate`, {});
  }

  // POST /orgs/{org_id}/users/{user_id}/lifecycle/deactivate
  deactivateUserInOrg(orgId: string, userId: string): Observable<unknown> {
    return this.http.post(`${this.base}/orgs/${orgId}/users/${userId}/lifecycle/deactivate`, {});
  }

  // POST /orgs — create a root organization
  createOrganization(payload: object): Observable<unknown> {
    return this.http.post(`${this.base}/orgs`, payload);
  }

  // POST /orgs/{parentOrgId}/children — create a child organization
  createChildOrganization(parentOrgId: string, payload: object): Observable<unknown> {
    return this.http.post(`${this.base}/orgs/${parentOrgId}/children`, payload);
  }
}
