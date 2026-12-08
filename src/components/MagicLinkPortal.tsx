'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { formatHumanDate } from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type MagicSlotDto,
  type MagicViewingDto,
} from '@/lib/client-api';

interface MagicLinkPortalProps {
  token: string;
}

const STATUS_BADGE: Record<MagicViewingDto['status'], string> = {
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function MagicLinkPortal({ token }: MagicLinkPortalProps) {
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
      setSuccessNotice('Your viewing is confirmed! We look forward to seeing you.');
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
        `Viewing rescheduled to ${formatHumanDate(res.viewing.localDate)} at ${res.viewing.localStartTime} ${res.viewing.offsetName}.`,
      );
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Could not reschedule viewing.');
      if (rescheduleDate) {
        void loadSlots(rescheduleDate);
      }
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
    <div className="min-h-screen bg-[#F4FAF7] text-[#0F382B] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg space-y-4">
        {/* Header Brand Pill */}
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F382B] text-[#1ED788] font-bold text-sm">
              P
            </span>
            <span className="font-bold text-sm tracking-tight text-[#0F382B]">
              Propily Applicant Portal
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#DCEAE3] px-2.5 py-1 text-[11px] font-semibold text-[#0F382B]/75">
            <Lock className="w-3 h-3 text-[#0D9B5E]" /> Scoped Magic Link
          </span>
        </div>

        {loading ? (
          <div className="h-72 rounded-2xl bg-white border border-[#DCEAE3] animate-pulse" />
        ) : fatalError || !viewing ? (
          <div className="rounded-2xl bg-white border border-[#DCEAE3] p-6 sm:p-8 shadow-xs text-center space-y-3">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-[#0F382B]">Viewing Link Unavailable</h1>
            <p className="text-sm text-[#0F382B]/75 leading-relaxed">
              {fatalError ?? 'This viewing link is invalid or has expired.'}
            </p>
            <p className="text-xs text-[#0F382B]/55 pt-2">
              For security, magic links are single-viewing, time-limited, and cannot be used to
              access any other records.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-[#DCEAE3] overflow-hidden shadow-xs">
            <div className="bg-[#0F382B] text-white p-5 sm:p-6 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1ED788]">
                  <Building2 className="w-3.5 h-3.5" />
                  {viewing.agencyName}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_BADGE[viewing.status]}`}
                >
                  {viewing.status}
                </span>
              </div>
              <h1 className="text-xl font-bold tracking-tight">{viewing.propertyTitle}</h1>
              <p className="text-xs text-emerald-100/80 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#1ED788] shrink-0" />
                {viewing.propertyAddress}, {viewing.propertyPostcode}
              </p>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {successNotice && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0D9B5E] shrink-0" />
                  {successNotice}
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  {actionError}
                </div>
              )}

              <div className="rounded-xl bg-[#F4FAF7] border border-[#DCEAE3] p-4 space-y-2 text-sm">
                <p className="text-xs text-[#0F382B]/70">
                  Booked for <strong>{viewing.applicantName}</strong>
                </p>
                <div className="flex items-center gap-2 font-bold text-[#0F382B]">
                  <Clock className="w-4 h-4 text-[#0D9B5E]" />
                  <span>
                    {formatHumanDate(viewing.localDate)} · {viewing.localStartTime} –{' '}
                    {viewing.localEndTime} {viewing.offsetName}
                  </span>
                </div>
                <p className="text-xs text-[#0F382B]/80 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#0D9B5E]" />
                  Viewing with {viewing.agentFirstName}
                </p>
              </div>

              {viewing.status === 'cancelled' ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 text-center">
                  This viewing has been cancelled. Contact {viewing.agencyName} if you would like to
                  arrange a new appointment.
                </div>
              ) : (
                <>
                  {/* Primary Actions */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {viewing.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirm()}
                        className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1ED788] hover:bg-[#19c37a] text-[#0F382B] font-bold text-xs py-3 px-4 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Confirm Viewing
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setRescheduleOpen((v) => !v)}
                      className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-xs py-3 px-4 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <CalendarClock className="w-4 h-4" />
                      {rescheduleOpen ? 'Close Reschedule' : 'Reschedule'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmCancelOpen((v) => !v)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-xs py-3 px-3.5 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      Cancel
                    </button>
                  </div>

                  {/* Two-Step Inline Cancel Confirmation */}
                  {confirmCancelOpen && (
                    <div className="rounded-xl border border-red-200 bg-red-50/80 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-red-900">
                        Cancel this viewing permanently?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmCancelOpen(false)}
                          className="rounded-lg bg-white border border-red-200 px-3 py-1.5 font-semibold text-[#0F382B] cursor-pointer"
                        >
                          Keep Slot
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCancel()}
                          className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 font-semibold cursor-pointer"
                        >
                          Yes, Cancel Viewing
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Reschedule Available Slots Picker */}
                  {rescheduleOpen && (
                    <div className="rounded-xl border border-[#0D9B5E]/35 bg-[#F4FAF7]/60 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="magic-reschedule-date"
                          className="text-xs font-bold text-[#0F382B]"
                        >
                          Pick a new day (UK time)
                        </label>
                        <input
                          id="magic-reschedule-date"
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="rounded-xl border border-[#DCEAE3] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F382B]"
                        />
                      </div>

                      {loadingSlots ? (
                        <div className="h-20 rounded-xl bg-white border border-[#DCEAE3] animate-pulse" />
                      ) : slots.length === 0 ? (
                        <p className="text-xs text-[#0F382B]/70 py-2">
                          No available 30-minute slots on {rescheduleDate}. Try another day.
                        </p>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
                          {slots.map((slot) => (
                            <button
                              key={slot.startsAt}
                              type="button"
                              disabled={busy}
                              onClick={() => void handlePickRescheduleSlot(slot)}
                              className="rounded-xl border border-[#DCEAE3] bg-white hover:border-[#0F382B] hover:bg-[#1ED788]/20 py-2 px-2 text-xs font-semibold text-[#0F382B] transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              {slot.localStartTime}
                              <span className="block text-[10px] font-normal text-[#0F382B]/60">
                                {slot.offsetName}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
