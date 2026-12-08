'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CalendarCheck2,
  Clock,
  KeyRound,
  Lock,
  Radio,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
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

const ROLE_META: Record<UserRole, { label: string; subtitle: string; badgeClass: string }> = {
  agency_admin: {
    label: 'Agency Admin',
    subtitle: 'Full agency diary, properties & audit log',
    badgeClass: 'bg-[#0F382B] text-white',
  },
  agent: {
    label: 'Agent',
    subtitle: 'Own diary only + agency property booking',
    badgeClass: 'bg-emerald-100 text-emerald-900',
  },
  landlord: {
    label: 'Landlord',
    subtitle: 'Read-only access to own properties',
    badgeClass: 'bg-slate-100 text-slate-700',
  },
};

export function LoginView() {
  const router = useRouter();
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [demoPassword, setDemoPassword] = useState('PropilyDemo2026!');
  const [loadingDemo, setLoadingDemo] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submittingEmail, setSubmittingEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<DemoAccountsResponse>('/api/auth/demo-accounts')
      .then((res) => {
        if (!active) return;
        setAccounts(res.accounts);
        if (res.demoPassword) setDemoPassword(res.demoPassword);
      })
      .catch(() => {
        // Manual login still works even if demo list fails
      })
      .finally(() => {
        if (active) setLoadingDemo(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const groupedByAgency = useMemo(() => {
    const map = new Map<string, { agencyName: string; accounts: DemoAccount[] }>();
    for (const acc of accounts) {
      const existing = map.get(acc.agencySlug);
      if (existing) {
        existing.accounts.push(acc);
      } else {
        map.set(acc.agencySlug, { agencyName: acc.agencyName, accounts: [acc] });
      }
    }
    return Array.from(map.entries());
  }, [accounts]);

  async function performLogin(loginEmail: string, loginPassword: string) {
    setErrorMsg(null);
    setSubmittingEmail(loginEmail);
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
        setErrorMsg('Could not sign in. Please try again.');
      }
      setSubmittingEmail(null);
    }
  }

  function handleManualSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void performLogin(email.trim(), password);
  }

  return (
    <div className="min-h-screen bg-[#F4FAF7] text-[#0F382B] flex flex-col lg:flex-row">
      {/* Left Brand & Architecture Summary Panel */}
      <aside className="lg:w-[44%] bg-[#0F382B] text-white px-6 py-8 sm:px-10 lg:px-12 lg:py-12 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#1ED788]/15 border border-[#1ED788]/30 px-3 py-1 text-xs font-semibold tracking-wide text-[#1ED788] uppercase">
            <CalendarCheck2 className="w-3.5 h-3.5" />
            Propily Viewing Scheduler
          </div>

          <h1 className="mt-5 text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
            Zero double bookings.
            <span className="block text-[#1ED788] mt-1">Zero data leaks.</span>
          </h1>

          <p className="mt-4 text-sm sm:text-base text-emerald-100/85 max-w-md leading-relaxed">
            Multi-tenant property viewing diary backed by PostgreSQL Row-Level Security, GiST
            exclusion constraints, real-time SSE sync, and UK DST-safe scheduling.
          </p>

          <dl className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4 text-sm">
            <div className="flex items-start gap-3 rounded-xl bg-white/5 border border-white/10 p-3.5">
              <ShieldCheck className="w-5 h-5 text-[#1ED788] shrink-0 mt-0.5" />
              <div>
                <dt className="font-semibold text-white">Database-Enforced Isolation</dt>
                <dd className="text-emerald-100/75 text-xs mt-0.5">
                  FORCE ROW LEVEL SECURITY across agencies, agent diaries &amp; landlords.
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-white/5 border border-white/10 p-3.5">
              <Lock className="w-5 h-5 text-[#1ED788] shrink-0 mt-0.5" />
              <div>
                <dt className="font-semibold text-white">Atomic Slot Locking</dt>
                <dd className="text-emerald-100/75 text-xs mt-0.5">
                  btree_gist constraints ensure 20 simultaneous clicks leave 1 winner.
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-white/5 border border-white/10 p-3.5">
              <Radio className="w-5 h-5 text-[#1ED788] shrink-0 mt-0.5" />
              <div>
                <dt className="font-semibold text-white">Live Calendar &amp; Travel Gaps</dt>
                <dd className="text-emerald-100/75 text-xs mt-0.5">
                  Instant multi-window SSE updates + top-3 route-aware suggestions.
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-white/5 border border-white/10 p-3.5">
              <Clock className="w-5 h-5 text-[#1ED788] shrink-0 mt-0.5" />
              <div>
                <dt className="font-semibold text-white">UK Clock-Change Safe</dt>
                <dd className="text-emerald-100/75 text-xs mt-0.5">
                  UTC instants rendered accurately across GMT &amp; BST transitions.
                </dd>
              </div>
            </div>
          </dl>
        </div>

        <p className="mt-8 text-xs text-emerald-200/70">
          Synthetic demo environment · Two agencies pre-seeded (Kensington &amp; Co, Camden Estates)
        </p>
      </aside>

      {/* Right Login & One-Click Demo Switcher */}
      <main className="flex-1 px-5 py-8 sm:px-10 lg:px-14 lg:py-12 flex items-center justify-center">
        <div className="w-full max-w-2xl space-y-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#0F382B]">
              Sign in to a Demo Agency
            </h2>
            <p className="mt-1 text-sm text-[#0F382B]/70">
              Pick any role below for instant 1-click sign-in, or enter credentials manually.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {errorMsg}
            </div>
          )}

          {/* One-Click Demo Switcher */}
          <section aria-label="One-click demo logins" className="space-y-4">
            {loadingDemo ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="h-48 rounded-2xl bg-white border border-[#DCEAE3] animate-pulse" />
                <div className="h-48 rounded-2xl bg-white border border-[#DCEAE3] animate-pulse" />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groupedByAgency.map(([slug, group]) => (
                  <div
                    key={slug}
                    className="rounded-2xl bg-white border border-[#DCEAE3] p-4 shadow-xs"
                  >
                    <div className="flex items-center gap-2 pb-3 mb-3 border-b border-[#DCEAE3]">
                      <Building2 className="w-4 h-4 text-[#0D9B5E]" />
                      <h3 className="font-semibold text-sm text-[#0F382B]">{group.agencyName}</h3>
                    </div>
                    <div className="space-y-2">
                      {group.accounts.map((acc) => {
                        const meta = ROLE_META[acc.role];
                        const isLoading = submittingEmail === acc.email;
                        return (
                          <button
                            key={acc.email}
                            type="button"
                            disabled={submittingEmail !== null}
                            onClick={() => void performLogin(acc.email, demoPassword)}
                            className="w-full text-left rounded-xl border border-[#DCEAE3] bg-[#F4FAF7]/60 hover:bg-[#F4FAF7] hover:border-[#0D9B5E] px-3 py-2.5 transition-colors disabled:opacity-60 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-[#0F382B] flex items-center gap-1.5">
                                <UserCheck className="w-3.5 h-3.5 text-[#0D9B5E]" />
                                {isLoading ? 'Signing in...' : acc.fullName}
                              </span>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#0F382B]/70 mt-1">{meta.subtitle}</p>
                            <p className="text-[11px] font-mono text-[#0F382B]/55 mt-0.5 truncate">
                              {acc.email}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Manual Credentials Form */}
          <form
            onSubmit={handleManualSubmit}
            className="rounded-2xl bg-white border border-[#DCEAE3] p-5 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F382B] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0D9B5E]" />
                Manual Sign In
              </h3>
              <span className="text-xs text-[#0F382B]/60 font-mono">
                Demo password: {demoPassword}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-[#0F382B]/80 mb-1"
                >
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="olivia.hart@kensington-demo.co.uk"
                  className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2 text-sm text-[#0F382B]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-[#0F382B]/80 mb-1"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-xl border border-[#DCEAE3] bg-white px-3 py-2 text-sm text-[#0F382B]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingEmail !== null}
              className="w-full sm:w-auto rounded-xl bg-[#0F382B] hover:bg-[#164B3A] text-white font-semibold text-sm px-5 py-2.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submittingEmail === email && email ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
