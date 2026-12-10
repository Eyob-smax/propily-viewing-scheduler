'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  MapPin,
  Navigation,
  PlayCircle,
  ShieldAlert,
  Sun,
  Sunset,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { DemoWalkthrough, type WalkthroughStep } from '@/components/DemoWalkthrough';
import { PropilyLogo } from '@/components/PropilyLogo';
import {
  formatHumanDate,
  shiftLocalDate,
  timeStringToMinutes,
  todayLondonDate,
} from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type MagicSlotDto,
  type MagicViewingDto,
} from '@/lib/client-api';
import {
  consumeMagicPassTourContinuation,
  markTourDismissed,
  scheduleTourCompleteNotice,
} from '@/lib/tour-state';

const PropertyPinMap = dynamic(() => import('./PropertyPinMap').then((mod) => mod.PropertyPinMap), {
  ssr: false,
  loading: () => <div className="h-48 w-full bg-[#EFFAF4] animate-pulse" />,
});

interface MagicLinkPortalProps {
  token: string;
}

const STATUS_BADGE: Record<MagicViewingDto['status'], { label: string; style: string }> = {
  confirmed: {
    label: 'Confirmed',
    style: 'bg-[#16C784] text-[#103F35]',
  },
  pending: {
    label: 'Awaiting confirmation',
    style: 'bg-amber-400 text-amber-950',
  },
  cancelled: {
    label: 'Cancelled',
    style: 'bg-slate-200 text-slate-700',
  },
};

export function MagicLinkPortal({ token }: MagicLinkPortalProps) {
  const router = useRouter();
  const [viewing, setViewing] = useState<MagicViewingDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [slots, setSlots] = useState<MagicSlotDto[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [returnToDiaryOnEnd, setReturnToDiaryOnEnd] = useState(false);
  const [pendingMagicTour, setPendingMagicTour] = useState(false);

  const loadViewing = useCallback(async () => {
    setLoading(true);
    setFatalError(null);
    try {
      const res = await apiFetch<{ viewing: MagicViewingDto }>(
        `/api/magic/${encodeURIComponent(token)}`,
      );
      setViewing(res.viewing);
      setRescheduleDate(res.viewing.localDate);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFatalError(err.message);
      } else {
        setFatalError('This viewing link is invalid or unavailable.');
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadViewing();
  }, [loadViewing]);

  useEffect(() => {
    if (consumeMagicPassTourContinuation()) {
      setReturnToDiaryOnEnd(true);
      setPendingMagicTour(true);
    }
  }, []);

  useEffect(() => {
    if (pendingMagicTour && !loading && viewing) {
      setPendingMagicTour(false);
      setWalkthroughOpen(true);
    }
  }, [pendingMagicTour, loading, viewing]);

  const magicTourSteps = useMemo<WalkthroughStep[]>(
    () => [
      {
        id: 'magic-pass-overview',
        badge: 'Passwordless Applicant Pass',
        title: 'Scoped Digital Viewing Pass (/v/token)',
        description:
          'Applicants receive a passwordless pass with live London property map, UK GMT/BST appointment time, and 1-tap Confirm, Reschedule, or Cancel—stored only as a SHA-256 hash scoped to this single viewing.',
        tip: 'Tampered links return 404 · Revoked or expired tokens return 410',
        selector: '[data-tour="magic-pass-card"]',
        padding: 10,
        durationMs: 4600,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          setRescheduleOpen(false);
          setConfirmCancelOpen(false);
        },
      },
      {
        id: 'magic-pass-reschedule',
        badge: 'Live Self-Service Reschedule',
        title: 'Zero-PII Live Slot Picker & Instant Sync',
        description:
          'Opening Reschedule fetches live available UK morning & afternoon slots via SECURITY DEFINER RPC without exposing any other bookings—and confirming or moving updates every staff diary live without refresh.',
        tip: returnToDiaryOnEnd
          ? 'Finishing returns automatically to your live staff diary'
          : 'Zero passwords · Atomic Postgres GiST conflict protection',
        selector: '[data-tour="magic-pass-actions"]',
        padding: 10,
        durationMs: 5000,
        pointerMotion: 'pulse',
        pointerAnchor: 'bottom',
        onEnter: () => {
          setConfirmCancelOpen(false);
          setRescheduleOpen(true);
        },
      },
    ],
    [returnToDiaryOnEnd],
  );

  function handleCloseMagicTour(reason: 'skip' | 'complete') {
    setWalkthroughOpen(false);
    setRescheduleOpen(false);
    markTourDismissed();
    if (returnToDiaryOnEnd) {
      if (reason === 'complete') {
        scheduleTourCompleteNotice();
      }
      router.push('/');
    }
  }

  const loadSlots = useCallback(
    async (dateStr: string) => {
      if (!dateStr) return;
      setLoadingSlots(true);
      setActionError(null);
      try {
        const res = await apiFetch<{ slots: MagicSlotDto[] }>(
          `/api/magic/${encodeURIComponent(token)}/slots?date=${encodeURIComponent(dateStr)}`,
        );
        setSlots(res.slots);
      } catch (err) {
        setActionError(
          err instanceof ApiClientError ? err.message : 'Could not load available slots.',
        );
        setSlots([]);
      } finally {
        setLoadingSlots(false);
      }
    },
    [token],
  );

  useEffect(() => {
    if (rescheduleOpen && rescheduleDate) {
      void loadSlots(rescheduleDate);
    }
  }, [rescheduleOpen, rescheduleDate, loadSlots]);

  const quickDays = useMemo(() => {
    const start = todayLondonDate(viewing?.agencyTimezone ?? 'Europe/London');
    return Array.from({ length: 5 }, (_, idx) => shiftLocalDate(start, idx));
  }, [viewing?.agencyTimezone]);

  const groupedSlots = useMemo(() => {
    const morning: MagicSlotDto[] = [];
    const afternoon: MagicSlotDto[] = [];
    for (const slot of slots) {
      if (timeStringToMinutes(slot.localStartTime) < 12 * 60) {
        morning.push(slot);
      } else {
        afternoon.push(slot);
      }
    }
    return { morning, afternoon };
  }, [slots]);

  async function handleConfirm() {
    setBusy(true);
    setActionError(null);
    setSuccessNotice(null);
    try {
      const res = await apiFetch<{ viewing: MagicViewingDto }>(
        `/api/magic/${encodeURIComponent(token)}/confirm`,
        { method: 'POST' },
      );
      setViewing(res.viewing);
      setSuccessNotice('Your viewing is confirmed. We look forward to welcoming you.');
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not confirm viewing.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePickRescheduleSlot(slot: MagicSlotDto) {
    setBusy(true);
    setActionError(null);
    setSuccessNotice(null);
    try {
      const res = await apiFetch<{ viewing: MagicViewingDto }>(
        `/api/magic/${encodeURIComponent(token)}/reschedule`,
        {
          method: 'POST',
          body: JSON.stringify({
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
          }),
        },
      );
      setViewing(res.viewing);
      setRescheduleOpen(false);
      setSuccessNotice(
        `Moved to ${formatHumanDate(res.viewing.localDate)} at ${res.viewing.localStartTime} ${res.viewing.offsetName}.`,
      );
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not reschedule viewing.');
      if (rescheduleDate) void loadSlots(rescheduleDate);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    setActionError(null);
    setSuccessNotice(null);
    try {
      const res = await apiFetch<{ viewing: MagicViewingDto }>(
        `/api/magic/${encodeURIComponent(token)}/cancel`,
        { method: 'POST' },
      );
      setViewing(res.viewing);
      setConfirmCancelOpen(false);
      setRescheduleOpen(false);
      setSuccessNotice('This viewing has been cancelled.');
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not cancel viewing.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#EFFAF4] text-[#103F35] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-[500px] space-y-4">
        {/* Top Minimal Brand Row */}
        <div className="flex items-center justify-between gap-2 px-1">
          <PropilyLogo variant="dark" size="sm" subtitle="Viewing Pass" />
          <div className="flex items-center gap-1.5">
            {viewing && !fatalError && (
              <button
                type="button"
                onClick={() => {
                  setReturnToDiaryOnEnd(false);
                  setWalkthroughOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-[#103F35] hover:bg-[#0B2E27] text-white px-2.5 py-1 text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <PlayCircle className="w-3 h-3 text-[#16C784]" />
                <span className="hidden sm:inline">Walk me through</span>
                <span className="sm:hidden">Tour</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#D6EDE3] px-2.5 py-1 text-[11px] font-semibold text-[#4A625B] shadow-2xs">
              <Lock className="w-3 h-3 text-[#0EA56B]" />
              <span className="hidden sm:inline">Scoped &amp; passwordless</span>
              <span className="sm:hidden">Scoped</span>
            </span>
          </div>
        </div>

        {loading ? (
          <div className="h-[440px] rounded-3xl bg-white border border-[#D6EDE3] animate-pulse" />
        ) : fatalError || !viewing ? (
          <div className="rounded-3xl bg-white border border-[#D6EDE3] p-8 shadow-[0_14px_40px_-20px_rgba(16,63,53,0.18)] text-center space-y-3.5 animate-pop-in">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 border border-rose-200 text-rose-600">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-[#103F35]">Viewing Pass Unavailable</h1>
            <p className="text-sm text-[#4A625B] leading-relaxed">
              {fatalError ?? 'This viewing link is invalid or has expired.'}
            </p>
            <div className="pt-3 border-t border-[#E7F3ED] text-[11px] text-[#4A625B]/80">
              For your privacy, viewing passes are scoped to a single appointment, expire
              automatically, and reject modified tokens.
            </div>
          </div>
        ) : (
          /* Luxury Digital Viewing Pass Card */
          <div
            data-tour="magic-pass-card"
            className="rounded-3xl bg-white border border-[#D6EDE3] overflow-hidden shadow-[0_18px_50px_-22px_rgba(16,63,53,0.22)] animate-pop-in"
          >
            {/* Embedded Interactive London Mini-Map Header */}
            <div className="relative">
              <PropertyPinMap
                lat={viewing.propertyLat}
                lng={viewing.propertyLng}
                title={viewing.propertyTitle}
                postcode={viewing.propertyPostcode}
                heightClass="h-48"
              />

              {/* Floating Frosted Agency + Status Badges */}
              <div className="pointer-events-none absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 backdrop-blur-md border border-[#D6EDE3] px-3 py-1 text-[11px] font-bold text-[#103F35] shadow-xs">
                  <Building2 className="w-3.5 h-3.5 text-[#0EA56B]" />
                  {viewing.agencyName}
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold shadow-xs ${STATUS_BADGE[viewing.status].style}`}
                >
                  {STATUS_BADGE[viewing.status].label}
                </span>
              </div>
            </div>

            {/* Pass Property Identity */}
            <div className="px-6 pt-5 pb-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[#103F35] leading-snug">
                    {viewing.propertyTitle}
                  </h1>
                  <p className="mt-1 text-xs text-[#4A625B] flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0EA56B] shrink-0 mt-0.5" />
                    <span>
                      {viewing.propertyAddress},{' '}
                      <strong className="whitespace-nowrap">{viewing.propertyPostcode}</strong>
                    </span>
                  </p>
                </div>

                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${viewing.propertyLat},${viewing.propertyLng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#EFFAF4] hover:bg-[#16C784]/20 border border-[#D6EDE3] px-3 py-1.5 text-[11px] font-semibold text-[#103F35]"
                >
                  <Navigation className="w-3 h-3 text-[#0EA56B]" />
                  Maps
                  <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                </a>
              </div>
            </div>

            {/* Subtle Ticket Perforation Divider */}
            <div className="relative flex items-center">
              <span className="h-5 w-2.5 rounded-r-full bg-[#EFFAF4] border-y border-r border-[#D6EDE3]" />
              <div className="flex-1 border-t border-dashed border-[#D6EDE3] mx-1" />
              <span className="h-5 w-2.5 rounded-l-full bg-[#EFFAF4] border-y border-l border-[#D6EDE3]" />
            </div>

            {/* Pass Metadata & Actions */}
            <div className="px-6 pt-4 pb-6 space-y-4">
              {successNotice && (
                <div className="rounded-2xl bg-[#EFFAF4] border border-[#16C784] px-4 py-3 text-xs font-semibold text-[#103F35] flex items-center gap-2.5 animate-pop-in">
                  <CheckCircle2 className="w-4 h-4 text-[#16C784] shrink-0" />
                  {successNotice}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800"
                >
                  {actionError}
                </div>
              )}

              {/* Crisp 2-Column Pass Details */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#FAFDFA] border border-[#E7F3ED] p-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4A625B]">
                    Appointment (UK)
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#103F35]">
                    {formatHumanDate(viewing.localDate)}
                  </p>
                  <p className="mt-0.5 font-mono-tabular text-[11px] sm:text-xs font-semibold text-[#0EA56B] inline-flex items-center gap-1 whitespace-nowrap">
                    <Clock className="w-3 h-3 shrink-0" />
                    {viewing.localStartTime} – {viewing.localEndTime} {viewing.offsetName}
                  </p>
                </div>

                <div className="border-l border-[#E7F3ED] pl-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4A625B]">
                    Guest &amp; Host
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#103F35] truncate">
                    {viewing.applicantName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4A625B] inline-flex items-center gap-1">
                    <UserCheck className="w-3 h-3 text-[#0EA56B]" />
                    Host: {viewing.agentFirstName}
                  </p>
                </div>
              </div>

              {viewing.status === 'cancelled' ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 text-center">
                  This viewing has been cancelled. Contact {viewing.agencyName} to book a new visit.
                </div>
              ) : (
                <div data-tour="magic-pass-actions" className="space-y-4">
                  {/* Primary Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {viewing.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirm()}
                        className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16C784] hover:bg-[#13b376] text-[#103F35] font-bold text-xs py-3 px-3.5 shadow-xs whitespace-nowrap transition-all disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        Confirm Viewing
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRescheduleOpen((v) => !v)}
                      className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-xs py-3 px-3.5 whitespace-nowrap transition-all disabled:opacity-60 cursor-pointer"
                    >
                      <CalendarClock className="w-4 h-4 text-[#16C784] shrink-0" />
                      {rescheduleOpen ? 'Close Slots' : 'Reschedule'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmCancelOpen((v) => !v)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs py-3 px-3.5 whitespace-nowrap transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4 shrink-0" />
                      Cancel
                    </button>
                  </div>

                  {/* Two-Step Inline Cancel Confirmation */}
                  {confirmCancelOpen && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex flex-wrap items-center justify-between gap-2 text-xs animate-fade-in">
                      <span className="font-semibold text-rose-900">
                        Cancel this viewing permanently?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmCancelOpen(false)}
                          className="rounded-lg bg-white border border-rose-200 px-3 py-1.5 font-semibold text-[#103F35] cursor-pointer"
                        >
                          Keep Slot
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCancel()}
                          className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 font-semibold cursor-pointer"
                        >
                          Yes, Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Grouped Morning / Afternoon Reschedule Picker */}
                  {rescheduleOpen && (
                    <div className="rounded-2xl border border-[#16C784]/50 bg-[#EFFAF4]/60 p-4 space-y-3.5 animate-fade-in">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="magic-reschedule-date"
                          className="text-xs font-bold text-[#103F35]"
                        >
                          Choose a new day
                        </label>
                        <input
                          id="magic-reschedule-date"
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="rounded-xl border border-[#D6EDE3] bg-white px-2.5 py-1 text-xs font-mono-tabular font-semibold text-[#103F35]"
                        />
                      </div>

                      {/* Quick Next-5-Days Pills */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        {quickDays.map((d) => {
                          const active = d === rescheduleDate;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setRescheduleDate(d)}
                              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#103F35] text-white border-[#103F35]'
                                  : 'bg-white text-[#103F35] border-[#D6EDE3] hover:border-[#16C784]'
                              }`}
                            >
                              {formatHumanDate(d).slice(0, 10)}
                            </button>
                          );
                        })}
                      </div>

                      {loadingSlots ? (
                        <div className="h-24 rounded-xl bg-white border border-[#D6EDE3] animate-pulse" />
                      ) : slots.length === 0 ? (
                        <p className="text-xs text-[#4A625B] py-2 text-center">
                          No available 30-minute slots on {rescheduleDate}. Try another day.
                        </p>
                      ) : (
                        <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                          {groupedSlots.morning.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#4A625B] flex items-center gap-1">
                                <Sun className="w-3 h-3 text-amber-500" /> Morning
                              </p>
                              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                                {groupedSlots.morning.map((slot) => (
                                  <button
                                    key={slot.startsAt}
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handlePickRescheduleSlot(slot)}
                                    className="rounded-xl border border-[#D6EDE3] bg-white hover:border-[#103F35] hover:bg-[#16C784]/20 py-2 px-2 font-mono-tabular text-xs font-semibold text-[#103F35] transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {slot.localStartTime}
                                    <span className="block text-[9px] font-sans font-normal text-[#4A625B]">
                                      {slot.offsetName}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {groupedSlots.afternoon.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#4A625B] flex items-center gap-1">
                                <Sunset className="w-3 h-3 text-[#0EA56B]" /> Afternoon
                              </p>
                              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                                {groupedSlots.afternoon.map((slot) => (
                                  <button
                                    key={slot.startsAt}
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handlePickRescheduleSlot(slot)}
                                    className="rounded-xl border border-[#D6EDE3] bg-white hover:border-[#103F35] hover:bg-[#16C784]/20 py-2 px-2 font-mono-tabular text-xs font-semibold text-[#103F35] transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {slot.localStartTime}
                                    <span className="block text-[9px] font-sans font-normal text-[#4A625B]">
                                      {slot.offsetName}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <DemoWalkthrough
        open={walkthroughOpen}
        steps={magicTourSteps}
        autoPlayDefault
        completeLabel={returnToDiaryOnEnd ? 'Return to Live Diary' : 'Done'}
        onClose={handleCloseMagicTour}
      />
    </div>
  );
}
