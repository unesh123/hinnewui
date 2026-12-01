import { memo, useState } from 'react';
import { AlertTriangle, Check, Copy, GitBranch, Pencil, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import Markdown from '@/components/chat/Markdown';
import { AttachmentPreview } from '@/components/chat/attachments';
import { RunPipeline } from '@/components/chat/RunPipeline';
import type { Message } from '@/lib/types';

const MOTION_INTENT = /\b(animate|animation|kinetic|motion|title sequence|typography|lyric video|intro text)\b/i;

export function motionTitleFrom(text: string) {
  const quoted = text.match(/["“']([^"”']{2,40})["”']/);
  if (quoted) return quoted[1];
  return text.replace(/\b(animate|make|create|an?|the|kinetic|typography|animation|motion|for|of|with|please)\b/gi, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 3).join(' ') || 'HINA';
}

interface Props {
  message: Message;
  prev?: Message;
  streaming: boolean;
  onRetry: () => void;
  onBranch: () => void;
  onEdit: (text: string) => void;
  onOpenMotion: (title: string) => void;
  onInspect: () => void;
}

function MessageItem({ message: m, prev, streaming, onRetry, onBranch, onEdit, onOpenMotion, onInspect }: Props) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.content);

  if (m.role === 'user') {
    return (
      <div className="group flex animate-rise flex-col items-end gap-2">
        {m.attachments?.length ? (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
            {m.attachments.map((a) => <AttachmentPreview key={a.id} a={a} />)}
          </div>
        ) : null}
        {editing ? (
          <div className="hairline w-full max-w-[85%] rounded-2xl border bg-surface p-3">
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} className="w-full resize-none bg-transparent text-[15px] outline-none" autoFocus />
            <div className="mt-2 flex justify-end gap-2">
              <button className="btn-ghost text-xs" onClick={() => setEditing(false)}>Cancel</button>
              <button
                className="btn-primary text-xs"
                disabled={!draft.trim() || streaming}
                onClick={() => {
                  onEdit(draft.trim());
                  setEditing(false);
                }}
              >
                Resend
              </button>
            </div>
          </div>
        ) : (
          m.content && <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-raised px-4 py-2.5 text-[15px] leading-[1.6]">{m.content}</div>
        )}
        {!editing && (
          <div className="flex gap-0.5 opacity-0 transition-opacity duration-[120ms] group-hover:opacity-100 focus-within:opacity-100">
            <button className="btn-ghost !p-1.5" onClick={() => setEditing(true)} aria-label="Edit and resend" title="Edit and resend" disabled={streaming}>
              <Pencil size={13} />
            </button>
            <button className="btn-ghost !p-1.5" onClick={onBranch} aria-label="Branch from here" title="Branch conversation from here">
              <GitBranch size={13} />
            </button>
          </div>
        )}
      </div>
    );
  }

  const running = m.run?.status === 'running';
  const errorText = m.run?.events.find((e) => e.kind === 'error')?.detail;
  const showMotion = !running && prev?.role === 'user' && MOTION_INTENT.test(prev.content);

  return (
    <div className="group flex animate-rise gap-4">
      <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ink text-bg">
        <Sparkles size={12} />
      </div>
      <div className="min-w-0 flex-1">
        {m.run && (
          <button onClick={onInspect} className="mb-2 block text-left transition-opacity duration-[120ms] hover:opacity-80" title="Open execution inspector">
            <RunPipeline run={m.run} />
          </button>
        )}
        {m.content ? <Markdown text={m.content} /> : running ? <div className="h-5 w-24 animate-pulse rounded bg-line/[0.06]" /> : null}
        {running && m.content && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulseDot bg-accent" />}
        {errorText && m.run?.status === 'error' && (
          <div className="mt-3 rounded-lg border border-err/30 bg-err/[0.06] px-3 py-2 text-sm text-err">{errorText}</div>
        )}
        {showMotion && (
          <button
            onClick={() => onOpenMotion(motionTitleFrom(prev!.content))}
            className="hairline mt-4 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm text-ink transition-colors duration-[120ms] hover:border-accent/60 hover:bg-accent/[0.06]"
          >
            <Wand2 size={14} className="text-accent" />
            Open in HINA Motion
            <span className="font-mono text-micro text-faint">“{motionTitleFrom(prev!.content)}”</span>
          </button>
        )}
        {!running && (
          <div className="mt-2 flex items-center gap-0.5">
            <div className="flex gap-0.5 opacity-0 transition-opacity duration-[120ms] group-hover:opacity-100 focus-within:opacity-100">
            <button
              className="btn-ghost !p-1.5"
              aria-label="Copy response"
              onClick={async () => {
                await navigator.clipboard.writeText(m.content);
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              }}
            >
              {copied ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
            </button>
            <button className="btn-ghost !p-1.5" onClick={onRetry} aria-label="Retry" title="Retry" disabled={streaming}>
              <RotateCcw size={13} />
            </button>
            <button className="btn-ghost !p-1.5" onClick={onBranch} aria-label="Branch from here" title="Branch from here">
              <GitBranch size={13} />
            </button>
            </div>
            {m.run?.model && (
              <span className="ml-1 flex min-w-0 items-center gap-1.5">
                <span className="truncate rounded-md border border-line/10 bg-line/[0.04] px-1.5 py-0.5 font-mono text-[10.5px] text-dim" title="Model that wrote this reply">
                  {m.run.model}
                </span>
                {m.run.lite && (
                  <span className="flex shrink-0 items-center gap-1 rounded-md bg-warn/10 px-1.5 py-0.5 text-[10.5px] font-medium text-warn" title="This reply came from a free or lite model. Pick a stronger model for better results.">
                    <AlertTriangle size={11} /> Reduced quality model
                  </span>
                )}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(MessageItem);
