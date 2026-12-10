'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  Home,
  LogOut,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { MiniCalendar } from '@/components/MiniCalendar';
import { PropilyLogo } from '@/components/PropilyLogo';
import type { AgentDto, DemoAccount, PropertyDto, SessionUser, UserRole } from '@/lib/client-api';

export type WorkspaceTab = 'calendar' | 'properties' | 'audit';

interface SidebarProps {
  user: SessionUser;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  activeDates: Set<string>;
  weekViewingCount: number;
  properties: PropertyDto[];
  agents: AgentDto[];
  propertyFilter: string;
  onPropertyFilterChange: (val: string) => void;
  agentFilter: string;
  onAgentFilterChange: (val: string) => void;
  showCancelled: boolean;
  onToggleShowCancelled: () => void;
  canEdit: boolean;
  onOpenBook: () => void;
  onOpenSuggest: () => void;
  demoAccounts: DemoAccount[];
  switchingToEmail: string | null;
  onQuickSwitchAccount: (email: string) => void;
  onSignOut: () => void;
  signingOut: boolean;
  mobileOpen: boolean;
  tourOpenSwitcher?: boolean;
  onCloseMobile: () => void;
}

const ROLE_LABEL: Record<UserRole, { short: string; pill: string }> = {
  agency_admin: {
    short: 'Agency Admin',
    pill: 'bg-[#103F35] text-[#9BE9CA]',
  },
  agent: {
    short: 'Agent · Own Diary',
    pill: 'bg-[#16C784]/15 text-[#0EA56B]',
  },
  landlord: {
    short: 'Landlord · Read-Only',
    pill: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase() || 'U';
}

export function Sidebar({
  user,
  activeTab,
  onTabChange,
  selectedDate,
  onSelectDate,
  activeDates,
  weekViewingCount,
  properties,
  agents,
  propertyFilter,
  onPropertyFilterChange,
  agentFilter,
  onAgentFilterChange,
  showCancelled,
  onToggleShowCancelled,
  canEdit,
  onOpenBook,
  onOpenSuggest,
  demoAccounts,
  switchingToEmail,
  onQuickSwitchAccount,
  onSignOut,
  signingOut,
  mobileOpen,
  tourOpenSwitcher = false,
  onCloseMobile,
}: SidebarProps) {
  const [switcherOpen, setSwitcherOpen] = useState(false);

  useEffect(() => {
    setSwitcherOpen(tourOpenSwitcher);
  }, [tourOpenSwitcher]);
  const roleMeta = ROLE_LABEL[user.role];

  const content = (
    <div className="flex h-full flex-col bg-[#F5FBF8] border-r border-[#D6EDE3] text-[#103F35]">
      {/* Brand & Agency Header */}
      <div className="px-4 pt-4 pb-3 border-b border-[#E7F3ED] flex items-center justify-between gap-2">
        <PropilyLogo variant="dark" size="sm" subtitle={user.agencyName} />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-[#4A625B] hover:bg-[#D6EDE3]/50 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Action Stack (Admin & Agent) */}
      {canEdit && (
        <div className="px-3.5 pt-3.5 pb-2 space-y-2">
          <button
            type="button"
            onClick={() => {
              onOpenBook();
              onCloseMobile();
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-xs py-2.5 px-3 shadow-xs transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#16C784]" />
            Book Viewing
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenSuggest();
              onCloseMobile();
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-[#EFFAF4] border border-[#D6EDE3] hover:border-[#16C784] text-[#103F35] font-semibold text-xs py-2 px-3 transition-all cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0EA56B]" />
            Smart Suggest
          </button>
        </div>
      )}

      {/* Scrollable Sidebar Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-5">
        {/* Workspace Navigation */}
        <nav aria-label="Workspace sections" className="space-y-1">
          <button
            type="button"
            onClick={() => {
              onTabChange('calendar');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'calendar'
                ? 'bg-[#103F35] text-white shadow-xs'
                : 'text-[#4A625B] hover:bg-[#E7F3ED]/80 hover:text-[#103F35]'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <CalendarDays
                className={`w-4 h-4 ${activeTab === 'calendar' ? 'text-[#16C784]' : ''}`}
              />
              Diary
            </span>
            <span
              className={`font-mono-tabular text-[11px] rounded-md px-1.5 py-0.5 ${
                activeTab === 'calendar'
                  ? 'bg-white/15 text-[#9BE9CA]'
                  : 'bg-[#E7F3ED] text-[#4A625B]'
              }`}
            >
              {weekViewingCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onTabChange('properties');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'properties'
                ? 'bg-[#103F35] text-white shadow-xs'
                : 'text-[#4A625B] hover:bg-[#E7F3ED]/80 hover:text-[#103F35]'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Home className={`w-4 h-4 ${activeTab === 'properties' ? 'text-[#16C784]' : ''}`} />
              Properties
            </span>
            <span
              className={`font-mono-tabular text-[11px] rounded-md px-1.5 py-0.5 ${
                activeTab === 'properties'
                  ? 'bg-white/15 text-[#9BE9CA]'
                  : 'bg-[#E7F3ED] text-[#4A625B]'
              }`}
            >
              {properties.length}
            </span>
          </button>

          {user.role === 'agency_admin' && (
            <button
              type="button"
              onClick={() => {
                onTabChange('audit');
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'audit'
                  ? 'bg-[#103F35] text-white shadow-xs'
                  : 'text-[#4A625B] hover:bg-[#E7F3ED]/80 hover:text-[#103F35]'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <ClipboardList
                  className={`w-4 h-4 ${activeTab === 'audit' ? 'text-[#16C784]' : ''}`}
                />
                Audit Log
              </span>
            </button>
          )}
        </nav>

        {/* Mini Month Calendar */}
        {activeTab === 'calendar' && (
          <div className="rounded-2xl bg-white border border-[#E7F3ED] p-3 shadow-[0_1px_2px_rgba(16,63,53,0.03)]">
            <MiniCalendar
              selectedDate={selectedDate}
              agencyTimezone={user.agencyTimezone}
              activeDates={activeDates}
              onSelectDate={(d) => {
                onSelectDate(d);
                onCloseMobile();
              }}
            />
          </div>
        )}

        {/* Scoped Calendar Filters */}
        {activeTab === 'calendar' && (
          <div className="space-y-3">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#4A625B]/80">
              Filters
            </p>

            {/* Property Selector */}
            <div>
              <label htmlFor="sidebar-property-filter" className="sr-only">
                Filter by property
              </label>
              <select
                id="sidebar-property-filter"
                value={propertyFilter}
                onChange={(e) => onPropertyFilterChange(e.target.value)}
                className="w-full rounded-xl border border-[#D6EDE3] bg-white px-2.5 py-2 text-xs font-medium text-[#103F35] outline-none focus:border-[#103F35]"
              >
                <option value="all">All properties ({properties.length})</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Agent Chips (Admin only) */}
            {user.role === 'agency_admin' && agents.length > 0 && (
              <div className="space-y-1">
                <span className="px-1 text-[11px] font-medium text-[#4A625B]">Agents</span>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onAgentFilterChange('all')}
                    className={`w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      agentFilter === 'all'
                        ? 'bg-[#E7F3ED] text-[#103F35] font-semibold'
                        : 'text-[#4A625B] hover:bg-white'
                    }`}
                  >
                    <span>All agents</span>
                    <span className="font-mono-tabular text-[10px]">{agents.length}</span>
                  </button>
                  {agents.map((agent) => {
                    const active = agentFilter === agent.id;
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => onAgentFilterChange(active ? 'all' : agent.id)}
                        className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#E7F3ED] text-[#103F35] font-semibold'
                            : 'text-[#4A625B] hover:bg-white'
                        }`}
                      >
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                            active
                              ? 'bg-[#103F35] text-[#9BE9CA]'
                              : 'bg-white border border-[#D6EDE3] text-[#103F35]'
                          }`}
                        >
                          {initials(agent.fullName)}
                        </span>
                        <span className="truncate">{agent.fullName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cancelled Visibility Toggle */}
            <button
              type="button"
              onClick={onToggleShowCancelled}
              className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                showCancelled
                  ? 'border-[#16C784] bg-white text-[#103F35]'
                  : 'border-[#E7F3ED] bg-white/60 text-[#4A625B] hover:bg-white'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {showCancelled ? (
                  <Eye className="w-3.5 h-3.5 text-[#0EA56B]" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                Show cancelled
              </span>
              <span
                className={`h-4 w-7 rounded-full p-0.5 transition-colors flex items-center ${
                  showCancelled ? 'bg-[#16C784] justify-end' : 'bg-[#D6EDE3] justify-start'
                }`}
              >
                <span className="h-3 w-3 rounded-full bg-white shadow-xs" />
              </span>
            </button>

            {/* Discreet UK Clock-Change Verification Pills */}
            <div data-tour="sidebar-dst" className="pt-2 border-t border-[#E7F3ED] space-y-1.5">
              <p className="px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#4A625B]/80 flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#0EA56B]" />
                UK Clock Change
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onSelectDate('2026-03-29');
                    onCloseMobile();
                  }}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                    selectedDate === '2026-03-29'
                      ? 'bg-[#103F35] text-[#9BE9CA] border-[#103F35]'
                      : 'bg-white text-[#103F35] border-[#D6EDE3] hover:border-[#16C784]'
                  }`}
                >
                  29 Mar · BST
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectDate('2026-10-25');
                    onCloseMobile();
                  }}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                    selectedDate === '2026-10-25'
                      ? 'bg-[#103F35] text-[#9BE9CA] border-[#103F35]'
                      : 'bg-white text-[#103F35] border-[#D6EDE3] hover:border-[#16C784]'
                  }`}
                >
                  25 Oct · GMT
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer: Current User + Minimizable In-App Quick Role Switcher */}
      <div
        data-tour="sidebar-switcher"
        className="p-3 border-t border-[#D6EDE3] bg-white/80 space-y-2"
      >
        {switcherOpen && demoAccounts.length > 0 && (
          <div className="rounded-xl border border-[#D6EDE3] bg-white p-2 shadow-lg space-y-1 max-h-56 overflow-y-auto animate-fade-in">
            <div className="px-2 py-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#4A625B]">
              <span>Switch demo role</span>
              <ArrowLeftRight className="w-3 h-3 text-[#0EA56B]" />
            </div>
            {demoAccounts.map((acc) => {
              const isCurrent = acc.email === user.email;
              const isSwitching = switchingToEmail === acc.email;
              return (
                <button
                  key={acc.email}
                  type="button"
                  disabled={isCurrent || switchingToEmail !== null}
                  onClick={() => onQuickSwitchAccount(acc.email)}
                  className={`w-full text-left rounded-lg px-2 py-1.5 text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${
                    isCurrent
                      ? 'bg-[#EFFAF4] text-[#103F35] font-semibold'
                      : 'hover:bg-[#EFFAF4]/80 text-[#103F35]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium leading-tight">
                      {isSwitching ? 'Switching...' : acc.fullName}
                    </p>
                    <p className="text-[10px] text-[#4A625B] truncate flex items-center gap-1">
                      <Building2 className="w-2.5 h-2.5 shrink-0" />
                      {acc.agencyName} · {acc.role.replace('_', ' ')}
                    </p>
                  </div>
                  {isCurrent && <span className="h-1.5 w-1.5 rounded-full bg-[#16C784] shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSwitcherOpen((v) => !v)}
            className="flex-1 min-w-0 flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-[#EFFAF4] transition-colors text-left cursor-pointer"
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#103F35] text-[#9BE9CA] text-xs font-bold">
              {initials(user.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#103F35] truncate leading-tight">
                {user.fullName}
              </p>
              <span
                className={`inline-block mt-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none ${roleMeta.pill}`}
              >
                {roleMeta.short}
              </span>
            </div>
            {switcherOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#4A625B] shrink-0" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-[#4A625B] shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            title="Sign out"
            aria-label="Sign out"
            className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-xl border border-[#E7F3ED] text-[#4A625B] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Rail */}
      <aside className="hidden lg:block w-[264px] shrink-0 h-full">{content}</aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#103F35]/40 backdrop-blur-[2px] animate-fade-in"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
