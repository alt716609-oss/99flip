import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CLAIM_TTL_MS = 2 * 60 * 1000; // 2 minutes
const MAX_PENDING_STATES = 1000;
const MAX_PENDING_CLAIMS = 1000;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_SESSIONS = 5000;

export interface DiscordUserIdentity {
  id: string;
  username: string;
  globalName: string;
  avatarUrl: string;
  email?: string | null;
}

export interface DiscordOAuthSession {
  accessToken: string;
  refreshToken?: string;
  discordUser: DiscordUserIdentity;
  guildJoinStatus: 'joined' | 'already_member' | 'skipped' | 'error';
  guildJoinError?: string;
  expiresAt: number;
}

export interface RobloxAuthSession {
  robloxId: number;
  robloxUsername: string;
  displayName: string;
  avatarUrl: string;
  verificationMethod: string;
  expiresAt: number;
}

export interface RequestLike {
  headers?: Record<string, string | string[] | undefined>;
  protocol?: string;
  secure?: boolean;
}

interface PendingStateEntry {
  nonceHash: string;
  proofHash: string | null;
  redirectUri?: string;
  expiresAt: number;
}

interface PendingClaimEntry {
  proofHash: string | null;
  sessionId: string;
  sessionPayload: Omit<DiscordOAuthSession, 'expiresAt'>;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __ps99OAuthPendingStates?: Map<string, PendingStateEntry>;
  __ps99OAuthPendingClaims?: Map<string, PendingClaimEntry>;
  __ps99OAuthSessions?: Map<string, DiscordOAuthSession>;
  __ps99RobloxSessions?: Map<string, RobloxAuthSession>;
};

const pendingStates = (globalStore.__ps99OAuthPendingStates ??= new Map());
const pendingClaims = (globalStore.__ps99OAuthPendingClaims ??= new Map());
const sessions = (globalStore.__ps99OAuthSessions ??= new Map());
const robloxSessions = (globalStore.__ps99RobloxSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';
export const ROBLOX_SESSION_COOKIE_NAME = 'ps99_roblox_session';

function normalizeOrigin(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === 'MY_APP_URL') {
    return null;
  }
  const withScheme =
    /^https?:\/\//i.test(trimmed)
      ? trimmed
      : /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)
        ? `http://${trimmed}`
        : `https://${trimmed}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

function getHeaderValue(req: RequestLike | undefined, name: string): string | undefined {
  const val = req?.headers?.[name.toLowerCase()];
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return undefined;
}

function sanitizePublicHost(rawHost: string | undefined): string | null {
  if (!rawHost) return null;
  const first = rawHost.split(',')[0]?.trim().toLowerCase() || '';
  if (!first || !/^[a-z0-9.-]+(:\d{1,5})?$/.test(first)) {
    return null;
  }
  const hostOnly = first.split(':')[0] || '';
  if (!hostOnly || hostOnly === 'localhost' || hostOnly === '127.0.0.1' || hostOnly === '0.0.0.0') {
    return null;
  }
  return first;
}

export function getAppUrl(): string {
  const flyApp = (process.env['FLY_APP_NAME'] || '').trim();
  const candidates = [
    process.env['APP_URL'],
    process.env['PUBLIC_URL'],
    process.env['SITE_URL'],
    process.env['RENDER_EXTERNAL_URL'],
    process.env['RAILWAY_PUBLIC_DOMAIN'],
    process.env['VERCEL_PROJECT_PRODUCTION_URL'],
    process.env['VERCEL_URL'],
    flyApp ? `https://${flyApp}.fly.dev` : undefined,
  ];
  for (const candidate of candidates) {
    const origin = normalizeOrigin(candidate);
    if (origin) return origin;
  }
  return 'http://localhost:3000';
}

export function resolveRequestOrigin(req?: RequestLike): string {
  const forwardedHost = sanitizePublicHost(getHeaderValue(req, 'x-forwarded-host'));
  const directHost = sanitizePublicHost(getHeaderValue(req, 'host'));
  const publicHost = forwardedHost || directHost;
  if (publicHost) {
    const rawProto = getHeaderValue(req, 'x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
    const origin = normalizeOrigin(`${proto}://${publicHost}`);
    if (origin) return origin;
  }
  return getAppUrl();
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined,
  req?: RequestLike
): boolean {
  if (!originHeader) return false;
  if (originHeader === getExpectedOrigin()) return true;
  if (req && originHeader === resolveRequestOrigin(req)) return true;
  const extraAllowed = (process.env['ALLOWED_ORIGINS'] || '')
    .split(',')
    .map((s) => normalizeOrigin(s))
    .filter((s): s is string => Boolean(s));
  if (extraAllowed.includes(originHeader)) return true;
  if (
    (!process.env['APP_URL'] || process.env['APP_URL'] === 'MY_APP_URL') &&
    originHeader === 'http://localhost:3000'
  ) {
    return true;
  }
  return false;
}

export function getRedirectUri(callbackPath = '/auth/callback', req?: RequestLike): string {
  return `${resolveRequestOrigin(req)}${callbackPath}`;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  return aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf);
}

export function createOAuthState(
  proofHash?: string | null,
  redirectUri?: string
): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const normalizedProofHash =
    typeof proofHash === 'string' && /^[a-f0-9]{64}$/i.test(proofHash)
      ? proofHash.toLowerCase()
      : null;

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    proofHash: normalizedProofHash,
    redirectUri,
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export type StateConsumeResult =
  | { status: 'valid'; proofHash: string | null; redirectUri?: string }
  | { status: 'needs_proof'; proofHash: string; redirectUri?: string }
  | { status: 'invalid' };

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): StateConsumeResult {
  if (!incomingState) return { status: 'invalid' };
  const entry = pendingStates.get(incomingState);
  if (!entry) return { status: 'invalid' };
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return { status: 'invalid' };

  if (cookieNonce) {
    if (timingSafeHexEqual(entry.nonceHash, sha256Hex(cookieNonce))) {
      return { status: 'valid', proofHash: entry.proofHash, redirectUri: entry.redirectUri };
    }
    return { status: 'invalid' };
  }

  // Fallback for browsers blocking 3P iframe cookies: require matching clientProof via /api/auth/claim
  if (entry.proofHash) {
    return { status: 'needs_proof', proofHash: entry.proofHash, redirectUri: entry.redirectUri };
  }

  return { status: 'invalid' };
}

export function createPendingClaim(
  proofHash: string | null,
  sessionId: string,
  sessionPayload: Omit<DiscordOAuthSession, 'expiresAt'>
): string {
  const now = Date.now();
  for (const [key, entry] of pendingClaims.entries()) {
    if (entry.expiresAt <= now) pendingClaims.delete(key);
  }
  while (pendingClaims.size >= MAX_PENDING_CLAIMS) {
    const oldestKey = pendingClaims.keys().next().value;
    if (!oldestKey) break;
    pendingClaims.delete(oldestKey);
  }

  const claimCode = crypto.randomBytes(24).toString('hex');
  pendingClaims.set(claimCode, {
    proofHash,
    sessionId,
    sessionPayload,
    expiresAt: now + CLAIM_TTL_MS,
  });
  return claimCode;
}

export function consumePendingClaim(
  claimCode: string | undefined,
  clientProof: string | undefined
): { sessionId: string; session: DiscordOAuthSession } | null {
  if (!claimCode || !clientProof) return null;
  const entry = pendingClaims.get(claimCode);
  if (!entry) return null;
  pendingClaims.delete(claimCode); // Single-use
  if (entry.expiresAt <= Date.now()) return null;

  if (entry.proofHash) {
    if (!timingSafeHexEqual(entry.proofHash, sha256Hex(clientProof))) {
      return null;
    }
  }

  saveDiscordSession(entry.sessionId, entry.sessionPayload);
  const activated = getDiscordSession(entry.sessionId);
  if (!activated) return null;
  return { sessionId: entry.sessionId, session: activated };
}

export function saveDiscordSession(
  sessionId: string,
  payload: Omit<DiscordOAuthSession, 'expiresAt'>
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    ...payload,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getDiscordSession(sessionId: string | undefined): DiscordOAuthSession | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteDiscordSession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function saveRobloxSession(
  sessionId: string,
  payload: Omit<RobloxAuthSession, 'expiresAt'>
): void {
  const now = Date.now();
  for (const [key, entry] of robloxSessions.entries()) {
    if (entry.expiresAt <= now) robloxSessions.delete(key);
  }
  while (robloxSessions.size >= MAX_SESSIONS) {
    const oldestKey = robloxSessions.keys().next().value;
    if (!oldestKey) break;
    robloxSessions.delete(oldestKey);
  }
  robloxSessions.set(sessionId, {
    ...payload,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getRobloxSession(sessionId: string | undefined): RobloxAuthSession | null {
  if (!sessionId) return null;
  const entry = robloxSessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    robloxSessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteRobloxSession(sessionId: string | undefined): void {
  if (sessionId) robloxSessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  claimCode?: string,
  redirectUriUsed?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', claimCode: claimCode || null }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Discord verified! Returning you to 99flip...'
    : errorMessage || 'Discord authentication failed. You can close this window and try again.';
  const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const redirectHint =
    !success && redirectUriUsed
      ? `<div class="hint"><strong>Redirect URI used:</strong><code>${escapeHtml(redirectUriUsed)}</code></div>`
      : '';

  const fallbackHref =
    success && claimCode ? `/#discord_claim=${encodeURIComponent(claimCode)}` : '/';

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>99flip · Discord Verification</title>
    <style>
      body { background: #070b12; color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; text-align: center; padding: 24px; box-sizing: border-box; }
      .card { background: #0e1523; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 28px 32px; max-width: 440px; width: 100%; box-shadow: 0 24px 60px rgba(0,0,0,0.6); }
      .badge { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 12px; margin-bottom: 14px; font-size: 20px; background: ${success ? 'rgba(16,185,129,0.16)' : 'rgba(244,63,94,0.16)'}; color: ${success ? '#34d399' : '#fb7185'}; border: 1px solid ${success ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.35)'}; }
      h1 { font-size: 17px; margin: 0 0 8px; color: #ffffff; }
      p { font-size: 13px; color: #94a3b8; margin: 0; line-height: 1.5; word-break: break-word; }
      .hint { margin-top: 14px; padding: 10px 12px; border-radius: 10px; background: #080c14; border: 1px solid rgba(255,255,255,0.08); text-align: left; font-size: 11px; color: #cbd5e1; }
      .hint code { display: block; margin-top: 4px; color: #38bdf8; word-break: break-all; font-family: ui-monospace, monospace; }
      .btn { display: inline-block; margin-top: 16px; padding: 9px 16px; border-radius: 10px; background: #1e293b; color: #f8fafc; font-size: 12px; font-weight: 600; text-decoration: none; border: 1px solid rgba(255,255,255,0.12); cursor: pointer; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="badge">${success ? '✓' : '!'}</div>
      <h1>${success ? 'Discord Verified' : 'Discord Auth Error'}</h1>
      <p>${escapeHtml(statusText)}</p>
      ${redirectHint}
      ${!success ? `<a class="btn" href="/">Back to 99flip</a>` : ''}
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        var delivered = false;
        try {
          if (typeof BroadcastChannel !== 'undefined') {
            var ch = new BroadcastChannel('ps99_discord_oauth');
            ch.postMessage(msg);
            ch.close();
          }
        } catch (e) {}
        if (window.opener) {
          try {
            window.opener.postMessage(msg, window.location.origin);
            delivered = true;
          } catch (e) {}
          if (msg.type === 'OAUTH_AUTH_SUCCESS' || delivered) {
            setTimeout(function () { window.close(); }, 120);
          }
        } else if (msg.type === 'OAUTH_AUTH_SUCCESS') {
          window.location.href = ${JSON.stringify(fallbackHref)};
        }
      })();
    </script>
  </body>
</html>`;
}

