import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '@db/migrate';
import { DEMO_PASSWORD, resetAndSeed, SEED_IDS } from '@db/seed';
import { closePools, getAdminPool, withRls } from '@/lib/db';
import { hashMagicToken } from '@/lib/magic-links';
import {
  canSessionObserveEvent,
  closeRealtimeListener,
  subscribeToViewingChanges,
  type ViewingChangeEvent,
} from '@/lib/realtime';
import { GET as getAgents } from '@/app/api/agents/route';
import { GET as getAuditLogs } from '@/app/api/audit-logs/route';
import { GET as getDemoAccounts } from '@/app/api/auth/demo-accounts/route';
import { POST as postLogin } from '@/app/api/auth/login/route';
import { GET as getMe } from '@/app/api/auth/me/route';
import { GET as getHealth } from '@/app/api/health/route';
import { POST as postMagicCancel } from '@/app/api/magic/[token]/cancel/route';
import { POST as postMagicConfirm } from '@/app/api/magic/[token]/confirm/route';
import { POST as postMagicReschedule } from '@/app/api/magic/[token]/reschedule/route';
import { GET as getMagicInspect } from '@/app/api/magic/[token]/route';
import { GET as getMagicSlots } from '@/app/api/magic/[token]/slots/route';
import { GET as getPropertyById } from '@/app/api/properties/[id]/route';
import { GET as getProperties } from '@/app/api/properties/route';
import { GET as getSuggestions } from '@/app/api/suggestions/route';
import { POST as postViewingCancel } from '@/app/api/viewings/[id]/cancel/route';
import { POST as postViewingMagicLink } from '@/app/api/viewings/[id]/magic-link/route';
import {
  DELETE as deleteViewingById,
  GET as getViewingById,
  PATCH as patchViewingById,
} from '@/app/api/viewings/[id]/route';
import { GET as getViewings, POST as postViewing } from '@/app/api/viewings/route';

let server: http.Server;
let baseUrl = '';

async function readIncomingBody(req: IncomingMessage): Promise<Buffer | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

async function dispatchToRoute(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url || '/', baseUrl || 'http://127.0.0.1');
  const bodyBuffer = await readIncomingBody(req);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else if (typeof v === 'string') {
      headers.set(k, v);
    }
  }

  const webRequest = new Request(url.toString(), {
    method: req.method,
    headers,
    body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
  });

  const pathname = url.pathname;
  let webResponse: Response;

  if (pathname === '/api/health' && req.method === 'GET') {
    webResponse = await getHealth();
  } else if (pathname === '/api/auth/login' && req.method === 'POST') {
    webResponse = await postLogin(webRequest);
  } else if (pathname === '/api/auth/me' && req.method === 'GET') {
    webResponse = await getMe(webRequest);
  } else if (pathname === '/api/auth/demo-accounts' && req.method === 'GET') {
    webResponse = await getDemoAccounts();
  } else if (pathname === '/api/agents' && req.method === 'GET') {
    webResponse = await getAgents(webRequest);
  } else if (pathname === '/api/properties' && req.method === 'GET') {
    webResponse = await getProperties(webRequest);
  } else if (pathname.startsWith('/api/properties/') && req.method === 'GET') {
    const id = pathname.slice('/api/properties/'.length);
    webResponse = await getPropertyById(webRequest, { params: Promise.resolve({ id }) });
  } else if (pathname === '/api/viewings' && req.method === 'GET') {
    webResponse = await getViewings(webRequest);
  } else if (pathname === '/api/viewings' && req.method === 'POST') {
    webResponse = await postViewing(webRequest);
  } else if (/^\/api\/viewings\/[^/]+\/cancel$/.test(pathname) && req.method === 'POST') {
    const id = pathname.split('/')[3]!;
    webResponse = await postViewingCancel(webRequest, { params: Promise.resolve({ id }) });
  } else if (/^\/api\/viewings\/[^/]+\/magic-link$/.test(pathname) && req.method === 'POST') {
    const id = pathname.split('/')[3]!;
    webResponse = await postViewingMagicLink(webRequest, { params: Promise.resolve({ id }) });
  } else if (/^\/api\/viewings\/[^/]+$/.test(pathname)) {
    const id = pathname.split('/')[3]!;
    if (req.method === 'GET') {
      webResponse = await getViewingById(webRequest, { params: Promise.resolve({ id }) });
    } else if (req.method === 'PATCH') {
      webResponse = await patchViewingById(webRequest, { params: Promise.resolve({ id }) });
    } else if (req.method === 'DELETE') {
      webResponse = await deleteViewingById(webRequest, { params: Promise.resolve({ id }) });
    } else {
      webResponse = new Response('Method Not Allowed', { status: 405 });
    }
  } else if (pathname === '/api/suggestions' && req.method === 'GET') {
    webResponse = await getSuggestions(webRequest);
  } else if (pathname === '/api/audit-logs' && req.method === 'GET') {
    webResponse = await getAuditLogs(webRequest);
  } else if (/^\/api\/magic\/[^/]+$/.test(pathname) && req.method === 'GET') {
    const token = pathname.split('/')[3]!;
    webResponse = await getMagicInspect(webRequest, { params: Promise.resolve({ token }) });
  } else if (/^\/api\/magic\/[^/]+\/slots$/.test(pathname) && req.method === 'GET') {
    const token = pathname.split('/')[3]!;
    webResponse = await getMagicSlots(webRequest, { params: Promise.resolve({ token }) });
  } else if (/^\/api\/magic\/[^/]+\/confirm$/.test(pathname) && req.method === 'POST') {
    const token = pathname.split('/')[3]!;
    webResponse = await postMagicConfirm(webRequest, { params: Promise.resolve({ token }) });
  } else if (/^\/api\/magic\/[^/]+\/reschedule$/.test(pathname) && req.method === 'POST') {
    const token = pathname.split('/')[3]!;
    webResponse = await postMagicReschedule(webRequest, { params: Promise.resolve({ token }) });
  } else if (/^\/api\/magic\/[^/]+\/cancel$/.test(pathname) && req.method === 'POST') {
    const token = pathname.split('/')[3]!;
    webResponse = await postMagicCancel(webRequest, { params: Promise.resolve({ token }) });
  } else {
    webResponse = new Response('Not Found', { status: 404 });
  }

  res.statusCode = webResponse.status;
  webResponse.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });
  const text = await webResponse.text();
  res.end(text);
}

async function loginAs(email: string): Promise<{ cookie: string; user: Record<string, string> }> {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  expect(response.status).toBe(200);
  const setCookie = response.headers.get('set-cookie');
  expect(setCookie).toBeTruthy();
  const cookiePair = setCookie!.split(';')[0]!;
  const body = (await response.json()) as { user: Record<string, string> };
  return { cookie: cookiePair, user: body.user };
}

describe('Adversarial & End-to-End Security Suite', () => {
  beforeAll(async () => {
    await runMigrations(getAdminPool());
    await resetAndSeed(getAdminPool());

    server = http.createServer((req, res) => {
      dispatchToRoute(req, res).catch((err) => {
        console.error('Test server error:', err);
        res.statusCode = 500;
        res.end(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: String(err) } }));
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await closeRealtimeListener();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closePools();
  });

  it('Attack 1 (The Double Click): 20 simultaneous requests at one slot -> exactly 1 wins, 19 get 409', async () => {
    const admin = await loginAs('olivia.hart@kensington-demo.co.uk');
    const sarah = await loginAs('sarah.jenkins@kensington-demo.co.uk');

    // Fire 20 concurrent booking requests for the exact same property and slot
    const burst = Array.from({ length: 20 }, (_, i) =>
      fetch(`${baseUrl}/api/viewings`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: i % 2 === 0 ? admin.cookie : sarah.cookie,
        },
        body: JSON.stringify({
          propertyId: SEED_IDS.properties.marylebone,
          agentId: SEED_IDS.users.kensingtonAgentSarah,
          applicantName: `Concurrent Applicant ${i + 1}`,
          applicantEmail: `concurrent${i + 1}@example.com`,
          localDate: '2026-07-15',
          localStartTime: '11:00',
        }),
      }),
    );

    const responses = await Promise.all(burst);
    const statuses = responses.map((r) => r.status);
    const createdCount = statuses.filter((s) => s === 201).length;
    const conflictCount = statuses.filter((s) => s === 409).length;

    expect(createdCount).toBe(1);
    expect(conflictCount).toBe(19);

    const winnerIdx = statuses.indexOf(201);
    const winnerBody = (await responses[winnerIdx]!.json()) as { viewing: { id: string } };

    // Verify Postgres itself has exactly 1 active row for that slot
    const dbCount = await getAdminPool().query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM viewings
       WHERE property_id = $1 AND starts_at = '2026-07-15T10:00:00.000Z' AND status <> 'cancelled'`,
      [SEED_IDS.properties.marylebone],
    );
    expect(Number(dbCount.rows[0]!.count)).toBe(1);

    // Also test same agent booked across two different properties simultaneously (20 requests)
    const agentBurst = Array.from({ length: 20 }, (_, i) =>
      fetch(`${baseUrl}/api/viewings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: admin.cookie },
        body: JSON.stringify({
          propertyId: i % 2 === 0 ? SEED_IDS.properties.chelsea : SEED_IDS.properties.fitzrovia,
          agentId: SEED_IDS.users.kensingtonAgentJames,
          applicantName: `Agent Burst ${i + 1}`,
          applicantEmail: `agentburst${i + 1}@example.com`,
          localDate: '2026-07-16',
          localStartTime: '14:00',
        }),
      }),
    );
    const agentResponses = await Promise.all(agentBurst);
    const agentStatuses = agentResponses.map((r) => r.status);
    expect(agentStatuses.filter((s) => s === 201).length).toBe(1);
    expect(agentStatuses.filter((s) => s === 409).length).toBe(19);

    // Cancelling the winning viewing frees the slot for a new booking
    const cancelRes = await fetch(`${baseUrl}/api/viewings/${winnerBody.viewing.id}/cancel`, {
      method: 'POST',
      headers: { cookie: admin.cookie },
    });
    expect(cancelRes.status).toBe(200);

    const rebookRes = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: sarah.cookie },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.marylebone,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        applicantName: 'Rebooked Applicant',
        applicantEmail: 'rebooked@example.com',
        localDate: '2026-07-15',
        localStartTime: '11:00',
      }),
    });
    expect(rebookRes.status).toBe(201);
  });

  it('Attack 2 (The Data Peek): Agency A cannot see or mutate Agency B via API or direct Postgres RLS', async () => {
    const kenAdmin = await loginAs('olivia.hart@kensington-demo.co.uk');
    const camdenViewingId = 'c2000000-0000-4000-8000-000000000001';

    // List endpoints only contain Kensington & Co records
    const propRes = await fetch(`${baseUrl}/api/properties`, {
      headers: { cookie: kenAdmin.cookie },
    });
    expect(propRes.status).toBe(200);
    const propData = (await propRes.json()) as {
      properties: Array<{ id: string; agencyId: string }>;
    };
    expect(propData.properties.length).toBe(6);
    expect(propData.properties.every((p) => p.agencyId === SEED_IDS.agencies.kensington)).toBe(
      true,
    );

    // Direct ID peek into Camden Estates records returns 404
    const peekProp = await fetch(`${baseUrl}/api/properties/${SEED_IDS.properties.camdenTown}`, {
      headers: { cookie: kenAdmin.cookie },
    });
    expect(peekProp.status).toBe(404);

    const peekViewing = await fetch(`${baseUrl}/api/viewings/${camdenViewingId}`, {
      headers: { cookie: kenAdmin.cookie },
    });
    expect(peekViewing.status).toBe(404);

    const mutateViewing = await fetch(`${baseUrl}/api/viewings/${camdenViewingId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: kenAdmin.cookie },
      body: JSON.stringify({ notes: 'Cross-agency tamper attempt' }),
    });
    expect(mutateViewing.status).toBe(404);

    const peekMagic = await fetch(`${baseUrl}/api/viewings/${camdenViewingId}/magic-link`, {
      method: 'POST',
      headers: { cookie: kenAdmin.cookie },
    });
    expect(peekMagic.status).toBe(404);

    // Direct Postgres RLS verification (bypassing API routes completely)
    const directRlsResult = await withRls(
      {
        agencyId: SEED_IDS.agencies.kensington,
        userId: SEED_IDS.users.kensingtonAdmin,
        role: 'agency_admin',
        fullName: 'Olivia Hart',
      },
      async (client) => {
        const sel = await client.query('SELECT id FROM viewings WHERE id = $1', [camdenViewingId]);
        const upd = await client.query(
          `UPDATE viewings SET notes = 'tampered' WHERE id = $1 RETURNING id`,
          [camdenViewingId],
        );
        return { selected: sel.rows.length, updated: upd.rows.length };
      },
    );
    expect(directRlsResult).toEqual({ selected: 0, updated: 0 });
  });

  it('Attack 3 (Wrong Role): Landlord is strictly read-only on own properties; Agent only sees/edits own diary', async () => {
    const arthur = await loginAs('arthur.pendleton@landlord-demo.co.uk');
    const sarah = await loginAs('sarah.jenkins@kensington-demo.co.uk');
    const jamesViewingId = 'c1000000-0000-4000-8000-000000000003';
    const arthurViewingId = 'c1000000-0000-4000-8000-000000000001';

    // Landlord sees ONLY his 3 properties (not Priya's 3 properties in same agency)
    const arthurPropsRes = await fetch(`${baseUrl}/api/properties`, {
      headers: { cookie: arthur.cookie },
    });
    expect(arthurPropsRes.status).toBe(200);
    const arthurProps = (await arthurPropsRes.json()) as {
      properties: Array<{ id: string; landlordId: string }>;
    };
    expect(arthurProps.properties.length).toBe(3);
    expect(
      arthurProps.properties.every((p) => p.landlordId === SEED_IDS.users.kensingtonLandlordArthur),
    ).toBe(true);

    // Landlord cannot peek Priya's property
    const priyaPeek = await fetch(`${baseUrl}/api/properties/${SEED_IDS.properties.marylebone}`, {
      headers: { cookie: arthur.cookie },
    });
    expect(priyaPeek.status).toBe(404);

    // Landlord cannot create, move, cancel, or read audit logs
    const landlordCreate = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: arthur.cookie },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.southKen,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        applicantName: 'Illegal',
        applicantEmail: 'illegal@example.com',
        localDate: '2026-08-01',
        localStartTime: '10:00',
      }),
    });
    expect(landlordCreate.status).toBe(403);

    const landlordMove = await fetch(`${baseUrl}/api/viewings/${arthurViewingId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', cookie: arthur.cookie },
      body: JSON.stringify({ notes: 'Landlord move attempt' }),
    });
    expect(landlordMove.status).toBe(403);

    const landlordCancel = await fetch(`${baseUrl}/api/viewings/${arthurViewingId}/cancel`, {
      method: 'POST',
      headers: { cookie: arthur.cookie },
    });
    expect(landlordCancel.status).toBe(403);

    const landlordAudit = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { cookie: arthur.cookie },
    });
    expect(landlordAudit.status).toBe(403);

    // Direct Postgres RLS blocks Landlord writes
    await expect(
      withRls(
        {
          agencyId: SEED_IDS.agencies.kensington,
          userId: SEED_IDS.users.kensingtonLandlordArthur,
          role: 'landlord',
          fullName: 'Arthur Pendleton',
        },
        (client) =>
          client.query(
            `INSERT INTO viewings (agency_id, property_id, agent_id, applicant_name, applicant_email, starts_at, ends_at)
             VALUES ($1, $2, $3, 'RLS Bypass', 'rls@example.com', '2026-08-02T10:00:00Z', '2026-08-02T10:30:00Z')`,
            [
              SEED_IDS.agencies.kensington,
              SEED_IDS.properties.southKen,
              SEED_IDS.users.kensingtonAgentSarah,
            ],
          ),
      ),
    ).rejects.toThrow();

    // Agent Sarah cannot read or mutate James's diary or viewings
    const sarahViewingsRes = await fetch(`${baseUrl}/api/viewings`, {
      headers: { cookie: sarah.cookie },
    });
    const sarahViewings = (await sarahViewingsRes.json()) as {
      viewings: Array<{ agentId: string }>;
    };
    expect(
      sarahViewings.viewings.every((v) => v.agentId === SEED_IDS.users.kensingtonAgentSarah),
    ).toBe(true);

    const sarahFilterJames = await fetch(
      `${baseUrl}/api/viewings?agentId=${SEED_IDS.users.kensingtonAgentJames}`,
      { headers: { cookie: sarah.cookie } },
    );
    expect(sarahFilterJames.status).toBe(403);

    const sarahPeekJames = await fetch(`${baseUrl}/api/viewings/${jamesViewingId}`, {
      headers: { cookie: sarah.cookie },
    });
    expect(sarahPeekJames.status).toBe(404);

    const sarahAudit = await fetch(`${baseUrl}/api/audit-logs`, {
      headers: { cookie: sarah.cookie },
    });
    expect(sarahAudit.status).toBe(403);

    // Direct Postgres RLS confirms Sarah sees 0 rows of James's diary
    const rlsJamesRows = await withRls(
      {
        agencyId: SEED_IDS.agencies.kensington,
        userId: SEED_IDS.users.kensingtonAgentSarah,
        role: 'agent',
        fullName: 'Sarah Jenkins',
      },
      async (client) => {
        const res = await client.query('SELECT id FROM viewings WHERE agent_id = $1', [
          SEED_IDS.users.kensingtonAgentJames,
        ]);
        return res.rows.length;
      },
    );
    expect(rlsJamesRows).toBe(0);
  });

  it('Attack 4 (The Stolen Link): tampered, expired, and rotated magic links fail safely; valid lifecycle updates audit log', async () => {
    const admin = await loginAs('olivia.hart@kensington-demo.co.uk');

    // Create fresh viewing and receive initial magic link
    const createRes = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: admin.cookie },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.nottingHill,
        agentId: SEED_IDS.users.kensingtonAgentJames,
        applicantName: 'Clara Oswald',
        applicantEmail: 'clara@example.com',
        localDate: '2026-07-20',
        localStartTime: '10:00',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      viewing: { id: string };
      magicToken: string;
    };

    // 1. Edited/tampered token (flip 1 character)
    const tampered =
      created.magicToken.slice(0, -1) + (created.magicToken.endsWith('a') ? 'b' : 'a');
    const tamperedRes = await fetch(`${baseUrl}/api/magic/${tampered}`);
    expect(tamperedRes.status).toBe(404);

    // 2. Rotate magic link -> old token becomes revoked (410), new token works (200)
    const rotateRes = await fetch(`${baseUrl}/api/viewings/${created.viewing.id}/magic-link`, {
      method: 'POST',
      headers: { cookie: admin.cookie },
    });
    expect(rotateRes.status).toBe(200);
    const rotated = (await rotateRes.json()) as { magicToken: string };

    const oldLinkRes = await fetch(`${baseUrl}/api/magic/${created.magicToken}`);
    expect(oldLinkRes.status).toBe(410);

    // 3. Valid token: inspect -> confirm -> slots -> reschedule -> cancel -> post-cancel blocked
    const inspectRes = await fetch(`${baseUrl}/api/magic/${rotated.magicToken}`);
    expect(inspectRes.status).toBe(200);
    const inspectJson = (await inspectRes.json()) as {
      viewing: { status: string; localStartTime: string };
    };
    expect(inspectJson.viewing.status).toBe('pending');
    expect(inspectJson.viewing.localStartTime).toBe('10:00');

    const confirmRes = await fetch(`${baseUrl}/api/magic/${rotated.magicToken}/confirm`, {
      method: 'POST',
    });
    expect(confirmRes.status).toBe(200);
    const confirmedJson = (await confirmRes.json()) as { viewing: { status: string } };
    expect(confirmedJson.viewing.status).toBe('confirmed');

    const slotsRes = await fetch(
      `${baseUrl}/api/magic/${rotated.magicToken}/slots?date=2026-07-20`,
    );
    expect(slotsRes.status).toBe(200);
    const slotsJson = (await slotsRes.json()) as {
      slots: Array<{ localStartTime: string }>;
    };
    expect(slotsJson.slots.length).toBeGreaterThan(0);

    const reschedRes = await fetch(`${baseUrl}/api/magic/${rotated.magicToken}/reschedule`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ localDate: '2026-07-20', localStartTime: '15:00' }),
    });
    expect(reschedRes.status).toBe(200);
    const reschedJson = (await reschedRes.json()) as { viewing: { localStartTime: string } };
    expect(reschedJson.viewing.localStartTime).toBe('15:00');

    const cancelRes = await fetch(`${baseUrl}/api/magic/${rotated.magicToken}/cancel`, {
      method: 'POST',
    });
    expect(cancelRes.status).toBe(200);
    const cancelJson = (await cancelRes.json()) as { viewing: { status: string } };
    expect(cancelJson.viewing.status).toBe('cancelled');

    const postCancelConfirm = await fetch(`${baseUrl}/api/magic/${rotated.magicToken}/confirm`, {
      method: 'POST',
    });
    expect(postCancelConfirm.status).toBe(409);

    // 4. Expired token fails safely (410)
    await getAdminPool().query(
      `UPDATE magic_links SET expires_at = now() - interval '1 hour' WHERE token_hash = $1`,
      [hashMagicToken(rotated.magicToken)],
    );
    const expiredRes = await fetch(`${baseUrl}/api/magic/${rotated.magicToken}`);
    expect(expiredRes.status).toBe(410);

    // Verify Admin audit logs recorded applicant confirm, reschedule, and cancel
    const auditRes = await fetch(`${baseUrl}/api/audit-logs?limit=25`, {
      headers: { cookie: admin.cookie },
    });
    expect(auditRes.status).toBe(200);
    const auditJson = (await auditRes.json()) as {
      auditLogs: Array<{ viewingId: string; action: string; actorType: string }>;
    };
    const forViewing = auditJson.auditLogs.filter((l) => l.viewingId === created.viewing.id);
    expect(forViewing.map((l) => l.action)).toEqual(
      expect.arrayContaining([
        'viewing.created',
        'viewing.confirmed',
        'viewing.rescheduled',
        'viewing.cancelled',
      ]),
    );
    expect(forViewing.some((l) => l.actorType === 'applicant')).toBe(true);
  });

  it('Attack 5 (The Clock Change): UK DST spring-forward and fall-back stay accurate in DB & API', async () => {
    const admin = await loginAs('olivia.hart@kensington-demo.co.uk');

    // Non-existent 01:30 on spring-forward day must be rejected cleanly
    const badGapRes = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: admin.cookie },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.chelsea,
        agentId: SEED_IDS.users.kensingtonAgentJames,
        applicantName: 'DST Gap',
        applicantEmail: 'dstgap@example.com',
        localDate: '2026-03-29',
        localStartTime: '01:30',
      }),
    });
    expect(badGapRes.status).toBe(400);

    // Book 11:00 local on 2026-03-29 (BST = 10:00Z) and 11:00 local on 2026-10-25 (GMT = 11:00Z)
    const springRes = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: admin.cookie },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.chelsea,
        agentId: SEED_IDS.users.kensingtonAgentJames,
        applicantName: 'Spring DST',
        applicantEmail: 'spring@example.com',
        localDate: '2026-03-29',
        localStartTime: '11:00',
      }),
    });
    expect(springRes.status).toBe(201);
    const springBody = (await springRes.json()) as {
      viewing: { startsAt: string; localStartTime: string; offsetName: string };
    };
    expect(springBody.viewing.startsAt).toBe('2026-03-29T10:00:00.000Z');
    expect(springBody.viewing.localStartTime).toBe('11:00');
    expect(springBody.viewing.offsetName).toBe('BST');

    const fallRes = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: admin.cookie },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.chelsea,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        applicantName: 'Fall DST',
        applicantEmail: 'fall@example.com',
        localDate: '2026-10-25',
        localStartTime: '11:00',
      }),
    });
    expect(fallRes.status).toBe(201);
    const fallBody = (await fallRes.json()) as {
      viewing: { startsAt: string; localStartTime: string; offsetName: string };
    };
    expect(fallBody.viewing.startsAt).toBe('2026-10-25T11:00:00.000Z');
    expect(fallBody.viewing.localStartTime).toBe('11:00');
    expect(fallBody.viewing.offsetName).toBe('GMT');
  });

  it('Smart Suggestions API returns top 3 travel-aware options respecting working hours', async () => {
    const admin = await loginAs('olivia.hart@kensington-demo.co.uk');
    const res = await fetch(
      `${baseUrl}/api/suggestions?propertyId=${SEED_IDS.properties.southKen}&date=2026-07-22`,
      { headers: { cookie: admin.cookie } },
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      suggestions: Array<{ agentId: string; localStartTime: string; reason: string }>;
      dayHours: number;
    };
    expect(json.dayHours).toBe(24);
    expect(json.suggestions.length).toBe(3);
    expect(json.suggestions[0]!.reason.length).toBeGreaterThan(0);
  });

  it('Live Multi-Window Sync: Postgres LISTEN/NOTIFY fires for staff & magic-link mutations and filters strictly by agency/role', async () => {
    const admin = await loginAs('olivia.hart@kensington-demo.co.uk');
    const received: ViewingChangeEvent[] = [];
    const unsubscribe = await subscribeToViewingChanges((event) => {
      received.push(event);
    });

    async function waitForEvent(
      predicate: (e: ViewingChangeEvent) => boolean,
      timeoutMs = 3000,
    ): Promise<ViewingChangeEvent> {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const match = received.find(predicate);
        if (match) return match;
        await new Promise((r) => setTimeout(r, 40));
      }
      throw new Error('Timed out waiting for Postgres LISTEN/NOTIFY viewing_change event');
    }

    try {
      const createRes = await fetch(`${baseUrl}/api/viewings`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: admin.cookie },
        body: JSON.stringify({
          propertyId: SEED_IDS.properties.southKen,
          agentId: SEED_IDS.users.kensingtonAgentSarah,
          applicantName: 'Realtime Observer',
          applicantEmail: 'realtime@example.com',
          localDate: '2026-09-10',
          localStartTime: '10:00',
        }),
      });
      expect(createRes.status).toBe(201);
      const createBody = (await createRes.json()) as {
        viewing: { id: string };
        magicToken: string;
      };
      const createdViewingId = createBody.viewing.id;

      const createdEvent = await waitForEvent(
        (e) => e.viewingId === createdViewingId && e.action === 'viewing.created',
      );
      expect(createdEvent.agencyId).toBe(SEED_IDS.agencies.kensington);
      expect(createdEvent.agentId).toBe(SEED_IDS.users.kensingtonAgentSarah);
      expect(createdEvent.landlordId).toBe(SEED_IDS.users.kensingtonLandlordArthur);

      // Verify tenant/role SSE delivery rules on the live payload
      expect(
        canSessionObserveEvent(
          {
            agencyId: SEED_IDS.agencies.kensington,
            role: 'agency_admin',
            userId: SEED_IDS.users.kensingtonAdmin,
          },
          createdEvent,
        ),
      ).toBe(true);
      expect(
        canSessionObserveEvent(
          {
            agencyId: SEED_IDS.agencies.kensington,
            role: 'agent',
            userId: SEED_IDS.users.kensingtonAgentSarah,
          },
          createdEvent,
        ),
      ).toBe(true);
      expect(
        canSessionObserveEvent(
          {
            agencyId: SEED_IDS.agencies.kensington,
            role: 'landlord',
            userId: SEED_IDS.users.kensingtonLandlordArthur,
          },
          createdEvent,
        ),
      ).toBe(true);
      expect(
        canSessionObserveEvent(
          {
            agencyId: SEED_IDS.agencies.kensington,
            role: 'agent',
            userId: SEED_IDS.users.kensingtonAgentJames,
          },
          createdEvent,
        ),
      ).toBe(false);
      expect(
        canSessionObserveEvent(
          {
            agencyId: SEED_IDS.agencies.camden,
            role: 'agency_admin',
            userId: SEED_IDS.users.camdenAdmin,
          },
          createdEvent,
        ),
      ).toBe(false);

      // Confirm via scoped Applicant Magic Link -> emits viewing.confirmed live
      const confirmRes = await fetch(`${baseUrl}/api/magic/${createBody.magicToken}/confirm`, {
        method: 'POST',
      });
      expect(confirmRes.status).toBe(200);

      const confirmedEvent = await waitForEvent(
        (e) => e.viewingId === createdViewingId && e.action === 'viewing.confirmed',
      );
      expect(confirmedEvent.status).toBe('confirmed');
    } finally {
      unsubscribe();
    }
  });

  it('Variable viewing durations: book expanded slot, resize via PATCH, preserve on move, and block overlapping expansion via GiST', async () => {
    const admin = await loginAs('olivia.hart@kensington-demo.co.uk');

    // 1. Book a 60-minute viewing (09:00 - 10:00 BST)
    const createRes = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: admin.cookie,
      },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.southKen,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        localDate: '2026-06-22',
        localStartTime: '09:00',
        durationMinutes: 60,
        applicantName: 'Nadia Khan',
        applicantEmail: 'nadia@example.co.uk',
      }),
    });
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      viewing: { id: string; localStartTime: string; localEndTime: string };
    };
    expect(createdBody.viewing.localStartTime).toBe('09:00');
    expect(createdBody.viewing.localEndTime).toBe('10:00');

    // 2. Book an adjacent viewing for the same agent/property at 11:00 - 11:30 BST
    const adjacentRes = await fetch(`${baseUrl}/api/viewings`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: admin.cookie,
      },
      body: JSON.stringify({
        propertyId: SEED_IDS.properties.southKen,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        localDate: '2026-06-22',
        localStartTime: '11:00',
        durationMinutes: 30,
        applicantName: 'Liam Byrne',
        applicantEmail: 'liam@example.co.uk',
      }),
    });
    expect(adjacentRes.status).toBe(201);

    // 3. Expand first viewing in place to 90 minutes (09:00 - 10:30 BST)
    const resizeRes = await fetch(`${baseUrl}/api/viewings/${createdBody.viewing.id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        cookie: admin.cookie,
      },
      body: JSON.stringify({ durationMinutes: 90 }),
    });
    expect(resizeRes.status).toBe(200);
    const resizedBody = (await resizeRes.json()) as {
      viewing: { localStartTime: string; localEndTime: string };
    };
    expect(resizedBody.viewing.localStartTime).toBe('09:00');
    expect(resizedBody.viewing.localEndTime).toBe('10:30');

    // 4. Attempting to expand into the 11:00 - 11:30 slot (150m -> 11:30) triggers GiST 409 SLOT_CONFLICT
    const collideExpandRes = await fetch(`${baseUrl}/api/viewings/${createdBody.viewing.id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        cookie: admin.cookie,
      },
      body: JSON.stringify({ durationMinutes: 150 }),
    });
    expect(collideExpandRes.status).toBe(409);

    // 5. Moving the viewing to another day without specifying durationMinutes preserves 90 minutes
    const moveRes = await fetch(`${baseUrl}/api/viewings/${createdBody.viewing.id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        cookie: admin.cookie,
      },
      body: JSON.stringify({
        localDate: '2026-06-23',
        localStartTime: '14:00',
      }),
    });
    expect(moveRes.status).toBe(200);
    const movedBody = (await moveRes.json()) as {
      viewing: { localDate: string; localStartTime: string; localEndTime: string };
    };
    expect(movedBody.viewing.localDate).toBe('2026-06-23');
    expect(movedBody.viewing.localStartTime).toBe('14:00');
    expect(movedBody.viewing.localEndTime).toBe('15:30');
  });
});
