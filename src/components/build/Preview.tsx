import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Monitor, RotateCw, Smartphone, Tablet, Terminal, Trash2 } from 'lucide-react';

export interface LogLine {
  id: number;
  level: 'log' | 'info' | 'warn' | 'error' | 'debug';
  text: string;
  at: number;
}

const DEVICES = [
  { id: 'desktop', icon: Monitor, w: '100%', label: 'Desktop' },
  { id: 'tablet', icon: Tablet, w: '768px', label: 'Tablet' },
  { id: 'mobile', icon: Smartphone, w: '390px', label: 'Mobile' },
] as const;

const LEVEL_CLS: Record<LogLine['level'], string> = {
  log: 'text-ink/85',
  info: 'text-accent',
  debug: 'text-faint',
  warn: 'text-warn bg-warn/[0.06]',
  error: 'text-err bg-err/[0.06]',
};

let seq = 0;

export default function Preview({ doc, runKey, onReload, onLog }: { doc: string; runKey: number; onReload: () => void; onLog?: (l: LogLine) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const logRef = useRef(onLog);
  logRef.current = onLog;
  const [device, setDevice] = useState<(typeof DEVICES)[number]['id']>('desktop');
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [open, setOpen] = useState(true);
  const [filter, setFilter] = useState<'all' | 'error'>('all');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLogs([]);
  }, [runKey]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const d = e.data as { __hina?: number; level?: string; text?: unknown };
      if (d?.__hina !== 1 || typeof d.text !== 'string') return;
      const level = (['log', 'info', 'warn', 'error', 'debug'].includes(d.level ?? '') ? d.level : 'log') as LogLine['level'];
      const line = { id: ++seq, level, text: d.text.slice(0, 2000), at: Date.now() };
      logRef.current?.(line);
      setLogs((l) => [...l, line].slice(-300));
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [logs.length]);

  const errors = logs.filter((l) => l.level === 'error').length;
  const warns = logs.filter((l) => l.level === 'warn').length;
  const shown = filter === 'error' ? logs.filter((l) => l.level === 'error' || l.level === 'warn') : logs;

  return (
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="hairline flex h-10 shrink-0 items-center gap-1 border-b px-2">
        <span className="label-mono px-1.5">Preview</span>
        <div className="ml-auto flex">
          {DEVICES.map(({ id, icon: I, label }) => (
            <button key={id} onClick={() => setDevice(id)} className={`btn-ghost !p-1.5 ${device === id ? '!text-accent' : ''}`} aria-label={`${label} width`} aria-pressed={device === id} title={label}>
              <I size={14} />
            </button>
          ))}
        </div>
        <button onClick={onReload} className="btn-ghost !p-1.5" aria-label="Reload preview" title="Reload (⌘S)">
          <RotateCw size={14} />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 justify-center overflow-auto bg-raised/40 p-3">
        <iframe
          key={runKey}
          ref={frame}
          title="Live preview"
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={doc}
          className="hairline h-full rounded-md border bg-white shadow-sm transition-[width] duration-[260ms] ease-out"
          style={{ width: DEVICES.find((d) => d.id === device)!.w, maxWidth: '100%' }}
        />
      </div>

      <div className={`hairline flex shrink-0 flex-col border-t transition-[height] duration-[220ms] ease-out ${open ? 'h-44' : 'h-9'}`}>
        <div className="flex h-9 shrink-0 items-center gap-2 px-2">
          <button onClick={() => setOpen((v) => !v)} className="btn-ghost text-xs" aria-expanded={open}>
            <Terminal size={13} /> Console
            {open ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>
          {errors > 0 && <span className="rounded bg-err/10 px-1.5 py-0.5 font-mono text-[10px] text-err">{errors} error{errors > 1 ? 's' : ''}</span>}
          {warns > 0 && <span className="rounded bg-warn/10 px-1.5 py-0.5 font-mono text-[10px] text-warn">{warns} warning{warns > 1 ? 's' : ''}</span>}
          {open && (
            <div className="ml-auto flex items-center gap-1">
              <div className="flex rounded-md bg-line/[0.05] p-0.5">
                {(['all', 'error'] as const).map((f) => (
                  <button key={f} onClick={() => setFilter(f)} className={`rounded px-2 py-0.5 text-[11px] ${filter === f ? 'bg-surface text-ink' : 'text-faint'}`}>
                    {f === 'all' ? 'All' : 'Problems'}
                  </button>
                ))}
              </div>
              <button onClick={() => setLogs([])} className="btn-ghost !p-1" aria-label="Clear console" title="Clear console">
                <Trash2 size={12} />
              </button>
            </div>
          )}
        </div>
        {open && (
          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pb-2 font-mono text-[11.5px] leading-[1.5]" role="log" aria-live="polite">
            {shown.length === 0 ? (
              <p className="px-3 py-1 text-faint">{logs.length ? 'No problems.' : 'Output from console.log and runtime errors appears here.'}</p>
            ) : (
              shown.map((l) => (
                <div key={l.id} className={`flex gap-3 whitespace-pre-wrap break-words px-3 py-0.5 ${LEVEL_CLS[l.level]}`}>
                  <span className="shrink-0 text-faint">{new Date(l.at).toLocaleTimeString([], { hour12: false })}</span>
                  <span className="min-w-0">{l.text}</span>
                </div>
              ))
            )}
            <div ref={end} />
          </div>
        )}
      </div>
    </div>
  );
}
