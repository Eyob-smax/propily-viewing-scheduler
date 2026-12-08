'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Filter, RefreshCw, ShieldCheck, Sparkles, User } from 'lucide-react';
import { formatAuditTimestamp } from '@/lib/calendar-dates';
import { ApiClientError, apiFetch, type AuditLogDto } from '@/lib/client-api';

interface AuditLogPanelProps {
  refreshTick: number;
  agencyTimezone: string;
}

const ACTION_BADGE: Record<string, { label: string; style: string }> = {
  'viewing.created': {
    label: 'Created',
    style: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  'viewing.confirmed': {
    label: 'Confirmed',
    style: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  'viewing.rescheduled': {
    label: 'Rescheduled',
    style: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'viewing.cancelled': {
    label: 'Cancelled',
    style: 'bg-red-50 text-red-700 border-red-200',
  },
  'viewing.updated': {
    label: 'Updated',
    style: 'bg-slate-100 text-slate-700 border-slate-200',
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
    return logs.filter((entry) => {
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (actorFilter !== 'all' && entry.actorType !== actorFilter) return false;
      return true;
    });
  }, [logs, actionFilter, actorFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F382B] flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[#0D9B5E]" />
            Immutable Audit Log
          </h2>
          <p className="text-xs text-[#0F382B]/70">
            Written automatically by PostgreSQL triggers for every staff &amp; applicant magic-link
            change.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#DCEAE3] hover:border-[#0D9B5E] px-3 py-2 text-xs font-semibold text-[#0F382B] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-[#DCEAE3] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-[#0D9B5E] mr-1" />
          {[
            { id: 'all', label: 'All Actions' },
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
                  ? 'bg-[#0F382B] text-white'
                  : 'bg-[#F4FAF7] text-[#0F382B] hover:bg-[#DCEAE3]/50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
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
              className={`rounded-lg px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                actorFilter === opt.id
                  ? 'bg-[#1ED788] text-[#0F382B]'
                  : 'bg-[#F4FAF7] text-[#0F382B]/80'
              }`}
            >
              {opt.label}
            </button>
          ))}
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

      {loading && logs.length === 0 ? (
        <div className="space-y-2.5">
          <div className="h-20 rounded-2xl bg-white border border-[#DCEAE3] animate-pulse" />
          <div className="h-20 rounded-2xl bg-white border border-[#DCEAE3] animate-pulse" />
          <div className="h-20 rounded-2xl bg-white border border-[#DCEAE3] animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#DCEAE3] p-8 text-center text-xs text-[#0F382B]/70">
          No audit entries match the current filters.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((entry) => {
            const actionMeta = ACTION_BADGE[entry.action] ?? {
              label: entry.action,
              style: 'bg-slate-100 text-slate-700 border-slate-200',
            };
            const applicant = readStringField(entry.afterState, 'applicant_name');
            const beforeStart = readStringField(entry.beforeState, 'starts_at');
            const afterStart = readStringField(entry.afterState, 'starts_at');
            const beforeStatus = readStringField(entry.beforeState, 'status');
            const afterStatus = readStringField(entry.afterState, 'status');

            return (
              <div
                key={entry.id}
                className="rounded-2xl bg-white border border-[#DCEAE3] p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${actionMeta.style}`}
                    >
                      {actionMeta.label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F382B]">
                      {entry.actorType === 'applicant' ? (
                        <Sparkles className="w-3.5 h-3.5 text-[#0D9B5E]" />
                      ) : entry.actorType === 'system' ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#0D9B5E]" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#0D9B5E]" />
                      )}
                      {entry.actorName}
                    </span>
                    <span className="rounded-md bg-[#F4FAF7] border border-[#DCEAE3] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#0F382B]/75">
                      {entry.actorRole.replace('_', ' ')}
                    </span>
                  </div>

                  <p className="text-xs text-[#0F382B]/80">
                    {applicant ? <strong>{applicant}</strong> : 'Viewing'}
                    {entry.action === 'viewing.rescheduled' && beforeStart && afterStart
                      ? ` moved from ${formatAuditTimestamp(beforeStart, agencyTimezone)} → ${formatAuditTimestamp(afterStart, agencyTimezone)}`
                      : afterStart
                        ? ` · Slot: ${formatAuditTimestamp(afterStart, agencyTimezone)}`
                        : ''}
                    {beforeStatus && afterStatus && beforeStatus !== afterStatus
                      ? ` (${beforeStatus} → ${afterStatus})`
                      : ''}
                  </p>
                </div>

                <div className="text-[11px] font-medium text-[#0F382B]/60 whitespace-nowrap">
                  {formatAuditTimestamp(entry.createdAt, agencyTimezone)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
