import crypto from 'node:crypto';
import type { PoolClient } from 'pg';

export function hashMagicToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateMagicToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function buildMagicLinkUrl(rawToken: string, requestOrigin?: string): string {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ||
    requestOrigin ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
  return `${base}/v/${rawToken}`;
}

export async function issueMagicLink(params: {
  client: PoolClient;
  agencyId: string;
  viewingId: string;
  revokeExisting?: boolean;
  ttlDays?: number;
  requestOrigin?: string;
}): Promise<{ token: string; url: string; expiresAt: string }> {
  const ttlDays = params.ttlDays ?? 7;

  if (params.revokeExisting) {
    await params.client.query(
      `UPDATE magic_links
       SET revoked_at = now()
       WHERE viewing_id = $1 AND agency_id = $2 AND revoked_at IS NULL`,
      [params.viewingId, params.agencyId],
    );
  }

  const rawToken = generateMagicToken();
  const tokenHash = hashMagicToken(rawToken);

  const inserted = await params.client.query<{ expires_at: Date }>(
    `INSERT INTO magic_links (agency_id, viewing_id, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' days')::interval)
     RETURNING expires_at`,
    [params.agencyId, params.viewingId, tokenHash, String(ttlDays)],
  );

  return {
    token: rawToken,
    url: buildMagicLinkUrl(rawToken, params.requestOrigin),
    expiresAt: inserted.rows[0]!.expires_at.toISOString(),
  };
}
