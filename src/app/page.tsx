'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  MessageCircle,
  Zap,
  History,
  Braces,
  ArrowRight,
  ArrowDown,
  Check,
  Smartphone,
  Eye,
} from 'lucide-react';

/**
 * Marketing homepage — chat-first pitch.
 *
 * Design direction (unslop pass, 2026-10-31):
 * - Product: owners change their website by texting a request and confirming
 *   a preview; agencies get the headless CMS underneath.
 * - Character: plain-spoken, reassuring, quick.
 * - World: a café counter after close — phone in hand, the chalkboard menu.
 *   Warm dark neutrals, the brand orange as the only accent.
 * - Moment: the interactive WhatsApp→site sync simulator. Everything around it
 *   stays quiet.
 * - Signature: the pulse dot — a small orange dot that only marks things that
 *   are live (the wordmark, the sync, "updated just now").
 *
 * Deliberately dark-only. Motion is one short entrance on load plus the
 * simulator's own state changes, transform/opacity only, and nothing moves
 * under prefers-reduced-motion.
 */

/* Warm dark ramp — page, card, raised; three text roles; hairline. */
const C = {
  page: 'bg-[#0e0f11]',
  card: 'bg-[#16171a]',
  raised: 'bg-[#26282c]',
  t1: 'text-[#efe9de]',
  t2: 'text-[#a9adb3]',
  t3: 'text-[#8c9096]',
  line: 'border-[#efe9de]/[0.08]',
};

const FEATURES = [
  {
    icon: MessageCircle,
    title: 'Edit by texting',
    desc: '“Change the coffee price to €3.50” is the whole request. No dashboards, fields or tutorials, just describe the change the way you would to an employee.',
  },
  {
    icon: Eye,
    title: 'Preview before live',
    desc: 'Every request becomes a before and after card. Nothing touches your website until you tap Confirm.',
  },
  {
    icon: Zap,
    title: 'Live in seconds',
    desc: 'Confirmed changes appear on your site in about a second, with no rebuild, no deploy and no waiting for a developer.',
  },
  {
    icon: Smartphone,
    title: 'Or send it on WhatsApp',
    desc: 'Skip the browser. Send the change to your dedicated WhatsApp number and reply yes to the preview.',
  },
  {
    icon: History,
    title: 'A full paper trail',
    desc: 'Every change is logged with what changed, when, and the before and after, so “who changed this?” always has an answer.',
  },
  {
    icon: Braces,
    title: 'Headless API for IT teams',
    desc: 'The Agency plan keeps the full developer surface: REST and realtime API, custom content types and raw data access. Chat for owners, API for engineers.',
  },
];

const STEPS = [
  ['1', 'Say it', 'Type or WhatsApp what you want changed, in plain language. Any language.'],
  ['2', 'See it', 'You get an exact before and after preview. Nothing happens until you confirm it.'],
  ['3', 'It’s live', 'One tap and the change is on your website in seconds, with no rebuild, deploy or developer.'],
];

const PLANS = [
  {
    name: 'Starter',
    price: 'Free',
    period: 'for 3 months',
    tagline: 'Try it with your first project',
    features: ['1 website', 'Chat-based editing', 'Preview before live', 'Change history'],
    cta: 'Start free trial',
    highlight: false,
  },
  {
    name: 'Studio',
    price: '€100',
    period: 'per year',
    tagline: 'For growing businesses',
    features: [
      'Everything in Starter',
      'WhatsApp editing channel',
      '3 websites',
      'Staff accounts and roles',
      'Priority support',
    ],
    cta: 'Get Studio',
    highlight: true,
  },
  {
    name: 'Agency',
    price: '€230',
    period: 'per month',
    tagline: 'For teams and IT companies',
    features: [
      'Everything in Studio',
      'Unlimited websites',
      'Full headless API access',
      'Custom content types and e-commerce',
      'White-label panel',
    ],
    cta: 'Get Agency',
    highlight: false,
  },
];

/** The signature: marks something that is live, and nothing else. */
function PulseDot({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-brand ${className}`} />;
}

function Wordmark() {
  return (
    <span className={`inline-flex items-center gap-2 text-base font-semibold ${C.t1}`}>
      OMNI Pulse
      <PulseDot />
    </span>
  );
}

/* ── Interactive sync simulator ─────────────────────────────────────────── */

type SiteState = { price: string; hours: string; section: string };

const SITE_DEFAULTS: SiteState = { price: '€3.00', hours: '09:00 – 21:00', section: 'Specials' };

const SCENARIOS: {
  id: keyof SiteState;
  chip: string;
  msg: string;
  field: string;
  page: string;
  before: string;
  after: string;
}[] = [
  {
    id: 'price',
    chip: '“Coffee is €3.50 now”',
    msg: 'Change the coffee price to €3.50',
    field: 'Cappuccino',
    page: 'Menu page',
    before: '€3.00',
    after: '€3.50',
  },
  {
    id: 'hours',
    chip: '“Sunday we open at 10”',
    msg: 'Change Sunday hours to 10:00 – 22:00',
    field: 'Opening hours · Sunday',
    page: 'Contact page',
    before: '09:00 – 21:00',
    after: '10:00 – 22:00',
  },
  {
    id: 'section',
    chip: '“Rename Specials”',
    msg: 'Rename the Specials section to “Chef’s Picks”',
    field: 'Section title',
    page: 'Menu page',
    before: 'Specials',
    after: 'Chef’s Picks',
  },
];

type Phase = 'idle' | 'sent' | 'typing' | 'preview' | 'confirmed';

/** Shared enter/leave for chat bubbles: fade and a short rise. */
const bubble = 'transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]';

/**
 * The centerpiece: a working model of the WhatsApp→CMS loop. Click a
 * suggested edit (or let it auto-play), watch the preview card arrive,
 * press Confirm yourself, and see the mini website update through the
 * sync pulse. State machine + CSS transitions — transform/opacity only.
 */
function SyncSimulator() {
  const [scenario, setScenario] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [site, setSite] = useState<SiteState>(SITE_DEFAULTS);
  const [flash, setFlash] = useState<keyof SiteState | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const auto = useRef(true);
  // run → confirm → run is circular; run reaches confirm through this ref.
  const confirmRef = useRef<(idx: number) => void>(() => {});
  const s = SCENARIOS[scenario];

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  /** Play a scenario up to the preview card, then wait for Confirm. */
  const run = useCallback((idx: number) => {
    clearTimers();
    setScenario(idx);
    setPhase('sent');
    later(() => setPhase('typing'), 650);
    later(() => setPhase('preview'), 1750);
    // Auto mode presses Confirm for you; a human gets to press it.
    if (auto.current) later(() => confirmRef.current(idx), 3600);
  }, []);

  const confirm = useCallback((idx: number) => {
    const sc = SCENARIOS[idx];
    setPhase('confirmed');
    later(() => {
      setSite((prev) => ({ ...prev, [sc.id]: sc.after }));
      setFlash(sc.id);
    }, 550);
    later(() => setFlash(null), 2400);
    later(() => {
      setPhase('idle');
      if (auto.current) {
        const next = (idx + 1) % SCENARIOS.length;
        // A full lap resets the mini site so the loop reads fresh each time.
        if (next === 0) setSite(SITE_DEFAULTS);
        later(() => run(next), 900);
      }
    }, 2600);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    confirmRef.current = confirm;
  }, [confirm]);

  /** Any human interaction ends autopilot — the demo is theirs now. */
  const takeOver = (idx: number) => {
    auto.current = false;
    run(idx);
  };

  useEffect(() => {
    later(() => {
      if (auto.current) run(0);
    }, 1100);
    return clearTimers;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const busy = phase !== 'idle';

  return (
    <div className="sim relative">
      {/* Suggested edits — the interactive entry point */}
      <div className="mb-4 flex flex-wrap gap-2" aria-label="Try an edit">
        {SCENARIOS.map((sc, i) => (
          <button
            key={sc.id}
            onClick={() => takeOver(i)}
            className={`h-8 rounded-full border px-3 text-xs transition-colors duration-150 ${
              scenario === i && busy
                ? 'border-brand/50 bg-brand/10 text-brand'
                : `${C.line} ${C.card} ${C.t2} hover:border-[#efe9de]/20 hover:text-[#efe9de]`
            }`}
          >
            {sc.chip}
          </button>
        ))}
      </div>

      <div className="grid items-stretch gap-0 lg:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1fr)]">
        {/* Phone — WhatsApp side */}
        <div className={`rounded-[20px] border ${C.line} ${C.card} p-3 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.6)]`}>
          <div className={`mb-3 flex items-center gap-2 border-b ${C.line} px-1 pb-3`}>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#25d366]/15 text-[#25d366]">
              <Smartphone className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div className="leading-tight">
              <p className={`text-sm font-medium ${C.t1}`}>OMNI Pulse</p>
              <p className={`text-xs ${C.t3}`}>WhatsApp · your dedicated number</p>
            </div>
            <span className="ml-auto flex items-center gap-1.5 text-xs text-[#25d366]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#25d366]" /> online
            </span>
          </div>

          <div className="min-h-72 space-y-3 px-1 pb-1">
            {/* user message */}
            <div
              className={`flex justify-end ${bubble} ${
                phase === 'idle' ? 'translate-y-2 opacity-0' : 'translate-y-0 opacity-100'
              }`}
            >
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#005c4b] px-3 py-2 text-sm text-[#efe9de]">
                {s.msg}
              </div>
            </div>

            {/* typing dots */}
            <div
              className={`flex justify-start transition-opacity duration-200 ${
                phase === 'typing' ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div className={`flex gap-1 rounded-2xl rounded-bl-md ${C.raised} px-3 py-3`}>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1 w-1 animate-pulse rounded-full bg-[#8c9096]"
                    style={{ animationDelay: `${i * 160}ms` }}
                  />
                ))}
              </div>
            </div>

            {/* preview card — the product's core promise */}
            <div
              className={`space-y-2 rounded-2xl border border-brand/30 bg-brand/[0.06] p-3 ${bubble} ${
                phase === 'preview' || phase === 'confirmed'
                  ? 'translate-y-0 opacity-100'
                  : 'pointer-events-none translate-y-2 opacity-0'
              }`}
            >
              <p className="text-xs font-medium text-brand">Preview, not live yet</p>
              <p className={`text-xs ${C.t3}`}>
                {s.field} · {s.page}
              </p>
              <div className="rounded-xl bg-[#e5484d]/10 px-3 py-2 text-sm text-[#e5484d] line-through">
                {s.before}
              </div>
              <div className="rounded-xl bg-[#4cc38a]/10 px-3 py-2 text-sm text-[#4cc38a]">{s.after}</div>
              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => {
                    auto.current = false;
                    clearTimers();
                    confirm(scenario);
                  }}
                  disabled={phase !== 'preview'}
                  className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand text-xs font-medium text-[#0e0f11] transition-[background-color,transform] duration-150 hover:bg-brand-hover active:scale-[0.98] disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2} /> Confirm
                </button>
                <button
                  onClick={() => {
                    auto.current = false;
                    clearTimers();
                    setPhase('idle');
                  }}
                  disabled={phase !== 'preview'}
                  className={`h-8 rounded-xl border ${C.line} px-3 text-xs ${C.t2} transition-colors duration-150 hover:text-[#efe9de] disabled:opacity-60`}
                >
                  Cancel
                </button>
              </div>
            </div>

            {/* confirmation */}
            <div
              className={`flex justify-start ${bubble} ${
                phase === 'confirmed' ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
              }`}
            >
              <div className={`flex items-center gap-2 rounded-2xl rounded-bl-md ${C.raised} px-3 py-2 text-sm ${C.t1}`}>
                <PulseDot /> Live on your site
              </div>
            </div>
          </div>
        </div>

        {/* Sync track (desktop) */}
        <div className="relative hidden items-center justify-center lg:flex" aria-hidden>
          <div className="relative h-px w-full max-w-32 bg-[#efe9de]/10">
            <span
              className={`absolute -top-[3px] left-0 h-[7px] w-[7px] rounded-full bg-brand ${
                phase === 'confirmed' ? 'sim-dot-travel' : 'opacity-0'
              }`}
            />
          </div>
          <span className={`absolute top-[calc(50%+12px)] text-xs ${C.t3}`}>Realtime sync</span>
        </div>
        <div className="flex items-center justify-center py-3 lg:hidden" aria-hidden>
          <ArrowDown
            className={`h-4 w-4 transition-colors duration-150 ${phase === 'confirmed' ? 'text-brand' : 'text-[#8c9096]'}`}
            strokeWidth={1.5}
          />
        </div>

        {/* Mini website */}
        <div className={`overflow-hidden rounded-[20px] border ${C.line} ${C.card} shadow-[0_24px_48px_-24px_rgba(0,0,0,0.6)]`}>
          <div className={`flex h-10 items-center gap-1.5 border-b ${C.line} px-4`}>
            <span className="h-2 w-2 rounded-full bg-[#efe9de]/15" />
            <span className="h-2 w-2 rounded-full bg-[#efe9de]/15" />
            <span className="h-2 w-2 rounded-full bg-[#efe9de]/15" />
            <span className={`ml-2 rounded-lg ${C.raised} px-2 py-0.5 font-mono text-[11px] ${C.t3}`}>torre-cafe.com</span>
            <span
              className={`ml-auto flex items-center gap-1.5 text-xs ${C.t2} transition-opacity duration-300 ${
                flash ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <PulseDot /> updated just now
            </span>
          </div>

          <div className="space-y-4 p-5">
            <div>
              <p className={`text-xs ${C.t3}`}>Torre Café</p>
              <p
                className={`mt-1 text-lg font-medium transition-colors duration-500 ${
                  flash === 'section' ? 'text-brand' : C.t1
                }`}
              >
                {site.section}
              </p>
            </div>

            <div
              className={`flex items-baseline justify-between rounded-xl border px-4 py-3 transition-colors duration-500 ${
                flash === 'price' ? 'border-brand/40 bg-brand/[0.06]' : `${C.line} bg-[#efe9de]/[0.02]`
              }`}
            >
              <div>
                <p className={`text-sm font-medium ${C.t1}`}>Cappuccino</p>
                <p className={`text-xs ${C.t3}`}>double shot · oat milk +€0.40</p>
              </div>
              <p
                className={`font-mono text-sm tabular-nums transition-colors duration-500 ${
                  flash === 'price' ? 'text-brand' : C.t2
                }`}
              >
                {site.price}
              </p>
            </div>

            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-3 transition-colors duration-500 ${
                flash === 'hours' ? 'border-brand/40 bg-brand/[0.06]' : `${C.line} bg-[#efe9de]/[0.02]`
              }`}
            >
              <p className={`text-sm ${C.t1}`}>Sunday</p>
              <p
                className={`font-mono text-xs tabular-nums transition-colors duration-500 ${
                  flash === 'hours' ? 'text-brand' : C.t2
                }`}
              >
                {site.hours}
              </p>
            </div>

            <p className={`pt-1 text-xs leading-relaxed ${C.t3}`}>
              A model of your site. Confirmed changes arrive through the same realtime sync your
              visitors see.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Page ───────────────────────────────────────────────────────────────── */

const eyebrow = `mb-3 text-sm ${C.t3}`;
const h2 = `text-balance text-[clamp(1.75rem,3.5vw,2.5rem)] font-medium leading-[1.1] tracking-[-0.02em] ${C.t1}`;
/** Stagger for the one entrance on load. */
const enter = (i: number) => ({ animationDelay: `${i * 50}ms` });
const btnPrimary =
  'inline-flex h-12 items-center justify-center gap-2 rounded-[10px] bg-brand px-6 font-medium text-[#0e0f11] transition-[background-color,transform] duration-150 hover:bg-brand-hover active:scale-[0.98]';

export default function LandingPage() {
  return (
    <div className={`min-h-screen overflow-x-hidden ${C.page} ${C.t1}`}>
      {/* ── Nav ── */}
      <nav className={`fixed inset-x-0 top-0 z-50 border-b ${C.line} bg-[#0e0f11]/85 backdrop-blur-md`}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Wordmark />
          <div className="flex items-center gap-4">
            <Link href="/login" className={`text-sm ${C.t2} transition-colors duration-150 hover:text-[#efe9de]`}>
              Log in
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center rounded-xl bg-[#efe9de] px-4 text-sm font-medium text-[#0e0f11] transition-colors duration-150 hover:bg-white"
            >
              Get started
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <header className="relative px-6 pb-24 pt-28 md:pt-40">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <p style={enter(0)} className={`hero-in mb-6 text-sm ${C.t3}`}>A headless CMS you can edit from WhatsApp</p>
            <h1 style={enter(1)} className="hero-in text-balance text-[clamp(2.5rem,6.5vw,4.5rem)] font-medium leading-[1.04] tracking-[-0.03em]">
              Tell your website what to change
            </h1>
            <p style={enter(2)} className={`hero-in mt-6 max-w-xl text-lg leading-relaxed ${C.t2}`}>
              Owners text a WhatsApp number and confirm a preview. Agencies get the full headless
              CMS underneath, with the API, realtime sync and an AI copilot.
            </p>
            <div style={enter(3)} className="hero-in mt-10 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
              <Link href="/register" className={btnPrimary}>
                Try it free for 3 months
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <a
                href="#how"
                className={`inline-flex h-12 items-center justify-center rounded-[10px] border ${C.line} ${C.card} px-6 font-medium ${C.t1} transition-colors duration-150 hover:border-[#efe9de]/20`}
              >
                See how it works
              </a>
            </div>
          </div>

          {/* The centerpiece */}
          <div style={enter(4)} className="hero-in mt-16 md:mt-20">
            <p className={`mb-3 text-sm ${C.t3}`}>Try it: pick an edit, then press Confirm</p>
            <SyncSimulator />
          </div>
        </div>
      </header>

      {/* ── Features ── */}
      <section className={`border-t ${C.line} px-6 py-24`}>
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 max-w-2xl">
            <p className={eyebrow}>How you’ll use it</p>
            <h2 className={h2}>Change your site the way you’d ask a colleague</h2>
          </div>

          <div className={`grid border-l border-t ${C.line} sm:grid-cols-2 lg:grid-cols-3`}>
            {FEATURES.map((f) => (
              <div key={f.title} className={`border-b border-r ${C.line} p-8`}>
                <f.icon className={`mb-4 h-[18px] w-[18px] ${C.t3}`} strokeWidth={1.5} />
                <h3 className={`mb-2 text-[15px] font-medium ${C.t1}`}>{f.title}</h3>
                <p className={`text-sm leading-relaxed ${C.t2}`}>{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── WhatsApp callout — asymmetric split ── */}
      <section className={`border-t ${C.line} px-6 py-24`}>
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className={eyebrow}>On WhatsApp</p>
            <h2 className={h2}>Skip the website and send the change as a message</h2>
            <p className={`mt-5 max-w-lg leading-relaxed ${C.t2}`}>
              Send “change our Sunday hours to 10–22” to your dedicated number. The same before and
              after preview comes back as a message. Reply yes and it’s live.
            </p>
            <p className={`mt-4 text-sm ${C.t3}`}>Included in Studio and Agency</p>
          </div>
          <div className={`space-y-2 rounded-[20px] border ${C.line} ${C.card} p-4`}>
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#005c4b] px-4 py-2 text-sm text-[#efe9de]">
              change our sunday hours to 10–22
            </div>
            <div className={`max-w-[85%] rounded-2xl rounded-bl-md ${C.raised} px-4 py-2 text-sm ${C.t2}`}>
              Here’s the preview: <span className="text-[#e5484d] line-through">09–21</span>{' '}
              <span className="text-[#4cc38a]">10–22</span>. Reply <span className={C.t1}>yes</span> to publish.
            </div>
            <div className="ml-auto w-fit rounded-2xl rounded-br-md bg-[#005c4b] px-4 py-2 text-sm text-[#efe9de]">
              yes
            </div>
            <div className={`flex max-w-[85%] items-center gap-2 rounded-2xl rounded-bl-md ${C.raised} px-4 py-2 text-sm ${C.t2}`}>
              <PulseDot /> Live. Logged at 18:42, and you can roll it back anytime.
            </div>
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how" className={`scroll-mt-16 border-t ${C.line} px-6 py-24`}>
        <div className="mx-auto max-w-6xl">
          <div className="mb-12">
            <p className={eyebrow}>How it works</p>
            <h2 className={h2}>Three steps from request to live site</h2>
          </div>
          <div className={`divide-y border-y ${C.line} divide-[#efe9de]/[0.08]`}>
            {STEPS.map(([n, t, d]) => (
              <div key={n} className="grid items-baseline gap-2 py-8 sm:grid-cols-[6rem_12rem_1fr] sm:gap-4">
                <span className={`font-mono text-sm tabular-nums ${C.t3}`}>Step {n}</span>
                <h3 className={`text-xl font-medium ${C.t1}`}>{t}</h3>
                <p className={`leading-relaxed ${C.t2}`}>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section className={`border-t ${C.line} px-6 py-24`}>
        <div className="mx-auto max-w-6xl">
          <div className="mb-12 max-w-2xl">
            <p className={eyebrow}>Pricing</p>
            <h2 className={h2}>Three plans, starting free</h2>
            <p className={`mt-3 text-sm ${C.t2}`}>
              Card payments through Stripe are coming soon. You can start the free 3-month trial today.
            </p>
          </div>

          <div className={`grid gap-px overflow-hidden rounded-2xl border ${C.line} bg-[#efe9de]/[0.08] md:grid-cols-3`}>
            {PLANS.map((p) => (
              <div key={p.name} className={`flex flex-col p-8 ${p.highlight ? C.card : C.page}`}>
                <div className="mb-1 flex items-center justify-between">
                  <h3 className={`text-lg font-medium ${C.t1}`}>{p.name}</h3>
                  {p.highlight && <span className={`text-xs ${C.t3}`}>Most popular</span>}
                </div>
                <p className={`text-sm ${C.t3}`}>{p.tagline}</p>
                <div className="mb-8 mt-6 flex items-baseline gap-2">
                  <span className={`text-4xl font-medium leading-none tabular-nums tracking-[-0.02em] ${C.t1}`}>
                    {p.price}
                  </span>
                  <span className={`text-sm ${C.t3}`}>{p.period}</span>
                </div>
                <ul className="mb-8 flex-1 space-y-3">
                  {p.features.map((f) => (
                    <li key={f} className={`flex items-start gap-2 text-sm ${C.t2}`}>
                      <Check className={`mt-0.5 h-4 w-4 shrink-0 ${C.t3}`} strokeWidth={1.5} /> {f}
                    </li>
                  ))}
                </ul>
                <Link
                  href="/register"
                  className={`flex h-11 items-center justify-center rounded-[10px] px-5 text-sm font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] ${
                    p.highlight
                      ? 'bg-brand text-[#0e0f11] hover:bg-brand-hover'
                      : `border ${C.line} ${C.t1} hover:border-[#efe9de]/20`
                  }`}
                >
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Final CTA ── */}
      <section className={`border-t ${C.line} px-6 py-32`}>
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <h2 className={`text-balance text-[clamp(2.25rem,5vw,3.5rem)] font-medium leading-[1.06] tracking-[-0.03em] ${C.t1}`}>
            Nothing goes live without your yes
          </h2>
          <p className={`mt-6 max-w-xl text-balance text-lg leading-relaxed ${C.t2}`}>
            Every change is previewed, confirmed by you and logged, so your website stays as safe as
            it is easy to change.
          </p>
          <Link href="/register" className={`${btnPrimary} mt-10`}>
            Create your free workspace
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>
      </section>

      <footer className={`border-t ${C.line} px-6 py-10`}>
        <div className={`mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm ${C.t3} sm:flex-row`}>
          <Wordmark />
          <span>© {new Date().getFullYear()} KIQA DEV. All rights reserved.</span>
        </div>
      </footer>

      {/* Hero entrance + sync dot travel — transform/opacity only. */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes sim-travel {
          0% { transform: translateX(0); opacity: 0; }
          12% { opacity: 1; }
          88% { opacity: 1; }
          100% { transform: translateX(8rem); opacity: 0; }
        }
        @keyframes hero-in {
          from { transform: translateY(10px); opacity: 0; }
        }
        .hero-in { animation: hero-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .sim-dot-travel { animation: sim-travel 0.9s cubic-bezier(0.22, 1, 0.36, 1) both; }
        @media (prefers-reduced-motion: reduce) {
          .hero-in { animation: none; }
          .sim-dot-travel { animation: none; opacity: 1; transform: translateX(8rem); }
        }
      `,
        }}
      />
    </div>
  );
}
