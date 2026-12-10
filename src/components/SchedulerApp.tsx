'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Home,
  PlayCircle,
  Plus,
  Radio,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { AuditLogPanel } from '@/components/AuditLogPanel';
import { BookViewingModal, type BookViewingDraft } from '@/components/BookViewingModal';
import { CalendarGrid } from '@/components/CalendarGrid';
import { DemoWalkthrough, type WalkthroughStep } from '@/components/DemoWalkthrough';
import { MobileAgenda } from '@/components/MobileAgenda';
import { PropertiesPanel } from '@/components/PropertiesPanel';
import { Sidebar, type WorkspaceTab } from '@/components/Sidebar';
import { SmartSuggestionsModal } from '@/components/SmartSuggestionsModal';
import { ViewingDetailModal } from '@/components/ViewingDetailModal';
import { WorkspaceTopbar } from '@/components/WorkspaceTopbar';
import { useLiveViewings, type LiveViewingEvent } from '@/hooks/useLiveViewings';
import {
  getWeekDays,
  getWeekUtcRange,
  shiftLocalDate,
  todayLondonDate,
} from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type AgentDto,
  type DemoAccount,
  type PropertyDto,
  type SessionUser,
  type SmartSuggestionDto,
  type ViewingDto,
} from '@/lib/client-api';
import type { MapVisualMode } from '@/lib/map-layers';
import {
  consumeTourCompleteNotice,
  consumeWorkspaceTourContinuation,
  isTourDismissed,
  markTourDismissed,
  scheduleMagicPassTourContinuation,
} from '@/lib/tour-state';

const DailyRouteMapPanel = dynamic(
  () => import('./DailyRouteMapPanel').then((mod) => mod.DailyRouteMapPanel),
  {
    ssr: false,
    loading: () => (
      <div className="hidden md:block w-[330px] xl:w-[370px] shrink-0 h-full bg-[#EFFAF4] border-l border-[#D6EDE3] animate-pulse" />
    ),
  },
);

interface SchedulerAppProps {
  initialUser: SessionUser;
}

interface ToastMessage {
  kind: 'live' | 'success' | 'warning' | 'error';
  text: string;
}

export function SchedulerApp({ initialUser }: SchedulerAppProps) {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser>(initialUser);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('calendar');
  const [viewMode, setViewMode] = useState<'week' | 'day'>('week');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    todayLondonDate(initialUser.agencyTimezone),
  );
  const [showRouteMap, setShowRouteMap] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [properties, setProperties] = useState<PropertyDto[]>([]);
  const [agents, setAgents] = useState<AgentDto[]>([]);
  const [viewings, setViewings] = useState<ViewingDto[]>([]);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [demoPassword, setDemoPassword] = useState('PropilyDemo2026!');
  const [switchingToEmail, setSwitchingToEmail] = useState<string | null>(null);

  const [loadingCalendar, setLoadingCalendar] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [propertyFilter, setPropertyFilter] = useState<string>('all');
  const [agentFilter, setAgentFilter] = useState<string>('all');
  const [showCancelled, setShowCancelled] = useState<boolean>(false);

  const [bookDraft, setBookDraft] = useState<BookViewingDraft | null>(null);
  const [activeViewing, setActiveViewing] = useState<ViewingDto | null>(null);
  const [smartSuggestOpen, setSmartSuggestOpen] = useState(false);
  const [smartSuggestPropertyId, setSmartSuggestPropertyId] = useState<string | undefined>(
    undefined,
  );

  const [magicLinksByViewingId, setMagicLinksByViewingId] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [justSynced, setJustSynced] = useState(false);
  const [highlightedViewingIds, setHighlightedViewingIds] = useState<Set<string>>(new Set());
  const [movingViewingId, setMovingViewingId] = useState<string | null>(null);
  const [auditRefreshTick, setAuditRefreshTick] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [showTourPrompt, setShowTourPrompt] = useState(false);
  const [pendingAutoTour, setPendingAutoTour] = useState(false);
  const [tourMapMode, setTourMapMode] = useState<MapVisualMode | null>(null);
  const [tourForceEdit, setTourForceEdit] = useState(false);
  const [tourOpenSwitcher, setTourOpenSwitcher] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(true);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tourSavedDateRef = useRef<string | null>(null);

  const pushToast = useCallback((next: ToastMessage, durationMs = 3600) => {
    setToast(next);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, durationMs);
  }, []);

  const flashViewingCard = useCallback((viewingId: string) => {
    setHighlightedViewingIds((prev) => {
      const next = new Set(prev);
      next.add(viewingId);
      return next;
    });
    setTimeout(() => {
      setHighlightedViewingIds((prev) => {
        if (!prev.has(viewingId)) return prev;
        const next = new Set(prev);
        next.delete(viewingId);
        return next;
      });
    }, 3800);
  }, []);

  const canEdit = user.role !== 'landlord';

  const weekDays = useMemo(
    () => getWeekDays(selectedDate, user.agencyTimezone),
    [selectedDate, user.agencyTimezone],
  );
  const weekRange = useMemo(
    () => getWeekUtcRange(selectedDate, user.agencyTimezone),
    [selectedDate, user.agencyTimezone],
  );

  const activeDates = useMemo(() => {
    const set = new Set<string>();
    for (const v of viewings) {
      if (v.status !== 'cancelled') set.add(v.localDate);
    }
    return set;
  }, [viewings]);

  const weekActiveCount = useMemo(
    () => viewings.filter((v) => v.status !== 'cancelled').length,
    [viewings],
  );

  const loadMetadata = useCallback(async () => {
    try {
      const propPromise = apiFetch<{ properties: PropertyDto[] }>('/api/properties');
      const agentPromise = canEdit
        ? apiFetch<{ agents: AgentDto[] }>('/api/agents')
        : Promise.resolve({ agents: [] as AgentDto[] });

      const [propRes, agentRes] = await Promise.all([propPromise, agentPromise]);
      setProperties(propRes.properties);
      setAgents(agentRes.agents);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push('/login');
      }
    }
  }, [canEdit, router]);

  useEffect(() => {
    let active = true;
    apiFetch<{ accounts: DemoAccount[]; demoPassword: string }>('/api/auth/demo-accounts')
      .then((res) => {
        if (!active) return;
        setDemoAccounts(res.accounts);
        if (res.demoPassword) setDemoPassword(res.demoPassword);
      })
      .catch(() => {
        // Optional in-app quick switcher
      });
    return () => {
      active = false;
    };
  }, []);

  const loadViewings = useCallback(async () => {
    setLoadingCalendar(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        from: weekRange.fromIso,
        to: weekRange.toIso,
      });
      if (showCancelled) params.set('includeCancelled', 'true');
      if (propertyFilter !== 'all') params.set('propertyId', propertyFilter);
      if (agentFilter !== 'all' && user.role === 'agency_admin') {
        params.set('agentId', agentFilter);
      }

      const res = await apiFetch<{ viewings: ViewingDto[] }>(`/api/viewings?${params.toString()}`);
      setViewings(res.viewings);
      setActiveViewing((prev) =>
        prev ? (res.viewings.find((v) => v.id === prev.id) ?? prev) : null,
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push('/login');
        return;
      }
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load viewings.');
    } finally {
      setLoadingCalendar(false);
    }
  }, [
    weekRange.fromIso,
    weekRange.toIso,
    showCancelled,
    propertyFilter,
    agentFilter,
    user.role,
    router,
  ]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    void loadViewings();
  }, [loadViewings]);

  const handleLiveEvent = useCallback(
    (event: LiveViewingEvent) => {
      void loadViewings();
      setAuditRefreshTick((t) => t + 1);
      if (event.viewingId) {
        flashViewingCard(event.viewingId);
      }
      setJustSynced(true);
      setTimeout(() => setJustSynced(false), 2400);
      const label = event.action.replace('viewing.', '');
      pushToast({ kind: 'live', text: `Live update: viewing ${label}` });
    },
    [loadViewings, flashViewingCard, pushToast],
  );

  const liveState = useLiveViewings(true, handleLiveEvent);

  async function handleMoveViewing(
    viewingId: string,
    localDate: string,
    localStartTime: string,
    durationMinutes?: number,
  ) {
    setMovingViewingId(viewingId);
    try {
      const payload: Record<string, unknown> = { localDate, localStartTime };
      if (durationMinutes !== undefined) {
        payload.durationMinutes = durationMinutes;
      }

      const res = await apiFetch<{ viewing: ViewingDto; travelWarning: string | null }>(
        `/api/viewings/${viewingId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      await loadViewings();
      flashViewingCard(res.viewing.id);
      setAuditRefreshTick((t) => t + 1);
      if (res.travelWarning) {
        pushToast(
          {
            kind: 'warning',
            text: `${durationMinutes !== undefined ? 'Updated' : 'Moved'} — ${res.travelWarning}`,
          },
          5200,
        );
      } else {
        pushToast({
          kind: 'success',
          text:
            durationMinutes !== undefined
              ? `Updated slot to ${res.viewing.localStartTime} – ${res.viewing.localEndTime} ${res.viewing.offsetName}`
              : `Moved to ${res.viewing.localDate} at ${res.viewing.localStartTime} ${res.viewing.offsetName}`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Slot conflict — could not update viewing.';
      pushToast({ kind: 'error', text: msg }, 4800);
    } finally {
      setMovingViewingId(null);
    }
  }

  async function handleQuickSwitchAccount(targetEmail: string) {
    setSwitchingToEmail(targetEmail);
    try {
      const res = await apiFetch<{ user: SessionUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail, password: demoPassword }),
      });
      setUser(res.user);
      setActiveViewing(null);
      setBookDraft(null);
      setPropertyFilter('all');
      setAgentFilter('all');
      if (res.user.role !== 'agency_admin' && activeTab === 'audit') {
        setActiveTab('calendar');
      }
      setMobileMenuOpen(false);
      pushToast({
        kind: 'success',
        text: `Switched to ${res.user.fullName} (${res.user.agencyName})`,
      });
      router.refresh();
    } catch (err) {
      pushToast({
        kind: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not switch role.',
      });
    } finally {
      setSwitchingToEmail(null);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  function handlePickSuggestion(suggestion: SmartSuggestionDto, propertyId: string) {
    setSmartSuggestOpen(false);
    setBookDraft({
      propertyId,
      agentId: suggestion.agentId,
      localDate: suggestion.localDate,
      localStartTime: suggestion.localStartTime,
    });
  }

  useEffect(() => {
    const syncBp = () => setIsDesktopViewport(window.innerWidth >= 768);
    syncBp();
    window.addEventListener('resize', syncBp);
    return () => window.removeEventListener('resize', syncBp);
  }, []);

  useEffect(() => {
    if (consumeWorkspaceTourContinuation()) {
      setPendingAutoTour(true);
      setShowTourPrompt(false);
    } else if (consumeTourCompleteNotice()) {
      setShowTourPrompt(false);
      pushToast(
        {
          kind: 'success',
          text: 'Full walkthrough complete — click "Walk me through" anytime to replay.',
        },
        4800,
      );
    } else if (!isTourDismissed()) {
      setShowTourPrompt(true);
    }
  }, [pushToast]);

  useEffect(() => {
    if (pendingAutoTour && !loadingCalendar) {
      setPendingAutoTour(false);
      tourSavedDateRef.current = selectedDate;
      setWalkthroughOpen(true);
    }
  }, [pendingAutoTour, loadingCalendar, selectedDate]);

  function resetTourOverlays() {
    setSmartSuggestOpen(false);
    setBookDraft(null);
    setActiveViewing(null);
    setShowRouteMap(false);
    setTourMapMode(null);
    setTourForceEdit(false);
    setTourOpenSwitcher(false);
    setMobileMenuOpen(false);
  }

  function startWorkspaceWalkthrough() {
    tourSavedDateRef.current = selectedDate;
    setShowTourPrompt(false);
    resetTourOverlays();
    setActiveTab('calendar');
    setViewMode('week');
    setWalkthroughOpen(true);
  }

  function handleCloseWalkthrough(reason: 'skip' | 'complete') {
    setWalkthroughOpen(false);
    setShowTourPrompt(false);
    markTourDismissed();
    resetTourOverlays();
    if (tourSavedDateRef.current) {
      setSelectedDate(tourSavedDateRef.current);
      tourSavedDateRef.current = null;
    }
    setActiveTab('calendar');

    if (reason === 'complete') {
      const demoMagicToken =
        user.agencySlug === 'camden-estates'
          ? 'demo-magic-camden-david-1'
          : 'demo-magic-kensington-sarah-2';
      scheduleMagicPassTourContinuation();
      router.push(`/v/${demoMagicToken}`);
      return;
    }

    pushToast({
      kind: 'success',
      text: 'Tutorial skipped — click "Walk me through" in the top bar anytime.',
    });
  }

  const firstActiveViewing = useMemo(
    () => viewings.find((v) => v.status !== 'cancelled') ?? viewings[0] ?? null,
    [viewings],
  );

  const busiestRouteDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of viewings) {
      if (v.status === 'cancelled') continue;
      counts.set(v.localDate, (counts.get(v.localDate) ?? 0) + 1);
    }
    let bestDate = firstActiveViewing?.localDate ?? null;
    let bestCount = 0;
    for (const [date, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestDate = date;
      }
    }
    return bestDate;
  }, [firstActiveViewing?.localDate, viewings]);

  const workspaceTourSteps = useMemo<WalkthroughStep[]>(() => {
    const steps: WalkthroughStep[] = [
      {
        id: 'diary-live',
        badge: 'Live Multi-Window Diary',
        title: 'UK Viewing Calendar & Live Sync',
        description:
          'Every viewing is stored in UTC and projected in UK Europe/London time. Changes stream live across all open windows via PostgreSQL LISTEN/NOTIFY + SSE, strictly scoped by agency and role.',
        tip: 'Switch Day / Week · Live UK clock · FORCE RLS tenant isolation',
        selector: isDesktopViewport ? '[data-tour="calendar-grid"]' : '[data-tour="mobile-agenda"]',
        durationMs: 4800,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('calendar');
          setViewMode('week');
        },
      },
    ];

    if (isDesktopViewport && firstActiveViewing) {
      steps.push({
        id: 'calendar-drag-expand',
        badge: 'Interactive Scheduling',
        title: 'Drag to Move & Drag to Expand Time',
        description:
          'Drag any viewing card to reschedule across days, pull the bottom handle to expand duration in 15-minute snaps, or drag across empty hours to book—all guarded atomically against double bookings.',
        tip: 'Bottom edge: resize 15m–4h · Card body: drag-and-drop move · Postgres GiST lock',
        selector: '[data-tour="calendar-card"]',
        padding: 12,
        durationMs: 5200,
        pointerMotion: 'drag-vertical',
        pointerAnchor: 'bottom',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('calendar');
          setViewMode('week');
        },
      });
    }

    if (isDesktopViewport) {
      steps.push({
        id: 'route-map',
        badge: 'Interactive London Maps',
        title: '3-Mode Route Map (Light · Streets · Satellite)',
        description:
          'Open the Route Map split-pane to inspect daily London stops with estimated travel gaps. Watch it flip live from Spotter Light monochrome to Hybrid Satellite—with zero API keys required.',
        tip: 'Default: Light monochrome · Instant switch to Streets or Hybrid Satellite',
        selector: '[data-tour="route-map-panel"]',
        padding: 8,
        durationMs: 5400,
        pointerMotion: 'pulse',
        pointerAnchor: 'top-right',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('calendar');
          if (busiestRouteDate) {
            setSelectedDate(busiestRouteDate);
          }
          setTourMapMode('light');
          setShowRouteMap(true);
        },
        onMidStep: () => {
          setTourMapMode('satellite');
        },
      });
    }

    if (canEdit && properties.length > 0) {
      steps.push({
        id: 'smart-suggest',
        badge: 'Route Optimization',
        title: 'Smart Route Suggestions Studio',
        description:
          'Finds the top 3 agent + time slots that respect working hours, 30-minute fit, and Haversine road-adjusted London travel gaps—previewed right on the route map.',
        tip: 'Ranks adjacent viewings by travel buffer · One-click prefill into booking',
        selector: '[data-tour="smart-suggest-modal"]',
        padding: 8,
        durationMs: 6000,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('calendar');
          setSmartSuggestPropertyId(properties[0]?.id);
          setSmartSuggestOpen(true);
        },
      });

      steps.push({
        id: 'book-duration',
        badge: 'Atomic Slot Booking',
        title: 'Book with Drag-to-Expand Duration Control',
        description:
          'Choose or drag the duration handle directly inside the booking and edit drawers (15m to 4h). Saving atomically locks both property and agent slots and issues an Applicant Magic Pass.',
        tip: 'Drag bar, Ends-at picker, or 15m–2h presets · Zero double bookings',
        selector: '[data-tour="book-viewing-modal"]',
        padding: 8,
        durationMs: 5000,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('calendar');
          setBookDraft({
            propertyId: properties[0]?.id,
            localDate: selectedDate,
            localStartTime: '10:00',
            durationMinutes: 60,
          });
        },
      });
    }

    if (firstActiveViewing) {
      steps.push({
        id: 'viewing-inspector',
        badge: 'Edit Duration & Applicant Pass',
        title: 'Viewing Inspector, Live Edit & Magic Link',
        description:
          'Inspect applicant details, issue a SHA-256 hashed passwordless pass, or expand Edit Slot to reschedule and drag-adjust viewing duration directly inside the drawer.',
        tip: 'Watch Edit Slot expand live with the synced Duration & End Time bar',
        selector: '[data-tour="viewing-detail-modal"]',
        padding: 8,
        durationMs: 5600,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('calendar');
          setTourForceEdit(false);
          setActiveViewing(firstActiveViewing);
        },
        onMidStep: () => {
          setTourForceEdit(true);
        },
      });
    }

    steps.push({
      id: 'portfolio-map',
      badge: 'Managed Portfolio',
      title: 'Split Listings & London Portfolio Map',
      description:
        'Browse every agency listing side-by-side with an interactive London map. PostgreSQL Row-Level Security guarantees agencies and landlords only ever see authorized properties.',
      tip: 'Click any property card to focus on map or jump straight to Smart Suggest',
      selector: '[data-tour="portfolio-view"]',
      padding: 8,
      durationMs: 4800,
      pointerMotion: 'pulse',
      pointerAnchor: 'center',
      onEnter: () => {
        resetTourOverlays();
        setActiveTab('properties');
      },
    });

    if (user.role === 'agency_admin') {
      steps.push({
        id: 'audit-log',
        badge: 'Compliance & Traceability',
        title: 'Immutable PostgreSQL Audit Log',
        description:
          'Database triggers automatically record every staff and applicant magic-link creation, move, duration change, confirmation, and cancellation with before/after JSON diffs.',
        tip: 'Filter by actor or action · UK GMT/BST timestamps · Admin-only via RLS',
        selector: '[data-tour="audit-view"]',
        padding: 8,
        durationMs: 4800,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('audit');
        },
      });
    }

    if (isDesktopViewport) {
      steps.push({
        id: 'uk-dst-clock-change',
        badge: 'UK Clock Change Safety',
        title: 'UK DST Transition (29 Mar · GMT→BST)',
        description:
          'Jumping directly to Sunday 29 March 2026 shows the GMT→BST tag, Viewing BST header badge, and UTC-accurate 10:00 BST viewing—while non-existent 01:30 spring gap slots are rejected cleanly with 400.',
        tip: 'Europe/London Luxon projection · Tested across 23h spring & 25h autumn days',
        selector: '[data-tour="sidebar-dst"]',
        padding: 10,
        durationMs: 4800,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          resetTourOverlays();
          setActiveTab('calendar');
          setViewMode('week');
          setSelectedDate('2026-03-29');
        },
      });
    }

    steps.push({
      id: 'dst-and-roles',
      badge: 'Multi-Agency RLS & Roles',
      title: 'Instant Role & Agency Switching',
      description:
        'Switch between Kensington & Co and Camden Estates across Agency Admin, Agent (own diary), and Landlord (read-only) roles—all isolated by Postgres FORCE RLS. Next, we preview the passwordless Applicant Pass.',
      tip: 'Next: Live Passwordless Applicant Digital Viewing Pass (/v/token)',
      selector: isDesktopViewport ? '[data-tour="sidebar-switcher"]' : undefined,
      padding: 10,
      durationMs: 5000,
      pointerMotion: isDesktopViewport ? 'pulse' : 'none',
      pointerAnchor: 'center',
      onEnter: () => {
        resetTourOverlays();
        setActiveTab('calendar');
        if (tourSavedDateRef.current) {
          setSelectedDate(tourSavedDateRef.current);
        }
        if (isDesktopViewport) {
          setTourOpenSwitcher(true);
        }
      },
    });

    return steps;
  }, [
    busiestRouteDate,
    canEdit,
    firstActiveViewing,
    isDesktopViewport,
    properties,
    selectedDate,
    user.role,
  ]);

  function stepRange(direction: -1 | 1) {
    const delta = viewMode === 'week' ? 7 * direction : direction;
    setSelectedDate((prev) => shiftLocalDate(prev, delta, user.agencyTimezone));
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-white text-[#103F35]">
      {/* Left Workspace Rail */}
      <Sidebar
        user={user}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        activeDates={activeDates}
        weekViewingCount={weekActiveCount}
        properties={properties}
        agents={agents}
        propertyFilter={propertyFilter}
        onPropertyFilterChange={setPropertyFilter}
        agentFilter={agentFilter}
        onAgentFilterChange={setAgentFilter}
        showCancelled={showCancelled}
        onToggleShowCancelled={() => setShowCancelled((v) => !v)}
        canEdit={canEdit}
        onOpenBook={() =>
          setBookDraft({
            propertyId: propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
            localDate: selectedDate,
            localStartTime: '10:00',
          })
        }
        onOpenSuggest={() => {
          setSmartSuggestPropertyId(propertyFilter !== 'all' ? propertyFilter : properties[0]?.id);
          setSmartSuggestOpen(true);
        }}
        demoAccounts={demoAccounts}
        switchingToEmail={switchingToEmail}
        onQuickSwitchAccount={(email) => void handleQuickSwitchAccount(email)}
        onSignOut={() => void handleSignOut()}
        signingOut={signingOut}
        mobileOpen={mobileMenuOpen}
        tourOpenSwitcher={tourOpenSwitcher}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Right Full-Bleed Workspace Column */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <WorkspaceTopbar
          user={user}
          activeTab={activeTab}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          selectedDate={selectedDate}
          mondayDate={weekRange.mondayDate}
          sundayDate={weekRange.sundayDate}
          onJumpToday={() => setSelectedDate(todayLondonDate(user.agencyTimezone))}
          onStepRange={stepRange}
          showRouteMap={showRouteMap}
          onToggleRouteMap={() => setShowRouteMap((v) => !v)}
          liveState={liveState}
          justSynced={justSynced}
          walkthroughOpen={walkthroughOpen}
          onStartWalkthrough={startWorkspaceWalkthrough}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {/* Landlord Read-Only Context Ribbon */}
        {user.role === 'landlord' && (
          <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 sm:px-5 py-2 text-xs text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              <strong>Landlord Read-Only Mode</strong> — Scoped via Postgres RLS to your{' '}
              {properties.length} owned {properties.length === 1 ? 'property' : 'properties'}.
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="shrink-0 bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs font-medium text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {/* Primary Canvas */}
        {activeTab === 'calendar' && (
          <div className="flex-1 min-h-0 flex overflow-hidden">
            {loadingCalendar && viewings.length === 0 ? (
              <div className="flex-1 p-6 bg-white">
                <div className="h-full w-full rounded-2xl bg-[#EFFAF4]/70 animate-pulse" />
              </div>
            ) : (
              <>
                <CalendarGrid
                  mode={viewMode}
                  selectedDate={selectedDate}
                  agencyTimezone={user.agencyTimezone}
                  weekDays={weekDays}
                  viewings={viewings}
                  canEdit={canEdit}
                  selectedViewingId={activeViewing?.id}
                  highlightedViewingIds={highlightedViewingIds}
                  movingViewingId={movingViewingId}
                  onSelectDate={setSelectedDate}
                  onSlotClick={(localDate, localStartTime, durationMinutes) =>
                    setBookDraft({
                      propertyId: propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                      localDate,
                      localStartTime,
                      durationMinutes,
                    })
                  }
                  onSelectViewing={setActiveViewing}
                  onMoveViewing={(id, d, t) => void handleMoveViewing(id, d, t)}
                  onResizeViewing={(id, d, t, dur) => void handleMoveViewing(id, d, t, dur)}
                />

                <MobileAgenda
                  selectedDate={selectedDate}
                  weekDays={weekDays}
                  viewings={viewings}
                  canEdit={canEdit}
                  highlightedViewingIds={highlightedViewingIds}
                  onSelectDate={setSelectedDate}
                  onSelectViewing={setActiveViewing}
                  onQuickBook={(date) =>
                    setBookDraft({
                      propertyId: propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                      localDate: date,
                      localStartTime: '10:00',
                    })
                  }
                  onQuickSuggest={(date) => {
                    setSelectedDate(date);
                    setSmartSuggestPropertyId(
                      propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                    );
                    setSmartSuggestOpen(true);
                  }}
                />
              </>
            )}

            {/* Toggleable Live London Route Map Split-Pane */}
            {showRouteMap && (
              <DailyRouteMapPanel
                selectedDate={selectedDate}
                viewings={viewings}
                selectedViewingId={activeViewing?.id}
                forcedMapMode={tourMapMode}
                onSelectViewing={setActiveViewing}
                onClose={() => {
                  setTourMapMode(null);
                  setShowRouteMap(false);
                }}
              />
            )}
          </div>
        )}

        {activeTab === 'properties' && (
          <PropertiesPanel
            properties={properties}
            viewings={viewings}
            canEdit={canEdit}
            onBookProperty={(propId) =>
              setBookDraft({
                propertyId: propId,
                localDate: selectedDate,
                localStartTime: '10:00',
              })
            }
            onSuggestProperty={(propId) => {
              setSmartSuggestPropertyId(propId);
              setSmartSuggestOpen(true);
            }}
          />
        )}

        {activeTab === 'audit' && user.role === 'agency_admin' && (
          <AuditLogPanel refreshTick={auditRefreshTick} agencyTimezone={user.agencyTimezone} />
        )}
      </div>

      {/* Live Multi-Window / Action Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 md:bottom-5 right-4 z-50 max-w-sm rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-xl flex items-center gap-2 animate-pop-in ${
            toast.kind === 'error'
              ? 'bg-rose-950 text-white border-rose-500/50'
              : toast.kind === 'warning'
                ? 'bg-amber-950 text-amber-50 border-amber-400/50'
                : 'bg-[#103F35] text-white border-[#16C784]/50'
          }`}
        >
          {toast.kind === 'live' && (
            <Radio className="w-3.5 h-3.5 text-[#16C784] animate-pulse shrink-0" />
          )}
          {toast.kind === 'success' && (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#16C784] shrink-0" />
          )}
          {toast.kind === 'warning' && (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          {toast.kind === 'error' && <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Mobile Floating Frosted Bottom Dock */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-3 inset-x-3 z-30 rounded-2xl bg-white/92 backdrop-blur-lg border border-[#D6EDE3] shadow-[0_12px_32px_-8px_rgba(16,63,53,0.22)] px-2 py-1.5 flex items-center justify-around gap-1"
      >
        <button
          type="button"
          onClick={() => setActiveTab('calendar')}
          className={`flex-1 flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'calendar' ? 'bg-[#EFFAF4] text-[#103F35]' : 'text-[#4A625B]'
          }`}
        >
          <CalendarDays className={`w-4 h-4 ${activeTab === 'calendar' ? 'text-[#0EA56B]' : ''}`} />
          Diary
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('properties')}
          className={`flex-1 flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer ${
            activeTab === 'properties' ? 'bg-[#EFFAF4] text-[#103F35]' : 'text-[#4A625B]'
          }`}
        >
          <Home className={`w-4 h-4 ${activeTab === 'properties' ? 'text-[#0EA56B]' : ''}`} />
          Portfolio
        </button>

        {user.role === 'agency_admin' && (
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`flex-1 flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold cursor-pointer ${
              activeTab === 'audit' ? 'bg-[#EFFAF4] text-[#103F35]' : 'text-[#4A625B]'
            }`}
          >
            <ClipboardList className={`w-4 h-4 ${activeTab === 'audit' ? 'text-[#0EA56B]' : ''}`} />
            Audit
          </button>
        )}

        {canEdit && (
          <>
            <button
              type="button"
              onClick={() => {
                setSmartSuggestPropertyId(
                  propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                );
                setSmartSuggestOpen(true);
              }}
              className="flex-1 flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold text-[#0EA56B] cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Suggest
            </button>

            <button
              type="button"
              onClick={() =>
                setBookDraft({
                  propertyId: propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                  localDate: selectedDate,
                  localStartTime: '10:00',
                })
              }
              className="flex-1 flex flex-col items-center gap-0.5 rounded-xl bg-[#103F35] text-white py-1.5 text-[10px] font-bold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#16C784]" />
              Book
            </button>
          </>
        )}
      </nav>

      {/* Slide-Over Drawers & Studios */}
      {bookDraft && (
        <BookViewingModal
          user={user}
          properties={properties}
          agents={agents}
          draft={bookDraft}
          onClose={() => setBookDraft(null)}
          onBooked={(created, magicLinkUrl) => {
            setMagicLinksByViewingId((prev) => ({
              ...prev,
              [created.id]: magicLinkUrl,
            }));
            void loadViewings();
            flashViewingCard(created.id);
            setAuditRefreshTick((t) => t + 1);
          }}
        />
      )}

      {activeViewing && (
        <ViewingDetailModal
          user={user}
          viewing={activeViewing}
          agents={agents}
          cachedMagicLinkUrl={magicLinksByViewingId[activeViewing.id]}
          tourForceEdit={tourForceEdit}
          onClose={() => {
            setTourForceEdit(false);
            setActiveViewing(null);
          }}
          onUpdated={(updated) => {
            setActiveViewing(updated);
            void loadViewings();
            flashViewingCard(updated.id);
            setAuditRefreshTick((t) => t + 1);
          }}
          onMagicLinkIssued={(viewingId, url) => {
            setMagicLinksByViewingId((prev) => ({ ...prev, [viewingId]: url }));
          }}
        />
      )}

      {smartSuggestOpen && (
        <SmartSuggestionsModal
          properties={properties}
          initialPropertyId={smartSuggestPropertyId}
          initialDate={selectedDate}
          onClose={() => setSmartSuggestOpen(false)}
          onPickSuggestion={handlePickSuggestion}
        />
      )}

      {/* Clean First-Visit Walkthrough Prompt (Non-blocking & instantly skippable) */}
      {showTourPrompt && !walkthroughOpen && !toast && (
        <div className="fixed bottom-20 md:bottom-5 right-4 z-40 max-w-sm rounded-2xl bg-[#103F35] text-white border border-[#16C784]/45 shadow-2xl px-4 py-3 flex items-center gap-3 animate-pop-in">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#16C784]/20 text-[#16C784]">
            <PlayCircle className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold leading-tight">Want a hands-free demo tour?</p>
            <p className="text-[11px] text-white/75 mt-0.5 leading-snug">
              Auto-walks through calendar, maps, booking &amp; audit log.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={startWorkspaceWalkthrough}
              className="rounded-lg bg-[#16C784] hover:bg-[#13b376] px-2.5 py-1.5 text-[11px] font-bold text-[#103F35] cursor-pointer"
            >
              Walk me through
            </button>
            <button
              type="button"
              aria-label="Skip tutorial"
              onClick={() => {
                setShowTourPrompt(false);
                markTourDismissed();
              }}
              className="rounded-lg bg-white/10 hover:bg-white/20 p-1.5 text-white/80 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Animated Hands-Free Guided Walkthrough */}
      <DemoWalkthrough
        open={walkthroughOpen}
        steps={workspaceTourSteps}
        autoPlayDefault
        completeLabel="Preview Applicant Pass"
        onClose={handleCloseWalkthrough}
      />
    </div>
  );
}
