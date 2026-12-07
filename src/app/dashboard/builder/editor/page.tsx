'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { createPulseClient } from '@/lib/novus-pulse-client';
import { usePages, useUpdatePage, useCreatePage, useDeletePage } from '@/hooks/usePages';
import { useHistory } from '@/lib/use-history';
import { PlanGate } from '@/components/plan-gate';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/lib/toast';
import {
  Monitor,
  Tablet,
  Smartphone,
  LayoutTemplate,
  Palette,
  Plus,
  Eye,
  ArrowLeft,
  UploadCloud,
  GripVertical,
  Link2,
  Undo2,
  Redo2,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { BLOCK_TYPES, FIELD_SCHEMA, createBlock, type Block, type BlockType, type FieldDef } from '@/lib/blocks';
import { BlockRenderer } from '@/components/builder/block-renderer';
import { SortableBlockRow } from '@/components/builder/sortable-block-row';
import { getSiteSchemaForTenant, createSiteBlock, siteBlockName, type SiteSchema } from '@/lib/site-schemas';
import { useUIStore } from '@/store/useStore';
import { DEVICES, MSG, applyTextEdit, canvasUrl, findBlockForType, fitScale, originOf, readSiteMessage, type Device, type EditorBlock } from '@/lib/editor-bridge';

const DEFAULT_THEME = {
  colors: { primary: '#ee5a6b', background: '#0a0a0a', surface: '#121212', accent: '#d94a5c' },
  fonts: { body: 'Inter', heading: 'Outfit' },
  borderRadius: '12px',
};

const FONT_OPTIONS = ['Inter', 'Outfit', 'Roboto', 'Playfair Display', 'Space Grotesk'];
import { useSiteInfo } from '@/hooks/useSiteInfo';

function mergeWithDefaults(defaults: unknown, saved: unknown): unknown {
  if (saved === undefined || saved === null) return defaults;
  if (Array.isArray(saved)) return saved;
  if (typeof saved === 'object' && typeof defaults === 'object' && !Array.isArray(defaults)) {
    const out: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
    const defaultsObj = defaults as Record<string, unknown>;
    const savedObj = saved as Record<string, unknown>;
    for (const key of Object.keys(savedObj)) out[key] = mergeWithDefaults(defaultsObj?.[key], savedObj[key]);
    return out;
  }
  return saved;
}

export default function VisualEditorPage() {
  return (
    <Suspense fallback={null}>
      <VisualEditor />
    </Suspense>
  );
}

function VisualEditor() {
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: pages, isLoading: pagesLoading } = usePages();
  const { mutateAsync: updatePage } = useUpdatePage();
  const { mutateAsync: createPage, isPending: creatingPage } = useCreatePage();
  const { mutateAsync: deletePage } = useDeletePage();

  /** Create a blank page and jump straight into editing it. */
  const handleCreatePage = async (title: string, slug: string) => {
    const created = await createPage({ title, slug, type: 'page', content: { blocks: [] }, published: false });
    toast.success(`Page "${title}" created`);
    selectPage((created as { id: string }).id);
  };

  /** Delete a page, then fall back to another one so the editor never lands empty-handed. */
  const handleDeletePage = async (id: string) => {
    await deletePage(id);
    toast.success('Page deleted');
    const remaining = (pages ?? []).filter((p) => p.id !== id);
    const next = remaining.find((p) => p.slug === 'home') ?? remaining[0];
    setActivePageId(next?.id ?? null);
    router.replace(next ? `/dashboard/builder/editor?page=${next.id}` : '/dashboard/builder/editor');
  };

  const [activePageId, setActivePageId] = useState<string | null>(searchParams.get('page'));
  const [theme, setTheme] = useState(DEFAULT_THEME);

  // Resolved selection: whatever the user explicitly picked, else the
  // tenant's "home" page, else the first page — derived during render
  // instead of an effect+setState, so there's no extra render pass.
  const activePage = useMemo(() => {
    if (!pages || pages.length === 0) return null;
    if (activePageId) {
      const chosen = pages.find((p) => p.id === activePageId);
      if (chosen) return chosen;
    }
    return pages.find((p) => p.slug === 'home' && p.type === 'page') ?? pages[0];
  }, [pages, activePageId]);

  // Load the tenant's theme.
  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    (async () => {
      try {
        const pulse = createPulseClient(session.accessToken);
        const tenant = await pulse.getMyTenant();
        const saved = (tenant as { theme?: typeof DEFAULT_THEME }).theme;
        if (!cancelled && saved) setTheme(mergeWithDefaults(DEFAULT_THEME, saved) as typeof DEFAULT_THEME);
      } catch {
        // Fallback to default theme
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session?.accessToken]);

  const { data: products = [] } = useQuery({
    queryKey: ['products', 'preview'],
    queryFn: async () => {
      const pulse = createPulseClient(session?.accessToken);
      const list = (await pulse.getProducts()) as Record<string, unknown>[];
      return list.map((p) => ({
        id: p.id as string,
        title: (p.title as string) ?? (p.name as string) ?? 'Product',
        price: p.price as number | undefined,
        imageUrl: (p.imageUrl as string) ?? (p.images as string[] | undefined)?.[0],
      }));
    },
    enabled: !!session?.accessToken,
  });

  const selectPage = (id: string) => {
    setActivePageId(id);
    router.replace(`/dashboard/builder/editor?page=${id}`);
  };

  // Resolve the linked-site schema from the ACTIVE PROJECT, not the logged-in
  // user. A super_admin editing another tenant's site (e.g. selecting torre-ks
  // while signed in as admin-workspace) loads that tenant's content via
  // activeTenantId — the schema, labels and fields must key off the same tenant
  // or the editor falls back to the generic registry and shows raw type names
  // with "no editable content". Normal users' activeTenantSlug equals their own.
  const activeTenantSlug = useUIStore((s) => s.activeTenantSlug);
  const siteSchema = getSiteSchemaForTenant(activeTenantSlug ?? session?.user?.tenantSlug);

  return (
    <PlanGate feature="themes">
      <div className="flex h-[calc(100vh-5.75rem)] -mx-6 -my-6 bg-neutral-950 overflow-hidden">
        {activePage ? (
          <PageWorkspace
            key={activePage.id}
            page={activePage}
            pages={pages ?? []}
            pagesLoading={pagesLoading}
            onSelectPage={selectPage}
            onCreatePage={handleCreatePage}
            onDeletePage={handleDeletePage}
            creatingPage={creatingPage}
            theme={theme}
            setTheme={setTheme}
            products={products}
            updatePage={updatePage}
            session={session}
            siteSchema={siteSchema}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-neutral-500 text-sm">
            {pagesLoading ? (
              'Loading pages…'
            ) : (
              <>
                <p>No pages yet — create your first one.</p>
                <Button
                  className="gap-2"
                  disabled={creatingPage}
                  onClick={() => handleCreatePage('Home', 'home')}
                >
                  <Plus className="h-4 w-4" /> Create home page
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .dot-pattern { background-image: radial-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px); background-size: 20px 20px; }
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #333; border-radius: 10px; }
      `,
        }}
      />
    </PlanGate>
  );
}

function PageWorkspace({
  page,
  pages,
  pagesLoading,
  onSelectPage,
  onCreatePage,
  onDeletePage,
  creatingPage,
  theme,
  setTheme,
  products,
  updatePage,
  session,
  siteSchema,
}: {
  page: NonNullable<ReturnType<typeof usePages>['data']>[number];
  pages: NonNullable<ReturnType<typeof usePages>['data']>;
  pagesLoading: boolean;
  onSelectPage: (id: string) => void;
  onCreatePage: (title: string, slug: string) => Promise<void>;
  onDeletePage: (id: string) => Promise<void>;
  creatingPage: boolean;
  theme: typeof DEFAULT_THEME;
  setTheme: React.Dispatch<React.SetStateAction<typeof DEFAULT_THEME>>;
  products: { id: string; title: string; price?: number; imageUrl?: string }[];
  updatePage: ReturnType<typeof useUpdatePage>['mutateAsync'];
  session: ReturnType<typeof useSession>['data'];
  siteSchema: SiteSchema | null;
}) {
  const [activeTab, setActiveTab] = useState<'sections' | 'theme'>('sections');
  const { siteUrl, isLoading: siteUrlLoading } = useSiteInfo();
  const activeTenantName = useUIStore((s) => s.activeTenantName);

  // Where to actually point the preview iframe. The backend's site discovery
  // (configured production domain, or a dev-scanned localhost port for the
  // ACTIVE tenant) is authoritative; the schema's own `siteUrl` is only a
  // last-resort constant for its canonical dev port. Never trust the schema
  // constant over a real discovered URL — that's what pinned every super_admin
  // to kiqa-dev's localhost:21113 regardless of which workspace was selected.
  const previewUrl = siteUrl ?? siteSchema?.siteUrl ?? null;
  const {
    state: blocks,
    set: setBlocks,
    setDebounced: setBlocksDebounced,
    flush: flushBlockHistory,
    undo: undoBlocks,
    redo: redoBlocks,
    canUndo,
    canRedo,
  } = useHistory<Block[]>(() => {
    const content = page.content as { blocks?: Block[] } | undefined;
    if (Array.isArray(content?.blocks) && content.blocks.length) return content.blocks;
    // Linked-site home page with nothing saved yet: pre-populate the editor
    // with the site's real sections (seeded copy) so they're "already sitting
    // in there" ready to edit/reorder — not saved until Publish.
    if (siteSchema && page.slug === 'home') {
      return siteSchema.defaultOrder.map((type) => createSiteBlock(type, siteSchema));
    }
    return [];
  }, 50);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const blockTypeOptions = siteSchema?.blockTypes ?? BLOCK_TYPES;
  const fieldSchema = (siteSchema?.fieldSchema ?? FIELD_SCHEMA) as Record<string, FieldDef[]>;
  const blockLabel = (type: string) => (siteSchema ? siteBlockName(type, siteSchema) : (BLOCK_TYPES.find((t) => t.type === type)?.name ?? type));

  const addBlock = (type: string) => {
    const block = siteSchema ? createSiteBlock(type, siteSchema) : createBlock(type as BlockType);
    setBlocks((prev) => [...prev, block]);
    setSelectedBlockId(block.id);
    setAddMenuOpen(false);
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    if (selectedBlockId === id) setSelectedBlockId(null);
  };

  const toggleBlockHidden = (id: string) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, hidden: !b.hidden } : b)));
  };

  const moveBlock = (id: string, direction: -1 | 1) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  // Text/select/list field edits go through the debounced setter so a burst
  // of keystrokes collapses into a single undo step instead of one per
  // character (see src/lib/use-history.ts).
  const updateBlockProp = (id: string, key: string, value: unknown) => {
    setBlocksDebounced((prev) => prev.map((b) => (b.id === id ? { ...b, props: { ...b.props, [key]: value } } : b)));
  };

  // dnd-kit sensors: pointer with a small activation distance so a plain
  // click on the grip handle doesn't register as a drag, plus keyboard
  // support (Tab to the grip, Space to lift, arrows to move, Space to drop).
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragStart = (event: DragStartEvent) => setActiveDragId(String(event.active.id));
  const handleDragOver = (event: DragOverEvent) => setOverId(event.over ? String(event.over.id) : null);
  const handleDragCancel = () => {
    setActiveDragId(null);
    setOverId(null);
  };
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    setOverId(null);
    if (!over || active.id === over.id) return;
    setBlocks((prev) => {
      const oldIndex = prev.findIndex((b) => b.id === active.id);
      const newIndex = prev.findIndex((b) => b.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  // Cmd/Ctrl+Z to undo, Cmd/Ctrl+Shift+Z to redo — global to the editor.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      e.preventDefault();
      if (e.shiftKey) redoBlocks();
      else undoBlocks();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undoBlocks, redoBlocks]);

  // --- Canvas: size, device, and the conversation with the website inside the iframe ---
  const [device, setDevice] = useState<Device>('desktop');
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });
  const [editorOrigin, setEditorOrigin] = useState<string | null>(null);
  const [frameReady, setFrameReady] = useState(false);
  const pageWidth = DEVICES[device].width;
  const scale = fitScale(canvasSize.w - 32, pageWidth);
  const canvasSrc = useMemo(() => (previewUrl && editorOrigin ? canvasUrl(previewUrl, editorOrigin) : null), [previewUrl, editorOrigin]);
  const siteOrigin = previewUrl ? originOf(previewUrl) : null;
  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const skipHighlight = useRef(false);

  useEffect(() => setEditorOrigin(window.location.origin), []);
  useEffect(() => setFrameReady(false), [canvasSrc]);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const measure = () => setCanvasSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sendToSite = (msg: Record<string, unknown>) => {
    if (siteOrigin) iframeRef.current?.contentWindow?.postMessage(msg, siteOrigin);
  };

  // The page shows the DRAFT: every change goes to the site as soon as it is made.
  useEffect(() => {
    if (!siteSchema || !frameReady) return;
    const t = setTimeout(() => sendToSite({ type: MSG.draft, blocks }), 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, frameReady, siteSchema]);

  // Clicks and typing on the page.
  useEffect(() => {
    if (!siteOrigin) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== siteOrigin || e.source !== iframeRef.current?.contentWindow) return;
      const msg = readSiteMessage(e.data);
      if (!msg) return;
      if (msg.type === 'ready') setFrameReady(true);
      else if (msg.type === 'select') {
        const block = msg.block ? findBlockForType(blocksRef.current, msg.block) : undefined;
        skipHighlight.current = true;
        setActiveTab('sections');
        setSelectedBlockId(block?.id ?? null);
        if (block) requestAnimationFrame(() => {
          // Scroll only the sections list; scrollIntoView would also move the whole dashboard.
          const row = document.getElementById(`row-${block.id}`);
          const list = row?.closest('.custom-scrollbar') as HTMLElement | null;
          if (row && list) list.scrollTo({ top: row.offsetTop - list.offsetTop - 8, behavior: 'smooth' });
        });
      } else if (msg.type === 'edit') {
        setBlocks((prev) => applyTextEdit(prev as EditorBlock[], msg.path, msg.value) as Block[]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [siteOrigin, setBlocks]);

  const selectBlockFromPanel = (id: string) => {
    const next = selectedBlockId === id ? null : id;
    setSelectedBlockId(next);
    const type = blocks.find((b) => b.id === id)?.type;
    if (next && type) sendToSite({ type: MSG.highlight, block: type });
  };

  const handleSave = async (publish?: boolean) => {
    flushBlockHistory();
    setSaving(true);
    try {
      const pulse = createPulseClient(session?.accessToken);
      await Promise.all([
        updatePage({
          id: page.id,
          data: {
            content: { ...(page.content ?? {}), blocks },
            ...(publish !== undefined ? { published: publish } : {}),
          },
        }),
        pulse.updateMyTheme(theme),
      ]);
      toast.success(publish ? 'Page published to your live site!' : 'Draft saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const updateThemeColor = (key: keyof typeof theme.colors, value: string) => {
    setTheme((prev) => ({ ...prev, colors: { ...prev.colors, [key]: value } }));
  };

  return (
    <div className="flex h-full min-w-0 flex-1 flex-col">
      {/* TOP BAR: page, device, undo/redo, save and publish: always in view */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-neutral-800 bg-neutral-950 px-3">
        <Link href="/dashboard/builder" title="Back">
          <Button variant="ghost" size="icon" className="h-8 w-8 text-neutral-400 hover:text-white">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <select
          className="h-8 w-44 min-w-0 rounded-md border border-neutral-800 bg-neutral-900 px-2 text-sm text-white"
          value={page.id}
          onChange={(e) => onSelectPage(e.target.value)}
          disabled={pagesLoading || !pages.length}
          aria-label="Page"
        >
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title} {p.published ? '' : '(draft)'}
            </option>
          ))}
        </select>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-neutral-400 hover:text-white" onClick={() => setNewPageOpen(true)} title="New page">
          <Plus className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 text-neutral-400 hover:text-red-400 disabled:opacity-30"
          onClick={() => {
            // Never delete the last page: the editor would have nothing to show.
            if (pages.length <= 1) {
              toast.error("Can't delete the only page");
              return;
            }
            if (window.confirm(`Delete page "${page.title}"? This cannot be undone.`)) onDeletePage(page.id);
          }}
          disabled={pages.length <= 1}
          title="Delete page"
        >
          <Trash2 className="h-4 w-4" />
        </Button>

        <div className="mx-auto flex items-center gap-1 rounded-lg border border-white/5 bg-neutral-900 p-0.5" role="group" aria-label="Device">
          {(Object.keys(DEVICES) as Device[]).map((d) => {
            const Icon = d === 'desktop' ? Monitor : d === 'tablet' ? Tablet : Smartphone;
            return (
              <button
                key={d}
                onClick={() => setDevice(d)}
                title={`${DEVICES[d].label} ${DEVICES[d].width}px`}
                aria-pressed={device === d}
                className={cn('flex h-7 w-8 items-center justify-center rounded-md transition-colors', device === d ? 'bg-neutral-700 text-white' : 'text-neutral-500 hover:text-white')}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
          <span className="px-2 text-[11px] tabular-nums text-neutral-500" data-testid="canvas-zoom">
            {DEVICES[device].width}px · {Math.round(scale * 100)}%
          </span>
        </div>

        <Button variant="ghost" size="icon" className="h-8 w-8 text-neutral-400 hover:text-white disabled:opacity-30" onClick={() => undoBlocks()} disabled={!canUndo} title="Undo (Cmd/Ctrl+Z)">
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-neutral-400 hover:text-white disabled:opacity-30" onClick={() => redoBlocks()} disabled={!canRedo} title="Redo (Cmd/Ctrl+Shift+Z)">
          <Redo2 className="h-4 w-4" />
        </Button>
        <a
          href={previewUrl ?? '/dashboard/settings/site'}
          target={previewUrl ? '_blank' : undefined}
          rel="noreferrer"
          className="flex items-center gap-1.5 px-2 text-xs text-neutral-400 transition-colors hover:text-white"
          title="Open the live site"
        >
          <Eye className="h-3.5 w-3.5" /> {previewUrl ? 'Live site' : 'Connect site'}
        </a>
        <Button variant="outline" size="sm" className="h-8 border-neutral-700 text-white hover:bg-neutral-900" onClick={() => handleSave(false)} disabled={saving} data-testid="save-draft">
          {saving ? 'Saving...' : 'Save Draft'}
        </Button>
        <Button size="sm" className="h-8 gap-1.5 bg-brand font-semibold text-black hover:bg-brand/90" onClick={() => handleSave(true)} disabled={saving} data-testid="publish">
          <UploadCloud className="h-4 w-4" />
          Publish
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* LEFT: sections and theme */}
        <div className="z-10 flex w-80 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900/80">
        {/* Tabs */}
          <div className="flex p-2 gap-1 bg-neutral-950 border-b border-neutral-800">
            <button
              onClick={() => setActiveTab('sections')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-colors',
                activeTab === 'sections' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200',
              )}
            >
              <LayoutTemplate className="h-3.5 w-3.5" /> Sections
            </button>
            <button
              onClick={() => setActiveTab('theme')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded-lg transition-colors',
                activeTab === 'theme' ? 'bg-neutral-800 text-white' : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200',
              )}
            >
              <Palette className="h-3.5 w-3.5" /> Theme Settings
            </button>
          </div>

          {/* Scrollable content */}
          <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
            {activeTab === 'sections' && (
              <div className="space-y-4">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragStart={handleDragStart}
                  onDragOver={handleDragOver}
                  onDragEnd={handleDragEnd}
                  onDragCancel={handleDragCancel}
                >
                  <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2">
                      {blocks.map((block, i) => (
                        <div key={block.id} id={`row-${block.id}`}>
                        <SortableBlockRow
                          block={block}
                          index={i}
                          isLast={i === blocks.length - 1}
                          isSelected={selectedBlockId === block.id}
                          isDropTarget={activeDragId !== null && overId === block.id && activeDragId !== block.id}
                          label={blockLabel(block.type)}
                          fields={fieldSchema[block.type] ?? []}
                          onSelect={() => selectBlockFromPanel(block.id)}
                          onToggleHidden={() => toggleBlockHidden(block.id)}
                          onMoveUp={() => moveBlock(block.id, -1)}
                          onMoveDown={() => moveBlock(block.id, 1)}
                          onRemove={() => removeBlock(block.id)}
                          onFieldChange={(key, value) => updateBlockProp(block.id, key, value)}
                        />
                        </div>
                      ))}
                    </div>
                  </SortableContext>
                  <DragOverlay>
                    {activeDragId ? (
                      <div className="rounded-lg border border-brand bg-neutral-900 shadow-lg px-3 py-3 flex items-center gap-3">
                        <GripVertical className="h-4 w-4 text-neutral-500 shrink-0" />
                        <span className="text-sm font-medium text-white truncate">{blockLabel(blocks.find((b) => b.id === activeDragId)?.type ?? '')}</span>
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>

                <div className="relative">
                  <Button
                    variant="outline"
                    className="w-full border-dashed border-neutral-700 text-neutral-300 hover:bg-neutral-900 gap-2"
                    onClick={() => setAddMenuOpen((o) => !o)}
                  >
                    <Plus className="h-4 w-4" /> Add section
                  </Button>
                  {addMenuOpen && (
                    <div className="absolute left-0 right-0 mt-2 rounded-lg border border-neutral-800 bg-neutral-900 shadow-lg z-20 max-h-80 overflow-y-auto">
                      {blockTypeOptions.map((bt) => (
                        <button
                          key={bt.type}
                          onClick={() => addBlock(bt.type)}
                          className="w-full text-left px-3 py-2.5 hover:bg-neutral-800 transition-colors border-b border-neutral-800/60 last:border-0"
                        >
                          <p className="text-sm font-medium text-white">{bt.name}</p>
                          <p className="text-xs text-neutral-500">{bt.description}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'theme' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-xs font-semibold text-neutral-500 mb-3">Colors</h3>
                  <div className="space-y-3">
                    <ColorPicker label="Primary Brand" value={theme.colors.primary} onChange={(v) => updateThemeColor('primary', v)} />
                    <ColorPicker label="Background" value={theme.colors.background} onChange={(v) => updateThemeColor('background', v)} />
                    <ColorPicker label="Surface (Cards)" value={theme.colors.surface} onChange={(v) => updateThemeColor('surface', v)} />
                    <ColorPicker label="Accent" value={theme.colors.accent} onChange={(v) => updateThemeColor('accent', v)} />
                  </div>
                </div>

                <div className="border-t border-neutral-800 pt-6">
                  <h3 className="text-xs font-semibold text-neutral-500 mb-3">Typography</h3>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label className="text-xs text-neutral-400">Headings font</Label>
                      <select
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-lg h-9 text-sm px-3 text-white"
                        value={theme.fonts.heading}
                        onChange={(e) => setTheme((t) => ({ ...t, fonts: { ...t.fonts, heading: e.target.value } }))}
                      >
                        {FONT_OPTIONS.map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-neutral-400">Body font</Label>
                      <select
                        className="w-full bg-neutral-950 border border-neutral-800 rounded-lg h-9 text-sm px-3 text-white"
                        value={theme.fonts.body}
                        onChange={(e) => setTheme((t) => ({ ...t, fonts: { ...t.fonts, body: e.target.value } }))}
                      >
                        {FONT_OPTIONS.map((f) => (
                          <option key={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

        </div>

        {/* CANVAS: the real site at true width, scaled to fit */}
        <div className="relative flex min-w-0 flex-1 flex-col bg-[#161616] dot-pattern">
          <div ref={canvasRef} className="relative min-h-0 flex-1 overflow-hidden" data-testid="canvas">
            {siteSchema ? (
              canvasSrc ? (
                <div className="absolute left-1/2 top-4 -translate-x-1/2 overflow-hidden rounded-md bg-white shadow-2xl ring-1 ring-white/10" style={{ width: pageWidth * scale, height: Math.max(0, canvasSize.h - 32) }}>
                  <iframe
                    key={canvasSrc}
                    ref={iframeRef}
                    src={canvasSrc}
                    title={siteSchema.siteName}
                    data-testid="canvas-frame"
                    className="block border-none bg-white"
                    style={{ width: pageWidth, height: Math.max(0, canvasSize.h - 32) / scale, transform: `scale(${scale})`, transformOrigin: 'top left' }}
                  />
                </div>
              ) : (
                <SiteOfflinePanel siteName={activeTenantName ?? siteSchema.siteName} loading={siteUrlLoading} />
              )
            ) : (
              <div className="absolute inset-4 flex justify-center overflow-y-auto">
                <div className="h-fit min-h-full overflow-hidden rounded-md bg-white shadow-2xl ring-1 ring-white/10" style={{ width: Math.min(pageWidth, Math.max(0, canvasSize.w - 32)) }}>
                  <BlockRenderer blocks={blocks} theme={theme} products={products} selectedBlockId={selectedBlockId} onSelectBlock={setSelectedBlockId} />
                </div>
              </div>
            )}
          </div>
          <div className="flex h-7 shrink-0 items-center justify-between border-t border-white/5 bg-neutral-950 px-3 text-[11px] text-neutral-500">
            <span className="flex items-center gap-1.5">
              <Link2 className="h-3 w-3" /> Editing <span className="font-medium text-neutral-300">{activeTenantName ?? siteSchema?.siteName ?? 'workspace'}</span>
            </span>
            <span>{siteSchema ? 'Click a section to select it · double-click text to type · Publish to go live' : 'Click a section to select it'}</span>
          </div>
        </div>
      </div>
        {newPageOpen && (
          <NewPageModal
            onClose={() => setNewPageOpen(false)}
            creating={creatingPage}
            existingSlugs={pages.map((p) => p.slug)}
            onCreate={async (title, slug) => {
              await onCreatePage(title, slug);
              setNewPageOpen(false);
            }}
          />
        )}
    </div>
  );
}

/** Small modal to name + slug a new page. Slugifies the title as you type. */
function NewPageModal({
  onClose,
  onCreate,
  creating,
  existingSlugs,
}: {
  onClose: () => void;
  onCreate: (title: string, slug: string) => Promise<void>;
  creating: boolean;
  existingSlugs: string[];
}) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);

  const slugify = (v: string) =>
    v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

  const effectiveSlug = slugEdited ? slugify(slug) : slugify(title);
  const duplicate = existingSlugs.includes(effectiveSlug);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return toast.error('Title is required');
    if (!effectiveSlug) return toast.error('Slug is required');
    if (duplicate) return toast.error('A page with that slug already exists');
    try {
      await onCreate(title.trim(), effectiveSlug);
    } catch (err: any) {
      toast.error(err?.message || 'Could not create page');
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <form onSubmit={submit} className="relative w-full max-w-md space-y-4 rounded-xl border border-neutral-800 bg-neutral-950 p-6 shadow-lg">
        <h3 className="font-semibold text-white">New page</h3>
        <div className="space-y-1.5">
          <Label htmlFor="np-title">Title</Label>
          <Input
            id="np-title"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="About"
            className="bg-neutral-900"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="np-slug">Slug</Label>
          <Input
            id="np-slug"
            value={slugEdited ? slug : effectiveSlug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value);
            }}
            placeholder="about"
            className="bg-neutral-900"
          />
          <p className="text-[11px] text-neutral-500">
            URL: /{effectiveSlug || '…'}{duplicate && <span className="text-red-400"> · already exists</span>}
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={creating || duplicate} className="gap-2">
            {creating && <Plus className="h-4 w-4 animate-spin" />} Create page
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * Shown in the preview pane when we have a linked-site schema but no reachable
 * URL for it — the site isn't running locally and no production domain is set.
 * Beats a blank white iframe that looks like a broken editor.
 */
function SiteOfflinePanel({ siteName, loading }: { siteName: string; loading: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-neutral-950 p-10 text-center">
      {loading ? (
        <p className="text-sm text-neutral-500">Locating {siteName}…</p>
      ) : (
        <>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-900 ring-1 ring-white/10">
            <Eye className="h-5 w-5 text-neutral-600" />
          </div>
          <p className="text-sm font-medium text-neutral-300">Can&apos;t reach {siteName}&apos;s site</p>
          <p className="max-w-sm text-xs leading-relaxed text-neutral-500">
            Your section and theme edits still save. To see a live preview here, run the
            site locally or set its production domain in{' '}
            <Link href="/dashboard/settings/site" className="text-foreground hover:underline">
              Settings → Site Connection
            </Link>
            .
          </p>
        </>
      )}
    </div>
  );
}

function ColorPicker({ label, value, onChange }: { label: string; value: string; onChange: (val: string) => void }) {
  return (
    <div className="flex items-center justify-between group">
      <Label className="text-sm text-neutral-300 font-medium">{label}</Label>
      <div className="flex items-center gap-2 bg-neutral-950 p-1 rounded-lg border border-neutral-800 ring-1 ring-transparent focus-within:ring-brand/50 transition-[color,background-color,border-color,opacity,transform]">
        <Input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="p-0 border-0 w-6 h-6 rounded cursor-pointer [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-sm"
        />
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="h-6 w-20 border-0 bg-transparent text-xs font-mono p-0 focus-visible:ring-0 text-neutral-400" />
      </div>
    </div>
  );
}
