'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Plus,
  Radio,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AppHeader, type WorkspaceTab } from '@/components/AppHeader';
import { AuditLogPanel } from '@/components/AuditLogPanel';
import { BookViewingModal, type BookViewingDraft } from '@/components/BookViewingModal';
import { CalendarGrid } from '@/components/CalendarGrid';
import { MobileAgenda } from '@/components/MobileAgenda';
import { PropertiesPanel } from '@/components/PropertiesPanel';
import { SmartSuggestionsModal } from '@/components/SmartSuggestionsModal';
import { ViewingDetailModal } from '@/components/ViewingDetailModal';
import { useLiveViewings, type LiveViewingEvent } from '@/hooks/useLiveViewings';
import {
  formatHumanDate,
  getWeekDays,
  getWeekUtcRange,
  shiftLocalDate,
  todayLondonDate,
} from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type AgentDto,
  type PropertyDto,
  type SessionUser,
  type SmartSuggestionDto,
  type ViewingDto,
} from '@/lib/client-api';

interface SchedulerAppProps {
  initialUser: SessionUser;
}

export function SchedulerApp({ initialUser }: SchedulerAppProps) {
  const router = useRouter();
  const [user] = useState<SessionUser>(initialUser);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('calendar');
  const [viewMode, setViewMode] = useState<'week' | 'day'>('week');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    todayLondonDate(initialUser.agencyTimezone),
  );

  const [properties, setProperties] = useState<PropertyDto[]>([]);
  const [agents, setAgents] = useState<AgentDto[]>([]);
  const [viewings, setViewings] = useState<ViewingDto[]>([]);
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
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [auditRefreshTick, setAuditRefreshTick] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  const canEdit = user.role !== 'landlord';

  const weekDays = useMemo(
    () => getWeekDays(selectedDate, user.agencyTimezone),
    [selectedDate, user.agencyTimezone],
  );
  const weekRange = useMemo(
    () => getWeekUtcRange(selectedDate, user.agencyTimezone),
    [selectedDate, user.agencyTimezone],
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
      const label = event.action.replace('viewing.', '');
      setLiveToast(`Live sync: viewing ${label}`);
      setTimeout(() => {
        setLiveToast((current) => (current === `Live sync: viewing ${label}` ? null : current));
      }, 3200);
    },
    [loadViewings],
  );

  const liveState = useLiveViewings(true, handleLiveEvent);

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

  function stepRange(direction: -1 | 1) {
    const delta = viewMode === 'week' ? 7 * direction : direction;
    setSelectedDate((prev) => shiftLocalDate(prev, delta, user.agencyTimezone));
  }

  return (
    <div className="min-h-screen bg-[#F4FAF7] text-[#0F382B]">
      <AppHeader
        user={user}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        propertyCount={properties.length}
        liveState={liveState}
        onSignOut={() => void handleSignOut()}
        signingOut={signingOut}
      />

      {/* Live Multi-Window Sync Toast */}
      {liveToast && (
        <div className="fixed bottom-20 md:bottom-5 right-4 z-40 rounded-xl bg-[#0F382B] text-white border border-[#1ED788]/50 px-3.5 py-2 text-xs font-semibold shadow-lg flex items-center gap-2">
          <Radio className="w-3.5 h-3.5 text-[#1ED788] animate-pulse" />
          {liveToast}
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        {user.role === 'landlord' && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Landlord Read-Only Mode:</strong> You can view confirmed and pending viewings
              only for properties you own ({properties.length} properties).
            </span>
          </div>
        )}

        {activeTab === 'calendar' && (
          <>
            {/* Calendar Toolbar */}
            <div className="rounded-2xl bg-white border border-[#DCEAE3] p-3.5 sm:p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Date Navigation + DST Quick Jump */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayLondonDate(user.agencyTimezone))}
                    className="rounded-xl border border-[#DCEAE3] bg-[#F4FAF7] hover:border-[#0D9B5E] px-3 py-1.5 text-xs font-semibold text-[#0F382B] cursor-pointer"
                  >
                    Today
                  </button>

                  <div className="inline-flex items-center rounded-xl border border-[#DCEAE3] bg-white">
                    <button
                      type="button"
                      onClick={() => stepRange(-1)}
                      aria-label="Previous"
                      className="p-1.5 hover:bg-[#F4FAF7] rounded-l-xl cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <input
                      type="date"
                      aria-label="Jump to date"
                      value={selectedDate}
                      onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                      className="px-2 py-1 text-xs font-semibold text-[#0F382B] bg-transparent border-x border-[#DCEAE3]"
                    />
                    <button
                      type="button"
                      onClick={() => stepRange(1)}
                      aria-label="Next"
                      className="p-1.5 hover:bg-[#F4FAF7] rounded-r-xl cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <span className="hidden lg:inline text-xs font-medium text-[#0F382B]/70 pl-1">
                    {viewMode === 'week'
                      ? `${formatHumanDate(weekRange.mondayDate)} – ${formatHumanDate(weekRange.sundayDate)}`
                      : formatHumanDate(selectedDate)}
                  </span>
                </div>

                {/* Desktop Primary Actions + Day/Week Toggle */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="hidden md:inline-flex rounded-xl border border-[#DCEAE3] bg-[#F4FAF7] p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setViewMode('day')}
                      className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                        viewMode === 'day'
                          ? 'bg-[#0F382B] text-white'
                          : 'text-[#0F382B]/75 hover:text-[#0F382B]'
                      }`}
                    >
                      Day
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('week')}
                      className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                        viewMode === 'week'
                          ? 'bg-[#0F382B] text-white'
                          : 'text-[#0F382B]/75 hover:text-[#0F382B]'
                      }`}
                    >
                      Week
                    </button>
                  </div>

                  {canEdit && (
                    <div className="hidden md:flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSmartSuggestPropertyId(
                            propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                          );
                          setSmartSuggestOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1ED788] hover:bg-[#19c37a] text-[#0F382B] font-bold text-xs px-3.5 py-2 transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Smart Suggest
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBookDraft({
                            propertyId:
                              propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                            localDate: selectedDate,
                            localStartTime: '10:00',
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-xs px-3.5 py-2 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Book Viewing
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Filter Strip + UK Clock-Change Quick Jumps */}
              <div className="pt-2.5 border-t border-[#DCEAE3]/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by property"
                    value={propertyFilter}
                    onChange={(e) => setPropertyFilter(e.target.value)}
                    className="rounded-xl border border-[#DCEAE3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F382B]"
                  >
                    <option value="all">All properties ({properties.length})</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>

                  {user.role === 'agency_admin' && agents.length > 0 && (
                    <select
                      aria-label="Filter by agent"
                      value={agentFilter}
                      onChange={(e) => setAgentFilter(e.target.value)}
                      className="rounded-xl border border-[#DCEAE3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F382B]"
                    >
                      <option value="all">All agents ({agents.length})</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName}
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowCancelled((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      showCancelled
                        ? 'border-[#0D9B5E] bg-[#F4FAF7] text-[#0F382B]'
                        : 'border-[#DCEAE3] bg-white text-[#0F382B]/70'
                    }`}
                  >
                    {showCancelled ? (
                      <Eye className="w-3.5 h-3.5 text-[#0D9B5E]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                    Cancelled
                  </button>
                </div>

                {/* UK DST Demo Quick-Jump Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F382B]/60">
                    <Clock className="w-3 h-3" /> UK DST Check:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedDate('2026-03-29')}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold border cursor-pointer ${
                      selectedDate === '2026-03-29'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                    }`}
                  >
                    29 Mar (BST)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate('2026-10-25')}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold border cursor-pointer ${
                      selectedDate === '2026-10-25'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                    }`}
                  >
                    25 Oct (GMT)
                  </button>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
              >
                {errorMsg}
              </div>
            )}

            {loadingCalendar && viewings.length === 0 ? (
              <div className="h-96 rounded-2xl bg-white border border-[#DCEAE3] animate-pulse" />
            ) : (
              <>
                <CalendarGrid
                  mode={viewMode}
                  selectedDate={selectedDate}
                  weekDays={weekDays}
                  viewings={viewings}
                  canEdit={canEdit}
                  onSelectDate={setSelectedDate}
                  onSlotClick={(localDate, localStartTime) =>
                    setBookDraft({
                      propertyId: propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
                      localDate,
                      localStartTime,
                    })
                  }
                  onSelectViewing={setActiveViewing}
                />

                <MobileAgenda
                  selectedDate={selectedDate}
                  weekDays={weekDays}
                  viewings={viewings}
                  canEdit={canEdit}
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
          </>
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
      </main>

      {/* Mobile Sticky Bottom Action Bar for Agents between viewings */}
      {canEdit && activeTab === 'calendar' && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-xs border-t border-[#DCEAE3] px-4 py-2.5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSmartSuggestPropertyId(
                propertyFilter !== 'all' ? propertyFilter : properties[0]?.id,
              );
              setSmartSuggestOpen(true);
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1ED788] text-[#0F382B] font-bold text-xs py-3 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Smart Suggest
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
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F382B] text-white font-semibold text-xs py-3 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Book Viewing
          </button>
        </div>
      )}

      {/* Modals */}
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
          onClose={() => setActiveViewing(null)}
          onUpdated={(updated) => {
            setActiveViewing(updated);
            void loadViewings();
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
    </div>
  );
}
