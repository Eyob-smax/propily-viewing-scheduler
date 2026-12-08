'use client';

import { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, Link2, X } from 'lucide-react';
import { BOOKABLE_TIME_OPTIONS } from '@/lib/calendar-dates';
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
  const [localStartTime, setLocalStartTime] = useState(
    BOOKABLE_TIME_OPTIONS.includes(draft.localStartTime) ? draft.localStartTime : '10:00',
  );
  const [status, setStatus] = useState<'pending' | 'confirmed'>('pending');
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<CreateViewingResponse | null>(null);
  const [copied, setCopied] = useState(false);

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
      // Clipboard API may be unavailable in insecure contexts
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F382B]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-viewing-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white border border-[#DCEAE3] shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-[#DCEAE3] px-5 py-4 flex items-center justify-between">
          <div>
            <h2 id="book-viewing-title" className="text-base font-bold text-[#0F382B]">
              {result ? 'Viewing Booked' : 'Book a Viewing'}
            </h2>
            <p className="text-xs text-[#0F382B]/65">
              30-minute slot · Protected by atomic database locking
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="rounded-lg p-1.5 text-[#0F382B]/65 hover:bg-[#F4FAF7] hover:text-[#0F382B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <div className="p-5 space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#0D9B5E] shrink-0 mt-0.5" />
              <div className="text-sm text-[#0F382B]">
                <p className="font-bold">{result.viewing.propertyTitle}</p>
                <p className="text-xs mt-0.5">
                  {result.viewing.localDate} · {result.viewing.localStartTime} –{' '}
                  {result.viewing.localEndTime} {result.viewing.offsetName} with{' '}
                  {result.viewing.agentName}
                </p>
                <p className="text-xs text-[#0F382B]/75 mt-1">
                  Applicant: {result.viewing.applicantName} ({result.viewing.applicantEmail})
                </p>
              </div>
            </div>

            {result.travelWarning && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Tight travel gap warning: </span>
                  {result.travelWarning}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#DCEAE3] bg-[#F4FAF7] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F382B]">
                <Link2 className="w-4 h-4 text-[#0D9B5E]" />
                Applicant Magic Link (no password needed)
              </div>
              <p className="text-[11px] text-[#0F382B]/70">
                Send this scoped link so the applicant can confirm, reschedule, or cancel this
                viewing only.
              </p>
              <div className="rounded-lg bg-white border border-[#DCEAE3] px-3 py-2 text-xs font-mono text-[#0F382B] break-all">
                {result.magicLinkUrl}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#DCEAE3] hover:border-[#0D9B5E] px-3 py-2 text-xs font-semibold text-[#0F382B] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0D9B5E]" /> Copied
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F382B] hover:bg-[#164B3A] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Open as Applicant <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-sm px-5 py-2.5 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="book-property"
                className="block text-xs font-semibold text-[#0F382B] mb-1"
              >
                Property
              </label>
              <select
                id="book-property"
                required
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2.5 text-sm text-[#0F382B]"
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
                  className="block text-xs font-semibold text-[#0F382B] mb-1"
                >
                  Agent
                </label>
                {user.role === 'agent' ? (
                  <div className="rounded-xl border border-[#DCEAE3] bg-[#F4FAF7] px-3 py-2.5 text-sm font-medium text-[#0F382B]">
                    {user.fullName} (Your Diary)
                  </div>
                ) : (
                  <select
                    id="book-agent"
                    required
                    value={agentId}
                    onChange={(e) => setAgentId(e.target.value)}
                    className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2.5 text-sm text-[#0F382B]"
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
                  className="block text-xs font-semibold text-[#0F382B] mb-1"
                >
                  Initial Status
                </label>
                <select
                  id="book-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'pending' | 'confirmed')}
                  className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2.5 text-sm text-[#0F382B]"
                >
                  <option value="pending">Pending applicant confirmation</option>
                  <option value="confirmed">Confirmed</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="book-date"
                  className="block text-xs font-semibold text-[#0F382B] mb-1"
                >
                  Date (UK)
                </label>
                <input
                  id="book-date"
                  type="date"
                  required
                  value={localDate}
                  onChange={(e) => setLocalDate(e.target.value)}
                  className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2.5 text-sm text-[#0F382B]"
                />
              </div>

              <div>
                <label
                  htmlFor="book-time"
                  className="block text-xs font-semibold text-[#0F382B] mb-1"
                >
                  Start Time (30m)
                </label>
                <select
                  id="book-time"
                  value={localStartTime}
                  onChange={(e) => setLocalStartTime(e.target.value)}
                  className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2.5 text-sm text-[#0F382B]"
                >
                  {BOOKABLE_TIME_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="book-applicant-name"
                  className="block text-xs font-semibold text-[#0F382B] mb-1"
                >
                  Applicant Name
                </label>
                <input
                  id="book-applicant-name"
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2 text-sm text-[#0F382B]"
                />
              </div>
              <div>
                <label
                  htmlFor="book-applicant-email"
                  className="block text-xs font-semibold text-[#0F382B] mb-1"
                >
                  Applicant Email
                </label>
                <input
                  id="book-applicant-email"
                  type="email"
                  required
                  value={applicantEmail}
                  onChange={(e) => setApplicantEmail(e.target.value)}
                  placeholder="alex.morgan@example.co.uk"
                  className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2 text-sm text-[#0F382B]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="book-applicant-phone"
                className="block text-xs font-semibold text-[#0F382B] mb-1"
              >
                Applicant Phone (optional)
              </label>
              <input
                id="book-applicant-phone"
                type="tel"
                value={applicantPhone}
                onChange={(e) => setApplicantPhone(e.target.value)}
                placeholder="07700 900123"
                className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2 text-sm text-[#0F382B]"
              />
            </div>

            <div>
              <label
                htmlFor="book-notes"
                className="block text-xs font-semibold text-[#0F382B] mb-1"
              >
                Viewing Notes (optional)
              </label>
              <textarea
                id="book-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Key box location, parking notes, or applicant preferences"
                className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2 text-sm text-[#0F382B]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#DCEAE3]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#DCEAE3] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F382B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !propertyId}
                className="rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-xs px-5 py-2.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Booking...' : 'Confirm & Book Viewing'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
