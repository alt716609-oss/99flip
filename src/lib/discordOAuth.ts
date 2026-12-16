export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

export interface DiscordSessionPayload {
  connected: boolean;
  discordUser?: {
    id: string;
    username: string;
    globalName: string;
    avatarUrl: string;
    email?: string | null;
  };
  guildJoinStatus?: 'joined' | 'already_member' | 'skipped' | 'error';
  guildJoinError?: string | null;
  profile?: any;
  trades?: any[];
  transactions?: any[];
}

export interface DiscordConfigStatus {
  oauthConfigured: boolean;
  botConfigured: boolean;
  guildConfigured: boolean;
  botOnline: boolean;
  ownerOnlyTickets: boolean;
  redirectUri: string;
}

// Session token fallback when third-party cookies are blocked inside iframes
const DISCORD_SESSION_STORAGE_KEY = 'ps99_discord_sid';

let memoryDiscordSessionToken: string | null = (() => {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(DISCORD_SESSION_STORAGE_KEY) : null;
  } catch {
    return null;
  }
})();

export function getDiscordSessionToken(): string | null {
  return memoryDiscordSessionToken;
}

export function setDiscordSessionToken(token: string | null): void {
  memoryDiscordSessionToken = token;
  try {
    if (typeof window !== 'undefined') {
      if (token) {
        window.sessionStorage.setItem(DISCORD_SESSION_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(DISCORD_SESSION_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearDiscordSessionToken(): void {
  setDiscordSessionToken(null);
}

export function buildDiscordHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (memoryDiscordSessionToken) {
    headers['X-Discord-Session'] = memoryDiscordSessionToken;
  }
  return headers;
}

async function sha256HexClient(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

function randomProofHex(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchDiscordConfigStatus(): Promise<DiscordConfigStatus | null> {
  try {
    const res = await fetch('/api/discord/config-status', { credentials: 'include' });
    if (!res.ok) return null;
    return (await res.json()) as DiscordConfigStatus;
  } catch {
    return null;
  }
}

export async function fetchDiscordAuthStatus(): Promise<DiscordSessionPayload> {
  const res = await fetch('/api/auth/status', {
    credentials: 'include',
    headers: buildDiscordHeaders(),
  });
  if (!res.ok) return { connected: false };
  return (await res.json()) as DiscordSessionPayload;
}

export async function retryDiscordGuildJoin(): Promise<DiscordSessionPayload> {
  const res = await fetch('/api/discord/retry-join', {
    method: 'POST',
    credentials: 'include',
    headers: buildDiscordHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = (await res.json().catch(() => ({}))) as DiscordSessionPayload & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not auto-join Discord server.');
  }
  return data;
}

const DISCORD_PROOF_STORAGE_KEY = 'ps99_discord_proof';

function savePendingProof(proof: string | null): void {
  try {
    if (typeof window !== 'undefined') {
      if (proof) window.sessionStorage.setItem(DISCORD_PROOF_STORAGE_KEY, proof);
      else window.sessionStorage.removeItem(DISCORD_PROOF_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function readPendingProof(): string | null {
  try {
    return typeof window !== 'undefined'
      ? window.sessionStorage.getItem(DISCORD_PROOF_STORAGE_KEY)
      : null;
  } catch {
    return null;
  }
}

export async function claimPendingDiscordHashSession(): Promise<DiscordSessionPayload | null> {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.startsWith('#discord_claim=')) return null;
  const claimCode = decodeURIComponent(hash.slice('#discord_claim='.length));
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  const clientProof = readPendingProof() || '';
  savePendingProof(null);
  if (!claimCode || !clientProof) {
    const status = await fetchDiscordAuthStatus().catch(() => ({ connected: false }));
    return status.connected ? status : null;
  }

  const claimRes = await fetch('/api/auth/claim', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ claimCode, clientProof }),
  });
  const claimData = (await claimRes.json().catch(() => ({}))) as DiscordSessionPayload & {
    sessionToken?: string;
  };
  if (claimRes.ok && claimData.connected) {
    if (claimData.sessionToken) {
      setDiscordSessionToken(claimData.sessionToken);
    }
    return claimData;
  }
  return null;
}

export async function startDiscordOAuthPopup(): Promise<DiscordSessionPayload> {
  // Open popup synchronously inside click gesture so browsers never block it
  const popup = window.open(
    '',
    'discord_oauth_popup',
    'width=540,height=740,menubar=no,toolbar=no'
  );
  if (!popup) {
    throw new Error('Popup was blocked. Please allow popups for this site to verify Discord.');
  }

  try {
    popup.document.title = '99flip · Connecting to Discord';
    popup.document.body.innerHTML =
      '<div style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#070b12;color:#e2e8f0;font-family:system-ui,sans-serif;text-align:center;"><div style="padding:24px 28px;background:#0e1523;border:1px solid rgba(255,255,255,0.1);border-radius:16px;"><p style="margin:0 0 6px;font-weight:700;font-size:15px;">Connecting to Discord...</p><p style="margin:0;font-size:12px;color:#94a3b8;">Preparing secure OAuth verification</p></div></div>';
  } catch {
    // Ignore cross-origin frame write errors
  }

  const clientProof = randomProofHex();
  savePendingProof(clientProof);
  const proofHash = await sha256HexClient(clientProof);

  let authUrl: string;
  try {
    const query = proofHash ? `?proofHash=${encodeURIComponent(proofHash)}` : '';
    const urlRes = await fetch(`/api/auth/url${query}`, { credentials: 'include' });
    const urlData = (await urlRes.json()) as { url?: string; error?: string };
    if (!urlRes.ok || !urlData.url) {
      throw new Error(urlData.error || 'Discord OAuth is not configured yet.');
    }
    authUrl = urlData.url;
  } catch (err) {
    savePendingProof(null);
    try {
      popup.close();
    } catch {
      // Ignore
    }
    throw err;
  }

  // Navigate the synchronously-opened popup to Discord's authorize URL directly
  popup.location.href = authUrl;

  return new Promise<DiscordSessionPayload>((resolve, reject) => {
    let settled = false;
    let channel: BroadcastChannel | null = null;
    let closeGraceTimer: number | null = null;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
      if (closeGraceTimer !== null) {
        window.clearTimeout(closeGraceTimer);
        closeGraceTimer = null;
      }
      if (channel) {
        try {
          channel.close();
        } catch {
          // Ignore
        }
        channel = null;
      }
    };

    const finishSuccess = async (claimCode?: string | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      savePendingProof(null);
      try {
        if (claimCode) {
          const claimRes = await fetch('/api/auth/claim', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ claimCode, clientProof }),
          });
          const claimData = (await claimRes.json().catch(() => ({}))) as DiscordSessionPayload & {
            sessionToken?: string;
            error?: string;
          };
          if (claimRes.ok && claimData.connected) {
            if (claimData.sessionToken) {
              setDiscordSessionToken(claimData.sessionToken);
            }
            resolve(claimData);
            return;
          }
          if (!claimRes.ok && claimData.error) {
            reject(new Error(claimData.error));
            return;
          }
        }

        const status = await fetchDiscordAuthStatus();
        if (!status.connected) {
          reject(
            new Error(
              'Discord session could not be verified. Please allow popups/cookies or try again.'
            )
          );
          return;
        }
        resolve(status);
      } catch {
        reject(new Error('Failed to check Discord verification status.'));
      }
    };

    const finishError = (msg: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      savePendingProof(null);
      reject(new Error(msg));
    };

    const handlePayload = (data: any) => {
      if (data?.type === 'OAUTH_AUTH_SUCCESS') {
        void finishSuccess(typeof data?.claimCode === 'string' ? data.claimCode : null);
      } else if (data?.type === 'OAUTH_AUTH_ERROR') {
        finishError(data?.error || 'Discord authentication failed.');
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (event.source !== popup) return;
      handlePayload(event.data);
    };

    window.addEventListener('message', handleMessage);

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('ps99_discord_oauth');
        channel.onmessage = (event) => handlePayload(event.data);
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    const pollTimer = window.setInterval(() => {
      if (!popup.closed || settled || closeGraceTimer !== null) return;
      // Short grace period so postMessage / BroadcastChannel delivers before popup.closed fires
      closeGraceTimer = window.setTimeout(async () => {
        if (settled) return;
        try {
          const status = await fetchDiscordAuthStatus();
          if (status.connected) {
            if (!settled) {
              settled = true;
              cleanup();
              savePendingProof(null);
              resolve(status);
            }
            return;
          }
        } catch {
          // Ignore transient status error
        }
        finishError('Discord verification window was closed before completing.');
      }, 250);
    }, 400);

    const timeoutTimer = window.setTimeout(() => {
      finishError('Discord verification timed out. Please try again.');
    }, 180_000);
  });
}
