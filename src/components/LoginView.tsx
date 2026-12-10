'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Info,
  Lock,
  MapPin,
  PlayCircle,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { DemoWalkthrough, type WalkthroughStep } from '@/components/DemoWalkthrough';
import { PropilyLogo } from '@/components/PropilyLogo';
import { getLondonNowInfo } from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type DemoAccount,
  type SessionUser,
  type UserRole,
} from '@/lib/client-api';
import { markTourDismissed, scheduleWorkspaceTourContinuation } from '@/lib/tour-state';

interface DemoAccountsResponse {
  accounts: DemoAccount[];
  demoPassword: string;
}

const ROLE_ORDER: Record<UserRole, number> = {
  agency_admin: 0,
  agent: 1,
  landlord: 2,
};

const ROLE_META: Record<UserRole, { label: string; scope: string; pillClass: string }> = {
  agency_admin: {
    label: 'Admin',
    scope: 'Full agency diary, properties & audit log',
    pillClass: 'bg-[#103F35] text-white',
  },
  agent: {
    label: 'Agent',
    scope: 'Own viewing diary & agency listings',
    pillClass: 'bg-[#16C784]/15 text-[#0EA56B] border border-[#16C784]/30',
  },
  landlord: {
    label: 'Landlord',
    scope: 'Read-only view of own properties',
    pillClass: 'bg-[#EFFAF4] text-[#4A625B] border border-[#D6EDE3]',
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase() || 'U';
}

export function LoginView() {
  const router = useRouter();
  const submitBtnRef = useRef<HTMLButtonElement | null>(null);

  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [demoPassword, setDemoPassword] = useState('PropilyDemo2026!');
  const [loadingDemo, setLoadingDemo] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Demo accounts open by default for click-to-autofill (still minimizable); left architecture notes stay minimized
  const [demoTrayOpen, setDemoTrayOpen] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [selectedAgencySlug, setSelectedAgencySlug] = useState<string>('all');
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [ukClock, setUkClock] = useState<{ timeLabel: string; offsetName: string } | null>(null);

  useEffect(() => {
    const syncClock = () => {
      const info = getLondonNowInfo('Europe/London');
      setUkClock({ timeLabel: info.timeLabel, offsetName: info.offsetName });
    };
    syncClock();
    const timer = setInterval(syncClock, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<DemoAccountsResponse>('/api/auth/demo-accounts')
      .then((res) => {
        if (!active) return;
        setAccounts(res.accounts);
        if (res.demoPassword) setDemoPassword(res.demoPassword);
      })
      .catch(() => {
        // Manual sign-in remains fully functional
      })
      .finally(() => {
        if (active) setLoadingDemo(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const agencies = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; accounts: DemoAccount[] }>();
    for (const acc of accounts) {
      const existing = map.get(acc.agencySlug);
      if (existing) {
        existing.accounts.push(acc);
      } else {
        map.set(acc.agencySlug, {
          slug: acc.agencySlug,
          name: acc.agencyName,
          accounts: [acc],
        });
      }
    }
    for (const group of map.values()) {
      group.accounts.sort(
        (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.fullName.localeCompare(b.fullName),
      );
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [accounts]);

  const visibleAgencies = useMemo(() => {
    if (selectedAgencySlug === 'all') return agencies;
    const match = agencies.find((a) => a.slug === selectedAgencySlug);
    return match ? [match] : agencies;
  }, [agencies, selectedAgencySlug]);

  const matchedDemoAccount = useMemo(() => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    return accounts.find((a) => a.email.toLowerCase() === normalized) ?? null;
  }, [accounts, email]);

  function fillDemoAccount(acc: DemoAccount, focusSubmit = true) {
    setErrorMsg(null);
    setEmail(acc.email);
    setPassword(demoPassword);
    if (focusSubmit) {
      submitBtnRef.current?.focus();
    }
  }

  function handleEmailChange(nextEmail: string) {
    setEmail(nextEmail);
    const normalized = nextEmail.trim().toLowerCase();
    const match = accounts.find((a) => a.email.toLowerCase() === normalized);
    if (match && !password) {
      setPassword(demoPassword);
    }
  }

  function clearPrefilled() {
    setEmail('');
    setPassword('');
    setErrorMsg(null);
  }

  async function performLogin(loginEmail: string, loginPassword: string) {
    setErrorMsg(null);
    setSubmitting(loginEmail);
    try {
      await apiFetch<{ user: SessionUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      router.push('/');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to sign in. Check your credentials and try again.');
      }
      setSubmitting(null);
    }
  }

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void performLogin(email.trim(), password);
  }

  const preferredDemoAdmin = useMemo(() => {
    return (
      accounts.find((a) => a.agencySlug === 'kensington-co' && a.role === 'agency_admin') ??
      accounts.find((a) => a.role === 'agency_admin') ??
      accounts[0] ??
      null
    );
  }, [accounts]);

  const loginTourSteps = useMemo<WalkthroughStep[]>(
    () => [
      {
        id: 'login-demo-accounts',
        badge: 'Step 1 · Multi-Agency Access',
        title: 'One-Click Demo Sandbox Accounts',
        description:
          'All 8 synthetic roles across Kensington & Co and Camden Estates are listed right here. Clicking any row auto-fills both email and password—watch Olivia Hart (Agency Admin) fill automatically now.',
        tip: '2 isolated agencies · Admin, Agent & Landlord roles enforced in SQL',
        selector: '[data-tour="login-demo-accounts"]',
        durationMs: 4400,
        pointerMotion: 'pulse',
        pointerAnchor: 'center',
        onEnter: () => {
          setDemoTrayOpen(true);
          setSelectedAgencySlug('all');
        },
        onMidStep: () => {
          if (preferredDemoAdmin) {
            fillDemoAccount(preferredDemoAdmin, false);
          }
        },
      },
      {
        id: 'login-form',
        badge: 'Step 2 · Instant Hands-Free Entry',
        title: 'Signing In Automatically to Live Diary',
        description:
          'Credentials are filled with zero copy-pasting. Continuing now signs into Kensington & Co with an HTTP-only JWT cookie and launches the live workspace walkthrough.',
        tip: 'Next: Live Week Calendar, Drag-to-Expand, 3-Mode London Map & Smart Suggest',
        selector: '[data-tour="login-form"]',
        durationMs: 3600,
        pointerMotion: 'pulse',
        pointerAnchor: 'bottom',
        onEnter: () => {
          if (preferredDemoAdmin) {
            fillDemoAccount(preferredDemoAdmin, false);
          }
        },
      },
    ],
    [preferredDemoAdmin, demoPassword],
  );

  function handleLoginWalkthroughClose(reason: 'skip' | 'complete') {
    setWalkthroughOpen(false);
    if (reason === 'skip') {
      markTourDismissed();
      return;
    }
    if (preferredDemoAdmin) {
      scheduleWorkspaceTourContinuation();
      void performLogin(preferredDemoAdmin.email, demoPassword);
    }
  }

  return (
    <div className="min-h-screen bg-[#EFFAF4] text-[#103F35] flex flex-col lg:flex-row">
      {/* Left Brand Showcase — Clean, authentic Propily editorial canvas */}
      <aside className="relative lg:w-[44%] xl:w-[42%] bg-[#103F35] text-white overflow-hidden flex flex-col justify-between px-7 py-8 sm:px-11 lg:px-12 lg:py-11">
        {/* Architectural subtle dot grid & emerald ambient glow */}
        <div className="pointer-events-none absolute inset-0 bg-propily-grid opacity-45" />
        <div
          className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #16C784 0%, transparent 70%)' }}
        />

        {/* Top: Propily Brand Mark */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <PropilyLogo variant="light" size="lg" subtitle="Viewing Scheduler" />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 border border-white/12 px-3 py-1 font-mono-tabular text-[11px] font-medium text-[#9BE9CA]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16C784] animate-pulse" />
            {ukClock ? `London · ${ukClock.timeLabel} ${ukClock.offsetName}` : 'Europe/London'}
          </span>
        </div>

        {/* Center: Clean Hero + Subtle Product Preview Card */}
        <div className="relative z-10 my-10 lg:my-0 space-y-8 max-w-md">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#16C784]/15 border border-[#16C784]/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9BE9CA]">
              <Sparkles className="w-3 h-3 text-[#16C784]" />
              Estate Agency Operations
            </p>
            <h1 className="mt-5 text-3xl sm:text-[42px] font-bold tracking-[-0.025em] leading-[1.08] text-white">
              Every viewing booked.
              <span className="block text-[#16C784] mt-1">Zero clashes.</span>
            </h1>
            <p className="mt-4 text-sm sm:text-[15px] text-white/70 leading-relaxed">
              Live property viewing diaries, travel-aware smart scheduling, and passwordless
              applicant passes built for multi-branch UK agencies.
            </p>
          </div>

          {/* Crisp UI Preview Card — quiet, authentic product soul */}
          <div className="rounded-2xl bg-white/[0.07] border border-white/12 backdrop-blur-md p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono-tabular text-[#9BE9CA] font-medium">
                TUE · 10:00 – 10:30 GMT
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16C784]/20 px-2 py-0.5 text-[10px] font-semibold text-[#9BE9CA]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16C784]" />
                Confirmed live
              </span>
            </div>
            <div>
              <p className="text-sm font-semibold text-white">14 Queen&apos;s Gate Mews</p>
              <p className="text-xs text-white/60 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 text-[#16C784]" />
                South Kensington, SW7 5QL · Sarah Jenkins
              </p>
            </div>
            <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] text-white/65">
              <span className="inline-flex items-center gap-1.5">
                <Radio className="w-3 h-3 text-[#16C784]" />
                Synced across agency screens
              </span>
              <span className="font-mono-tabular text-[#9BE9CA]">14 min travel gap</span>
            </div>
          </div>
        </div>

        {/* Bottom: Minimizable Architecture & Challenge Notes (Starts minimized!) */}
        <div className="relative z-10 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            aria-expanded={guideOpen}
            className="w-full flex items-center justify-between text-left text-xs text-white/70 hover:text-white transition-colors py-1 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Info className="w-3.5 h-3.5 text-[#16C784]" />
              Platform security &amp; architecture notes
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#9BE9CA]">
              {guideOpen ? 'Minimize' : 'Show'}
              {guideOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {guideOpen && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs animate-fade-in">
              <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#16C784]" />
                  Postgres RLS
                </div>
                <p className="text-[11px] text-white/65 mt-1 leading-relaxed">
                  FORCE ROW LEVEL SECURITY separates agencies, agent diaries &amp; landlords in SQL.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Lock className="w-3.5 h-3.5 text-[#16C784]" />
                  GiST Slot Locks
                </div>
                <p className="text-[11px] text-white/65 mt-1 leading-relaxed">
                  Exclusion constraints guarantee 20 simultaneous clicks yield 1 winner.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Radio className="w-3.5 h-3.5 text-[#16C784]" />
                  Real-Time Sync
                </div>
                <p className="text-[11px] text-white/65 mt-1 leading-relaxed">
                  PostgreSQL LISTEN/NOTIFY streams calendar updates live to every open window.
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.06] border border-white/10 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Clock className="w-3.5 h-3.5 text-[#16C784]" />
                  UK DST Safe
                </div>
                <p className="text-[11px] text-white/65 mt-1 leading-relaxed">
                  UTC instants rendered accurately across GMT &amp; BST clock changes.
                </p>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Right Sign-In Surface — Sign-in form + all demo accounts click-to-autofill */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-6 sm:px-8 lg:px-12">
        <div className="w-full max-w-[500px] space-y-4">
          {/* Top Guided Tour Bar */}
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#4A625B]">
              <Sparkles className="w-3.5 h-3.5 text-[#0EA56B]" />
              First time testing?
            </span>
            <button
              type="button"
              onClick={() => setWalkthroughOpen(true)}
              disabled={loadingDemo}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#103F35] hover:bg-[#0B2E27] text-white px-3.5 py-1.5 text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              <PlayCircle className="w-3.5 h-3.5 text-[#16C784]" />
              <span>Walk me through</span>
            </button>
          </div>

          {/* Primary Sign-In Card */}
          <div
            data-tour="login-form"
            className="rounded-3xl bg-white border border-[#D6EDE3] p-6 sm:p-7 shadow-[0_12px_40px_-18px_rgba(16,63,53,0.16)]"
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#103F35]">
                  Sign in to your agency
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#4A625B]">
                  Enter credentials or pick any demo account below to auto-fill.
                </p>
              </div>

              {matchedDemoAccount && (
                <div className="inline-flex items-center gap-1 rounded-full bg-[#EFFAF4] border border-[#16C784]/40 pl-2.5 pr-1.5 py-1 text-[11px] font-semibold text-[#103F35] shrink-0">
                  <Check className="w-3 h-3 text-[#16C784]" />
                  <span>{ROLE_META[matchedDemoAccount.role].label}</span>
                  <button
                    type="button"
                    onClick={clearPrefilled}
                    aria-label="Clear prefilled credentials"
                    className="ml-0.5 rounded-full p-0.5 text-[#4A625B] hover:bg-white hover:text-[#103F35] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-[#103F35] mb-1.5"
                >
                  Work email
                </label>
                <input
                  id="login-email"
                  type="email"
                  list="demo-account-emails"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => handleEmailChange(e.target.value)}
                  placeholder="name@agency.co.uk"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#103F35] placeholder:text-[#4A625B]/50 transition-colors outline-none ${
                    matchedDemoAccount
                      ? 'border-[#16C784] bg-[#EFFAF4]/60 focus:bg-white focus:border-[#103F35]'
                      : 'border-[#D6EDE3] bg-[#EFFAF4]/40 focus:bg-white focus:border-[#103F35]'
                  }`}
                />
                <datalist id="demo-account-emails">
                  {accounts.map((acc) => (
                    <option
                      key={acc.email}
                      value={acc.email}
                      label={`${acc.fullName} · ${ROLE_META[acc.role].label} (${acc.agencyName})`}
                    />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#103F35] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`w-full rounded-xl border pl-3.5 pr-10 py-2.5 text-sm text-[#103F35] placeholder:text-[#4A625B]/50 transition-colors outline-none ${
                      matchedDemoAccount && password
                        ? 'border-[#16C784] bg-[#EFFAF4]/60 focus:bg-white focus:border-[#103F35]'
                        : 'border-[#D6EDE3] bg-[#EFFAF4]/40 focus:bg-white focus:border-[#103F35]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#4A625B] hover:text-[#103F35] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                ref={submitBtnRef}
                type="submit"
                disabled={submitting !== null}
                className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-sm py-2.5 px-4 shadow-xs transition-all disabled:opacity-60 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#16C784] focus:ring-offset-2"
              >
                {submitting && submitting === email.trim() ? (
                  'Signing in...'
                ) : (
                  <>
                    Continue to Diary
                    <ArrowRight className="w-4 h-4 text-[#16C784]" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* All Demo Accounts Click-to-Autofill Tray (Open by default, still minimizable) */}
          <div
            data-tour="login-demo-accounts"
            className="rounded-2xl bg-white/90 backdrop-blur-xs border border-[#D6EDE3] overflow-hidden transition-all shadow-xs"
          >
            <button
              type="button"
              onClick={() => setDemoTrayOpen((v) => !v)}
              aria-expanded={demoTrayOpen}
              className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#EFFAF4]/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFFAF4] border border-[#D6EDE3] text-[#0EA56B]">
                  <Users className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#103F35] truncate">
                    Demo sandbox accounts
                  </p>
                  <p className="text-[11px] text-[#4A625B] truncate">
                    {loadingDemo
                      ? 'Loading sandbox accounts...'
                      : `${agencies.length} agencies · ${accounts.length} accounts — click any row to auto-fill`}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-lg bg-[#EFFAF4] border border-[#D6EDE3] px-2.5 py-1 text-[11px] font-semibold text-[#103F35] shrink-0">
                {demoTrayOpen ? 'Minimize' : 'Show All'}
                {demoTrayOpen ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#4A625B]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#4A625B]" />
                )}
              </span>
            </button>

            {demoTrayOpen && (
              <div className="px-4 pb-4 pt-2.5 border-t border-[#E7F3ED] space-y-3 animate-fade-in">
                {loadingDemo ? (
                  <div className="h-40 rounded-xl bg-[#EFFAF4] animate-pulse" />
                ) : (
                  <>
                    {/* Agency Filter Pills (Defaults to All so every account is immediately visible) */}
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#EFFAF4] p-1 border border-[#D6EDE3]">
                      <button
                        type="button"
                        onClick={() => setSelectedAgencySlug('all')}
                        className={`flex-1 min-w-[72px] inline-flex items-center justify-center gap-1 rounded-lg py-1.5 px-2 text-[11px] font-semibold transition-all cursor-pointer ${
                          selectedAgencySlug === 'all'
                            ? 'bg-white text-[#103F35] shadow-xs'
                            : 'text-[#4A625B] hover:text-[#103F35]'
                        }`}
                      >
                        All ({accounts.length})
                      </button>
                      {agencies.map((agency) => {
                        const isActive = selectedAgencySlug === agency.slug;
                        return (
                          <button
                            key={agency.slug}
                            type="button"
                            onClick={() => setSelectedAgencySlug(agency.slug)}
                            className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-1 rounded-lg py-1.5 px-2 text-[11px] font-semibold transition-all cursor-pointer ${
                              isActive
                                ? 'bg-white text-[#103F35] shadow-xs'
                                : 'text-[#4A625B] hover:text-[#103F35]'
                            }`}
                          >
                            <Building2 className="w-3 h-3 text-[#0EA56B] shrink-0" />
                            <span className="truncate">{agency.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Grouped Account List — Click row to auto-fill, or click Sign in for 1-click entry */}
                    <div className="max-h-[300px] overflow-y-auto pr-0.5 space-y-3">
                      {visibleAgencies.map((agency) => (
                        <div key={agency.slug} className="space-y-1.5">
                          <div className="flex items-center justify-between px-1">
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.07em] text-[#4A625B]">
                              <Building2 className="w-3 h-3 text-[#0EA56B]" />
                              {agency.name}
                            </span>
                            <span className="font-mono-tabular text-[10px] text-[#4A625B]/70">
                              {agency.accounts.length} roles
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {agency.accounts.map((acc) => {
                              const meta = ROLE_META[acc.role];
                              const isLoading = submitting === acc.email;
                              const isFilled =
                                email.trim().toLowerCase() === acc.email.toLowerCase();

                              return (
                                <div
                                  key={acc.email}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`Fill credentials for ${acc.fullName}, ${meta.label} at ${acc.agencyName}`}
                                  onClick={() => fillDemoAccount(acc)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      fillDemoAccount(acc);
                                    }
                                  }}
                                  className={`group w-full flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${
                                    isFilled
                                      ? 'border-[#16C784] bg-[#EFFAF4]/80 ring-1 ring-[#16C784]/30'
                                      : 'border-[#E7F3ED] bg-white hover:border-[#16C784]/70 hover:bg-[#EFFAF4]/45'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold transition-colors ${
                                        isFilled
                                          ? 'bg-[#103F35] border-[#103F35] text-[#9BE9CA]'
                                          : 'bg-[#EFFAF4] border-[#D6EDE3] text-[#103F35] group-hover:bg-[#103F35] group-hover:text-[#9BE9CA]'
                                      }`}
                                    >
                                      {getInitials(acc.fullName)}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-semibold text-[#103F35] truncate">
                                          {acc.fullName}
                                        </span>
                                        <span
                                          className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold leading-none shrink-0 ${meta.pillClass}`}
                                        >
                                          {meta.label}
                                        </span>
                                        {isFilled && (
                                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0EA56B] shrink-0">
                                            <Check className="w-3 h-3" /> Filled
                                          </span>
                                        )}
                                      </div>
                                      <p className="font-mono-tabular text-[10.5px] text-[#4A625B] truncate mt-0.5">
                                        {acc.email}
                                      </p>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={submitting !== null}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      fillDemoAccount(acc, false);
                                      void performLogin(acc.email, demoPassword);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#EFFAF4] group-hover:bg-[#103F35] border border-[#D6EDE3] group-hover:border-[#103F35] px-2.5 py-1.5 text-[11px] font-semibold text-[#103F35] group-hover:text-white transition-colors shrink-0 disabled:opacity-60 cursor-pointer"
                                  >
                                    <span>{isLoading ? '...' : 'Sign in'}</span>
                                    {!isLoading && (
                                      <ArrowRight className="w-3 h-3 text-[#0EA56B] group-hover:text-[#16C784]" />
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-[11px] text-[#4A625B] text-center pt-0.5">
                      Click any row to fill email &amp; password automatically, or press{' '}
                      <strong className="text-[#103F35]">Sign in</strong> to enter directly.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      <DemoWalkthrough
        open={walkthroughOpen}
        steps={loginTourSteps}
        autoPlayDefault
        completeLabel="Sign In & Continue Tour"
        onClose={handleLoginWalkthroughClose}
      />
    </div>
  );
}
