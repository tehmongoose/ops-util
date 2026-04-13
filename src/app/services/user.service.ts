import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface GlobalUserOrganization {
  id: string;
  store?: string;
  type?: string;
  roles?: string[];
  orgUserStatus?: string; // 'ACTIVE' | 'DEACTIVATED'
}

export interface GlobalUserResponse {
  userId: string;
  username?: string;
  email?: string;
  type?: string;
  status?: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  defaultLanguage?: string;
  scrambleEnabled?: boolean;
  roles?: string[];
  federated?: boolean | null;
  groups?: string[];
  lastSignIn?: string | null;
  orgs?: GlobalUserOrganization[];
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly base = environment.apiBaseUrl;

  constructor(private http: HttpClient) {}

  // GET /users/{userId}
  getUser(userId: string): Observable<GlobalUserResponse> {
    return this.http.get<GlobalUserResponse>(`${this.base}/users/${userId}`);
  }

  // PATCH /orgs/{orgId}/users/{userId} — partial profile update (username, firstName, lastName, etc.)
  patchOrgUser(orgId: string, userId: string, payload: Record<string, unknown>): Observable<unknown> {
    return this.http.patch(`${this.base}/orgs/${orgId}/users/${userId}`, payload);
  }

  // ENABLED  → POST /users/{userId}/lifecycle/unsuspend
  // DISABLED → POST /users/{userId}/lifecycle/suspend
  modifyStatus(userId: string, status: string): Observable<unknown> {
    const action = status.toUpperCase() === 'ENABLED' ? 'unsuspend' : 'suspend';
    return this.http.post(`${this.base}/users/${userId}/lifecycle/${action}`, {});
  }
}
