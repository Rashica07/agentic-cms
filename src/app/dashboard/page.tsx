'use client';

import { usePages } from '@/hooks/usePages';
import { useMedia } from '@/hooks/useMedia';
import { useApiStatus } from '@/hooks/useApiStatus';
import { useStats } from '@/hooks/useStats';
import { useContentStats } from '@/hooks/useContentStats';
import { useAuditLogs, type AuditAction, type AuditLogEntry } from '@/hooks/useAuditLogs';
import { usePlan } from '@/hooks/usePlan';
import { useEnabledModules, type ModuleKey } from '@/hooks/useModules';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  FileText,
  Image as ImageIcon,
  Settings,
  Paintbrush,
  Check,
  Plus,
  Layers,
  Database,
  FolderTree,
  SearchCheck,
  FormInput,
  AlignLeft,
  LineChart,
  Sparkles,
  Webhook,
  KeyRound,
  Users,
  ArrowRightLeft,
  CalendarCheck,
  Contact,
  Mail,
  Lock,
  Edit,
  Trash2,
  Archive,
  RotateCcw,
  LogIn,
  UserPlus,
  UserCheck,
  ChevronRight,
} from 'lucide-react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { hasFeature, PLAN_LABEL, type FeatureKey } from '@/lib/plan';

// ─── STATUS ────────────────────────────────────────────────────────────────────

const STATUS_CHIP: Record<string, string> = {
  published: 'bg-[#4cc38a]/15 text-[#2f9e6a] dark:text-[#4cc38a]',
  draft: 'bg-neutral-500/15 text-neutral-400',
  in_review: 'bg-[#e5b45a]/15 text-[#b8851f] dark:text-[#e5b45a]',
  scheduled: 'bg-[#6cb4f0]/15 text-[#3a86c4] dark:text-[#6cb4f0]',
  archived: 'bg-neutral-500/10 text-neutral-500',
};

function StatusBadge({ status }: { status: string }) {
  const label = status.replace('_', ' ');
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium', STATUS_CHIP[status] ?? STATUS_CHIP.archived)}>
      {label.charAt(0).toUpperCase() + label.slice(1)}
    </span>
  );
}

// ─── MODULE GRID ───────────────────────────────────────────────────────────────

type ModuleCard = {
  name: string;
  desc: string;
  icon: React.ElementType;
  /** Absent → not clickable yet. */
  href?: string;
  /** Live count key resolved at render. */
  countKey?: 'entries' | 'types' | 'media' | 'pages';
  /** Hidden entirely when the tenant disables this module. */
  module?: ModuleKey;
  /** Locked when the plan lacks this feature. */
  gate?: FeatureKey;
  /** Backend exists, UI still to come. */
  apiReady?: boolean;
};

const MODULES: ModuleCard[] = [
  { name: 'Entries', desc: 'All structured content', icon: Layers, href: '/dashboard/content', countKey: 'entries', module: 'content' },
  { name: 'Schema builder', desc: 'Content types and fields', icon: Database, href: '/dashboard/schema', countKey: 'types', module: 'content' },
  { name: 'Media library', desc: 'Images, files and folders', icon: ImageIcon, href: '/dashboard/media', countKey: 'media', module: 'media' },
  { name: 'Visual editor', desc: 'Design your live site', icon: Paintbrush, href: '/dashboard/builder', module: 'pages' },
  { name: 'Pages', desc: 'Site pages and revisions', icon: FileText, href: '/dashboard/pages', countKey: 'pages', module: 'pages' },
  { name: 'Categories and tags', desc: 'Taxonomy and organisation', icon: FolderTree, href: '/dashboard/categories', module: 'content' },
  { name: 'SEO and meta', desc: 'Optimisation and metadata', icon: SearchCheck, href: '/dashboard/seo', gate: 'seo' },
  { name: 'Forms', desc: 'Submissions and leads', icon: FormInput, href: '/dashboard/forms', module: 'forms', gate: 'forms' },
  { name: 'Menus', desc: 'Navigation builder', icon: AlignLeft, href: '/dashboard/menus', module: 'menus', gate: 'menus' },
  { name: 'Analytics', desc: 'Traffic and reporting', icon: LineChart, href: '/dashboard/analytics', module: 'analytics' },
  { name: 'AI copilot', desc: 'Drafts & suggestions', icon: Sparkles, href: '/dashboard/agent', module: 'agent' },
  { name: 'Webhooks', desc: 'Outbound event delivery', icon: Webhook, href: '/dashboard/settings/webhooks' },
  { name: 'API keys', desc: 'Delivery API and previews', icon: KeyRound, href: '/dashboard/settings/api-keys' },
  { name: 'Team and roles', desc: 'Roles per content type', icon: Users, href: '/dashboard/settings/team', gate: 'roles' },
  { name: 'Redirects', desc: 'URL redirect manager', icon: ArrowRightLeft, href: '/dashboard/seo/redirects', gate: 'seo' },
  { name: 'Reservations', desc: 'Bookings and availability', icon: CalendarCheck, href: '/dashboard/reservations', module: 'reservations' },
  { name: 'CRM', desc: 'Contacts and pipeline', icon: Contact, href: '/dashboard/crm', module: 'crm' },
  { name: 'Email campaigns', desc: 'Broadcasts and templates', icon: Mail, href: '/dashboard/email', module: 'email' },
];

// ─── ACTIVITY FEED ─────────────────────────────────────────────────────────────

const ACTION_META: Record<AuditAction, { icon: React.ElementType; verb: string }> = {
  create: { icon: Plus, verb: 'Created' },
  update: { icon: Edit, verb: 'Updated' },
  delete: { icon: Trash2, verb: 'Deleted' },
  publish: { icon: Check, verb: 'Published' },
  archive: { icon: Archive, verb: 'Archived' },
  trash: { icon: Trash2, verb: 'Trashed' },
  restore: { icon: RotateCcw, verb: 'Restored' },
  login: { icon: LogIn, verb: 'Signed in' },
  invite_sent: { icon: UserPlus, verb: 'Invited' },
  invite_accepted: { icon: UserCheck, verb: 'Joined' },
};

function activityText(log: AuditLogEntry): string {
  const meta = ACTION_META[log.action];
  const verb = meta?.verb ?? log.action;
  // resourceType looks like "content:page" — the part after ':' is the type apiId.
  const [kind, typeApiId] = log.resourceType.split(':');
  const label = log.metadata?.slug ?? log.resourceId?.slice(0, 8) ?? '';
  const count = log.metadata?.count;

  if (count) return `${verb} ${count} entries in ${typeApiId ?? kind}`;
  if (log.action === 'login') return 'Signed in';
  if (label) return `${verb} “${label}”${typeApiId ? ` in ${typeApiId}` : ''}`;
  return `${verb} ${typeApiId ?? kind}`;
}

/** A number with its label and what it compares to. Nothing else. */
function StatCard({
  label, value, hint, hero,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  /** The one filled tile in the row. */
  hero?: boolean;
}) {
  return (
    <div className={cn('flex flex-col rounded-2xl p-5', hero ? 'bg-foreground text-background' : 'bg-surface')}>
      <p className={cn('text-sm', hero ? 'text-background/70' : 'text-neutral-400')}>{label}</p>
      <p className="mt-4 text-[44px] font-medium leading-none tracking-tight tabular-nums">{value}</p>
      <p className={cn('mt-3 min-h-5 text-xs', hero ? 'text-background/60' : 'text-neutral-500')}>{hint}</p>
    </div>
  );
}

type StepState = 'done' | 'current' | 'todo';

function SetupStep({ state, children }: { state: StepState; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-sm">
      <span
        className={cn(
          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
          state === 'done' && 'border-transparent bg-surface-2 text-neutral-400',
          state === 'current' && 'border-brand text-foreground',
          state === 'todo' && 'border-border-strong',
        )}
      >
        {state === 'done' ? <Check className="h-3 w-3" strokeWidth={2} /> : state === 'current' ? <span className="h-1.5 w-1.5 rounded-full bg-brand" /> : null}
      </span>
      <span className={state === 'done' ? 'text-neutral-500' : state === 'current' ? 'font-medium text-foreground' : 'text-neutral-400'}>
        {children}
      </span>
    </li>
  );
}

// ─── PAGE ──────────────────────────────────────────────────────────────────────

export default function DashboardOverview() {
  const { data: session } = useSession();
  const { data: pages, isLoading: isLoadingPages } = usePages();
  const { data: photos, isLoading: isLoadingPhotos } = useMedia();
  const { data: stats, isLoading: isLoadingStats } = useStats(7);
  const { data: content, isLoading: isLoadingContent } = useContentStats();
  const { data: activity, isLoading: isLoadingActivity } = useAuditLogs(8);
  const { plan } = usePlan();
  const { isModuleEnabled, enabledModules } = useEnabledModules();
  const apiOnline = useApiStatus();

  const role = session?.user?.role;
  const canSeeActivity = role === 'admin' || role === 'super_admin';

  const mediaCount = (photos as { total?: number } | undefined)?.total ?? 0;
  const totals = content?.totals;

  const counts: Record<NonNullable<ModuleCard['countKey']>, number> = {
    entries: totals?.entries ?? 0,
    types: content?.types?.length ?? 0,
    media: mediaCount,
    pages: pages?.length ?? 0,
  };

  const visibleModules = MODULES.filter((m) => !m.module || isModuleEnabled(m.module));

  const chartData = stats?.dailyViews?.map((d: { date: string; views: number }) => ({
    date: new Date(d.date).toLocaleDateString('en-US', { weekday: 'short' }),
    views: d.views,
  })) || [];

  const hasTypes = (content?.types?.length ?? 0) > 0;
  const hasEntries = (totals?.entries ?? 0) > 0;
  const hasPublished = (totals?.published ?? 0) > 0;
  const stepStates: StepState[] = [
    hasTypes ? 'done' : 'current',
    hasEntries ? 'done' : hasTypes ? 'current' : 'todo',
    hasPublished ? 'done' : hasEntries ? 'current' : 'todo',
  ];

  return (
    <div className="max-w-7xl space-y-8">
      {/* ─── HEADER ───────────────────────────────────────── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[40px] font-medium leading-tight tracking-tight text-foreground">
            Overview <span className="text-neutral-500">last 7 days</span>
          </h1>
          <p className="mt-1 text-sm text-neutral-400">Content, traffic and activity</p>
        </div>
        <Link href="/dashboard/builder">
          <Button className="gap-2">
            <Plus className="h-4 w-4" strokeWidth={1.5} /> Add page
          </Button>
        </Link>
      </div>

      {/* ─── STATS ────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-2 rounded-3xl bg-surface-2 p-2 lg:grid-cols-4">
        <StatCard
          hero
          label="Published"
          value={isLoadingContent ? '–' : totals?.published ?? 0}
          hint={!isLoadingContent && totals?.entries ? `${Math.round(((totals.published ?? 0) / totals.entries) * 100)}% of all content` : undefined}
        />
        <StatCard
          label="Drafts"
          value={isLoadingContent ? '–' : totals?.drafts ?? 0}
          hint={!isLoadingContent && (totals?.scheduled ?? 0) > 0 ? `${totals?.scheduled} scheduled` : !isLoadingContent && (totals?.trashed ?? 0) > 0 ? `${totals?.trashed} in trash` : undefined}
        />
        <StatCard
          label="Page views"
          value={isLoadingStats ? '–' : stats?.totalViews ?? 0}
          hint={!isLoadingStats ? `${stats?.uniqueVisitors ?? 0} unique visitors` : undefined}
        />
        <StatCard
          label="Live sync"
          value={
            <span className="inline-flex items-center gap-2.5 text-xl">
              <span className={cn('h-2 w-2 rounded-full', apiOnline === null ? 'bg-neutral-500' : apiOnline ? 'bg-[#4cc38a]' : 'bg-[#e5484d]')} />
              {apiOnline === null ? 'Checking' : apiOnline ? 'Online' : 'Offline'}
            </span>
          }
          hint={apiOnline === false ? 'Check your API connection' : apiOnline === true ? 'All systems normal' : undefined}
        />
      </div>

      {/* ─── MODULES ──────────────────────────────────────── */}
      <div>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-xl font-medium text-foreground">Modules</h2>
            <p className="mt-0.5 text-sm text-neutral-500">
              {visibleModules.filter((m) => m.href).length} available in this workspace
            </p>
          </div>
          <Link href="/dashboard/settings" className="flex items-center gap-1 text-sm text-neutral-400 transition-colors hover:text-foreground">
            Configure modules
            <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {visibleModules.map((mod) => {
            const locked = mod.gate ? !hasFeature(plan, mod.gate) : false;
            const count = mod.countKey ? counts[mod.countKey] : undefined;
            const clickable = !!mod.href && !locked;

            const inner = (
              <>
                <span className="mb-4 flex h-9 w-9 items-center justify-center rounded-full bg-surface-2">
                  <mod.icon className={cn('h-[18px] w-[18px]', clickable ? 'text-neutral-300' : 'text-neutral-600')} strokeWidth={1.5} />
                </span>
                <h3 className={cn('truncate text-sm font-medium', clickable ? 'text-foreground' : 'text-neutral-500')}>
                  {mod.name}
                </h3>
                <p className="mt-1 line-clamp-2 min-h-8 text-xs leading-4 text-neutral-500">{mod.desc}</p>
                <div className="mt-3 flex h-4 items-center justify-between gap-1 text-xs text-neutral-500">
                  {count !== undefined && clickable ? (
                    <span className="font-mono tabular-nums">{count} {count === 1 ? 'item' : 'items'}</span>
                  ) : <span />}
                  {locked ? (
                    <span className="inline-flex shrink-0 items-center gap-1">
                      <Lock className="h-3 w-3" strokeWidth={1.5} />
                      {PLAN_LABEL[hasFeature('studio', mod.gate!) ? 'studio' : 'agency']}
                    </span>
                  ) : mod.apiReady ? (
                    <span className="shrink-0">API ready</span>
                  ) : !mod.href ? (
                    <span className="shrink-0">Soon</span>
                  ) : null}
                </div>
              </>
            );

            const classes = cn(
              'rounded-2xl border bg-surface p-4 text-left transition-colors',
              clickable ? 'border-border hover:border-border-strong hover:bg-surface-2/50' : 'cursor-not-allowed border-border/60',
            );

            return clickable ? (
              <Link key={mod.name} href={mod.href!} className={classes}>{inner}</Link>
            ) : (
              <div key={mod.name} className={classes} title={locked ? 'Not available on your plan' : 'Coming soon'}>{inner}</div>
            );
          })}
        </div>
      </div>

      {/* ─── CHART + SIDE ─────────────────────────────────── */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="overflow-hidden bg-surface border-border shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-xl font-medium">Page views</CardTitle>
              <CardDescription>Daily views over the last 7 days</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="relative h-80 w-full pb-2 pr-6 pt-4">
                {!isLoadingStats && !stats?.totalViews && (
                  <p className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-sm text-neutral-500">
                    No page views in the last 7 days
                  </p>
                )}
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid vertical={false} stroke="rgba(128,128,138,0.18)" />
                    <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#8a8a93', fontFamily: 'var(--font-geist-mono)' }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#8a8a93', fontFamily: 'var(--font-geist-mono)' }} dx={-8} width={40} />
                    <Tooltip contentStyle={{ backgroundColor: '#17171b', border: '1px solid #34373c', borderRadius: '12px', fontSize: 13 }} itemStyle={{ color: '#f3ede4' }} cursor={{ stroke: 'rgba(255,255,255,0.12)' }} />
                    <Area type="monotone" dataKey="views" stroke="#6cb4f0" strokeWidth={2.5} fill="#6cb4f0" fillOpacity={0.1} activeDot={{ r: 5, stroke: "#6cb4f0", strokeWidth: 3, fill: "#16171a" }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Recent content */}
          <Card className="bg-surface border-border shadow-none">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div className="space-y-1">
                <CardTitle className="text-xl font-medium">Recent content</CardTitle>
                <CardDescription>Latest entries across every content type</CardDescription>
              </div>
              <Link href="/dashboard/content" className="text-sm text-neutral-400 transition-colors hover:text-foreground">
                View all
              </Link>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs text-neutral-500">
                  <tr>
                    <th className="px-5 py-3 font-normal">Entry</th>
                    <th className="hidden px-5 py-3 font-normal sm:table-cell">Type</th>
                    <th className="px-5 py-3 font-normal">Status</th>
                    <th className="hidden px-5 py-3 font-normal md:table-cell">Updated</th>
                    <th className="px-5 py-3 text-right font-normal"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {isLoadingContent ? (
                    [1, 2, 3].map((i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="px-5 py-4"><div className="h-4 w-3/4 rounded bg-surface-2" /></td>
                        <td className="hidden px-5 py-4 sm:table-cell"><div className="h-4 w-16 rounded bg-surface-2" /></td>
                        <td className="px-5 py-4"><div className="h-4 w-16 rounded bg-surface-2" /></td>
                        <td className="hidden px-5 py-4 md:table-cell"><div className="h-4 w-24 rounded bg-surface-2" /></td>
                        <td className="px-5 py-4" />
                      </tr>
                    ))
                  ) : content?.recent?.length ? (
                    content.recent.map((entry) => (
                      <tr key={entry.id} className="group transition-colors hover:bg-surface-2/50">
                        <td className="h-12 px-5">
                          <div className="flex items-center gap-3">
                            <FileText className="h-4 w-4 shrink-0 text-neutral-500" strokeWidth={1.5} />
                            <Link href={`/dashboard/content/${entry.typeApiId}/${entry.id}`} className="truncate font-medium text-foreground hover:underline">
                              {entry.slug}
                            </Link>
                            <span className="shrink-0 font-mono text-xs text-neutral-500">{entry.locale}</span>
                          </div>
                        </td>
                        <td className="hidden px-5 sm:table-cell">
                          <span className="font-mono text-xs text-neutral-400">{entry.typeApiId}</span>
                        </td>
                        <td className="px-5"><StatusBadge status={entry.status} /></td>
                        <td className="hidden px-5 text-neutral-400 md:table-cell">
                          {formatDistanceToNow(new Date(entry.updatedAt), { addSuffix: true })}
                        </td>
                        <td className="px-5 text-right opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <Link href={`/dashboard/content/${entry.typeApiId}/${entry.id}`}>
                            <Button variant="ghost" size="sm" className="h-8 text-sm">Edit</Button>
                          </Link>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-neutral-500">
                        No content yet. <Link href="/dashboard/schema" className="text-foreground underline underline-offset-4">Define a content type</Link> to get started.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* ─── SIDE COLUMN ────────────────────────────────── */}
        <div className="space-y-6">
          {/* Activity — audit log is admin-only server-side */}
          {canSeeActivity && (
            <Card className="bg-surface border-border shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="text-xl font-medium">Activity</CardTitle>
                <CardDescription>Recent changes in this workspace</CardDescription>
              </CardHeader>
              <CardContent className="px-3 pb-3">
                {isLoadingActivity ? (
                  <div className="space-y-3 p-2">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-8 animate-pulse rounded bg-surface-2" />
                    ))}
                  </div>
                ) : activity?.length ? (
                  <ul>
                    {activity.map((log) => {
                      const meta = ACTION_META[log.action] ?? ACTION_META.update;
                      const Icon = meta.icon;
                      const who = log.user?.firstName ?? log.user?.email?.split('@')[0];
                      return (
                        <li key={log.id} className="flex items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-surface-2/50">
                          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" strokeWidth={1.5} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] leading-5 text-neutral-300">{activityText(log)}</p>
                            <p className="mt-0.5 text-xs text-neutral-500">
                              {who ? `${who} · ` : ''}
                              {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="py-6 text-center text-sm text-neutral-500">No activity yet</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Setup */}
          <Card className="bg-surface border-border shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-xl font-medium">Setup</CardTitle>
              <CardDescription>Four steps to launch your site</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                <SetupStep state="done">Create workspace</SetupStep>
                <SetupStep state={stepStates[0]}>Define a content type</SetupStep>
                <SetupStep state={stepStates[1]}>Create your first entry</SetupStep>
                <SetupStep state={stepStates[2]}>Publish something</SetupStep>
              </ul>
            </CardContent>
          </Card>

          {/* Quick actions */}
          <Card className="bg-surface border-border shadow-none">
            <CardHeader className="border-b border-border pb-3">
              <CardTitle className="text-xl font-medium">Quick actions</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="divide-y divide-border">
                {[
                  { href: '/dashboard/builder', icon: Paintbrush, title: 'Visual editor', sub: 'Design your live site', meta: !isLoadingPages ? `${pages?.length ?? 0} pages` : '' },
                  { href: '/dashboard/media', icon: ImageIcon, title: 'Upload media', sub: 'Add files to your library', meta: !isLoadingPhotos ? `${mediaCount} files` : '' },
                  { href: '/dashboard/settings', icon: Settings, title: 'Settings', sub: 'Configure your workspace', meta: '' },
                ].map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2/50">
                      <a.icon className="h-4 w-4 shrink-0 text-neutral-400" strokeWidth={1.5} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground">{a.title}</p>
                        <p className="text-xs text-neutral-500">{a.sub}</p>
                      </div>
                      {a.meta && <span className="shrink-0 font-mono text-xs text-neutral-500">{a.meta}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ─── WORKSPACE STATUS ─────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-border pt-6 text-xs text-neutral-500">
        <span className="inline-flex items-center gap-2">
          <span className={cn('h-1.5 w-1.5 rounded-full', apiOnline === null ? 'bg-neutral-500' : apiOnline ? 'bg-[#4cc38a]' : 'bg-[#e5484d]')} />
          API {apiOnline === null ? 'checking' : apiOnline ? 'connected' : 'offline'}
        </span>
        <span>{enabledModules === null || enabledModules === undefined ? 'All modules enabled' : `${enabledModules.length} modules enabled`}</span>
        <span>{isLoadingContent ? '–' : `${content?.types?.length ?? 0} content types · ${totals?.entries ?? 0} entries`}</span>
        <span>{mediaCount} media files</span>
        <span>Plan: {PLAN_LABEL[plan]}</span>
      </div>
    </div>
  );
}
