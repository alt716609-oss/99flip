import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  consumePendingClaim,
  createOAuthState,
  createPendingClaim,
  deleteDiscordSession,
  getAppUrl,
  getDiscordSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  resolveRequestOrigin,
  sha256Hex,
} from './oauthHelpers.ts';

test('OAuth state succeeds with matching cookie nonce and is single-use', () => {
  const proof = 'client-proof-123';
  const { state, nonce } = createOAuthState(sha256Hex(proof));

  const first = consumeOAuthState(state, nonce);
  assert.equal(first.status, 'valid');

  const replay = consumeOAuthState(state, nonce);
  assert.equal(replay.status, 'invalid');
});

test('OAuth state falls back to proof verification when 3P iframe cookie is blocked', () => {
  const proof = 'browser-bound-secret-proof';
  const proofHash = sha256Hex(proof);
  const { state } = createOAuthState(proofHash);

  const consumed = consumeOAuthState(state, undefined);
  assert.equal(consumed.status, 'needs_proof');
  if (consumed.status === 'needs_proof') {
    assert.equal(consumed.proofHash, proofHash);
  }
});

test('OAuth state rejects wrong cookie nonce even when proofHash is set', () => {
  const { state } = createOAuthState(sha256Hex('proof'));
  const result = consumeOAuthState(state, 'tampered-nonce');
  assert.equal(result.status, 'invalid');
});

test('Pending claim activates session only with matching clientProof and is single-use', () => {
  const proof = 'my-unique-proof-hex';
  const sessionId = 'sess-abc-123';
  const claimCode = createPendingClaim(sha256Hex(proof), sessionId, {
    accessToken: 'discord-tok',
    discordUser: {
      id: '123456789012345678',
      username: 'ps99player',
      globalName: 'PS99 Player',
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    },
    guildJoinStatus: 'joined',
  });

  // Session should NOT be active before claim
  assert.equal(getDiscordSession(sessionId), null);

  // Wrong proof fails and consumes claim
  const bad = consumePendingClaim(claimCode, 'wrong-proof');
  assert.equal(bad, null);
  assert.equal(getDiscordSession(sessionId), null);

  // Fresh claim with valid proof succeeds
  const claimCode2 = createPendingClaim(sha256Hex(proof), sessionId, {
    accessToken: 'discord-tok',
    discordUser: {
      id: '123456789012345678',
      username: 'ps99player',
      globalName: 'PS99 Player',
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    },
    guildJoinStatus: 'joined',
  });
  const good = consumePendingClaim(claimCode2, proof);
  assert.ok(good);
  assert.equal(good.session.discordUser.username, 'ps99player');
  assert.ok(getDiscordSession(sessionId));

  // Replay fails
  assert.equal(consumePendingClaim(claimCode2, proof), null);
  deleteDiscordSession(sessionId);
});

test('getAppUrl and getRedirectUri handle placeholder MY_APP_URL safely', () => {
  const prev = process.env['APP_URL'];
  process.env['APP_URL'] = 'MY_APP_URL';
  assert.equal(getAppUrl(), 'http://localhost:3000');
  assert.equal(getRedirectUri('/auth/callback'), 'http://localhost:3000/auth/callback');
  assert.equal(isAllowedRequestOrigin('http://localhost:3000'), true);

  process.env['APP_URL'] = 'https://ais-dev-example.run.app/';
  assert.equal(getAppUrl(), 'https://ais-dev-example.run.app');
  assert.equal(getRedirectUri('/auth/callback'), 'https://ais-dev-example.run.app/auth/callback');
  assert.equal(isAllowedRequestOrigin('https://ais-dev-example.run.app'), true);
  assert.equal(isAllowedRequestOrigin('https://evil.example.com'), false);

  if (prev === undefined) delete process.env['APP_URL'];
  else process.env['APP_URL'] = prev;
});

test('resolveRequestOrigin and getRedirectUri support custom hosted domains and proxy headers', () => {
  const prevApp = process.env['APP_URL'];
  const prevRender = process.env['RENDER_EXTERNAL_URL'];

  process.env['APP_URL'] = 'MY_APP_URL';
  process.env['RENDER_EXTERNAL_URL'] = 'https://ps99flips.onrender.com/';
  assert.equal(getAppUrl(), 'https://ps99flips.onrender.com');
  assert.equal(
    getRedirectUri('/auth/callback'),
    'https://ps99flips.onrender.com/auth/callback'
  );

  // Behind AI Studio Nginx (Host: localhost:3000) -> falls back to APP_URL
  process.env['APP_URL'] = 'https://ais-pre-example.run.app';
  const aiStudioReq = {
    headers: { host: 'localhost:3000' },
  };
  assert.equal(resolveRequestOrigin(aiStudioReq), 'https://ais-pre-example.run.app');

  // Custom hosted domain with x-forwarded-host -> uses live domain & allows its origin
  const customReq = {
    headers: {
      'x-forwarded-host': 'ps99flip.com',
      'x-forwarded-proto': 'https',
    },
  };
  assert.equal(resolveRequestOrigin(customReq), 'https://ps99flip.com');
  assert.equal(getRedirectUri('/auth/callback', customReq), 'https://ps99flip.com/auth/callback');
  assert.equal(isAllowedRequestOrigin('https://ps99flip.com', customReq), true);
  assert.equal(isAllowedRequestOrigin('https://evil.example.com', customReq), false);

  // Invalid/injected host headers are ignored safely
  const spoofedReq = {
    headers: {
      'x-forwarded-host': 'evil.com/steal',
      'x-forwarded-proto': 'https',
    },
  };
  assert.equal(resolveRequestOrigin(spoofedReq), 'https://ais-pre-example.run.app');

  if (prevApp === undefined) delete process.env['APP_URL'];
  else process.env['APP_URL'] = prevApp;
  if (prevRender === undefined) delete process.env['RENDER_EXTERNAL_URL'];
  else process.env['RENDER_EXTERNAL_URL'] = prevRender;
});

test('OAuth state preserves exact redirectUri and callback HTML handles opener-less success/error', () => {
  const proofHash = sha256Hex('proof-xyz');
  const { state, nonce } = createOAuthState(proofHash, 'https://ps99flip.com/auth/callback');
  const consumed = consumeOAuthState(state, nonce);
  assert.equal(consumed.status, 'valid');
  if (consumed.status === 'valid') {
    assert.equal(consumed.redirectUri, 'https://ps99flip.com/auth/callback');
  }

  const okHtml = renderOAuthCallbackHtml(true, undefined, 'claim-123');
  assert.ok(okHtml.includes('#discord_claim=claim-123'));
  assert.ok(okHtml.includes('ps99_discord_oauth'));

  const errHtml = renderOAuthCallbackHtml(
    false,
    'Invalid redirect_uri',
    undefined,
    'https://ps99flip.com/auth/callback'
  );
  assert.ok(errHtml.includes('Discord Auth Error'));
  assert.ok(errHtml.includes('https://ps99flip.com/auth/callback'));
  assert.ok(errHtml.includes('Back to 99flip'));
});

