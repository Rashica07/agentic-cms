'use client';

import { DemoBanner } from '@/components/demo-banner';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import {
  Home,
  FileText,
  Image as ImageIcon,
  Settings,
  LogOut,
  Menu,
  X,
  Paintbrush,
  Globe,
  Building2,
  FormInput,
  SearchCheck,
  LineChart,
  Palette,
  AlignLeft,
  ChevronDown,
  Bell,
  HelpCircle,
  Search,
  Moon,
  Sun,
  Lock,
  Eye,
  Newspaper,
  Folder,
  Sparkles,
  Database,
  Layers,
  FolderTree,
  Contact,
  Mail,
  CalendarCheck,
} from 'lucide-react';
import { useState, useEffect, Suspense } from 'react';
import { useUIStore } from '@/store/useStore';
import { usePlan } from '@/hooks/usePlan';
import { useApiStatus } from '@/hooks/useApiStatus';
import { useEnabledModules, type ModuleKey } from '@/hooks/useModules';
import { createPulseClient } from '@/lib/novus-pulse-client';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { SupportWidget } from '@/components/support-widget';
import { TenantSwitcher } from '@/components/tenant-switcher';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  type Plan,
  type FeatureKey,
  PLAN_LABEL,
  hasFeature,
  isPlan,
} from '@/lib/plan';


type NavItem = {
  name: string;
  href: string;
  icon: React.ElementType;
  external?: boolean;
  gate?: FeatureKey;
  /** Module key this item belongs to — hidden when the tenant disables it. Omit to always show. */
  module?: ModuleKey;
  children?: { name: string; href: string; icon: React.ElementType }[];
};
type NavGroup = { label: string; items: NavItem[] };

function buildNav(isSuperAdmin: boolean): NavGroup[] {
  const groups: NavGroup[] = [];

  groups.push({
    label: '',
    items: [
      { name: 'Dashboard', href: '/dashboard', icon: Home },
      { name: 'Copilot', href: '/dashboard/agent', icon: Sparkles, module: 'agent' },
    ],
  });

  groups.push({
    label: 'Content modeling',
    items: [
      { name: 'Schema builder', href: '/dashboard/schema', icon: Database, module: 'content' },
    ],
  });

  groups.push({
    label: 'Content library',
    items: [
      { name: 'Entries', href: '/dashboard/content', icon: Layers, module: 'content' },
      { name: 'Pages', href: '/dashboard/pages', icon: FileText, module: 'pages' },
      { name: 'Posts', href: '/dashboard/posts', icon: Newspaper, module: 'pages' },
      { name: 'Media library', href: '/dashboard/media', icon: ImageIcon, module: 'media' },
      { name: 'Categories and tags', href: '/dashboard/categories', icon: FolderTree, module: 'content' },
    ],
  });

  groups.push({
    label: 'Site operations',
    items: [
      { name: 'Visual editor', href: '/dashboard/builder', icon: Paintbrush, module: 'pages' },
      { name: 'Menus', href: '/dashboard/menus', icon: AlignLeft, module: 'menus', gate: 'menus' },
      { name: 'SEO and meta', href: '/dashboard/seo', icon: SearchCheck, gate: 'seo' },
    ],
  });

  groups.push({
    label: 'Engagement',
    items: [
      { name: 'Forms', href: '/dashboard/forms', icon: FormInput, module: 'forms', gate: 'forms' },
      { name: 'Contacts', href: '/dashboard/crm', icon: Contact, module: 'crm' },
      { name: 'Email', href: '/dashboard/email', icon: Mail, module: 'email' },
      { name: 'Reservations', href: '/dashboard/reservations', icon: CalendarCheck, module: 'reservations' },
      { name: 'Analytics', href: '/dashboard/analytics', icon: LineChart, module: 'analytics' },
    ],
  });

  if (isSuperAdmin) {
    groups.push({
      label: 'Super admin',
      items: [
        { name: 'Tenants', href: '/dashboard/tenants', icon: Building2 },
        { name: 'Websites', href: '/dashboard/websites', icon: Globe },
      ],
    });
  }

  return groups;
}

const PREVIEW_PLANS: { value: Plan | null; label: string; hint: string }[] = [
  { value: null, label: 'Real', hint: 'Show your actual plan' },
  { value: 'starter', label: 'Starter', hint: 'Preview as Starter (trial)' },
  { value: 'studio', label: 'Studio', hint: 'Preview as Studio' },
  { value: 'agency', label: 'Agency', hint: 'Preview as Agency' },
];

function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  
  const {
    isSidebarOpen,
    toggleSidebar,
    closeSidebar,
    sidebarCollapsed,
    toggleCollapsed,
    previewPlan,
    setPreviewPlan,
    activeTenantId,
    activeTenantName,
    setActiveTenant,
  } = useUIStore();
  
  const apiOnline = useApiStatus();
  const { plan, isPreviewing, isSuperAdmin } = usePlan();
  const { isModuleEnabled } = useEnabledModules();

  useEffect(() => {
    if (!session?.user || activeTenantId) return;

    // Normal tenant user: their tenant id is in the session.
    if (session.user.tenantId) {
      setActiveTenant({
        id: session.user.tenantId,
        slug: session.user.tenantSlug || 'workspace',
        name: session.user.name || 'Workspace',
      });
      return;
    }

    // super_admin has no tenant of their own — resolve a real one (prefer
    // admin-workspace) so tenant-scoped features get a valid UUID, not a
    // slug placeholder. The tenant switcher can change it afterwards.
    let cancelled = false;
    (async () => {
      try {
        const tenants = await createPulseClient(session.accessToken).getTenants();
        if (cancelled || tenants.length === 0) return;
        const pick =
          tenants.find((t) => t.slug === 'admin-workspace') ?? tenants[0];
        setActiveTenant({ id: pick.id, slug: pick.slug, name: pick.name });
      } catch {
        /* leave unset — pages fall back to their own empty state */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, activeTenantId, setActiveTenant]);

  const role = session?.user?.role ?? '';
  // Items without a `module` key always show; items with one are hidden
  // once the tenant disables that module. Groups left with no items are
  // dropped so we don't render an empty section header.
  const navGroups = buildNav(isSuperAdmin)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.module || isModuleEnabled(item.module)),
    }))
    .filter((group) => group.items.length > 0);

  // Current page title for Breadcrumbs
  const activeNavItem = navGroups
    .flatMap((g) => g.items)
    .find((i) =>
      !i.external &&
      (i.href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(i.href)),
    );
  
  // Fall back to a Title-Cased last path segment for pages that aren't in
  // the sidebar (billing, setup, …) instead of mislabelling them all
  // "Settings".
  const pageTitle =
    activeNavItem?.name ??
    (pathname === '/dashboard'
      ? 'Dashboard'
      : (pathname.split('/').filter(Boolean).pop() ?? 'dashboard')
          .replace(/-/g, ' ')
          .replace(/^\w/, (c) => c.toUpperCase())
          .replace(/\b(crm|seo|api|faq)\b/gi, (c) => c.toUpperCase()));

  const handleLogout = async () => {
    await signOut({ callbackUrl: '/login' });
  };

  return (
    <div className="flex h-screen overflow-hidden bg-sidebar lg:p-3 lg:gap-3">
      
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/80 lg:hidden" onClick={closeSidebar} />
      )}

      {/* ─── LEFT SIDEBAR ────────────────────────────────────────────────────────── */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col -translate-x-full border-r border-border bg-sidebar transition-transform duration-200 lg:static lg:translate-x-0 lg:border-r-0 w-[240px]',
          isSidebarOpen && 'translate-x-0'
        )}
      >
        {/* Sidebar Header */}
        <div className="flex h-14 shrink-0 items-center justify-between px-4">
          <Link href="/dashboard" className="flex items-center gap-2 font-medium text-foreground">
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-foreground" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" />
              <circle cx="12" cy="12" r="3.5" className="fill-brand" />
            </svg>
            <span>OMNI Pulse</span>
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden h-8 w-8 rounded-lg" onClick={closeSidebar}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Sidebar Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-6 custom-scrollbar">
          {navGroups.map((group, idx) => (
            <div key={idx} className="space-y-1">
              {group.label && (
                <p className="px-3 mb-2 text-xs text-neutral-500">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive = !item.external && (item.href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(item.href));
                  const hasChildren = !!item.children?.length;
                  const isOpen = hasChildren && (expanded.has(item.name) || isActive);
                  const isLocked = item.gate ? !hasFeature(plan, item.gate) : false;

                  const inner = (
                    <>
                      <item.icon
                        className={cn(
                          'h-[18px] w-[18px] shrink-0',
                          isLocked ? 'text-neutral-600' : isActive ? 'text-foreground' : 'text-neutral-500 group-hover:text-neutral-200'
                        )}
                      />
                      <span className="truncate">{item.name}</span>
                      {isLocked && item.gate && (
                        <span className="ml-auto inline-flex items-center gap-1 text-xs text-neutral-500">
                          <Lock className="h-3 w-3" strokeWidth={1.5} />
                          {PLAN_LABEL[hasFeature('studio', item.gate) ? 'studio' : 'agency']}
                        </span>
                      )}
                      {hasChildren && !isLocked && (
                        <ChevronDown className={cn('ml-auto h-3.5 w-3.5 transition-transform text-neutral-500 group-hover:text-neutral-200', isOpen && 'rotate-180')} />
                      )}
                    </>
                  );

                  const classes = cn(
                    'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors w-full text-left',
                    isLocked ? 'text-neutral-600 cursor-not-allowed' 
                             : isActive ? 'bg-surface text-foreground shadow-sm ring-1 ring-border' : 'text-neutral-400 hover:bg-surface-2/60 hover:text-neutral-200'
                  );

                  if (hasChildren) {
                    return (
                      <div key={item.name}>
                        <button
                          type="button"
                          onClick={() => {
                            if (isLocked) return;
                            setExpanded((prev) => {
                              const next = new Set(prev);
                              next.has(item.name) ? next.delete(item.name) : next.add(item.name);
                              return next;
                            });
                          }}
                          className={classes}
                        >
                          {inner}
                        </button>
                        {isOpen && !isLocked && (
                          <div className="mt-1 ml-4 border-l border-border/60 pl-3 space-y-0.5">
                            {item.children!.map((child) => {
                              const [childPath, childQuery] = child.href.split('?');
                              const childType = new URLSearchParams(childQuery).get('type');
                              const currentType = searchParams.get('type');
                              const childActive = pathname === childPath && (childType ? childType === currentType : !currentType);
                              return (
                                <Link
                                  key={child.name}
                                  href={child.href}
                                  onClick={closeSidebar}
                                  className={cn(
                                    'flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors',
                                    childActive ? 'text-foreground bg-surface-2' : 'text-neutral-500 hover:text-neutral-200 hover:bg-surface-2/60'
                                  )}
                                >
                                  <child.icon className="h-3.5 w-3.5 shrink-0" />
                                  {child.name}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return item.external ? (
                    <a key={item.name} href={item.href} target="_blank" rel="noopener noreferrer" className={classes}>
                      {inner}
                    </a>
                  ) : (
                    <Link key={item.name} href={item.href} onClick={closeSidebar} className={classes}>
                      {inner}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Settings stays in view while the list above scrolls */}
        <div className="shrink-0 border-t border-border px-3 pt-2">
          <Link 
            href="/dashboard/settings" 
            onClick={closeSidebar}
            className={cn(
              'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors w-full text-left',
              pathname.startsWith('/dashboard/settings') ? 'bg-surface text-foreground shadow-sm ring-1 ring-border' : 'text-neutral-400 hover:bg-surface-2/60 hover:text-neutral-200'
            )}
          >
            <Settings className={cn('h-[18px] w-[18px] shrink-0', pathname.startsWith('/dashboard/settings') ? 'text-foreground' : 'text-neutral-500 group-hover:text-neutral-200')} />
            <span>Settings</span>
          </Link>
        </div>

        <div className="shrink-0 flex items-center justify-between px-4 py-3">
          <span className="text-xs text-neutral-500">Theme</span>
          <ThemeToggle />
        </div>
      </aside>

      {/* ─── MAIN CONTENT COLUMN ─────────────────────────────────────────────────── */}
      <main className="flex flex-1 flex-col min-w-0 bg-background lg:rounded-2xl lg:border lg:border-border overflow-hidden">
        
        {process.env.NEXT_PUBLIC_DEMO_MODE !== 'false' && <DemoBanner />}

        {/* ─── TOP NAVIGATION BAR ────────────────────────────────────────────────── */}
        <header className="h-14 shrink-0 flex items-center justify-between px-4 lg:px-6 bg-background border-b border-border">
          <div className="flex items-center gap-3 flex-1">
            <Button variant="ghost" size="icon" className="lg:hidden h-8 w-8 rounded-lg -ml-2 text-neutral-400" onClick={toggleSidebar}>
              <Menu className="h-4 w-4" />
            </Button>
            
            {/* Breadcrumb / Title */}
            <div className="hidden sm:flex items-center whitespace-nowrap text-sm">
              <span className="text-neutral-500 cursor-default">OMNI</span>
              <span className="mx-2 text-neutral-600">/</span>
              <span className="font-medium text-foreground">{pageTitle}</span>
            </div>
            <div className="sm:hidden font-medium text-foreground">{pageTitle}</div>

            {/* Workspace switcher — super_admin only; renders nothing for regular users */}
            <div className="ml-2 sm:ml-4">
              <TenantSwitcher />
            </div>

            {/* Global Search */}
            <div className="hidden md:flex ml-8 max-w-md w-full relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
              <input 
                type="text" 
                placeholder="Search" 
                className="w-full h-10 bg-surface border border-border-strong rounded-full pl-10 pr-4 text-sm text-foreground placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-brand focus:border-brand transition-colors"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <kbd className="hidden lg:inline-flex items-center justify-center rounded border border-border-strong bg-surface-2 px-1.5 font-mono text-[11px] text-neutral-500">⌘K</kbd>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* API Status Indicator */}
            <div className="hidden lg:flex items-center gap-1.5 px-3 h-8 rounded-lg bg-surface border border-border-strong mr-2">
              <span className={cn('inline-flex h-1.5 w-1.5 rounded-full', apiOnline === null ? 'bg-neutral-500' : apiOnline ? 'bg-[#4cc38a]' : 'bg-[#e5484d]')} />
              <span className="text-xs text-neutral-400">
                {apiOnline === null ? 'Checking API' : apiOnline ? 'Connected' : 'Offline'}
              </span>
            </div>

            {/* Notifications & Help */}
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-neutral-400 hover:text-foreground">
              <HelpCircle className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-neutral-400 hover:text-foreground relative">
              <Bell className="h-4 w-4" />
            </Button>

            {/* User Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-1 flex items-center gap-2 h-8 rounded-full pl-1 pr-3 bg-surface hover:bg-surface-2 border border-border-strong transition-colors focus:outline-none">
                  <div className="h-6 w-6 rounded-full bg-surface-2 text-foreground flex items-center justify-center text-xs font-medium uppercase">
                    {session?.user?.name?.charAt(0) || 'U'}
                  </div>
                  <span className="text-xs text-neutral-300 truncate max-w-[100px] hidden sm:block">
                    {session?.user?.name?.split(' ')[0]}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={8} className="w-56">
                <div className="px-2 py-2 mb-1 border-b border-border">
                  <p className="text-sm font-medium text-foreground truncate">{session?.user?.name}</p>
                  <p className="text-xs text-neutral-400 truncate">{session?.user?.email}</p>
                  <p className="mt-2 text-xs text-neutral-500">
                    {role.charAt(0).toUpperCase() + role.slice(1).replace('_', ' ')} · {PLAN_LABEL[plan]}
                  </p>
                </div>

                {isSuperAdmin && (
                  <div className="px-2 py-1 mb-1 border-b border-border">
                    <p className="text-xs text-neutral-500 mb-1">Preview as plan</p>
                    <div className="grid grid-cols-2 gap-1">
                      {PREVIEW_PLANS.map((m) => (
                        <button
                          key={m.label}
                          onClick={() => setPreviewPlan(m.value)}
                          className={cn(
                            'text-left rounded-lg px-2 py-1.5 text-xs transition-colors',
                            previewPlan === m.value ? 'bg-surface-2 text-foreground' : 'text-neutral-400 hover:bg-surface-2/60'
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <DropdownMenuItem asChild>
                  <Link href="/dashboard/settings">Manage account</Link>
                </DropdownMenuItem>
                <DropdownMenuItem className="flex items-center justify-between">
                  Dark mode <Moon className="h-3.5 w-3.5 text-neutral-500" />
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" className="flex items-center gap-2" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* ─── PAGE CONTENT ──────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          <div className="p-4 lg:p-8 max-w-[1600px] mx-auto min-h-full">
            <div key={pathname} className="anim-page h-full">
              {children}
            </div>
          </div>
        </div>
      </main>

      <SupportWidget />
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-background text-neutral-400">Loading workspace</div>}>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </Suspense>
  );
}
