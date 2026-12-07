// The visual editor <-> website iframe protocol, and the pure edits it triggers.
// Erasable TypeScript only (no enums/parameter properties) so the live-tests can import it with plain node.

export const MSG = {
  ready: 'NOVUS_EDIT_READY',
  draft: 'NOVUS_DRAFT',
  select: 'NOVUS_SELECT',
  edit: 'NOVUS_EDIT',
  highlight: 'NOVUS_HIGHLIGHT',
} as const;

export type EditorBlock = { id: string; type: string; props: Record<string, unknown>; hidden?: boolean };

export const DEVICES = {
  desktop: { label: 'Desktop', width: 1440 },
  tablet: { label: 'Tablet', width: 820 },
  mobile: { label: 'Phone', width: 390 },
} as const;
export type Device = keyof typeof DEVICES;

/** The site's address with the marker that switches its editing mode on. */
export function canvasUrl(siteUrl: string, editorOrigin: string): string | null {
  try {
    const u = new URL(siteUrl);
    u.searchParams.set('cmsEdit', editorOrigin);
    return u.toString();
  } catch {
    return null;
  }
}

export function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** Scale that fits a page of `pageWidth` into `available` pixels, never enlarging. */
export function fitScale(available: number, pageWidth: number): number {
  if (!(available > 0) || !(pageWidth > 0)) return 1;
  return Math.min(1, available / pageWidth);
}

/** The block a path belongs to: the first visible block of that type, else the first of that type. */
export function findBlockForType(blocks: EditorBlock[], type: string): EditorBlock | undefined {
  return blocks.find((b) => b.type === type && !b.hidden) ?? blocks.find((b) => b.type === type);
}

/**
 * Apply a text edit made on the page. Paths: "kiqa-hero.sub" or "kiqa-work.projects.1.name".
 * Returns the same array when nothing changes (unknown block, bad path, same value).
 */
export function applyTextEdit(blocks: EditorBlock[], path: string, value: string): EditorBlock[] {
  const parts = path.split('.');
  const itemPath = parts.length === 4 && /^\d+$/.test(parts[2]);
  if (!(parts.length === 2 || itemPath) || parts.some((p) => !p)) return blocks;
  const block = findBlockForType(blocks, parts[0]);
  if (!block) return blocks;
  const key = parts[1];

  let props: Record<string, unknown>;
  if (itemPath) {
    const list = block.props[key];
    const index = Number(parts[2]);
    if (!Array.isArray(list) || index >= list.length || !list[index] || typeof list[index] !== 'object') return blocks;
    if ((list[index] as Record<string, unknown>)[parts[3]] === value) return blocks;
    const next = list.slice();
    next[index] = { ...(list[index] as Record<string, unknown>), [parts[3]]: value };
    props = { ...block.props, [key]: next };
  } else {
    if (block.props[key] === value) return blocks;
    props = { ...block.props, [key]: value };
  }
  return blocks.map((b) => (b === block ? { ...b, props } : b));
}

/** Parse a message from the page; null when it is not ours. */
export function readSiteMessage(
  data: unknown,
):
  | { type: 'ready' }
  | { type: 'select'; path: string | null; block: string | null }
  | { type: 'edit'; path: string; value: string }
  | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.type === MSG.ready) return { type: 'ready' };
  if (d.type === MSG.select) {
    return {
      type: 'select',
      path: typeof d.path === 'string' ? d.path : null,
      block: typeof d.block === 'string' ? d.block : null,
    };
  }
  if (d.type === MSG.edit && typeof d.path === 'string' && typeof d.value === 'string') {
    return { type: 'edit', path: d.path, value: d.value };
  }
  return null;
}
