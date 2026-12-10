'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Mail,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldAlert,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { DurationExpandControl } from '@/components/DurationExpandControl';
import {
  buildStartTimeOptions,
  CALENDAR_END_HOUR,
  formatDurationLabel,
  formatHumanDate,
  getViewingDurationMinutes,
  timeStringToMinutes,
} from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type AgentDto,
  type SessionUser,
  type ViewingDto,
} from '@/lib/client-api';

interface ViewingDetailModalProps {
  user: SessionUser;
  viewing: ViewingDto;
  agents: AgentDto[];
  cachedMagicLinkUrl?: string;
  tourForceEdit?: boolean;
  onClose: () => void;
  onUpdated: (viewing: ViewingDto) => void;
  onMagicLinkIssued: (viewingId: string, url: string) => void;
}

const STATUS_PILL: Record<ViewingDto['status'], string> = {
  confirmed: 'bg-[#EFFAF4] text-[#0EA56B] border-[#BFEAD5]',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function ViewingDetailModal({
  user,
  viewing,
  agents,
  cachedMagicLinkUrl,
  tourForceEdit = false,
  onClose,
  onUpdated,
  onMagicLinkIssued,
}: ViewingDetailModalProps) {
  const canEdit = user.role !== 'landlord';
  const [editing, setEditing] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [localDate, setLocalDate] = useState(viewing.localDate);
  const [localStartTime, setLocalStartTime] = useState(viewing.localStartTime);
  const [durationMinutes, setDurationMinutes] = useState(() =>
    getViewingDurationMinutes(viewing.startsAt, viewing.endsAt),
  );
  const [agentId, setAgentId] = useState(viewing.agentId);
  const [notes, setNotes] = useState(viewing.notes);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [travelWarning, setTravelWarning] = useState<string | null>(null);
  const [magicUrl, setMagicUrl] = useState<string | undefined>(cachedMagicLinkUrl);
  const [copied, setCopied] = useState(false);

  const startTimeOptions = buildStartTimeOptions(localStartTime);
  const viewDurationMinutes = getViewingDurationMinutes(viewing.startsAt, viewing.endsAt);

  function openEditForm() {
    setErrorMsg(null);
    setLocalDate(viewing.localDate);
    setLocalStartTime(viewing.localStartTime);
    setDurationMinutes(getViewingDurationMinutes(viewing.startsAt, viewing.endsAt));
    setAgentId(viewing.agentId);
    setNotes(viewing.notes);
    setEditing(true);
  }

  useEffect(() => {
    if (tourForceEdit && canEdit && viewing.status !== 'cancelled') {
      setLocalDate(viewing.localDate);
      setLocalStartTime(viewing.localStartTime);
      setDurationMinutes(getViewingDurationMinutes(viewing.startsAt, viewing.endsAt));
      setAgentId(viewing.agentId);
      setNotes(viewing.notes);
      setEditing(true);
    }
  }, [tourForceEdit, canEdit, viewing]);

  function handleStartTimeChange(nextStart: string) {
    setLocalStartTime(nextStart);
    const maxAllowed = Math.max(15, CALENDAR_END_HOUR * 60 - timeStringToMinutes(nextStart));
    if (durationMinutes > maxAllowed) {
      setDurationMinutes(maxAllowed);
    }
  }

  async function handleConfirm() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ viewing: ViewingDto }>(`/api/viewings/${viewing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'confirmed' }),
      });
      onUpdated(res.viewing);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to confirm viewing.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setTravelWarning(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ viewing: ViewingDto; travelWarning: string | null }>(
        `/api/viewings/${viewing.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            localDate,
            localStartTime,
            durationMinutes,
            agentId: user.role === 'agency_admin' ? agentId : undefined,
            notes: notes.trim(),
          }),
        },
      );
      setTravelWarning(res.travelWarning);
      setEditing(false);
      onUpdated(res.viewing);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to move viewing.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelViewing() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ viewing: ViewingDto }>(`/api/viewings/${viewing.id}/cancel`, {
        method: 'POST',
      });
      setConfirmCancel(false);
      onUpdated(res.viewing);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to cancel viewing.');
    } finally {
      setBusy(false);
    }
  }

  async function handleIssueMagicLink() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ magicLinkUrl: string }>(
        `/api/viewings/${viewing.id}/magic-link`,
        { method: 'POST' },
      );
      setMagicUrl(res.magicLinkUrl);
      onMagicLinkIssued(viewing.id, res.magicLinkUrl);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to generate magic link.');
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!magicUrl) return;
    try {
      await navigator.clipboard.writeText(magicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#103F35]/28 backdrop-blur-[1.5px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="viewing-detail-title"
      onClick={onClose}
    >
      <div
        data-tour="viewing-detail-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[440px] h-[90vh] sm:h-full rounded-t-3xl sm:rounded-none bg-white border-t sm:border-t-0 sm:border-l border-[#D6EDE3] shadow-2xl flex flex-col overflow-hidden animate-sheet-up sm:animate-drawer-right"
      >
        {/* Top Inspector Header */}
        <div className="shrink-0 bg-[#103F35] text-white px-6 py-5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${STATUS_PILL[viewing.status]}`}
            >
              {viewing.status}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="h-7 w-7 inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <h2 id="viewing-detail-title" className="text-lg font-bold tracking-tight leading-snug">
              {viewing.propertyTitle}
            </h2>
            <p className="text-xs text-white/75 flex items-center gap-1.5 mt-1">
              <MapPin className="w-3.5 h-3.5 text-[#16C784] shrink-0" />
              <span>
                {viewing.propertyAddress}, <strong>{viewing.propertyPostcode}</strong>
              </span>
            </p>
          </div>

          <div className="pt-2 border-t border-white/12 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-[#9BE9CA]">
              <Clock className="w-3.5 h-3.5 text-[#16C784]" />
              {formatHumanDate(viewing.localDate)} · {viewing.localStartTime} –{' '}
              {viewing.localEndTime} {viewing.offsetName} ·{' '}
              {formatDurationLabel(viewDurationMinutes)}
            </span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${viewing.propertyLat},${viewing.propertyLng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-semibold text-white shrink-0"
            >
              <Navigation className="w-3 h-3 text-[#16C784]" />
              Map
            </a>
          </div>
        </div>

        {/* Scrollable Inspector Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {errorMsg}
            </div>
          )}

          {travelWarning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Travel gap notice:</strong> {travelWarning}
              </span>
            </div>
          )}

          {!canEdit && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Read-only Landlord view. Contact your agency to reschedule or cancel.</span>
            </div>
          )}

          {/* People & Notes Card */}
          <div className="rounded-2xl bg-[#EFFAF4]/75 border border-[#D6EDE3] p-4 space-y-3 text-xs text-[#103F35]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#4A625B] font-medium">Assigned Agent</span>
              <span className="font-semibold inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#0EA56B]" />
                {viewing.agentName}
              </span>
            </div>

            <div className="pt-2.5 border-t border-[#D6EDE3]/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#4A625B] font-medium">Applicant</span>
                <span className="font-semibold">{viewing.applicantName}</span>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <a
                  href={`mailto:${viewing.applicantEmail}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#D6EDE3] hover:border-[#103F35] px-2.5 py-1 text-[11px] font-medium text-[#103F35]"
                >
                  <Mail className="w-3 h-3 text-[#0EA56B]" />
                  {viewing.applicantEmail}
                </a>
                {viewing.applicantPhone && (
                  <a
                    href={`tel:${viewing.applicantPhone}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#D6EDE3] hover:border-[#103F35] px-2.5 py-1 text-[11px] font-mono-tabular font-semibold text-[#103F35]"
                  >
                    <Phone className="w-3 h-3 text-[#0EA56B]" />
                    {viewing.applicantPhone}
                  </a>
                )}
              </div>
            </div>

            {viewing.notes && (
              <div className="pt-2.5 border-t border-[#D6EDE3]/80">
                <p className="text-[11px] font-semibold text-[#4A625B] mb-1">Notes</p>
                <p className="text-xs text-[#103F35] leading-relaxed">{viewing.notes}</p>
              </div>
            )}
          </div>

          {/* Inline Move / Reschedule Form */}
          {canEdit && editing && viewing.status !== 'cancelled' && (
            <form
              onSubmit={handleMoveSubmit}
              className="rounded-2xl border border-[#16C784] bg-white p-4 space-y-3 shadow-xs animate-fade-in"
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#103F35]">
                Reschedule Viewing
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="move-date"
                    className="block text-[11px] font-semibold text-[#4A625B] mb-1"
                  >
                    New Date (UK)
                  </label>
                  <input
                    id="move-date"
                    type="date"
                    required
                    value={localDate}
                    onChange={(e) => setLocalDate(e.target.value)}
                    className="w-full rounded-xl border border-[#D6EDE3] px-3 py-2 text-xs font-mono-tabular text-[#103F35] outline-none focus:border-[#103F35]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="move-time"
                    className="block text-[11px] font-semibold text-[#4A625B] mb-1"
                  >
                    Start Time
                  </label>
                  <select
                    id="move-time"
                    value={localStartTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    className="w-full rounded-xl border border-[#D6EDE3] px-3 py-2 text-xs font-mono-tabular text-[#103F35] outline-none focus:border-[#103F35]"
                  >
                    {startTimeOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <DurationExpandControl
                startTime={localStartTime}
                durationMinutes={durationMinutes}
                onChangeDuration={setDurationMinutes}
                offsetName={viewing.offsetName}
                disabled={busy}
              />

              {user.role === 'agency_admin' && agents.length > 0 && (
                <div>
                  <label
                    htmlFor="move-agent"
                    className="block text-[11px] font-semibold text-[#4A625B] mb-1"
                  >
                    Assigned Agent
                  </label>
                  <select
                    id="move-agent"
                    value={agentId}
                    onChange={(e) => setAgentId(e.target.value)}
                    className="w-full rounded-xl border border-[#D6EDE3] px-3 py-2 text-xs text-[#103F35] outline-none focus:border-[#103F35]"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="move-notes"
                  className="block text-[11px] font-semibold text-[#4A625B] mb-1"
                >
                  Notes
                </label>
                <input
                  id="move-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#D6EDE3] px-3 py-2 text-xs text-[#103F35] outline-none focus:border-[#103F35]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-xl border border-[#D6EDE3] px-3 py-1.5 text-xs font-semibold text-[#103F35] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save Slot'}
                </button>
              </div>
            </form>
          )}

          {/* Applicant Digital Pass Magic Link */}
          {canEdit && (
            <div className="rounded-2xl border border-[#D6EDE3] bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#103F35]">
                  <Link2 className="w-4 h-4 text-[#0EA56B]" />
                  Applicant Viewing Pass
                </span>
                <button
                  type="button"
                  disabled={busy || viewing.status === 'cancelled'}
                  onClick={() => void handleIssueMagicLink()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#EFFAF4] border border-[#D6EDE3] hover:border-[#16C784] px-2.5 py-1 text-[11px] font-semibold text-[#103F35] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  {magicUrl ? 'Rotate Link' : 'Issue Link'}
                </button>
              </div>

              {magicUrl ? (
                <>
                  <div className="rounded-xl bg-[#EFFAF4] border border-[#D6EDE3] px-3 py-2 font-mono-tabular text-[11px] text-[#103F35] break-all">
                    {magicUrl}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyLink()}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-[#D6EDE3] bg-white hover:border-[#103F35] py-2 text-xs font-semibold text-[#103F35] cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16C784]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </>
                      )}
                    </button>
                    <a
                      href={magicUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] py-2 text-xs font-semibold text-white"
                    >
                      Open Pass <ExternalLink className="w-3.5 h-3.5 text-[#16C784]" />
                    </a>
                  </div>
                </>
              ) : (
                <p className="text-[11px] text-[#4A625B] leading-relaxed">
                  Magic tokens are stored as one-way SHA-256 hashes. Issue a fresh pass link to
                  share with the applicant (automatically revokes any prior link).
                </p>
              )}
            </div>
          )}

          {/* Inline 2-step Cancel Confirmation */}
          {confirmCancel && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 space-y-2.5 animate-fade-in">
              <p className="text-xs font-bold text-rose-900">Cancel this viewing permanently?</p>
              <p className="text-[11px] text-rose-800/80">
                The slot will immediately free up across all open diaries and be recorded in the
                audit log.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="flex-1 rounded-xl bg-white border border-rose-200 py-2 text-xs font-semibold text-[#103F35] cursor-pointer"
                >
                  Keep Viewing
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCancelViewing()}
                  className="flex-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white py-2 text-xs font-semibold cursor-pointer"
                >
                  {busy ? 'Cancelling...' : 'Yes, Cancel'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        {canEdit && viewing.status !== 'cancelled' && (
          <div className="shrink-0 bg-[#FAFDFA] border-t border-[#E7F3ED] px-6 py-4 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmCancel((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs px-3 py-2.5 disabled:opacity-60 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              Cancel
            </button>

            <div className="flex items-center gap-2">
              {viewing.status === 'pending' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirm()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16C784] hover:bg-[#13b376] text-[#103F35] font-bold text-xs px-4 py-2.5 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm
                </button>
              )}

              {!editing && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={openEditForm}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-xs px-4 py-2.5 disabled:opacity-60 cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4 text-[#16C784]" />
                  Edit Slot
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
