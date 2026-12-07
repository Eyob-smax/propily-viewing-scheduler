import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { Pool } from 'pg';
import { resolveAdminDatabaseUrl } from './migrate';

export const DEMO_PASSWORD = 'PropilyDemo2026!';

export const SEED_IDS = {
  agencies: {
    kensington: '11111111-1111-4111-8111-111111111101',
    camden: '22222222-2222-4222-8222-222222222202',
  },
  users: {
    kensingtonAdmin: '11111111-1111-4111-8111-000000000001',
    kensingtonAgentSarah: '11111111-1111-4111-8111-000000000002',
    kensingtonAgentJames: '11111111-1111-4111-8111-000000000003',
    kensingtonLandlordArthur: '11111111-1111-4111-8111-000000000004',
    kensingtonLandlordPriya: '11111111-1111-4111-8111-000000000005',
    camdenAdmin: '22222222-2222-4222-8222-000000000001',
    camdenAgentHannah: '22222222-2222-4222-8222-000000000002',
    camdenAgentDavid: '22222222-2222-4222-8222-000000000003',
    camdenLandlordElena: '22222222-2222-4222-8222-000000000004',
  },
  properties: {
    southKen: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    chelsea: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002',
    nottingHill: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000003',
    marylebone: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000004',
    fitzrovia: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000005',
    canaryWharf: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000006',
    camdenTown: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001',
    islington: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002',
    hampstead: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000003',
    kingsCross: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000004',
  },
} as const;

function londonSlot(dayOffsetFromMonday: number, hour: number, minute: number) {
  const nowLondon = DateTime.now().setZone('Europe/London');
  const monday = nowLondon.startOf('week');
  const start = monday.plus({ days: dayOffsetFromMonday }).set({
    hour,
    minute,
    second: 0,
    millisecond: 0,
  });
  const end = start.plus({ minutes: 30 });
  return {
    startsAt: start.toUTC().toISO()!,
    endsAt: end.toUTC().toISO()!,
  };
}

function fixedLondonSlot(isoDate: string, hour: number, minute: number) {
  const start = DateTime.fromISO(isoDate, { zone: 'Europe/London' }).set({
    hour,
    minute,
    second: 0,
    millisecond: 0,
  });
  const end = start.plus({ minutes: 30 });
  return {
    startsAt: start.toUTC().toISO()!,
    endsAt: end.toUTC().toISO()!,
  };
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

async function performSeed(pool: Pool): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.actor_type', 'system', true)`);
    await client.query(`SELECT set_config('app.actor_label', 'Demo Seeder', true)`);

    // 1. Agencies
    await client.query(
      `INSERT INTO agencies (id, name, slug, timezone) VALUES
        ($1, 'Kensington & Co', 'kensington-co', 'Europe/London'),
        ($2, 'Camden Estates', 'camden-estates', 'Europe/London')`,
      [SEED_IDS.agencies.kensington, SEED_IDS.agencies.camden],
    );

    // 2. Users (Admin, Agents, Landlords across both agencies)
    const users = [
      {
        id: SEED_IDS.users.kensingtonAdmin,
        agencyId: SEED_IDS.agencies.kensington,
        role: 'agency_admin',
        fullName: 'Olivia Hart',
        email: 'olivia.hart@kensington-demo.co.uk',
        workStart: '09:00',
        workEnd: '18:00',
        isDemo: true,
      },
      {
        id: SEED_IDS.users.kensingtonAgentSarah,
        agencyId: SEED_IDS.agencies.kensington,
        role: 'agent',
        fullName: 'Sarah Jenkins',
        email: 'sarah.jenkins@kensington-demo.co.uk',
        workStart: '09:00',
        workEnd: '17:30',
        isDemo: true,
      },
      {
        id: SEED_IDS.users.kensingtonAgentJames,
        agencyId: SEED_IDS.agencies.kensington,
        role: 'agent',
        fullName: 'James Chen',
        email: 'james.chen@kensington-demo.co.uk',
        workStart: '09:30',
        workEnd: '18:00',
        isDemo: true,
      },
      {
        id: SEED_IDS.users.kensingtonLandlordArthur,
        agencyId: SEED_IDS.agencies.kensington,
        role: 'landlord',
        fullName: 'Arthur Pendleton',
        email: 'arthur.pendleton@landlord-demo.co.uk',
        workStart: '09:00',
        workEnd: '18:00',
        isDemo: true,
      },
      {
        id: SEED_IDS.users.kensingtonLandlordPriya,
        agencyId: SEED_IDS.agencies.kensington,
        role: 'landlord',
        fullName: 'Priya Nair',
        email: 'priya.nair@landlord-demo.co.uk',
        workStart: '09:00',
        workEnd: '18:00',
        isDemo: false,
      },
      {
        id: SEED_IDS.users.camdenAdmin,
        agencyId: SEED_IDS.agencies.camden,
        role: 'agency_admin',
        fullName: 'Marcus Cole',
        email: 'marcus.cole@camden-demo.co.uk',
        workStart: '09:00',
        workEnd: '18:00',
        isDemo: true,
      },
      {
        id: SEED_IDS.users.camdenAgentHannah,
        agencyId: SEED_IDS.agencies.camden,
        role: 'agent',
        fullName: 'Hannah Brooks',
        email: 'hannah.brooks@camden-demo.co.uk',
        workStart: '09:00',
        workEnd: '17:30',
        isDemo: true,
      },
      {
        id: SEED_IDS.users.camdenAgentDavid,
        agencyId: SEED_IDS.agencies.camden,
        role: 'agent',
        fullName: 'David Okafor',
        email: 'david.okafor@camden-demo.co.uk',
        workStart: '09:00',
        workEnd: '18:00',
        isDemo: true,
      },
      {
        id: SEED_IDS.users.camdenLandlordElena,
        agencyId: SEED_IDS.agencies.camden,
        role: 'landlord',
        fullName: 'Elena Rossi',
        email: 'elena.rossi@landlord-demo.co.uk',
        workStart: '09:00',
        workEnd: '18:00',
        isDemo: true,
      },
    ];

    for (const u of users) {
      await client.query(
        `INSERT INTO users (id, agency_id, role, full_name, email, work_start_time, work_end_time, work_days, is_demo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, '{1,2,3,4,5,6,7}', $8)`,
        [u.id, u.agencyId, u.role, u.fullName, u.email, u.workStart, u.workEnd, u.isDemo],
      );
      await client.query(`INSERT INTO user_credentials (user_id, password_hash) VALUES ($1, $2)`, [
        u.id,
        passwordHash,
      ]);
    }

    // 3. Synthetic Properties across West, Central & East London + North London
    const properties = [
      {
        id: SEED_IDS.properties.southKen,
        agencyId: SEED_IDS.agencies.kensington,
        landlordId: SEED_IDS.users.kensingtonLandlordArthur,
        title: '14 Thurloe Square',
        address: '14 Thurloe Square, South Kensington, London',
        postcode: 'SW7 2SD',
        lat: 51.4941,
        lng: -0.1738,
        bedrooms: 2,
        rentPcm: 3450,
      },
      {
        id: SEED_IDS.properties.chelsea,
        agencyId: SEED_IDS.agencies.kensington,
        landlordId: SEED_IDS.users.kensingtonLandlordArthur,
        title: '28 Pavilion Road',
        address: '28 Pavilion Road, Chelsea, London',
        postcode: 'SW1X 0HH',
        lat: 51.4949,
        lng: -0.1604,
        bedrooms: 2,
        rentPcm: 3200,
      },
      {
        id: SEED_IDS.properties.nottingHill,
        agencyId: SEED_IDS.agencies.kensington,
        landlordId: SEED_IDS.users.kensingtonLandlordArthur,
        title: '7 Elgin Crescent',
        address: '7 Elgin Crescent, Notting Hill, London',
        postcode: 'W11 2JA',
        lat: 51.5137,
        lng: -0.2054,
        bedrooms: 3,
        rentPcm: 3900,
      },
      {
        id: SEED_IDS.properties.marylebone,
        agencyId: SEED_IDS.agencies.kensington,
        landlordId: SEED_IDS.users.kensingtonLandlordPriya,
        title: '41 Chiltern Street',
        address: '41 Chiltern Street, Marylebone, London',
        postcode: 'W1U 7QN',
        lat: 51.5209,
        lng: -0.1553,
        bedrooms: 1,
        rentPcm: 2650,
      },
      {
        id: SEED_IDS.properties.fitzrovia,
        agencyId: SEED_IDS.agencies.kensington,
        landlordId: SEED_IDS.users.kensingtonLandlordPriya,
        title: '19 Charlotte Place',
        address: '19 Charlotte Place, Fitzrovia, London',
        postcode: 'W1T 1SL',
        lat: 51.5194,
        lng: -0.1359,
        bedrooms: 2,
        rentPcm: 2950,
      },
      {
        id: SEED_IDS.properties.canaryWharf,
        agencyId: SEED_IDS.agencies.kensington,
        landlordId: SEED_IDS.users.kensingtonLandlordPriya,
        title: 'Apt 1804 Pan Peninsula',
        address: '1 Millharbour, Canary Wharf, London',
        postcode: 'E14 9HN',
        lat: 51.5008,
        lng: -0.0176,
        bedrooms: 2,
        rentPcm: 2800,
      },
      {
        id: SEED_IDS.properties.camdenTown,
        agencyId: SEED_IDS.agencies.camden,
        landlordId: SEED_IDS.users.camdenLandlordElena,
        title: '12 Arlington Road',
        address: '12 Arlington Road, Camden Town, London',
        postcode: 'NW1 7HU',
        lat: 51.5376,
        lng: -0.1422,
        bedrooms: 2,
        rentPcm: 2550,
      },
      {
        id: SEED_IDS.properties.islington,
        agencyId: SEED_IDS.agencies.camden,
        landlordId: SEED_IDS.users.camdenLandlordElena,
        title: '54 Upper Street Loft',
        address: '54 Upper Street, Islington, London',
        postcode: 'N1 0NY',
        lat: 51.5359,
        lng: -0.1047,
        bedrooms: 1,
        rentPcm: 2300,
      },
      {
        id: SEED_IDS.properties.hampstead,
        agencyId: SEED_IDS.agencies.camden,
        landlordId: SEED_IDS.users.camdenLandlordElena,
        title: '9 Flask Walk Cottage',
        address: '9 Flask Walk, Hampstead, London',
        postcode: 'NW3 1HJ',
        lat: 51.5567,
        lng: -0.1774,
        bedrooms: 3,
        rentPcm: 4100,
      },
      {
        id: SEED_IDS.properties.kingsCross,
        agencyId: SEED_IDS.agencies.camden,
        landlordId: SEED_IDS.users.camdenLandlordElena,
        title: '8 Granary Wharf',
        address: '8 Stable Street, Kings Cross, London',
        postcode: 'N1C 4AB',
        lat: 51.5353,
        lng: -0.1258,
        bedrooms: 2,
        rentPcm: 2850,
      },
    ];

    for (const p of properties) {
      await client.query(
        `INSERT INTO properties (id, agency_id, landlord_id, title, address, postcode, lat, lng, bedrooms, rent_pcm)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          p.id,
          p.agencyId,
          p.landlordId,
          p.title,
          p.address,
          p.postcode,
          p.lat,
          p.lng,
          p.bedrooms,
          p.rentPcm,
        ],
      );
    }

    // 4. Synthetic Viewings across the current week + DST dates
    const viewings = [
      // Kensington & Co - Current week
      {
        id: 'c1000000-0000-4000-8000-000000000001',
        agencyId: SEED_IDS.agencies.kensington,
        propertyId: SEED_IDS.properties.southKen,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        applicantName: 'Liam Gallagher',
        applicantEmail: 'liam.g@applicant-demo.co.uk',
        applicantPhone: '07700 900111',
        ...londonSlot(0, 10, 0),
        status: 'confirmed',
        notes: 'Looking for 12-month tenancy starting next month.',
        createdBy: SEED_IDS.users.kensingtonAdmin,
        seedMagicToken: 'demo-magic-kensington-sarah-1',
      },
      {
        id: 'c1000000-0000-4000-8000-000000000002',
        agencyId: SEED_IDS.agencies.kensington,
        propertyId: SEED_IDS.properties.chelsea,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        applicantName: 'Chloe Bennett',
        applicantEmail: 'chloe.b@applicant-demo.co.uk',
        applicantPhone: '07700 900222',
        ...londonSlot(1, 10, 0),
        status: 'pending',
        notes: 'Prefers natural light; asked about bicycle storage.',
        createdBy: SEED_IDS.users.kensingtonAgentSarah,
        seedMagicToken: 'demo-magic-kensington-sarah-2',
      },
      {
        id: 'c1000000-0000-4000-8000-000000000003',
        agencyId: SEED_IDS.agencies.kensington,
        propertyId: SEED_IDS.properties.canaryWharf,
        agentId: SEED_IDS.users.kensingtonAgentJames,
        applicantName: 'Noah Patel',
        applicantEmail: 'noah.p@applicant-demo.co.uk',
        applicantPhone: '07700 900333',
        ...londonSlot(1, 11, 0),
        status: 'confirmed',
        notes: 'Works in Canary Wharf, walking distance important.',
        createdBy: SEED_IDS.users.kensingtonAdmin,
        seedMagicToken: 'demo-magic-kensington-james-1',
      },
      {
        id: 'c1000000-0000-4000-8000-000000000004',
        agencyId: SEED_IDS.agencies.kensington,
        propertyId: SEED_IDS.properties.nottingHill,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        applicantName: 'Amelia Wright',
        applicantEmail: 'amelia.w@applicant-demo.co.uk',
        applicantPhone: '07700 900444',
        ...londonSlot(2, 14, 0),
        status: 'confirmed',
        notes: 'Relocating from Manchester.',
        createdBy: SEED_IDS.users.kensingtonAdmin,
        seedMagicToken: 'demo-magic-kensington-sarah-3',
      },
      {
        id: 'c1000000-0000-4000-8000-000000000005',
        agencyId: SEED_IDS.agencies.kensington,
        propertyId: SEED_IDS.properties.marylebone,
        agentId: SEED_IDS.users.kensingtonAgentJames,
        applicantName: 'Oliver Davies',
        applicantEmail: 'oliver.d@applicant-demo.co.uk',
        applicantPhone: '07700 900555',
        ...londonSlot(3, 15, 0),
        status: 'pending',
        notes: 'Second viewing with partner.',
        createdBy: SEED_IDS.users.kensingtonAgentJames,
        seedMagicToken: 'demo-magic-kensington-james-2',
      },
      // UK DST Spring-Forward day (2026-03-29 10:00 BST) & Fall-Back day (2026-10-25 10:00 GMT)
      {
        id: 'c1000000-0000-4000-8000-000000000006',
        agencyId: SEED_IDS.agencies.kensington,
        propertyId: SEED_IDS.properties.fitzrovia,
        agentId: SEED_IDS.users.kensingtonAgentSarah,
        applicantName: 'Sophie Turner-Demo',
        applicantEmail: 'sophie.td@applicant-demo.co.uk',
        applicantPhone: '07700 900666',
        ...fixedLondonSlot('2026-03-29', 10, 0),
        status: 'confirmed',
        notes: 'UK BST Spring-Forward DST verification viewing.',
        createdBy: SEED_IDS.users.kensingtonAdmin,
        seedMagicToken: 'demo-magic-kensington-dst-spring',
      },
      {
        id: 'c1000000-0000-4000-8000-000000000007',
        agencyId: SEED_IDS.agencies.kensington,
        propertyId: SEED_IDS.properties.southKen,
        agentId: SEED_IDS.users.kensingtonAgentJames,
        applicantName: 'Ethan Hughes',
        applicantEmail: 'ethan.h@applicant-demo.co.uk',
        applicantPhone: '07700 900777',
        ...fixedLondonSlot('2026-10-25', 10, 0),
        status: 'confirmed',
        notes: 'UK GMT Fall-Back DST verification viewing.',
        createdBy: SEED_IDS.users.kensingtonAdmin,
        seedMagicToken: 'demo-magic-kensington-dst-fall',
      },
      // Camden Estates - Current week
      {
        id: 'c2000000-0000-4000-8000-000000000001',
        agencyId: SEED_IDS.agencies.camden,
        propertyId: SEED_IDS.properties.camdenTown,
        agentId: SEED_IDS.users.camdenAgentHannah,
        applicantName: 'Maya Lin',
        applicantEmail: 'maya.l@applicant-demo.co.uk',
        applicantPhone: '07700 901111',
        ...londonSlot(0, 11, 0),
        status: 'confirmed',
        notes: 'Looking for pet-friendly flat.',
        createdBy: SEED_IDS.users.camdenAdmin,
        seedMagicToken: 'demo-magic-camden-hannah-1',
      },
      {
        id: 'c2000000-0000-4000-8000-000000000002',
        agencyId: SEED_IDS.agencies.camden,
        propertyId: SEED_IDS.properties.islington,
        agentId: SEED_IDS.users.camdenAgentDavid,
        applicantName: 'Jack Thompson',
        applicantEmail: 'jack.t@applicant-demo.co.uk',
        applicantPhone: '07700 901222',
        ...londonSlot(1, 13, 30),
        status: 'pending',
        notes: 'Needs quick move-in.',
        createdBy: SEED_IDS.users.camdenAgentDavid,
        seedMagicToken: 'demo-magic-camden-david-1',
      },
      {
        id: 'c2000000-0000-4000-8000-000000000003',
        agencyId: SEED_IDS.agencies.camden,
        propertyId: SEED_IDS.properties.hampstead,
        agentId: SEED_IDS.users.camdenAgentHannah,
        applicantName: 'Zara Khan',
        applicantEmail: 'zara.k@applicant-demo.co.uk',
        applicantPhone: '07700 901333',
        ...londonSlot(2, 10, 30),
        status: 'confirmed',
        notes: 'Family viewing.',
        createdBy: SEED_IDS.users.camdenAdmin,
        seedMagicToken: 'demo-magic-camden-hannah-2',
      },
    ];

    for (const v of viewings) {
      await client.query(
        `INSERT INTO viewings (
           id, agency_id, property_id, agent_id,
           applicant_name, applicant_email, applicant_phone,
           starts_at, ends_at, status, notes, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          v.id,
          v.agencyId,
          v.propertyId,
          v.agentId,
          v.applicantName,
          v.applicantEmail,
          v.applicantPhone,
          v.startsAt,
          v.endsAt,
          v.status,
          v.notes,
          v.createdBy,
        ],
      );

      await client.query(
        `INSERT INTO magic_links (agency_id, viewing_id, token_hash, expires_at)
         VALUES ($1, $2, $3, now() + interval '14 days')`,
        [v.agencyId, v.id, hashToken(v.seedMagicToken)],
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function seedIfEmpty(externalPool?: Pool): Promise<boolean> {
  const pool = externalPool ?? new Pool({ connectionString: resolveAdminDatabaseUrl() });
  const shouldClose = !externalPool;
  try {
    const res = await pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM agencies');
    if (Number(res.rows[0]?.count ?? '0') > 0) {
      return false;
    }
    await performSeed(pool);
    return true;
  } finally {
    if (shouldClose) {
      await pool.end();
    }
  }
}

export async function resetAndSeed(externalPool?: Pool): Promise<void> {
  const pool = externalPool ?? new Pool({ connectionString: resolveAdminDatabaseUrl() });
  const shouldClose = !externalPool;
  try {
    await pool.query(
      'TRUNCATE TABLE audit_logs, magic_links, viewings, properties, user_credentials, users, agencies RESTART IDENTITY CASCADE',
    );
    await performSeed(pool);
  } finally {
    if (shouldClose) {
      await pool.end();
    }
  }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  Boolean(process.argv[1]) &&
  /(?:^|[\\/])seed\.(?:ts|js|cjs|mjs)$/.test(process.argv[1]!);

if (isDirectRun) {
  seedIfEmpty()
    .then((seeded) => {
      console.log(
        seeded
          ? 'Seeded demo data for Kensington & Co and Camden Estates.'
          : 'Database already seeded.',
      );
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
