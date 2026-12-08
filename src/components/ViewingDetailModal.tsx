'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { BOOKABLE_TIME_OPTIONS, formatHumanDate } from '@/lib/calendar-dates';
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
  onClose: () => void;
  onUpdated: (viewing: ViewingDto) => void;
  onMagicLinkIssued: (viewingId: string, url: string) => void;
}

const STATUS_PILL: Record<ViewingDto['status'], string> = {
  confirmed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function ViewingDetailModal({
  user,
  viewing,
  agents,
  cachedMagicLinkUrl,
  onClose,
  onUpdated,
  onMagicLinkIssued,
}: ViewingDetailModalProps) {
  const canEdit = user.role !== 'landlord';
  const [editing, setEditing] = useState(false);
  const [localDate, setLocalDate] = useState(viewing.localDate);
  const [localStartTime, setLocalStartTime] = useState(
    BOOKABLE_TIME_OPTIONS.includes(viewing.localStartTime) ? viewing.localStartTime : '10:00',
  );
  const [agentId, setAgentId] = useState(viewing.agentId);
  const [notes, setNotes] = useState(viewing.notes);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [travelWarning, setTravelWarning] = useState<string | null>(null);
  const [magicUrl, setMagicUrl] = useState<string | undefined>(cachedMagicLinkUrl);
  const [copied, setCopied] = useState(false);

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F382B]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="viewing-detail-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-[#DCEAE3] shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-[#DCEAE3] px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id="viewing-detail-title" className="text-base font-bold text-[#0F382B] truncate">
                {viewing.propertyTitle}
              </h2>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize shrink-0 ${STATUS_PILL[viewing.status]}`}
              >
                {viewing.status}
              </span>
            </div>
            <p className="text-xs text-[#0F382B]/65 truncate mt-0.5">
              {formatHumanDate(viewing.localDate)} · {viewing.localStartTime} –{' '}
              {viewing.localEndTime} {viewing.offsetName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close viewing details"
            className="rounded-lg p-1.5 text-[#0F382B]/65 hover:bg-[#F4FAF7] hover:text-[#0F382B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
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
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Read-only Landlord view. Contact your agency to move or cancel viewings.</span>
            </div>
          )}

          {/* Core Details */}
          <div className="rounded-xl bg-[#F4FAF7] border border-[#DCEAE3] p-4 space-y-2.5 text-xs text-[#0F382B]">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#0D9B5E] shrink-0 mt-0.5" />
              <span>
                {viewing.propertyAddress}, <strong>{viewing.propertyPostcode}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[#0D9B5E] shrink-0" />
              <span>
                <strong>Agent:</strong> {viewing.agentName}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[#0D9B5E] shrink-0" />
              <span>
                <strong>Applicant:</strong> {viewing.applicantName}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 pl-6 text-[#0F382B]/75">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" /> {viewing.applicantEmail}
              </span>
              {viewing.applicantPhone && (
                <a
                  href={`tel:${viewing.applicantPhone}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#0F382B] underline"
                >
                  <Phone className="w-3.5 h-3.5" /> {viewing.applicantPhone}
                </a>
              )}
            </div>
            {viewing.notes && (
              <p className="pt-2 border-t border-[#DCEAE3] text-[#0F382B]/80">
                <strong>Notes:</strong> {viewing.notes}
              </p>
            )}
          </div>

          {/* Inline Move / Reschedule Form */}
          {canEdit && editing && viewing.status !== 'cancelled' && (
            <form
              onSubmit={handleMoveSubmit}
              className="rounded-xl border border-[#0D9B5E]/40 bg-white p-4 space-y-3"
            >
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#0F382B]">
                Move / Reschedule Viewing
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="move-date"
                    className="block text-[11px] font-semibold text-[#0F382B] mb-1"
                  >
                    New Date (UK)
                  </label>
                  <input
                    id="move-date"
                    type="date"
                    required
                    value={localDate}
                    onChange={(e) => setLocalDate(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEAE3] px-3 py-2 text-xs text-[#0F382B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="move-time"
                    className="block text-[11px] font-semibold text-[#0F382B] mb-1"
                  >
                    New Start Time
                  </label>
                  <select
                    id="move-time"
                    value={localStartTime}
                    onChange={(e) => setLocalStartTime(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEAE3] px-3 py-2 text-xs text-[#0F382B]"
                  >
                    {BOOKABLE_TIME_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {user.role === 'agency_admin' && agents.length > 0 && (
                <div>
                  <label
                    htmlFor="move-agent"
                    className="block text-[11px] font-semibold text-[#0F382B] mb-1"
                  >
                    Assigned Agent
                  </label>
                  <select
                    id="move-agent"
                    value={agentId}
                    onChange={(e) => setAgentId(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEAE3] px-3 py-2 text-xs text-[#0F382B]"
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
                  className="block text-[11px] font-semibold text-[#0F382B] mb-1"
                >
                  Notes
                </label>
                <input
                  id="move-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#DCEAE3] px-3 py-2 text-xs text-[#0F382B]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-xl border border-[#DCEAE3] px-3 py-1.5 text-xs font-semibold text-[#0F382B] cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save New Slot'}
                </button>
              </div>
            </form>
          )}

          {/* Applicant Magic Link Management (Admin & Agent) */}
          {canEdit && (
            <div className="rounded-xl border border-[#DCEAE3] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F382B]">
                  <Link2 className="w-4 h-4 text-[#0D9B5E]" />
                  Applicant Magic Link
                </span>
                <button
                  type="button"
                  disabled={busy || viewing.status === 'cancelled'}
                  onClick={() => void handleIssueMagicLink()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#F4FAF7] border border-[#DCEAE3] hover:border-[#0D9B5E] px-2.5 py-1 text-[11px] font-semibold text-[#0F382B] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  {magicUrl ? 'Rotate Link' : 'Generate Link'}
                </button>
              </div>

              {magicUrl ? (
                <>
                  <div className="rounded-lg bg-[#F4FAF7] border border-[#DCEAE3] px-2.5 py-1.5 text-[11px] font-mono text-[#0F382B] break-all">
                    {magicUrl}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyLink()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCEAE3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F382B] cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0D9B5E]" /> Copied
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
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0F382B] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Open Portal <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </>
              ) : (
                <p className="text-[11px] text-[#0F382B]/65">
                  Tokens are stored as one-way SHA-256 hashes. Click <strong>Generate Link</strong>{' '}
                  to issue a fresh link (this revokes any older link automatically).
                </p>
              )}
            </div>
          )}

          {/* Action Buttons */}
          {canEdit && viewing.status !== 'cancelled' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCEAE3]">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancelViewing()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-xs px-3.5 py-2 disabled:opacity-60 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                Cancel Viewing
              </button>

              <div className="flex items-center gap-2">
                {viewing.status === 'pending' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirm()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1ED788] hover:bg-[#19c37a] text-[#0F382B] font-semibold text-xs px-3.5 py-2 disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Confirm
                  </button>
                )}

                {!editing && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setEditing(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-xs px-4 py-2 disabled:opacity-60 cursor-pointer"
                  >
                    <CalendarClock className="w-4 h-4" />
                    Move Slot
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
