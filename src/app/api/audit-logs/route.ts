import { requireSession } from '@/lib/auth';
import { withRls } from '@/lib/db';
import { jsonError, jsonOk } from '@/lib/http';

interface AuditLogRow {
  id: string;
  agency_id: string;
  viewing_id: string | null;
  actor_type: string;
  actor_user_id: string | null;
  actor_name: string;
  actor_role: string;
  action: string;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  created_at: Date;
}

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  if (auth.session.role !== 'agency_admin') {
    return jsonError(403, 'FORBIDDEN', 'Only Agency Admins can inspect audit logs.');
  }

  const { searchParams } = new URL(request.url);
  const rawLimit = Number(searchParams.get('limit') ?? '50');
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 50;

  const logs = await withRls(auth.session, async (client) => {
    const res = await client.query<AuditLogRow>(
      `SELECT
         id,
         agency_id,
         viewing_id,
         actor_type,
         actor_user_id,
         actor_name,
         actor_role,
         action,
         before_state,
         after_state,
         created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit],
    );
    return res.rows;
  });

  return jsonOk({
    auditLogs: logs.map((l) => ({
      id: l.id,
      agencyId: l.agency_id,
      viewingId: l.viewing_id,
      actorType: l.actor_type,
      actorUserId: l.actor_user_id,
      actorName: l.actor_name,
      actorRole: l.actor_role,
      action: l.action,
      beforeState: l.before_state,
      afterState: l.after_state,
      createdAt: l.created_at.toISOString(),
    })),
  });
}
