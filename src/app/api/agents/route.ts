import { requireSession } from '@/lib/auth';
import { withRls } from '@/lib/db';
import { jsonOk } from '@/lib/http';

interface AgentRow {
  id: string;
  full_name: string;
  email: string;
  work_start_time: string;
  work_end_time: string;
  work_days: number[];
}

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (auth.error) return auth.error;

  const agents = await withRls(auth.session, async (client) => {
    const res = await client.query<AgentRow>(
      `SELECT
         id,
         full_name,
         email,
         to_char(work_start_time, 'HH24:MI') AS work_start_time,
         to_char(work_end_time, 'HH24:MI') AS work_end_time,
         work_days
       FROM users
       WHERE role = 'agent'
       ORDER BY full_name ASC`,
    );
    return res.rows;
  });

  return jsonOk({
    agents: agents.map((a) => ({
      id: a.id,
      fullName: a.full_name,
      email: a.email,
      workStartTime: a.work_start_time,
      workEndTime: a.work_end_time,
      workDays: a.work_days,
    })),
  });
}
