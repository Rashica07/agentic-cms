'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronsUpDown, Building2, Search } from 'lucide-react';
import { createPulseClient } from '@/lib/novus-pulse-client';
import { useUIStore } from '@/store/useStore';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from '@/components/ui/dropdown-menu';

/**
 * Workspace picker for super_admins.
 *
 * The active tenant is persisted in localStorage (see store/useStore.ts) and
 * every tenant-scoped hook keys its react-query cache on `activeTenantId`.
 * Without this control the only way to change it was the "CMS" button buried
 * in the Tenants table — so a super_admin would get stuck on whatever tenant
 * they last entered (commonly a linked site like kiqa-dev), and the Visual
 * Editor would keep rendering that site forever.
 *
 * Regular tenant users have exactly one workspace, so this renders nothing
 * for them.
 */
export function TenantSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { data: session } = useSession();
  const router = useRouter();
  const { activeTenantId, activeTenantName, setActiveTenant } = useUIStore();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');

  const isSuperAdmin = session?.user?.role === 'super_admin';

  const { data: tenants } = useQuery({
    queryKey: ['all-tenants'],
    queryFn: async () => createPulseClient(session?.accessToken).getTenants(),
    enabled: !!session?.accessToken && isSuperAdmin,
    staleTime: 60_000,
  });

  // Self-heal a stale selection: if the persisted tenant id is no longer a
  // real tenant (renamed, deleted, or a leftover slug placeholder), fall back
  // to admin-workspace so the whole panel isn't pointed at nothing.
  useEffect(() => {
    if (!tenants || tenants.length === 0) return;
    if (activeTenantId && tenants.some((t) => t.id === activeTenantId)) return;
    const fallback = tenants.find((t) => t.slug === 'admin-workspace') ?? tenants[0];
    setActiveTenant({ id: fallback.id, slug: fallback.slug, name: fallback.name });
  }, [tenants, activeTenantId, setActiveTenant]);

  const sorted = useMemo(() => {
    const list = [...(tenants ?? [])].sort((a, b) => a.name.localeCompare(b.name));
    if (!filter.trim()) return list;
    const q = filter.toLowerCase();
    return list.filter((t) => t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q));
  }, [tenants, filter]);

  if (!isSuperAdmin) return null;

  const select = (t: { id: string; slug: string; name: string }) => {
    setActiveTenant({ id: t.id, slug: t.slug, name: t.name });
    setOpen(false);
    setFilter('');
    // Every tenant-scoped query already keys on activeTenantId, so changing it
    // makes react-query refetch those on its own. Just refresh server components
    // (layout gates, breadcrumbs) — a blanket invalidateQueries() here would
    // refire every cached query at once and trip the API rate limiter.
    router.refresh();
  };

  const label = activeTenantName ?? 'Select workspace';

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            'group flex items-center gap-2 rounded-xl border border-border-strong bg-surface px-2.5 h-9 text-sm font-medium text-neutral-200 hover:bg-surface-2 transition-colors focus:outline-none focus:ring-1 focus:ring-brand',
            collapsed ? 'w-9 justify-center px-0' : 'min-w-[180px] max-w-[240px]',
          )}
          title="Switch workspace"
        >
          <Building2 className="h-4 w-4 shrink-0 text-foreground" />
          {!collapsed && (
            <>
              <span className="truncate flex-1 text-left">{label}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={8}
        className="w-64 p-0"
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search className="h-3.5 w-3.5 text-neutral-500" />
          <input
            autoFocus
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Search workspaces"
            className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-500 focus:outline-none"
          />
        </div>
        <div className="max-h-72 overflow-y-auto py-1 custom-scrollbar">
          {sorted.length === 0 && (
            <p className="px-3 py-4 text-center text-xs text-neutral-500">No workspaces found</p>
          )}
          {sorted.map((t) => (
            <button
              key={t.id}
              onClick={() => select(t)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-neutral-300 hover:bg-surface-2 transition-colors"
            >
              <Check
                className={cn('h-3.5 w-3.5 shrink-0', t.id === activeTenantId ? 'text-foreground' : 'text-transparent')}
              />
              <span className="truncate flex-1">{t.name}</span>
              <span className="shrink-0 rounded bg-neutral-800 px-1.5 py-0.5 font-mono text-[11px] text-neutral-500">
                {t.slug}
              </span>
            </button>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
