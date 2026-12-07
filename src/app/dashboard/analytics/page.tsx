'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import { createPulseClient } from '@/lib/novus-pulse-client';
import { useUIStore } from '@/store/useStore';
import { PlanGate } from '@/components/plan-gate';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  BarChart3,
  Users,
  Clock,
  Globe,
  Monitor,
  Smartphone,
  Tablet,
  TrendingUp,
  Eye,
  MousePointerClick,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

// ── Helpers ──────────────────────────────────────────────

function formatNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

const DEVICE_ICONS: Record<string, React.ElementType> = {
  desktop: Monitor,
  mobile: Smartphone,
  tablet: Tablet,
};

const BAR_COLORS = [
  'bg-[#6cb4f0]',
  'bg-neutral-400',
  'bg-neutral-500',
  'bg-neutral-600',
  'bg-neutral-700',
  'bg-neutral-800',
];

// ── Component ────────────────────────────────────────────

/**
 * A real period-over-period trend from the daily series: second half vs
 * first half. Returns null when there isn't enough data to be meaningful,
 * so the card just shows the number with no badge.
 */
function computeTrend(
  daily: { views: number }[] | undefined,
): { trend: string; trendUp: boolean } | null {
  if (!daily || daily.length < 4) return null;
  const mid = Math.floor(daily.length / 2);
  const first = daily.slice(0, mid).reduce((s, d) => s + d.views, 0);
  const second = daily.slice(mid).reduce((s, d) => s + d.views, 0);
  if (first === 0 && second === 0) return null;
  if (first === 0) return { trend: 'new', trendUp: true };
  const pct = Math.round(((second - first) / first) * 100);
  if (pct === 0) return null;
  return { trend: `${pct > 0 ? '+' : ''}${pct}%`, trendUp: pct > 0 };
}

export default function AnalyticsPage() {
  const { data: session } = useSession();
  const { activeTenantId } = useUIStore();
  const [range, setRange] = useState(30);

  const { data: stats, isLoading } = useQuery({
    queryKey: ['analytics', activeTenantId, range],
    queryFn: async () => {
      const pulse = createPulseClient(session?.accessToken);
      return pulse.getAnalyticsStats(range);
    },
    enabled: !!session?.accessToken,
    refetchInterval: 30_000,
  });

  return (
    <PlanGate feature="analytics">
      <div className="space-y-8 pb-10">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[32px] leading-tight font-medium tracking-tight flex items-center gap-3">
              Analytics
            </h1>
            <p className="text-sm text-neutral-400 mt-2">
              Track your website traffic and visitor behavior in real-time.
            </p>
          </div>
          <div className="flex p-1 rounded-xl bg-surface-2 border border-border-strong w-max">
            {[7, 14, 30].map((d) => (
              <Button
                key={d}
                variant="ghost"
                size="sm"
                className={cn(
                  "text-sm px-5 py-1.5 rounded-xl font-medium transition-[color,background-color,border-color,opacity,transform]",
                  range === d ? "bg-white text-black shadow-sm" : "text-neutral-400 hover:text-foreground hover:bg-neutral-800"
                )}
                onClick={() => setRange(d)}
              >
                {d} days
              </Button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-6">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-32 animate-pulse rounded-xl bg-surface-2 border border-border-strong" />
              ))}
            </div>
            <div className="h-96 animate-pulse rounded-xl bg-surface-2 border border-border-strong" />
          </div>
        ) : (
          <>
            {/* Stat Cards */}
            <div className="grid gap-2 rounded-3xl bg-surface-2 p-2 sm:grid-cols-2 lg:grid-cols-4 anim-fade-up stagger-1">
              <StatCard
                icon={Eye}
                label="Total views"
                value={formatNum(stats?.totalViews ?? 0)}
                hint="Page views in the period"
                trend={computeTrend(stats?.dailyViews)?.trend}
                trendUp={computeTrend(stats?.dailyViews)?.trendUp}
                accent="text-foreground"
                accentBg="bg-surface-2"
                accentBorder="border-border-strong"
              />
              <StatCard
                icon={Users}
                label="Unique visitors"
                value={formatNum(stats?.uniqueVisitors ?? 0)}
                hint="Unique sessions"
                accent="text-emerald-400"
                accentBg="bg-emerald-500/10"
                accentBorder="border-emerald-500/20"
              />
              <StatCard
                icon={MousePointerClick}
                label="Top referrer"
                value={stats?.referrers?.[0]?.referrer ?? 'Direct'}
                hint={`${formatNum(stats?.referrers?.[0]?.count ?? 0)} visits`}
                accent="text-neutral-300"
                accentBg="bg-surface-2"
                accentBorder="border-border-strong"
              />
              <StatCard
                icon={TrendingUp}
                label="Average daily views"
                value={formatNum(
                  stats?.dailyViews?.length
                    ? Math.round(
                        stats.dailyViews.reduce((s: number, d: any) => s + d.views, 0) /
                          stats.dailyViews.length,
                      )
                    : 0,
                )}
                hint="Per day, in the period"
                trend={computeTrend(stats?.dailyViews)?.trend}
                trendUp={computeTrend(stats?.dailyViews)?.trendUp}
                accent="text-neutral-300"
                accentBg="bg-surface-2"
                accentBorder="border-border-strong"
              />
            </div>

            {/* Daily Views Area Chart */}
            <Card className="np-surface overflow-hidden anim-fade-up stagger-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-xl">Traffic overview</CardTitle>
              </CardHeader>
              <CardContent className="pt-8 pb-4 pl-0">
                {stats?.dailyViews?.length > 0 ? (
                  <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={stats.dailyViews} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorViews" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6cb4f0" stopOpacity={0.14}/>
                            <stop offset="95%" stopColor="#6cb4f0" stopOpacity={0.14}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,138,0.18)" />
                        <XAxis 
                          dataKey="date" 
                          tickFormatter={(val) => {
                            const date = new Date(val);
                            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                          }}
                          stroke="#8a8a93" 
                          fontSize={12} 
                          tickLine={false}
                          axisLine={false}
                          dy={10}
                        />
                        <YAxis 
                          stroke="#8a8a93" 
                          fontSize={12} 
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(val) => formatNum(val)}
                          dx={-10}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <Area 
                          type="monotone" 
                          dataKey="views" 
                          stroke="#6cb4f0" 
                          strokeWidth={3}
                          fillOpacity={1} 
                          fill="url(#colorViews)" 
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <EmptyState message="No pageview data yet. Install the tracking snippet in your site to start collecting data." />
                )}
              </CardContent>
            </Card>

            {/* Bottom Grid */}
            <div className="grid gap-6 lg:grid-cols-3 anim-fade-up stagger-3">
              
              {/* Top Pages */}
              <Card className="np-surface overflow-hidden lg:col-span-2">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Top pages</CardTitle>
                </CardHeader>
                <CardContent className="pt-6">
                  {stats?.topPages?.length > 0 ? (
                    <div className="space-y-6">
                      {stats.topPages.map((page: any, i: number) => {
                        const max = stats.topPages[0].views;
                        const pct = max > 0 ? (page.views / max) * 100 : 0;
                        return (
                          <div key={page.slug} className="space-y-2.5">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium text-foreground truncate max-w-[70%]">/{page.slug}</span>
                              <span className="text-neutral-400 font-mono text-xs">{formatNum(page.views)} views</span>
                            </div>
                            <div className="h-2.5 rounded-full bg-surface-2 border border-border overflow-hidden">
                              <div
                                className={cn('h-full rounded-full transition-[color,background-color,border-color,opacity,transform] duration-1000 ease-out', BAR_COLORS[i % BAR_COLORS.length])}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <EmptyState message="No page data collected yet." />
                  )}
                </CardContent>
              </Card>

              {/* Device & Browser */}
              <div className="space-y-6">
                <Card className="np-surface overflow-hidden">
                  <CardHeader className="bg-surface-2/30 border-b border-border/50 pb-4">
                    <CardTitle className="text-lg">Devices</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {stats?.devices?.length > 0 ? (
                      <div className="space-y-1">
                        {stats.devices.map((d: any) => {
                          const Icon = DEVICE_ICONS[d.device.toLowerCase()] ?? Globe;
                          return (
                            <div key={d.device} className="flex items-center gap-4 px-3 py-2.5 rounded-xl hover:bg-surface-2 transition-colors">
                              <div className="h-8 w-8 rounded-lg bg-surface-2 border border-border-strong flex items-center justify-center text-foreground">
                                <Icon className="h-4 w-4 shrink-0" />
                              </div>
                              <span className="text-sm font-medium text-neutral-200 flex-1 capitalize">{d.device}</span>
                              <span className="text-sm text-neutral-400 font-mono">{formatNum(d.count)}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-500 pt-2 text-center">No device data yet</p>
                    )}
                  </CardContent>
                </Card>

                <Card className="np-surface overflow-hidden">
                  <CardHeader className="bg-surface-2/30 border-b border-border/50 pb-4">
                    <CardTitle className="text-lg">Browsers</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-5">
                    {stats?.browsers?.length > 0 ? (
                      <div className="space-y-5">
                        {stats.browsers.map((b: any, i: number) => {
                          const max = stats.browsers[0].count;
                          const pct = max > 0 ? (b.count / max) * 100 : 0;
                          return (
                            <div key={b.browser} className="space-y-2 px-1">
                              <div className="flex items-center justify-between text-sm">
                                <span className="font-medium text-neutral-200 capitalize">{b.browser}</span>
                                <span className="text-neutral-400 font-mono text-xs">{formatNum(b.count)}</span>
                              </div>
                              <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden border border-border">
                                <div
                                  className={cn('h-full rounded-full transition-[color,background-color,border-color,opacity,transform] duration-1000 ease-out', BAR_COLORS[i % BAR_COLORS.length])}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-500 pt-2 text-center">No browser data yet</p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
    </PlanGate>
  );
}

// ── Sub-components ───────────────────────────────────────

function StatCard({
  label,
  value,
  hint,
  trend,
  trendUp,
}: {
  icon?: React.ElementType;
  label: string;
  value: string;
  hint: string;
  trend?: string;
  trendUp?: boolean;
  accent?: string;
  accentBg?: string;
  accentBorder?: string;
}) {
  return (
    <div className="flex flex-col rounded-2xl bg-surface p-5">
      <p className="text-sm text-neutral-400">{label}</p>
      <div className="mt-4 flex items-end gap-3">
        <p className="text-[44px] font-medium leading-none tracking-tight tabular-nums text-foreground">{value}</p>
        {trend && (
          <span className={cn('mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', trendUp ? 'bg-[#4cc38a]/15 text-green-400' : 'bg-[#e5484d]/15 text-rose-400')}>
            {trendUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {trend}
          </span>
        )}
      </div>
      <p className="mt-3 text-xs text-neutral-500">{hint}</p>
    </div>
  );
}

function CustomTooltip({ active, payload, label }: any) {
  if (active && payload && payload.length) {
    const date = new Date(label).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    return (
      <div className="bg-surface border border-border-strong rounded-xl p-4 shadow-lg">
        <p className="text-xs text-neutral-400 mb-2 font-medium">{date}</p>
        <p className="text-lg font-semibold text-foreground flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-brand"></span>
          {formatNum(payload[0].value)} <span className="text-sm font-normal text-neutral-400">views</span>
        </p>
      </div>
    );
  }
  return null;
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="h-16 w-16 bg-surface-2 border border-border-strong rounded-2xl flex items-center justify-center mb-6 shadow-sm">
        <BarChart3 className="h-8 w-8 text-neutral-600" />
      </div>
      <p className="text-sm text-neutral-400 max-w-sm leading-relaxed">{message}</p>
    </div>
  );
}
