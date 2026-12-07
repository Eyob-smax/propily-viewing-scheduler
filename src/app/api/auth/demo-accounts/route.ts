import { withPublicDb } from '@/lib/db';
import { jsonOk } from '@/lib/http';

interface DemoAccountRow {
  email: string;
  full_name: string;
  role: string;
  agency_name: string;
  agency_slug: string;
}

export async function GET() {
  const accounts = await withPublicDb(async (client) => {
    const res = await client.query<DemoAccountRow>('SELECT * FROM list_demo_accounts()');
    return res.rows;
  });

  return jsonOk({
    accounts: accounts.map((a) => ({
      email: a.email,
      fullName: a.full_name,
      role: a.role,
      agencyName: a.agency_name,
      agencySlug: a.agency_slug,
    })),
    demoPassword: process.env.DEMO_PASSWORD_HINT || 'PropilyDemo2026!',
  });
}
