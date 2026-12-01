import type { Attachment, Depth, Message, RunEvent } from '@/lib/types';
import { getBackendUrl, readSse } from '@/lib/backend';

const URL_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/hina-agent`;
const headers = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export interface ModelInfo {
  id: string;
  name: string;
  vendor: string;
  tier: string;
  context: number | null;
  maxOutput: number | null;
  price: { input: number | null; output: number | null };
  vision: boolean;
  tools: boolean;
  reasoning: boolean;
  usable: boolean;
  lite?: boolean;
  reason?: string | null;
}

export interface ProviderStatus {
  state: 'checking' | 'connected' | 'key_rejected' | 'not_configured' | 'unreachable';
  provider?: string;
  models: ModelInfo[];
  defaultModel?: string | null;
  plan?: string | null;
  balance?: number | null;
  freeTokens?: { used: number; limit: number; remaining: number } | null;
  error?: string | null;
}

const isModel = (m: unknown): m is ModelInfo => typeof (m as ModelInfo)?.id === 'string' && typeof (m as ModelInfo)?.name === 'string';

export async function fetchProviderStatus(): Promise<ProviderStatus> {
  try {
    const res = await fetch(URL_BASE, { headers, signal: AbortSignal.timeout(20000) });
    if (!res.ok) return { state: 'unreachable', models: [] };
    const j = await res.json();
    if (typeof j?.configured !== 'boolean' || !Array.isArray(j?.models)) return { state: 'unreachable', models: [] };
    const models = (j.models as unknown[]).filter(isModel);
    const base = {
      provider: typeof j.provider === 'string' ? j.provider : undefined,
      models,
      defaultModel: typeof j.default === 'string' ? j.default : null,
      plan: typeof j.plan === 'string' ? j.plan : null,
      balance: typeof j.balance === 'number' ? j.balance : null,
      freeTokens: j.freeTokens && typeof j.freeTokens.remaining === 'number' ? j.freeTokens : null,
      error: typeof j.error === 'string' ? j.error : (j.catalogError ?? null),
    };
    if (!j.configured) return { ...base, state: 'not_configured' };
    if (!j.verified) return { ...base, state: 'key_rejected' };
    return { ...base, state: models.length ? 'connected' : 'unreachable' };
  } catch {
    return { state: 'unreachable', models: [] };
  }
}

/** The saved choice if the live catalog still offers it, otherwise the provider's recommended model. */
export function chooseModel(p: ProviderStatus, saved: string): string {
  if (p.models.some((m) => m.id === saved)) return saved;
  return p.defaultModel ?? p.models[0]?.id ?? saved;
}

interface Handlers {
  onDelta: (text: string) => void;
  onThink?: (text: string) => void;
  onEvent: (e: RunEvent) => void;
  onModel?: (id: string, lite: boolean) => void;
}

const stripAttachment = (a: Attachment) => ({ name: a.name, type: a.type, size: a.size, dataUrl: a.dataUrl, text: a.text });

const LITE_ID = /(:free\b|\b(flash|mini|lite|tiny|nano|small|haiku|luna)\b)/i;

export async function streamAgent(
  messages: Message[],
  opts: { model: string; depth: Depth; signal: AbortSignal },
  h: Handlers,
): Promise<void> {
  const backend = getBackendUrl();
  const res = await fetch(backend ? `${backend}/api/v1/chat` : URL_BASE, {
    method: 'POST',
    headers: backend ? { 'Content-Type': 'application/json', Accept: 'text/event-stream' } : headers,
    signal: opts.signal,
    body: JSON.stringify({
      model: backend ? undefined : opts.model,
      depth: opts.depth,
      messages: messages.map((m) => ({ role: m.role, content: m.content, attachments: m.attachments?.map(stripAttachment) })),
    }),
  });

  if (!res.ok || !res.body) {
    let message = backend ? `HINA backend error ${res.status}` : `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (typeof j?.message === 'string') message = j.message;
    } catch {
      /* non-JSON error body */
    }
    throw new Error(message);
  }

  await readSse(res.body, (e) => {
    const at = typeof e.at === 'number' ? e.at : Date.now();
    switch (e.type) {
      case 'model': {
        const id = typeof e.id === 'string' ? e.id : typeof e.model === 'string' ? e.model : '';
        if (id) h.onModel?.(id, e.lite === true || /^(free|lite)$/i.test(String(e.tier ?? '')) || LITE_ID.test(id.replace(/[-_.]/g, ' ')));
        break;
      }
      case 'delta':
        if (typeof e.text === 'string') h.onDelta(e.text);
        break;
      case 'think':
        if (typeof e.text === 'string') h.onThink?.(e.text);
        break;
      case 'stage':
        h.onEvent({ kind: 'stage', stage: e.stage as RunEvent['stage'], detail: e.detail as string | undefined, at });
        break;
      case 'plan':
        h.onEvent({ kind: 'plan', steps: Array.isArray(e.steps) ? (e.steps as string[]) : [], at });
        break;
      case 'usage':
        h.onEvent({ kind: 'usage', input: Number(e.input) || 0, output: Number(e.output) || 0, at });
        break;
      case 'partial':
        h.onEvent({ kind: 'partial', detail: String(e.reason ?? ''), at });
        break;
      case 'error':
        h.onEvent({ kind: 'error', detail: String(e.message ?? 'Unknown error'), at });
        break;
    }
  });
}

export async function directMotion(prompt: string, title: string, model: string, presets: unknown[]): Promise<unknown> {
  const res = await fetch(URL_BASE, { method: 'POST', headers, body: JSON.stringify({ task: 'motion', prompt, title, model, presets }) });
  let j: { spec?: unknown; message?: string } = {};
  try {
    j = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok || !j.spec) throw new Error(j.message ?? `Request failed (${res.status})`);
  return j.spec;
}

export async function draftStoryboard(brief: string, model: string): Promise<unknown> {
  const res = await fetch(URL_BASE, { method: 'POST', headers, body: JSON.stringify({ task: 'storyboard', brief, model }) });
  let j: { storyboard?: unknown; message?: string } = {};
  try {
    j = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok || !j.storyboard) throw new Error(j.message ?? `Request failed (${res.status})`);
  return j.storyboard;
}

export interface AgentStepInput {
  goal: string;
  files: { path: string; content: string }[];
  plan: { title: string; done: boolean }[];
  log: string[];
  console: string[];
  step: number;
  maxSteps: number;
  model: string;
}

export type TaskProgress = { phase: 'thinking' | 'writing'; chars: number };

async function streamTask(payload: Record<string, unknown>, fallbackModel: string, onProgress?: (p: TaskProgress) => void, signal?: AbortSignal) {
  const res = await fetch(URL_BASE, { method: 'POST', headers, body: JSON.stringify(payload), signal });
  if (!res.ok || !res.body) {
    let msg = '';
    try {
      msg = ((await res.json()) as { message?: string }).message ?? '';
    } catch {
      /* non-JSON body */
    }
    throw new Error(msg || `Request failed (${res.status})`);
  }
  let result: unknown;
  let model = fallbackModel;
  let failure = '';
  await readSse(res.body, (e) => {
    if (e.type === 'progress') onProgress?.({ phase: e.phase === 'writing' ? 'writing' : 'thinking', chars: Number(e.chars) || 0 });
    else if (e.type === 'model' && typeof e.id === 'string') model = e.id;
    else if (e.type === 'result') result = e.result;
    else if (e.type === 'error') failure = String(e.message ?? 'The request failed.');
  });
  if (failure) throw new Error(failure);
  if (result == null) throw new Error('The AI connection closed before the result arrived.');
  return { result, model };
}

export const agentStep = (input: AgentStepInput, onProgress?: (p: TaskProgress) => void, signal?: AbortSignal) =>
  streamTask({ task: 'build_agent', ...input }, input.model, onProgress, signal);

export async function workflowAi(prompt: string, input: string, model: string, signal?: AbortSignal): Promise<string> {
  const { result } = await streamTask({ task: 'workflow', prompt, input, model }, model, undefined, signal);
  if (typeof result !== 'string') throw new Error('The AI step returned an unexpected result.');
  return result;
}

export async function editBuild(instruction: string, files: { path: string; content: string }[], model: string): Promise<unknown> {
  return (await streamTask({ task: 'build', instruction, files, model }, model)).result;
}
