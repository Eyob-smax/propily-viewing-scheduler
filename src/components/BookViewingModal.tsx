'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  X,
} from 'lucide-react';
import { DurationExpandControl } from '@/components/DurationExpandControl';
import {
  buildStartTimeOptions,
  CALENDAR_END_HOUR,
  formatDurationLabel,
  getDateOffsetName,
  timeStringToMinutes,
} from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type AgentDto,
  type PropertyDto,
  type SessionUser,
  type ViewingDto,
} from '@/lib/client-api';

export interface BookViewingDraft {
  propertyId?: string;
  agentId?: string;
  localDate: string;
  localStartTime: string;
  durationMinutes?: number;
}

interface BookViewingModalProps {
  user: SessionUser;
  properties: PropertyDto[];
  agents: AgentDto[];
  draft: BookViewingDraft;
  onClose: () => void;
  onBooked: (viewing: ViewingDto, magicLinkUrl: string) => void;
}

interface CreateViewingResponse {
  viewing: ViewingDto;
  magicToken: string;
  magicLinkUrl: string;
  magicLinkExpiresAt: string;
  travelWarning: string | null;
}

export function BookViewingModal({
  user,
  properties,
  agents,
  draft,
  onClose,
  onBooked,
}: BookViewingModalProps) {
  const [propertyId, setPropertyId] = useState(draft.propertyId ?? properties[0]?.id ?? '');
  const [agentId, setAgentId] = useState(
    user.role === 'agent' ? user.userId : (draft.agentId ?? agents[0]?.id ?? ''),
  );
  const [localDate, setLocalDate] = useState(draft.localDate);
  const [localStartTime, setLocalStartTime] = useState(draft.localStartTime || '10:00');
  const [durationMinutes, setDurationMinutes] = useState(draft.durationMinutes ?? 30);
  const [status, setStatus] = useState<'pending' | 'confirmed'>('pending');
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<CreateViewingResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const startTimeOptions = buildStartTimeOptions(localStartTime);
  const offsetName = getDateOffsetName(localDate, user.agencyTimezone);

  function handleStartTimeChange(nextStart: string) {
    setLocalStartTime(nextStart);
    const maxAllowed = Math.max(15, CALENDAR_END_HOUR * 60 - timeStringToMinutes(nextStart));
    if (durationMinutes > maxAllowed) {
      setDurationMinutes(maxAllowed);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<CreateViewingResponse>('/api/viewings', {
        method: 'POST',
        body: JSON.stringify({
          propertyId,
          agentId: user.role === 'agent' ? user.userId : agentId,
          localDate,
          localStartTime,
          durationMinutes,
          status,
          applicantName: applicantName.trim(),
          applicantEmail: applicantEmail.trim(),
          applicantPhone: applicantPhone.trim(),
          notes: notes.trim(),
        }),
      });
      setResult(res);
      onBooked(res.viewing, res.magicLinkUrl);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Could not create viewing. Please check your details and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function copyLink() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.magicLinkUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#103F35]/35 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-viewing-title"
      onClick={onClose}
    >
      <div
        data-tour="book-viewing-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[460px] h-[90vh] sm:h-full rounded-t-3xl sm:rounded-none bg-white border-t sm:border-t-0 sm:border-l border-[#D6EDE3] shadow-2xl flex flex-col overflow-hidden animate-sheet-up sm:animate-drawer-right"
      >
        {/* Drawer Header */}
        <div className="shrink-0 bg-white border-b border-[#E7F3ED] px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFFAF4] border border-[#D6EDE3] text-[#0EA56B]">
              <CalendarPlus className="w-4 h-4" />
            </span>
            <div>
              <h2 id="book-viewing-title" className="text-base font-bold text-[#103F35]">
                {result ? 'Viewing Booked' : 'Book a Viewing'}
              </h2>
              <p className="text-[11px] text-[#4A625B]">
                {formatDurationLabel(durationMinutes)} UK slot · Atomic double-booking protection
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking drawer"
            className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-[#4A625B] hover:bg-[#EFFAF4] hover:text-[#103F35] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {result ? (
            <div className="space-y-4 animate-pop-in">
              <div className="rounded-2xl bg-[#EFFAF4] border border-[#BFEAD5] p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#16C784] shrink-0 mt-0.5" />
                <div className="text-sm text-[#103F35]">
                  <p className="font-bold">{result.viewing.propertyTitle}</p>
                  <p className="font-mono-tabular text-xs mt-1 text-[#0EA56B] font-semibold">
                    {result.viewing.localDate} · {result.viewing.localStartTime} –{' '}
                    {result.viewing.localEndTime} {result.viewing.offsetName}
                  </p>
                  <p className="text-xs text-[#4A625B] mt-1">
                    Agent: <strong className="text-[#103F35]">{result.viewing.agentName}</strong> ·
                    Applicant:{' '}
                    <strong className="text-[#103F35]">{result.viewing.applicantName}</strong>
                  </p>
                </div>
              </div>

              {result.travelWarning && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Tight travel gap notice: </span>
                    {result.travelWarning}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#D6EDE3] bg-white p-4 space-y-3 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-bold text-[#103F35]">
                  <Link2 className="w-4 h-4 text-[#0EA56B]" />
                  Applicant Digital Viewing Pass
                </div>
                <p className="text-xs text-[#4A625B] leading-relaxed">
                  Share this passwordless scoped link so {result.viewing.applicantName} can confirm,
                  reschedule, or cancel this viewing only.
                </p>
                <div className="rounded-xl bg-[#EFFAF4] border border-[#D6EDE3] px-3 py-2 font-mono-tabular text-[11px] text-[#103F35] break-all">
                  {result.magicLinkUrl}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void copyLink()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white border border-[#D6EDE3] hover:border-[#103F35] px-3 py-2.5 text-xs font-semibold text-[#103F35] cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#16C784]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy Link
                      </>
                    )}
                  </button>
                  <a
                    href={result.magicLinkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] px-3.5 py-2.5 text-xs font-semibold text-white"
                  >
                    Open Pass <ExternalLink className="w-3.5 h-3.5 text-[#16C784]" />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <form id="book-viewing-form" onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <label
                  htmlFor="book-property"
                  className="block text-xs font-semibold text-[#103F35] mb-1.5"
                >
                  Property
                </label>
                <select
                  id="book-property"
                  required
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2.5 text-sm text-[#103F35] outline-none"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.postcode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="book-agent"
                    className="block text-xs font-semibold text-[#103F35] mb-1.5"
                  >
                    Assigned Agent
                  </label>
                  {user.role === 'agent' ? (
                    <div className="rounded-xl border border-[#D6EDE3] bg-[#EFFAF4] px-3 py-2.5 text-xs font-semibold text-[#103F35]">
                      {user.fullName} (Your Diary)
                    </div>
                  ) : (
                    <select
                      id="book-agent"
                      required
                      value={agentId}
                      onChange={(e) => setAgentId(e.target.value)}
                      className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2.5 text-sm text-[#103F35] outline-none"
                    >
                      {agents.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.fullName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="book-status"
                    className="block text-xs font-semibold text-[#103F35] mb-1.5"
                  >
                    Status
                  </label>
                  <select
                    id="book-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'pending' | 'confirmed')}
                    className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2.5 text-sm text-[#103F35] outline-none"
                  >
                    <option value="pending">Pending confirmation</option>
                    <option value="confirmed">Confirmed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="book-date"
                    className="block text-xs font-semibold text-[#103F35] mb-1.5"
                  >
                    Date (UK)
                  </label>
                  <input
                    id="book-date"
                    type="date"
                    required
                    value={localDate}
                    onChange={(e) => setLocalDate(e.target.value)}
                    className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2.5 text-sm font-mono-tabular text-[#103F35] outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-time"
                    className="block text-xs font-semibold text-[#103F35] mb-1.5"
                  >
                    Start Time
                  </label>
                  <select
                    id="book-time"
                    value={localStartTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2.5 text-sm font-mono-tabular text-[#103F35] outline-none"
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
                offsetName={offsetName}
                disabled={submitting}
              />

              <div className="pt-2 border-t border-[#E7F3ED] space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4A625B]">
                  Applicant details
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="book-applicant-name"
                      className="block text-xs font-semibold text-[#103F35] mb-1"
                    >
                      Full name
                    </label>
                    <input
                      id="book-applicant-name"
                      type="text"
                      required
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2 text-sm text-[#103F35] outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="book-applicant-email"
                      className="block text-xs font-semibold text-[#103F35] mb-1"
                    >
                      Email
                    </label>
                    <input
                      id="book-applicant-email"
                      type="email"
                      required
                      value={applicantEmail}
                      onChange={(e) => setApplicantEmail(e.target.value)}
                      placeholder="alex@example.co.uk"
                      className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2 text-sm text-[#103F35] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="book-applicant-phone"
                    className="block text-xs font-semibold text-[#103F35] mb-1"
                  >
                    Phone (optional)
                  </label>
                  <input
                    id="book-applicant-phone"
                    type="tel"
                    value={applicantPhone}
                    onChange={(e) => setApplicantPhone(e.target.value)}
                    placeholder="07700 900123"
                    className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2 text-sm font-mono-tabular text-[#103F35] outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="book-notes"
                    className="block text-xs font-semibold text-[#103F35] mb-1"
                  >
                    Notes (optional)
                  </label>
                  <textarea
                    id="book-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Key box code, access notes, or applicant preferences"
                    className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/35 focus:bg-white focus:border-[#103F35] px-3 py-2 text-sm text-[#103F35] outline-none resize-none"
                  />
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 bg-[#FAFDFA] border-t border-[#E7F3ED] px-6 py-4 flex items-center justify-end gap-2">
          {result ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-xs px-6 py-2.5 cursor-pointer"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#D6EDE3] bg-white hover:bg-[#EFFAF4] px-4 py-2.5 text-xs font-semibold text-[#103F35] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="book-viewing-form"
                disabled={submitting || !propertyId}
                className="rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-xs px-5 py-2.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Booking...' : 'Confirm & Book Slot'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
