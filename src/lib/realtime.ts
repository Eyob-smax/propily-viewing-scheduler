import { Client } from 'pg';
import type { SessionContext } from './db';

export interface ViewingChangeEvent {
  agencyId: string;
  agentId: string;
  propertyId: string;
  landlordId: string | null;
  viewingId: string;
  action: string;
  status: string;
  startsAt: string;
  endsAt: string;
}

type ListenerFn = (event: ViewingChangeEvent) => void;

const globalForRealtime = globalThis as typeof globalThis & {
  __propilyRealtimeSubscribers?: Set<ListenerFn>;
  __propilyListenClient?: Client | null;
  __propilyListenConnecting?: Promise<void> | null;
};

function getSubscribers(): Set<ListenerFn> {
  if (!globalForRealtime.__propilyRealtimeSubscribers) {
    globalForRealtime.__propilyRealtimeSubscribers = new Set();
  }
  return globalForRealtime.__propilyRealtimeSubscribers;
}

async function ensurePgListener(): Promise<void> {
  if (globalForRealtime.__propilyListenClient) return;
  if (globalForRealtime.__propilyListenConnecting) {
    return globalForRealtime.__propilyListenConnecting;
  }

  const connectionString =
    process.env.DATABASE_URL || 'postgres://app_user:app_password@127.0.0.1:5436/viewing_scheduler';

  globalForRealtime.__propilyListenConnecting = (async () => {
    const client = new Client({ connectionString });
    client.on('notification', (msg) => {
      if (msg.channel !== 'viewing_changes' || !msg.payload) return;
      try {
        const parsed = JSON.parse(msg.payload) as ViewingChangeEvent;
        for (const fn of getSubscribers()) {
          fn(parsed);
        }
      } catch {
        // Ignore malformed payloads
      }
    });

    const resetClient = () => {
      if (globalForRealtime.__propilyListenClient === client) {
        globalForRealtime.__propilyListenClient = null;
      }
      client.end().catch(() => {});
      if (getSubscribers().size > 0) {
        setTimeout(() => {
          ensurePgListener().catch(() => {});
        }, 1000);
      }
    };

    client.on('error', resetClient);
    client.on('end', resetClient);

    await client.connect();
    await client.query('LISTEN viewing_changes');
    globalForRealtime.__propilyListenClient = client;
  })()
    .catch(() => {
      globalForRealtime.__propilyListenClient = null;
    })
    .finally(() => {
      globalForRealtime.__propilyListenConnecting = null;
    });

  return globalForRealtime.__propilyListenConnecting;
}

export function canSessionObserveEvent(
  session: Pick<SessionContext, 'agencyId' | 'role' | 'userId'>,
  event: ViewingChangeEvent,
): boolean {
  if (event.agencyId !== session.agencyId) return false;
  if (session.role === 'agency_admin') return true;
  if (session.role === 'agent') return event.agentId === session.userId;
  if (session.role === 'landlord') return event.landlordId === session.userId;
  return false;
}

export async function subscribeToViewingChanges(listener: ListenerFn): Promise<() => void> {
  const subs = getSubscribers();
  subs.add(listener);
  await ensurePgListener();
  return () => {
    subs.delete(listener);
  };
}

export async function closeRealtimeListener(): Promise<void> {
  const client = globalForRealtime.__propilyListenClient;
  globalForRealtime.__propilyListenClient = null;
  getSubscribers().clear();
  if (client) {
    await client.end().catch(() => {});
  }
}
