export interface RobloxSessionPayload {
  connected: boolean;
  sessionToken?: string;
  robloxUser?: {
    id: number;
    username: string;
    displayName: string;
    avatarUrl: string;
    verificationMethod?: string;
  };
  profile?: any;
  trades?: any[];
  transactions?: any[];
}

const ROBLOX_SESSION_STORAGE_KEY = 'ps99_roblox_sid';

let memoryRobloxSessionToken: string | null = (() => {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(ROBLOX_SESSION_STORAGE_KEY) : null;
  } catch {
    return null;
  }
})();

export function getRobloxSessionToken(): string | null {
  return memoryRobloxSessionToken;
}

export function setRobloxSessionToken(token: string | null): void {
  memoryRobloxSessionToken = token;
  try {
    if (typeof window !== 'undefined') {
      if (token) {
        window.sessionStorage.setItem(ROBLOX_SESSION_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(ROBLOX_SESSION_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearRobloxSessionToken(): void {
  setRobloxSessionToken(null);
}

export function buildRobloxHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (memoryRobloxSessionToken) {
    headers['X-Roblox-Session'] = memoryRobloxSessionToken;
  }
  return headers;
}

export async function fetchRobloxAuthStatus(): Promise<RobloxSessionPayload> {
  const res = await fetch('/api/roblox/auth/status', {
    credentials: 'include',
    headers: buildRobloxHeaders(),
  });
  if (!res.ok) return { connected: false };
  return (await res.json()) as RobloxSessionPayload;
}

export async function logoutRobloxSession(): Promise<void> {
  try {
    await fetch('/api/roblox/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: buildRobloxHeaders(),
    });
  } catch {
    // Ignore network logout errors
  } finally {
    clearRobloxSessionToken();
  }
}
