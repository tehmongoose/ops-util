import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface Group {
  id: string;
  name: string;
}

interface GroupsResponse {
  content?: Array<{ id: string; name: string; [key: string]: unknown }>;
  totalElements?: number;
}

@Injectable({ providedIn: 'root' })
export class GroupService {
  private readonly gateway = environment.apiGatewayUrl;

  constructor(private http: HttpClient) {}

  // GET gateway/{orgId}/groups?search=...&page=0&size=100
  searchGroups(orgId: string, searchTerm: string, size = 100): Observable<Group[]> {
    let params = new HttpParams().set('page', '0').set('size', String(size));
    if (searchTerm.trim()) params = params.set('search', searchTerm.trim());
    return this.http
      .get<GroupsResponse>(`${this.gateway}/${orgId}/groups`, { params })
      .pipe(map(res => (res.content ?? []).map(g => ({ id: g['id'] as string, name: g['name'] as string }))));
  }

  // PUT gateway/{orgId}/groups/{groupId}/users/{userId}
  addUserToGroup(orgId: string, groupId: string, userId: string): Observable<unknown> {
    return this.http.put(`${this.gateway}/${orgId}/groups/${groupId}/users/${userId}`, {});
  }
}
