'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Map as MapIcon, Menu, PlayCircle } from 'lucide-react';
import { PropilyLogo } from '@/components/PropilyLogo';
import type { WorkspaceTab } from '@/components/Sidebar';
import type { LiveConnectionState } from '@/hooks/useLiveViewings';
import {
  formatHumanDate,
  formatWeekRangeHeading,
  getDateOffsetName,
  getLondonNowInfo,
} from '@/lib/calendar-dates';
import type { SessionUser } from '@/lib/client-api';

interface WorkspaceTopbarProps {
  user: SessionUser;
  activeTab: WorkspaceTab;
  viewMode: 'week' | 'day';
  onViewModeChange: (mode: 'week' | 'day') => void;
  selectedDate: string;
  mondayDate: string;
  sundayDate: string;
  onJumpToday: () => void;
  onStepRange: (dir: -1 | 1) => void;
  showRouteMap: boolean;
  onToggleRouteMap: () => void;
  liveState: LiveConnectionState;
  justSynced: boolean;
  walkthroughOpen: boolean;
  onStartWalkthrough: () => void;
  onOpenMobileMenu: () => void;
}

export function WorkspaceTopbar({
  user,
  activeTab,
  viewMode,
  onViewModeChange,
  selectedDate,
  mondayDate,
  sundayDate,
  onJumpToday,
  onStepRange,
  showRouteMap,
  onToggleRouteMap,
  liveState,
  justSynced,
  walkthroughOpen,
  onStartWalkthrough,
  onOpenMobileMenu,
}: WorkspaceTopbarProps) {
  const offsetName = getDateOffsetName(selectedDate, user.agencyTimezone);
  const [ukClock, setUkClock] = useState<{ timeLabel: string; offsetName: string } | null>(null);

  useEffect(() => {
    const syncClock = () => {
      const info = getLondonNowInfo(user.agencyTimezone);
      setUkClock({ timeLabel: info.timeLabel, offsetName: info.offsetName });
    };
    syncClock();
    const timer = setInterval(syncClock, 30_000);
    return () => clearInterval(timer);
  }, [user.agencyTimezone]);

  const heading =
    activeTab === 'properties'
      ? 'Managed Portfolio'
      : activeTab === 'audit'
        ? 'Security Audit Log'
        : viewMode === 'week'
          ? formatWeekRangeHeading(mondayDate, sundayDate, user.agencyTimezone)
          : formatHumanDate(selectedDate, user.agencyTimezone);

  return (
    <header className="h-14 shrink-0 bg-white border-b border-[#D6EDE3] px-3 sm:px-5 flex items-center justify-between gap-3 z-20">
      {/* Left: Mobile Menu + Compact Logo + Calendar Nav + Heading */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
          className="lg:hidden h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-xl border border-[#D6EDE3] text-[#103F35] hover:bg-[#EFFAF4] cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <span className="lg:hidden shrink-0">
          <PropilyLogo variant="dark" size="sm" showWordmark={false} />
        </span>

        {activeTab === 'calendar' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onJumpToday}
              className="rounded-lg border border-[#D6EDE3] bg-white hover:bg-[#EFFAF4] hover:border-[#103F35]/30 px-2.5 py-1.5 text-xs font-semibold text-[#103F35] transition-colors cursor-pointer"
            >
              Today
            </button>
            <div className="inline-flex items-center rounded-lg border border-[#D6EDE3] bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => onStepRange(-1)}
                aria-label="Previous"
                className="h-7 w-7 inline-flex items-center justify-center text-[#4A625B] hover:bg-[#EFFAF4] hover:text-[#103F35] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onStepRange(1)}
                aria-label="Next"
                className="h-7 w-7 inline-flex items-center justify-center border-l border-[#E7F3ED] text-[#4A625B] hover:bg-[#EFFAF4] hover:text-[#103F35] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="min-w-0 flex items-center gap-2">
          <h1 className="text-sm sm:text-base font-bold tracking-tight text-[#103F35] truncate">
            {heading}
          </h1>
          <span className="hidden sm:inline-flex items-center rounded-md bg-[#EFFAF4] border border-[#D6EDE3] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#4A625B] shrink-0">
            {ukClock ? `UK · ${ukClock.timeLabel} ${ukClock.offsetName}` : `UK · ${offsetName}`}
          </span>
          {activeTab === 'calendar' && ukClock && offsetName !== ukClock.offsetName && (
            <span className="hidden md:inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-indigo-700 shrink-0">
              Viewing {offsetName}
            </span>
          )}
        </div>
      </div>

      {/* Right: Day/Week Switch + Route Map Toggle + Live Indicator */}
      <div className="flex items-center gap-2 shrink-0">
        {activeTab === 'calendar' && (
          <>
            <div className="hidden md:inline-flex rounded-xl bg-[#EFFAF4] border border-[#D6EDE3] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onViewModeChange('day')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  viewMode === 'day'
                    ? 'bg-white text-[#103F35] shadow-xs'
                    : 'text-[#4A625B] hover:text-[#103F35]'
                }`}
              >
                Day
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('week')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  viewMode === 'week'
                    ? 'bg-white text-[#103F35] shadow-xs'
                    : 'text-[#4A625B] hover:text-[#103F35]'
                }`}
              >
                Week
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleRouteMap}
              className={`hidden md:inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                showRouteMap
                  ? 'bg-[#103F35] border-[#103F35] text-white shadow-xs'
                  : 'bg-white border-[#D6EDE3] text-[#103F35] hover:border-[#16C784] hover:bg-[#EFFAF4]/60'
              }`}
            >
              <MapIcon
                className={`w-3.5 h-3.5 ${showRouteMap ? 'text-[#16C784]' : 'text-[#0EA56B]'}`}
              />
              <span>Route Map</span>
            </button>
          </>
        )}

        {/* Hands-Free Guided Walkthrough Trigger */}
        <button
          type="button"
          onClick={onStartWalkthrough}
          aria-label="Walk me through"
          title="Start hands-free animated walkthrough across all pages and features"
          className={`inline-flex items-center gap-1.5 rounded-xl border px-2 sm:px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
            walkthroughOpen
              ? 'bg-[#103F35] border-[#103F35] text-white shadow-xs'
              : 'bg-[#EFFAF4] border-[#16C784]/50 text-[#103F35] hover:bg-[#103F35] hover:border-[#103F35] hover:text-white'
          }`}
        >
          <PlayCircle
            className={`w-3.5 h-3.5 shrink-0 ${walkthroughOpen ? 'text-[#16C784]' : 'text-[#0EA56B]'}`}
          />
          <span className="hidden sm:inline">Walk me through</span>
        </button>

        {/* Live SSE Sync Indicator */}
        <div
          title="Live multi-window updates via PostgreSQL LISTEN/NOTIFY + SSE"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${
            justSynced
              ? 'bg-[#16C784]/18 border-[#16C784] text-[#103F35] scale-105'
              : 'bg-[#EFFAF4] border-[#D6EDE3] text-[#4A625B]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              liveState === 'live' ? 'bg-[#16C784] animate-pulse' : 'bg-amber-400 animate-ping'
            }`}
          />
          <span className="hidden sm:inline">
            {justSynced
              ? 'Synced'
              : liveState === 'live'
                ? 'Live'
                : liveState === 'connecting'
                  ? 'Connecting'
                  : 'Reconnecting'}
          </span>
        </div>
      </div>
    </header>
  );
}
