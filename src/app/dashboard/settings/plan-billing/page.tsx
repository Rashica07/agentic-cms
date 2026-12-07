'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePlan } from '@/hooks/usePlan';
import { PLAN_LABEL, PLAN_PRICE, PLAN_ORDER, type Plan } from '@/lib/plan';
import { cn } from '@/lib/utils';

const PLANS: Plan[] = ['starter', 'studio', 'agency'];

export default function BillingSettingsPage() {
  const { plan, isPreviewing } = usePlan();

  return (
    <div className="space-y-6 pb-10 anim-fade-in">
      <Card>
        <CardHeader className="pb-2">
          <p className="text-sm text-neutral-400">Current plan</p>
          <CardTitle className="flex items-center gap-3 text-[32px] font-medium tracking-tight text-foreground">
            {PLAN_LABEL[plan]}
            <span className="inline-flex items-center rounded-full bg-[#4cc38a]/15 px-2.5 py-1 text-xs font-medium text-green-400">
              {isPreviewing ? 'Preview' : 'Active'}
            </span>
          </CardTitle>
          <p className="text-sm text-neutral-500">{PLAN_PRICE[plan]}</p>
        </CardHeader>
        <CardContent className="space-y-6 pt-4">
          <div className="grid gap-2 rounded-3xl bg-surface-2 p-2 sm:grid-cols-3">
            {PLANS.map((p) => (
              <div
                key={p}
                className={cn(
                  'rounded-2xl p-5',
                  p === plan ? 'bg-foreground text-background' : 'bg-surface',
                )}
              >
                <p className={cn('text-sm', p === plan ? 'text-background/70' : 'text-neutral-400')}>{PLAN_LABEL[p]}</p>
                <p className="mt-3 text-lg font-medium">{PLAN_PRICE[p]}</p>
                <p className={cn('mt-2 text-xs', p === plan ? 'text-background/60' : 'text-neutral-500')}>
                  {p === plan ? 'Your plan' : PLAN_ORDER[p] > PLAN_ORDER[plan] ? 'Upgrade' : 'Included in yours'}
                </p>
              </div>
            ))}
          </div>
          <p className="text-sm text-neutral-400">
            Payment methods and invoices appear here once billing is connected to your workspace. To change plan,
            contact your agency or <Link href="/dashboard/settings/team" className="text-foreground underline underline-offset-4">your workspace owner</Link>.
          </p>
          <Button variant="outline" disabled>Change plan</Button>
        </CardContent>
      </Card>
    </div>
  );
}
