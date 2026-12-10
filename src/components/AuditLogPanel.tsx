'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  XCircle,
} from 'lucide-react';
import { formatAuditTimestamp } from '@/lib/calendar-dates';
import { ApiClientError, apiFetch, type AuditLogDto } from '@/lib/client-api';

interface AuditLogPanelProps {
  refreshTick: number;
  agencyTimezone: string;
}

const ACTION_STYLE: Record<
  string,
  { label: string; pill: string; dot: string; icon: 'create' | 'confirm' | 'move' | 'cancel' }
> = {
  'viewing.created': {
    label: 'Created',
    pill: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
    icon: 'create',
  },
  'viewing.confirmed': {
    label: 'Confirmed',
    pill: 'bg-[#EFFAF4] text-[#0EA56B] border-[#BFEAD5]',
    dot: 'bg-[#16C784]',
    icon: 'confirm',
  },
  'viewing.rescheduled': {
    label: 'Rescheduled',
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    icon: 'move',
  },
  'viewing.cancelled': {
    label: 'Cancelled',
    pill: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
    icon: 'cancel',
  },
  'viewing.updated': {
    label: 'Updated',
    pill: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    icon: 'move',
  },
};

function readStringField(state: Record<string, unknown> | null, key: string): string | null {
  if (!state) return null;
  const val = state[key];
  return typeof val === 'string' ? val : null;
}

export function AuditLogPanel({ refreshTick, agencyTimezone }: AuditLogPanelProps) {
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [actorFilter, setActorFilter] = useState<'all' | 'user' | 'applicant'>('all');
  const [query, setQuery] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ auditLogs: AuditLogDto[] }>('/api/audit-logs?limit=100');
      setLogs(res.auditLogs);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, refreshTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (actorFilter !== 'all' && entry.actorType !== actorFilter) return false;
      if (q) {
        const applicant = readStringField(entry.afterState, 'applicant_name') ?? '';
        const haystack = `${entry.actorName} ${entry.action} ${applicant}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [logs, actionFilter, actorFilter, query]);

  return (
    <div data-tour="audit-view" className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#EFFAF4]/60">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#103F35] flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-[#0EA56B]" />
              Immutable Audit Timeline
            </h2>
            <p className="text-xs text-[#4A625B] mt-0.5">
              Written automatically by PostgreSQL triggers for every staff &amp; applicant
              magic-link mutation.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#D6EDE3] hover:border-[#103F35] px-3 py-2 text-xs font-semibold text-[#103F35] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Filter Bar */}
        <div className="rounded-2xl bg-white border border-[#D6EDE3] p-3.5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#4A625B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search actor or applicant..."
                className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/40 focus:bg-white focus:border-[#103F35] pl-8 pr-3 py-1.5 text-xs text-[#103F35] outline-none"
              />
            </div>

            <div className="inline-flex items-center rounded-xl bg-[#EFFAF4] border border-[#D6EDE3] p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'All Actors' },
                  { id: 'user', label: 'Staff' },
                  { id: 'applicant', label: 'Magic Link' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActorFilter(opt.id)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition-all cursor-pointer ${
                    actorFilter === opt.id
                      ? 'bg-white text-[#103F35] shadow-xs'
                      : 'text-[#4A625B] hover:text-[#103F35]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E7F3ED]">
            {[
              { id: 'all', label: 'All Events' },
              { id: 'viewing.created', label: 'Created' },
              { id: 'viewing.confirmed', label: 'Confirmed' },
              { id: 'viewing.rescheduled', label: 'Rescheduled' },
              { id: 'viewing.cancelled', label: 'Cancelled' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setActionFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  actionFilter === opt.id
                    ? 'bg-[#103F35] text-white'
                    : 'bg-[#EFFAF4] text-[#4A625B] hover:text-[#103F35]'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <span className="ml-auto font-mono-tabular text-[11px] text-[#4A625B]">
              {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {/* Chronological Timeline */}
        {loading && logs.length === 0 ? (
          <div className="space-y-3">
            <div className="h-20 rounded-2xl bg-white border border-[#D6EDE3] animate-pulse" />
            <div className="h-20 rounded-2xl bg-white border border-[#D6EDE3] animate-pulse" />
            <div className="h-20 rounded-2xl bg-white border border-[#D6EDE3] animate-pulse" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-white border border-dashed border-[#D6EDE3] p-10 text-center text-xs text-[#4A625B]">
            No audit entries match the current filters.
          </div>
        ) : (
          <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[9px] before:top-3 before:bottom-3 before:w-[2px] before:bg-[#D6EDE3]">
            {filtered.map((entry) => {
              const meta = ACTION_STYLE[entry.action] ?? {
                label: entry.action,
                pill: 'bg-slate-100 text-slate-700 border-slate-200',
                dot: 'bg-slate-400',
                icon: 'move' as const,
              };
              const applicant = readStringField(entry.afterState, 'applicant_name');
              const beforeStart = readStringField(entry.beforeState, 'starts_at');
              const afterStart = readStringField(entry.afterState, 'starts_at');
              const beforeStatus = readStringField(entry.beforeState, 'status');
              const afterStatus = readStringField(entry.afterState, 'status');

              return (
                <div
                  key={entry.id}
                  className="relative rounded-2xl bg-white border border-[#D6EDE3] p-4 shadow-[0_1px_2px_rgba(16,63,53,0.03)] hover:border-[#16C784]/60 transition-colors"
                >
                  {/* Timeline node */}
                  <span
                    className={`absolute -left-[21px] top-5 h-3 w-3 rounded-full ring-4 ring-[#EFFAF4] ${meta.dot}`}
                  />

                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.pill}`}
                        >
                          {meta.icon === 'create' && <PlusCircle className="w-3 h-3" />}
                          {meta.icon === 'confirm' && <CheckCircle2 className="w-3 h-3" />}
                          {meta.icon === 'move' && <CalendarClock className="w-3 h-3" />}
                          {meta.icon === 'cancel' && <XCircle className="w-3 h-3" />}
                          {meta.label}
                        </span>

                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#103F35]">
                          {entry.actorType === 'applicant' ? (
                            <Sparkles className="w-3.5 h-3.5 text-[#0EA56B]" />
                          ) : entry.actorType === 'system' ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#0EA56B]" />
                          ) : (
                            <User className="w-3.5 h-3.5 text-[#0EA56B]" />
                          )}
                          {entry.actorName}
                        </span>

                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                            entry.actorType === 'applicant'
                              ? 'bg-[#16C784]/15 text-[#0EA56B]'
                              : 'bg-[#EFFAF4] text-[#4A625B]'
                          }`}
                        >
                          {entry.actorType === 'applicant'
                            ? 'Magic Link'
                            : entry.actorRole.replace('_', ' ')}
                        </span>
                      </div>

                      {/* Structured Diff Line */}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A625B]">
                        <span className="font-semibold text-[#103F35]">
                          {applicant ?? 'Viewing'}
                        </span>

                        {entry.action === 'viewing.rescheduled' && beforeStart && afterStart ? (
                          <span className="inline-flex flex-wrap items-center gap-1.5 font-mono-tabular text-[11px]">
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 line-through text-slate-500">
                              {formatAuditTimestamp(beforeStart, agencyTimezone)}
                            </span>
                            <ArrowRight className="w-3 h-3 text-[#0EA56B]" />
                            <span className="rounded-md bg-[#EFFAF4] border border-[#BFEAD5] px-2 py-0.5 font-semibold text-[#103F35]">
                              {formatAuditTimestamp(afterStart, agencyTimezone)}
                            </span>
                          </span>
                        ) : afterStart ? (
                          <span className="font-mono-tabular text-[11px] rounded-md bg-[#EFFAF4] px-2 py-0.5 text-[#103F35]">
                            {formatAuditTimestamp(afterStart, agencyTimezone)}
                          </span>
                        ) : null}

                        {beforeStatus && afterStatus && beforeStatus !== afterStatus && (
                          <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px]">
                            <span className="capitalize text-slate-500">{beforeStatus}</span>
                            <ArrowRight className="w-3 h-3 text-[#0EA56B]" />
                            <span className="capitalize font-semibold text-[#103F35]">
                              {afterStatus}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="font-mono-tabular text-[11px] font-medium text-[#4A625B] whitespace-nowrap">
                      {formatAuditTimestamp(entry.createdAt, agencyTimezone)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
