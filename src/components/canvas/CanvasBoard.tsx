import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { ArrowUpRight, Clapperboard, Code2, Maximize2, MessageSquare, Minus, Plus, RotateCcw, Spline, StickyNote, Trash2 } from 'lucide-react';
import { load, save } from '@/lib/storage';
import type { Mode } from '@/lib/types';

type Kind = 'note' | 'chat' | 'motion' | 'cinema' | 'build';
interface Node { id: string; kind: Kind; x: number; y: number; title: string; body: string }
interface Edge { id: string; from: string; to: string }
interface View { x: number; y: number; k: number }
interface Board { nodes: Node[]; edges: Edge[]; view: View }
type Drag =
  | { type: 'pan'; sx: number; sy: number; ox: number; oy: number }
  | { type: 'node'; id: string; sx: number; sy: number; nx: number; ny: number }
  | { type: 'link'; from: string; x: number; y: number };

const KEY = 'hina.canvas';
const NW = 232, NH = 136;
const KINDS: Record<Kind, { label: string; icon: typeof StickyNote; tone: string; mode?: Mode }> = {
  note: { label: 'Note', icon: StickyNote, tone: 'text-warn' },
  chat: { label: 'Chat', icon: MessageSquare, tone: 'text-accent', mode: 'chat' },
  motion: { label: 'Motion', icon: Spline, tone: 'text-cyan', mode: 'motion' },
  cinema: { label: 'Cinema', icon: Clapperboard, tone: 'text-err', mode: 'cinema' },
  build: { label: 'Build', icon: Code2, tone: 'text-ok', mode: 'build' },
};

const uid = () => Math.random().toString(36).slice(2, 10);
const seed = (): Board => {
  const n = (kind: Kind, x: number, y: number, title: string, body: string): Node => ({ id: kind, kind, x, y, title, body });
  return {
    nodes: [
      n('note', 40, 160, 'Brief', 'Launch film for HINA OS: confident, cinematic, minimal. 15s vertical cut plus a landing page.'),
      n('chat', 330, 40, 'Script & beats', 'Ask HINA for a 6-beat script and a one-line hook.'),
      n('cinema', 330, 260, 'Storyboard', 'Six shots, dusk palette, slow push-ins. Approve keyframes before generating.'),
      n('motion', 620, 160, 'Title card', 'KatanaSlice on the name, 9:16, 60fps, cut on the drop.'),
      n('build', 910, 160, 'Landing page', 'Hero with the title card, three feature blocks, waitlist form.'),
    ],
    edges: [
      { id: 'e1', from: 'note', to: 'chat' },
      { id: 'e2', from: 'note', to: 'cinema' },
      { id: 'e3', from: 'chat', to: 'motion' },
      { id: 'e4', from: 'cinema', to: 'motion' },
      { id: 'e5', from: 'motion', to: 'build' },
    ],
    view: { x: 40, y: 60, k: 0.9 },
  };
};

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.5);
  return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
};

export default function CanvasBoard({ onOpen }: { onOpen: (m: Mode) => void }) {
  const [board, setBoard] = useState<Board>(() => {
    const b = load<Board | null>(KEY, null);
    return b?.nodes && b.edges && b.view ? b : seed();
  });
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const { nodes, edges, view } = board;

  useEffect(() => {
    const id = setTimeout(() => save(KEY, board), 300);
    return () => clearTimeout(id);
  }, [board]);

  const toWorld = useCallback(
    (cx: number, cy: number) => {
      const r = surface.current!.getBoundingClientRect();
      return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k };
    },
    [view],
  );

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    setBoard((b) => {
      const r = surface.current!.getBoundingClientRect();
      const px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top;
      const k = Math.min(2, Math.max(0.3, b.view.k * factor));
      const f = k / b.view.k;
      return { ...b, view: { k, x: px - (px - b.view.x) * f, y: py - (py - b.view.y) * f } };
    });
  }, []);

  useEffect(() => {
    const el = surface.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
      else setBoard((b) => ({ ...b, view: { ...b.view, x: b.view.x - e.deltaX, y: b.view.y - e.deltaY } }));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const remove = useCallback((id: string) => {
    setBoard((b) => ({ ...b, nodes: b.nodes.filter((n) => n.id !== id), edges: b.edges.filter((e) => e.id !== id && e.from !== id && e.to !== id) }));
    setSel(null);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) remove(sel);
      if (e.key === 'Escape') setSel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sel, remove]);

  const patchNode = (id: string, patch: Partial<Node>) => setBoard((b) => ({ ...b, nodes: b.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }));

  const addNode = (kind: Kind) => {
    const r = surface.current!.getBoundingClientRect();
    const c = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    const off = (nodes.length % 5) * 24;
    const node: Node = { id: uid(), kind, x: c.x - NW / 2 + off, y: c.y - NH / 2 + off, title: KINDS[kind].label, body: '' };
    setBoard((b) => ({ ...b, nodes: [...b.nodes, node] }));
    setSel(node.id);
  };

  const fit = () => {
    if (!nodes.length) return setBoard((b) => ({ ...b, view: { x: 40, y: 60, k: 1 } }));
    const r = surface.current!.getBoundingClientRect();
    const minX = Math.min(...nodes.map((n) => n.x)), minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + NW)), maxY = Math.max(...nodes.map((n) => n.y + NH));
    const k = Math.min(1.2, Math.max(0.3, Math.min((r.width - 80) / (maxX - minX), (r.height - 120) / (maxY - minY))));
    setBoard((b) => ({ ...b, view: { k, x: (r.width - (maxX - minX) * k) / 2 - minX * k, y: (r.height - (maxY - minY) * k) / 2 - minY * k + 20 } }));
  };

  const onDown = (e: RPointerEvent) => {
    if (e.button !== 0) return;
    surface.current!.setPointerCapture(e.pointerId);
    const target = (e.target as HTMLElement).closest('[data-role]') as HTMLElement | null;
    const role = target?.dataset.role;
    const id = target?.dataset.id ?? '';
    if (role === 'port') {
      const w = toWorld(e.clientX, e.clientY);
      setDrag({ type: 'link', from: id, x: w.x, y: w.y });
    } else if (role === 'handle') {
      const n = nodes.find((x) => x.id === id)!;
      setSel(id);
      setDrag({ type: 'node', id, sx: e.clientX, sy: e.clientY, nx: n.x, ny: n.y });
    } else if (role === 'edge' || role === 'node') setSel(id);
    else if (!role) {
      setSel(null);
      setDrag({ type: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y });
    }
  };

  const onMove = (e: RPointerEvent) => {
    if (!drag) return;
    if (drag.type === 'pan') setBoard((b) => ({ ...b, view: { ...b.view, x: drag.ox + e.clientX - drag.sx, y: drag.oy + e.clientY - drag.sy } }));
    else if (drag.type === 'node') patchNode(drag.id, { x: drag.nx + (e.clientX - drag.sx) / view.k, y: drag.ny + (e.clientY - drag.sy) / view.k });
    else setDrag({ ...drag, ...toWorld(e.clientX, e.clientY) });
  };

  const onUp = (e: RPointerEvent) => {
    if (drag?.type === 'link') {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-node]') as HTMLElement | null;
      const to = el?.dataset.node;
      if (to && to !== drag.from && !edges.some((x) => x.from === drag.from && x.to === to))
        setBoard((b) => ({ ...b, edges: [...b.edges, { id: uid(), from: drag.from, to }] }));
    }
    setDrag(null);
  };

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const grid = 24 * view.k;
  const linkFrom = drag?.type === 'link' ? byId.get(drag.from) : undefined;

  return (
    <div className="relative h-full min-h-0 overflow-hidden">
      <div
        ref={surface}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        className={`absolute inset-0 touch-none select-none ${drag?.type === 'pan' ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{
          backgroundImage: 'radial-gradient(circle, rgb(var(--line) / 0.14) 1px, transparent 1px)',
          backgroundSize: `${grid}px ${grid}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
        aria-label="Canvas board"
      >
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1" aria-hidden>
            {edges.map((e) => {
              const a = byId.get(e.from), b = byId.get(e.to);
              if (!a || !b) return null;
              const d = curve(a.x + NW, a.y + NH / 2, b.x, b.y + NH / 2);
              return (
                <g key={e.id}>
                  <path d={d} data-role="edge" data-id={e.id} className="pointer-events-auto cursor-pointer" stroke="transparent" strokeWidth={16} fill="none" />
                  <path d={d} fill="none" strokeWidth={sel === e.id ? 2.5 : 1.5} className={`transition-colors duration-150 ${sel === e.id ? 'stroke-accent' : 'stroke-line/30'}`} strokeDasharray={sel === e.id ? '6 4' : undefined} />
                </g>
              );
            })}
            {linkFrom && drag?.type === 'link' && <path d={curve(linkFrom.x + NW, linkFrom.y + NH / 2, drag.x, drag.y)} fill="none" strokeWidth={2} className="stroke-accent" strokeDasharray="5 4" />}
          </svg>

          {nodes.map((n) => {
            const K = KINDS[n.kind];
            const active = sel === n.id;
            return (
              <div
                key={n.id}
                data-node={n.id}
                data-role="node"
                data-id={n.id}
                className={`absolute flex animate-pop flex-col rounded-xl border bg-surface/95 shadow-[0_8px_30px_-12px_rgb(0_0_0/0.5)] backdrop-blur transition-[border-color,box-shadow] duration-150 ${active ? 'border-accent/70 ring-2 ring-accent/20' : 'hairline hover:border-line/30'}`}
                style={{ left: n.x, top: n.y, width: NW, height: NH }}
              >
                <div data-role="handle" data-id={n.id} className="flex cursor-move items-center gap-2 px-3 pb-1 pt-2.5">
                  <K.icon size={13} className={K.tone} />
                  <input
                    value={n.title}
                    onChange={(e) => patchNode(n.id, { title: e.target.value.slice(0, 48) })}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="min-w-0 flex-1 bg-transparent font-display text-[13px] font-medium tracking-tight text-ink outline-none"
                    aria-label="Node title"
                  />
                  <span className="label-mono !text-[9px]">{K.label}</span>
                </div>
                <textarea
                  value={n.body}
                  onChange={(e) => patchNode(n.id, { body: e.target.value.slice(0, 400) })}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSel(n.id);
                  }}
                  placeholder="Describe this step"
                  className="scroll-thin mx-3 flex-1 resize-none bg-transparent text-[11.5px] leading-[1.5] text-dim outline-none placeholder:text-faint"
                  aria-label="Node notes"
                />
                <div className="flex items-center justify-between px-2 pb-2">
                  {K.mode ? (
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => onOpen(K.mode!)}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-dim transition-colors duration-[120ms] hover:bg-line/[0.06] hover:text-ink"
                    >
                      Open {K.label} <ArrowUpRight size={11} />
                    </button>
                  ) : (
                    <span />
                  )}
                  {active && (
                    <button onPointerDown={(e) => e.stopPropagation()} onClick={() => remove(n.id)} className="rounded-md p-1 text-faint transition-colors duration-[120ms] hover:bg-err/10 hover:text-err" aria-label="Delete node">
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <span className="pointer-events-none absolute -left-[5px] top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-bg bg-line/40" />
                <span
                  data-role="port"
                  data-id={n.id}
                  title="Drag to connect"
                  className="absolute -right-[7px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-bg bg-accent transition-transform duration-150 hover:scale-125"
                />
              </div>
            );
          })}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
        <div className="hairline pointer-events-auto flex flex-wrap items-center gap-0.5 rounded-lg border bg-raised/90 p-1 shadow-lg backdrop-blur">
          <span className="label-mono px-2">Add</span>
          {(Object.keys(KINDS) as Kind[]).map((k) => {
            const K = KINDS[k];
            return (
              <button key={k} onClick={() => addNode(k)} className="btn-ghost !px-2 !py-1 text-xs" title={`Add ${K.label} node`}>
                <K.icon size={13} className={K.tone} />
                <span className="hidden md:inline">{K.label}</span>
              </button>
            );
          })}
        </div>
        <div className="hairline pointer-events-auto flex items-center gap-0.5 rounded-lg border bg-raised/90 p-1 shadow-lg backdrop-blur">
          <button className="btn-ghost !p-1.5" onClick={() => zoomAt(1 / 1.2)} aria-label="Zoom out">
            <Minus size={13} />
          </button>
          <span className="w-11 text-center font-mono text-[11px] text-dim">{Math.round(view.k * 100)}%</span>
          <button className="btn-ghost !p-1.5" onClick={() => zoomAt(1.2)} aria-label="Zoom in">
            <Plus size={13} />
          </button>
          <button className="btn-ghost !p-1.5" onClick={fit} aria-label="Fit to screen" title="Fit to screen">
            <Maximize2 size={13} />
          </button>
          <button
            className="btn-ghost !p-1.5"
            onClick={() => {
              if (confirm('Reset the board to the starter flow? Your current nodes will be replaced.')) setBoard(seed());
            }}
            aria-label="Reset board"
            title="Reset to starter flow"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      {!nodes.length && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="animate-fade text-center">
            <p className="font-display text-lg tracking-tight text-ink">An empty board</p>
            <p className="mt-1 text-xs text-dim">Add a node from the toolbar to start mapping your project.</p>
          </div>
        </div>
      )}

      <p className="pointer-events-none absolute bottom-3 left-3 right-3 text-[11px] text-faint">
        Drag the blue dot to connect steps. Drag empty space to pan, ⌘/Ctrl + scroll to zoom. The board maps your plan; each node opens its workspace, and flows don't run automatically yet.
      </p>
    </div>
  );
}
