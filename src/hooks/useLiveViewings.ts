'use client';

import { useEffect, useRef, useState } from 'react';

export type LiveConnectionState = 'connecting' | 'live' | 'reconnecting';

export interface LiveViewingEvent {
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

export function useLiveViewings(
  enabled: boolean,
  onViewingChange: (event: LiveViewingEvent) => void,
): LiveConnectionState {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('connecting');
  const callbackRef = useRef(onViewingChange);
  callbackRef.current = onViewingChange;

  useEffect(() => {
    if (!enabled) return;

    setConnectionState('connecting');
    const source = new EventSource('/api/events');

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let lastEvent: LiveViewingEvent | null = null;

    source.addEventListener('connected', () => {
      setConnectionState('live');
    });

    source.onopen = () => {
      setConnectionState('live');
    };

    source.addEventListener('viewing_change', (msg) => {
      try {
        lastEvent = JSON.parse((msg as MessageEvent<string>).data) as LiveViewingEvent;
      } catch {
        return;
      }
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (lastEvent) {
          callbackRef.current(lastEvent);
          lastEvent = null;
        }
      }, 80);
    });

    source.onerror = () => {
      setConnectionState('reconnecting');
    };

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      source.close();
    };
  }, [enabled]);

  return connectionState;
}
