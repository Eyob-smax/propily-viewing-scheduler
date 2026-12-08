'use client';

import { Building2, CalendarDays, ClipboardList, Home, LogOut, Radio, Shield } from 'lucide-react';
import type { LiveConnectionState } from '@/hooks/useLiveViewings';
import type { SessionUser, UserRole } from '@/lib/client-api';

export type WorkspaceTab = 'calendar' | 'properties' | 'audit';

interface AppHeaderProps {
  user: SessionUser;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  propertyCount: number;
  liveState: LiveConnectionState;
  onSignOut: () => void;
  signingOut: boolean;
}

const ROLE_BADGE: Record<UserRole, { label: string; style: string }> = {
  agency_admin: {
    label: 'Agency Admin',
    style: 'bg-[#1ED788]/20 text-[#1ED788] border-[#1ED788]/40',
  },
  agent: {
    label: 'Agent · Own Diary',
    style: 'bg-sky-400/15 text-sky-200 border-sky-300/30',
  },
  landlord: {
    label: 'Landlord · Read-Only',
    style: 'bg-amber-400/15 text-amber-200 border-amber-300/30',
  },
};

export function AppHeader({
  user,
  activeTab,
  onTabChange,
  propertyCount,
  liveState,
  onSignOut,
  signingOut,
}: AppHeaderProps) {
  const roleBadge = ROLE_BADGE[user.role];

  return (
    <header className="bg-[#0F382B] text-white border-b border-emerald-950 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Top Row: Brand, Agency, Role, Live Indicator & Switch Role */}
        <div className="py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#1ED788] text-[#0F382B] font-bold text-sm">
                P
              </span>
              <span className="font-bold tracking-tight text-base sm:text-lg">Propily</span>
            </div>

            <span className="text-emerald-400/50 hidden sm:inline">|</span>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
              <Building2 className="w-3.5 h-3.5 text-[#1ED788]" />
              {user.agencyName}
            </span>

            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleBadge.style}`}
            >
              <Shield className="w-3 h-3" />
              {roleBadge.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Live SSE Pulse */}
            <div
              title="Real-time calendar updates via PostgreSQL LISTEN/NOTIFY + SSE"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  liveState === 'live' ? 'bg-[#1ED788] animate-pulse' : 'bg-amber-400 animate-ping'
                }`}
              />
              <Radio className="w-3 h-3 text-emerald-200 hidden sm:inline" />
              <span className="text-emerald-50">
                {liveState === 'live'
                  ? 'Live'
                  : liveState === 'connecting'
                    ? 'Connecting'
                    : 'Reconnecting'}
              </span>
            </div>

            <span className="hidden md:inline text-xs text-emerald-100/85 font-medium">
              {user.fullName}
            </span>

            <button
              type="button"
              onClick={onSignOut}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{signingOut ? 'Switching...' : 'Switch Role'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Workspace sections"
          className="flex items-center gap-1 -mb-px overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => onTabChange('calendar')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'calendar'
                ? 'border-[#1ED788] text-[#1ED788]'
                : 'border-transparent text-emerald-100/75 hover:text-white'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            Calendar
          </button>

          <button
            type="button"
            onClick={() => onTabChange('properties')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'properties'
                ? 'border-[#1ED788] text-[#1ED788]'
                : 'border-transparent text-emerald-100/75 hover:text-white'
            }`}
          >
            <Home className="w-4 h-4" />
            Properties
            <span className="ml-0.5 rounded-full bg-white/15 px-1.5 py-0.5 text-[11px] font-bold">
              {propertyCount}
            </span>
          </button>

          {user.role === 'agency_admin' && (
            <button
              type="button"
              onClick={() => onTabChange('audit')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'audit'
                  ? 'border-[#1ED788] text-[#1ED788]'
                  : 'border-transparent text-emerald-100/75 hover:text-white'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              Audit Log
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
