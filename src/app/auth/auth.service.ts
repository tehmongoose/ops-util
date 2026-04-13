import { Injectable, signal } from '@angular/core';
import { environment } from '../../environments/environment';

const VERIFIER_KEY      = 'pkce_code_verifier';
const REFRESH_TOKEN_KEY = 'pkce_refresh_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;          // epoch ms
  private refreshInProgress: Promise<boolean> | null = null;

  readonly availableStores = signal<string[]>([]);
  readonly selectedStore   = signal<string>('');

  setSelectedStore(store: string): void {
    this.selectedStore.set(store);
  }

  // Called by APP_INITIALIZER before the app renders.
  async initializeAuth(): Promise<void> {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');

    if (code) {
      const verifier = sessionStorage.getItem(VERIFIER_KEY);
      if (!verifier) {
        window.history.replaceState({}, document.title, window.location.pathname);
        await this.redirectToPingOne();
        return new Promise(() => { /* navigating away */ });
      }
      await this.exchangeCodeForToken(code);
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    if (this.accessToken) return;

    // Try a stored refresh token before sending the user to the login page
    const storedRefresh = sessionStorage.getItem(REFRESH_TOKEN_KEY);
    if (storedRefresh) {
      const ok = await this.doRefresh(storedRefresh);
      if (ok) return;
      // Refresh failed (token expired/revoked); fall through to full re-auth
    }

    await this.redirectToPingOne();
    return new Promise(() => { /* intentionally never resolves */ });
  }

  getToken(): string | null {
    return this.accessToken;
  }

  isAuthenticated(): boolean {
    return this.accessToken !== null;
  }

  isTokenExpired(): boolean {
    return Date.now() >= this.tokenExpiresAt;
  }

  /**
   * Called by the interceptor on 401.
   * Attempts a silent token refresh; if that fails, redirects to PingOne.
   * Returns true if a new access token was obtained (caller should retry the request).
   */
  async tryRefreshOrRedirect(): Promise<boolean> {
    const ok = await this.performRefresh();
    if (!ok) {
      await this.redirectToPingOne();
    }
    return ok;
  }

  // Public so the interceptor can trigger re-auth when needed
  async redirectToPingOne(): Promise<void> {
    const verifier  = this.generateCodeVerifier();
    const challenge = await this.generateCodeChallenge(verifier);
    sessionStorage.setItem(VERIFIER_KEY, verifier);

    const authParams = new URLSearchParams({
      response_type: 'code',
      client_id:     environment.pingClientId,
      redirect_uri:  environment.pingRedirectUri,
      scope:         environment.pingScopes,
      code_challenge:        challenge,
      code_challenge_method: 'S256',
      state: this.generateState()
    });

    window.location.href =
      `${environment.pingAuthUrl}/as/authorize?${authParams.toString()}`;
  }

  // ── Private ──────────────────────────────────────────────────────────────

  private async exchangeCodeForToken(code: string): Promise<void> {
    const verifier = sessionStorage.getItem(VERIFIER_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);

    if (!verifier) {
      throw new Error('PKCE code_verifier not found in sessionStorage.');
    }

    const body = new URLSearchParams({
      grant_type:    'authorization_code',
      code,
      redirect_uri:  environment.pingRedirectUri,
      client_id:     environment.pingClientId,
      code_verifier: verifier
    });

    const response = await fetch(`${environment.pingAuthUrl}/as/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });

    if (!response.ok) {
      const text = await response.text().catch(() => response.statusText);
      throw new Error(`Token exchange failed (${response.status}): ${text}`);
    }

    this.storeTokenResponse(await response.json());
  }

  /**
   * Deduplicates concurrent refresh attempts — if a refresh is already
   * in-flight, all callers wait for the same promise.
   */
  private performRefresh(): Promise<boolean> {
    if (!this.refreshInProgress) {
      const token = sessionStorage.getItem(REFRESH_TOKEN_KEY) ?? '';
      this.refreshInProgress = this.doRefresh(token)
        .finally(() => { this.refreshInProgress = null; });
    }
    return this.refreshInProgress;
  }

  private async doRefresh(refreshToken: string): Promise<boolean> {
    if (!refreshToken) return false;

    try {
      const body = new URLSearchParams({
        grant_type:    'refresh_token',
        refresh_token: refreshToken,
        client_id:     environment.pingClientId
      });

      const response = await fetch(`${environment.pingAuthUrl}/as/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString()
      });

      if (!response.ok) {
        sessionStorage.removeItem(REFRESH_TOKEN_KEY);
        return false;
      }

      this.storeTokenResponse(await response.json());
      return true;
    } catch {
      return false;
    }
  }

  private storeTokenResponse(data: Record<string, unknown>): void {
    this.accessToken    = data['access_token'] as string;
    this.tokenExpiresAt = Date.now() + ((data['expires_in'] as number ?? 3600) - 60) * 1000;

    if (data['refresh_token']) {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, data['refresh_token'] as string);
    }

    const payload = this.parseJwt(this.accessToken ?? '');
    const stores  = Array.isArray(payload['stores']) ? (payload['stores'] as string[]) : [];
    this.availableStores.set(stores);
    this.selectedStore.set(stores[0] ?? '');
  }

  private parseJwt(token: string): Record<string, unknown> {
    try {
      const payload = token.split('.')[1];
      const padded  = payload.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(padded));
    } catch {
      return {};
    }
  }

  private generateCodeVerifier(): string {
    const bytes = new Uint8Array(64);
    crypto.getRandomValues(bytes);
    return this.base64UrlEncode(bytes);
  }

  private async generateCodeChallenge(verifier: string): Promise<string> {
    const encoded = new TextEncoder().encode(verifier);
    const digest  = await crypto.subtle.digest('SHA-256', encoded);
    return this.base64UrlEncode(new Uint8Array(digest));
  }

  private generateState(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return this.base64UrlEncode(bytes);
  }

  private base64UrlEncode(bytes: Uint8Array): string {
    return btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }
}
