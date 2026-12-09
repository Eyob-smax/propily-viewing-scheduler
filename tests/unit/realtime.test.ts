import { describe, expect, it } from 'vitest';
import { canSessionObserveEvent, type ViewingChangeEvent } from '@/lib/realtime';

const SAMPLE_EVENT: ViewingChangeEvent = {
  agencyId: 'agency-kensington',
  agentId: 'agent-sarah',
  propertyId: 'prop-1',
  landlordId: 'landlord-arthur',
  viewingId: 'viewing-1',
  action: 'viewing.created',
  status: 'pending',
  startsAt: '2026-09-10T09:00:00Z',
  endsAt: '2026-09-10T09:30:00Z',
};

describe('SSE realtime tenant & role event filtering', () => {
  it('allows agency_admin to observe events in own agency only', () => {
    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-kensington', role: 'agency_admin', userId: 'admin-olivia' },
        SAMPLE_EVENT,
      ),
    ).toBe(true);

    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-camden', role: 'agency_admin', userId: 'admin-marcus' },
        SAMPLE_EVENT,
      ),
    ).toBe(false);
  });

  it('scopes agents strictly to their own viewing events within their agency', () => {
    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-kensington', role: 'agent', userId: 'agent-sarah' },
        SAMPLE_EVENT,
      ),
    ).toBe(true);

    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-kensington', role: 'agent', userId: 'agent-james' },
        SAMPLE_EVENT,
      ),
    ).toBe(false);

    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-camden', role: 'agent', userId: 'agent-sarah' },
        SAMPLE_EVENT,
      ),
    ).toBe(false);
  });

  it('scopes landlords strictly to events for properties they own', () => {
    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-kensington', role: 'landlord', userId: 'landlord-arthur' },
        SAMPLE_EVENT,
      ),
    ).toBe(true);

    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-kensington', role: 'landlord', userId: 'landlord-priya' },
        SAMPLE_EVENT,
      ),
    ).toBe(false);

    expect(
      canSessionObserveEvent(
        { agencyId: 'agency-camden', role: 'landlord', userId: 'landlord-arthur' },
        SAMPLE_EVENT,
      ),
    ).toBe(false);
  });
});
