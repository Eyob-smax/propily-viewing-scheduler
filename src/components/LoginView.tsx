'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Info,
  Lock,
  MapPin,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { PropilyLogo } from '@/components/PropilyLogo';
import { getLondonNowInfo } from '@/lib/calendar-dates';
import {
  ApiClientError,
  apiFetch,
  type DemoAccount,
  type SessionUser,
  type UserRole,
} from '@/lib/client-api';

interface DemoAccountsResponse {
  accounts: DemoAccount[];
  demoPassword: string;
}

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
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [demoPassword, setDemoPassword] = useState('PropilyDemo2026!');
  const [loadingDemo, setLoadingDemo] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Minimizable panels so users see the clean original product first
  const [demoTrayOpen, setDemoTrayOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [selectedAgencySlug, setSelectedAgencySlug] = useState<string>('');
  const [copiedPwd, setCopiedPwd] = useState(false);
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
        if (res.accounts[0]?.agencySlug) {
          setSelectedAgencySlug(res.accounts[0].agencySlug);
        }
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
    return Array.from(map.values());
  }, [accounts]);

  const activeAgency = useMemo(() => {
    return agencies.find((a) => a.slug === selectedAgencySlug) ?? agencies[0] ?? null;
  }, [agencies, selectedAgencySlug]);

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

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(demoPassword);
      setCopiedPwd(true);
      setTimeout(() => setCopiedPwd(false), 1800);
    } catch {
      // Clipboard unavailable in insecure contexts
    }
  }

  return (
    <div className="min-h-screen bg-[#EFFAF4] text-[#103F35] flex flex-col lg:flex-row">
      {/* Left Brand Showcase — Clean, authentic Propily editorial canvas */}
      <aside className="relative lg:w-[46%] xl:w-[44%] bg-[#103F35] text-white overflow-hidden flex flex-col justify-between px-7 py-8 sm:px-11 lg:px-14 lg:py-12">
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

      {/* Right Sign-In Surface — Authentic sign-in first, minimizable demo workspace switcher */}
      <main className="flex-1 flex flex-col items-center justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="w-full max-w-[440px] space-y-5">
          {/* Primary Sign-In Card */}
          <div className="rounded-3xl bg-white border border-[#D6EDE3] p-7 sm:p-8 shadow-[0_12px_40px_-18px_rgba(16,63,53,0.16)]">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#103F35]">
                Sign in to your agency
              </h2>
              <p className="mt-1.5 text-sm text-[#4A625B]">
                Enter your agency email and password to open your live viewing diary.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-4">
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
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@agency.co.uk"
                  className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/40 focus:bg-white focus:border-[#103F35] px-3.5 py-2.5 text-sm text-[#103F35] placeholder:text-[#4A625B]/50 transition-colors outline-none"
                />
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
                    className="w-full rounded-xl border border-[#D6EDE3] bg-[#EFFAF4]/40 focus:bg-white focus:border-[#103F35] pl-3.5 pr-10 py-2.5 text-sm text-[#103F35] placeholder:text-[#4A625B]/50 transition-colors outline-none"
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
                type="submit"
                disabled={submitting !== null}
                className="w-full mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#103F35] hover:bg-[#0B2E27] text-white font-semibold text-sm py-3 px-4 shadow-xs transition-all disabled:opacity-60 cursor-pointer"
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

          {/* Minimizable Sandbox / Demo Accounts Tray (Starts minimized so screen stays clean!) */}
          <div className="rounded-2xl bg-white/80 backdrop-blur-xs border border-[#D6EDE3] overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => setDemoTrayOpen((v) => !v)}
              aria-expanded={demoTrayOpen}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#EFFAF4]/60 transition-colors cursor-pointer"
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
                    {demoTrayOpen
                      ? 'Pick any synthetic role to sign in immediately'
                      : '2 agencies · 6 roles (Admin, Agent, Landlord)'}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-lg bg-[#EFFAF4] border border-[#D6EDE3] px-2.5 py-1 text-[11px] font-semibold text-[#103F35] shrink-0">
                {demoTrayOpen ? 'Minimize' : 'Quick Access'}
                {demoTrayOpen ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#4A625B]" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#4A625B]" />
                )}
              </span>
            </button>

            {demoTrayOpen && (
              <div className="px-5 pb-5 pt-2 border-t border-[#E7F3ED] space-y-3.5 animate-fade-in">
                {/* Agency Segmented Tabs */}
                {loadingDemo ? (
                  <div className="h-32 rounded-xl bg-[#EFFAF4] animate-pulse" />
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#EFFAF4] p-1 border border-[#D6EDE3]">
                      {agencies.map((agency) => {
                        const isActive = activeAgency?.slug === agency.slug;
                        return (
                          <button
                            key={agency.slug}
                            type="button"
                            onClick={() => setSelectedAgencySlug(agency.slug)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2.5 text-xs font-semibold transition-all cursor-pointer ${
                              isActive
                                ? 'bg-white text-[#103F35] shadow-xs'
                                : 'text-[#4A625B] hover:text-[#103F35]'
                            }`}
                          >
                            <Building2 className="w-3.5 h-3.5 text-[#0EA56B]" />
                            <span className="truncate">{agency.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Account rows for selected agency */}
                    <div className="space-y-2">
                      {activeAgency?.accounts.map((acc) => {
                        const meta = ROLE_META[acc.role];
                        const isLoading = submitting === acc.email;
                        return (
                          <button
                            key={acc.email}
                            type="button"
                            disabled={submitting !== null}
                            onClick={() => void performLogin(acc.email, demoPassword)}
                            className="group w-full flex items-center justify-between gap-3 rounded-xl border border-[#E7F3ED] bg-white hover:border-[#16C784] hover:bg-[#EFFAF4]/50 px-3 py-2.5 text-left transition-all disabled:opacity-60 cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFFAF4] border border-[#D6EDE3] text-[11px] font-bold text-[#103F35] group-hover:bg-[#103F35] group-hover:text-[#9BE9CA] transition-colors">
                                {getInitials(acc.fullName)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-[#103F35] truncate">
                                    {isLoading ? 'Signing in...' : acc.fullName}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none ${meta.pillClass}`}
                                  >
                                    {meta.label}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#4A625B] truncate mt-0.5">
                                  {meta.scope}
                                </p>
                              </div>
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-[#4A625B]/50 group-hover:text-[#103F35] group-hover:translate-x-0.5 transition-all shrink-0" />
                          </button>
                        );
                      })}
                    </div>

                    {/* Shared demo password pill */}
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#EFFAF4]/70 border border-[#E7F3ED] px-3 py-2 text-[11px] text-[#4A625B]">
                      <span>
                        Shared password:{' '}
                        <code className="font-mono-tabular font-semibold text-[#103F35]">
                          {demoPassword}
                        </code>
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyPassword()}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0EA56B] hover:text-[#103F35] cursor-pointer"
                      >
                        {copiedPwd ? (
                          <>
                            <Check className="w-3 h-3" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
