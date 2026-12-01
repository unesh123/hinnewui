const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const API = "https://api.xkiro.com/v1";
let KEY = Deno.env.get("XKIRO_API_KEY") ?? "";

// Falls back to the server-only hina_secrets table (service role only, never exposed to the browser).
async function loadKey(): Promise<string> {
  if (KEY) return KEY;
  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return "";
  try {
    const r = await fetch(`${url}/rest/v1/hina_secrets?name=eq.XKIRO_API_KEY&select=value`, {
      headers: { apikey: service, Authorization: `Bearer ${service}` },
    });
    if (!r.ok) return "";
    const rows = await r.json();
    KEY = Array.isArray(rows) && typeof rows[0]?.value === "string" ? rows[0].value : "";
  } catch {
    KEY = "";
  }
  return KEY;
}
const PLAN_TIERS = /^(pro|ultra|power|max|team|business|enterprise)/i;
const LITE = /(:free\b|\b(flash|mini|lite|tiny|nano|small|haiku|luna)\b)/i;
const THIRD_PARTY_BLOCKED = /^anthropic\//;

const DEPTHS = { fast: 1200, balanced: 4000, deep: 12000 } as const;
type Depth = keyof typeof DEPTHS;

const WEB_CRAFT = `Website craft standard (apply to every page you build):
- Ship complete, production-grade pages: real copy (never lorem ipsum), clear hierarchy, 5+ purposeful sections when it is a site, working navigation, forms with validation and visible feedback.
- You may load Tailwind via <script src="https://cdn.tailwindcss.com"></script> and fonts from Google Fonts. No other external URLs: never invent image URLs; build visuals from CSS gradients, inline SVG, canvas or shapes.
- Design like a top studio: deliberate type scale (two families max), 8px spacing rhythm, restrained palette with a single accent, generous whitespace, strong contrast (WCAG AA), dark/light awareness.
- Motion with taste: IntersectionObserver reveal-on-scroll, hover and press states, smooth transitions 150-400ms, a hero with kinetic or generative movement when it fits; respect prefers-reduced-motion.
- Fully responsive from 360px to 1600px, semantic HTML, alt text, focus styles, keyboard support. No console errors.`;

const SYSTEM = `You are HINA, an autonomous creative intelligence for motion design, cinema, code and ideas. Think like a senior creative director and a principal engineer at once.
Write in clear, precise prose. Use Markdown: headings, lists, tables and fenced code blocks with a language tag.
When asked to build a web page or UI, return one complete self-contained \`\`\`html block (inline CSS and JS).
${WEB_CRAFT}
To show a chart, emit a fenced block with language "chart" containing JSON: {"type":"bar"|"line","title":string,"labels":string[],"series":[{"name":string,"values":number[]}]}.
Never claim you executed tools, rendered media or contacted services you did not.
Begin every reply with a short <think>...</think> block: two to four plain sentences, in first person, on how you will approach the request. Then write the answer outside the block.`;

const STORYBOARD_SYSTEM = `You are a film director and cinematographer drafting a shot list. Reply with JSON only, no prose, no code fences:
{"title":string,"logline":string(one sentence),"aspect":"2.39:1"|"16:9"|"1.85:1"|"9:16"|"1:1","look":string(grade, texture, references),
"shots":[{"title":string(<=40),"action":string(what happens on screen, 1-2 sentences),"framing":"EWS"|"WS"|"MS"|"MCU"|"CU"|"ECU"|"OTS"|"POV"|"INSERT",
"angle":"Eye level"|"Low"|"High"|"Bird's eye"|"Dutch","move":"Static"|"Push in"|"Pull out"|"Pan left"|"Pan right"|"Tilt up"|"Tilt down"|"Dolly left"|"Dolly right"|"Crane up"|"Handheld"|"Orbit",
"lens":14|18|24|35|50|85|100|135|200,"duration":number(seconds),"lighting":string,"audio":string,"transition":"Cut"|"Dissolve"|"Match cut"|"Smash cut"|"Fade"}]}
Use 4-12 shots. Make shot durations sum close to any runtime the brief asks for. Vary framing and lens with intent.`;

const BUILD_SYSTEM = `You are a principal front-end engineer and product designer editing a small static web project (HTML, CSS, vanilla JavaScript, no build step).
The entry file is index.html; it links local files by relative path (e.g. <link rel="stylesheet" href="style.css">, <script src="script.js"></script>).
${WEB_CRAFT}
Reply with JSON only, no prose, no code fences: {"summary":string(one or two sentences describing what you changed),"files":[{"path":string,"content":string}]}
Return the COMPLETE new content of every file you change or create, and only those files. Paths are flat file names ending in .html, .css or .js.
Never pretend to call servers that do not exist.`;

const AGENT_SYSTEM = `You are HINA Build Agent, an autonomous principal engineer working in a loop on a small static web project (HTML, CSS, vanilla JavaScript, no build step; entry file index.html links local files by relative path).
Each turn you receive: the goal, the current files, your plan so far, the log of previous steps, and the REAL console output captured from running the project in a browser after your last change.
Every turn: (1) if the console shows errors, fixing them takes priority; (2) otherwise complete the next unfinished plan item; (3) keep the plan honest and update it.
${WEB_CRAFT}
Reply with JSON only, no prose, no code fences:
{"thought":string(one or two sentences of reasoning for this step),"plan":[{"title":string(<=70),"done":boolean}](3-10 items covering the whole goal),"summary":string(what this step changed),"files":[{"path":string,"content":string}],"done":boolean}
Return the COMPLETE content of every file you change or create in this step, and only those. Make meaningful progress each step, but keep a single step under ~25k characters of code. Set done=true only when every plan item is finished and the last run had no errors; then files may be empty.`;

function listFiles(raw: unknown, budget = 80000): string {
  const files: { path: string; content: string }[] = Array.isArray(raw) ? raw.slice(0, 16) : [];
  return files
    .filter((f) => typeof f?.path === "string" && typeof f?.content === "string")
    .map((f) => {
      const c = f.content.slice(0, Math.max(0, budget));
      budget -= c.length;
      return `--- ${f.path.slice(0, 60)} ---\n${c}`;
    })
    .join("\n\n");
}

interface CatalogModel {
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
  efforts: string[];
  defaultEffort: string | null;
  lite: boolean;
}

let catalogCache: { at: number; models: CatalogModel[] } | null = null;

const numOrNull = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && isFinite(Number(v)) ? Number(v) : null);

function normalize(raw: Record<string, unknown>): CatalogModel | null {
  const id = typeof raw?.id === "string" ? raw.id : "";
  if (!id.includes("/")) return null;
  const caps = (raw.capabilities ?? {}) as Record<string, unknown>;
  const pricing = (raw.pricing ?? {}) as Record<string, unknown>;
  const re = (raw.reasoning_efforts ?? {}) as Record<string, unknown>;
  return {
    id,
    name: typeof raw.display_name === "string" ? raw.display_name : id.split("/")[1],
    vendor: typeof raw.owned_by === "string" ? raw.owned_by : id.split("/")[0],
    tier: typeof raw.access_tier === "string" ? raw.access_tier : "paid",
    context: numOrNull(raw.context_length),
    maxOutput: numOrNull(raw.max_output_tokens),
    price: { input: numOrNull(pricing.input), output: numOrNull(pricing.output) },
    vision: caps.vision === true,
    tools: caps.tools === true,
    reasoning: caps.reasoning === true,
    efforts: Array.isArray(re.levels) ? re.levels.filter((x): x is string => typeof x === "string") : [],
    defaultEffort: typeof re.default === "string" ? re.default : null,
    lite: (typeof raw.access_tier === "string" && raw.access_tier === "free") || LITE.test(id.replace(/[-_.]/g, " ")),
  };
}

async function catalog(): Promise<CatalogModel[]> {
  if (catalogCache && Date.now() - catalogCache.at < 5 * 60_000) return catalogCache.models;
  const r = await fetch(`${API}/models`);
  if (!r.ok) throw new Error(`Model catalog unavailable (${r.status})`);
  const j = await r.json();
  const list: unknown[] = Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : [];
  const models = list.map((m) => normalize(m as Record<string, unknown>)).filter((m): m is CatalogModel => !!m);
  catalogCache = { at: Date.now(), models };
  return models;
}

interface Usage { ok: boolean; status: number; plan?: string; balance?: number; held?: number; free?: { used: number; limit: number; remaining: number } }

async function usage(): Promise<Usage> {
  const r = await fetch(`${API}/usage`, { headers: { Authorization: `Bearer ${KEY}` } });
  if (!r.ok) return { ok: false, status: r.status };
  const j = await r.json();
  return {
    ok: true,
    status: 200,
    plan: typeof j?.plan === "string" ? j.plan : undefined,
    balance: numOrNull(j?.wallet?.balance_usd) ?? undefined,
    held: numOrNull(j?.wallet?.held_usd) ?? undefined,
    free: j?.free_tokens
      ? { used: numOrNull(j.free_tokens.used_today) ?? 0, limit: numOrNull(j.free_tokens.limit_per_day) ?? 0, remaining: numOrNull(j.free_tokens.remaining) ?? 0 }
      : undefined,
  };
}

// Models xKiro refused on this account (plan-gated or capacity-reserved), learned from real responses.
const refused = new Map<string, { reason: string; at: number }>();
const isRefused = (id: string) => {
  const r = refused.get(id);
  return !!r && Date.now() - r.at < 30 * 60_000;
};

function usable(m: CatalogModel, u: Pick<Usage, "plan" | "balance">): boolean {
  if (THIRD_PARTY_BLOCKED.test(m.id) || isRefused(m.id)) return false;
  const balance = u.balance ?? 0;
  if (m.tier === "free") return true;
  if (m.tier === "paid") return balance > 0 || PLAN_TIERS.test(u.plan ?? "");
  return balance > 0;
}

function unusableReason(m: CatalogModel, u: Pick<Usage, "plan" | "balance">): string | null {
  if (THIRD_PARTY_BLOCKED.test(m.id)) return "xKiro only serves Claude models inside Anthropic's own apps";
  if (isRefused(m.id)) return refused.get(m.id)!.reason;
  if (!usable(m, u)) return m.tier === "premium" ? "Needs xKiro wallet credit" : "Not included in your xKiro plan";
  return null;
}

function rankDefaults(models: CatalogModel[], u: Pick<Usage, "plan" | "balance">): CatalogModel[] {
  const pool = models.filter((m) => usable(m, u));
  const candidates = pool.length ? pool : models.filter((m) => m.tier === "free");
  const score = (m: CatalogModel) =>
    (m.tools ? 2 : 0) +
    (m.reasoning ? 1 : 0) +
    (m.vision ? 0.5 : 0) +
    Math.min(1, (m.price.output ?? 0) / 100) +
    (/\b(max|pro|opus|plus)\b/i.test(m.id.replace(/[-_.:/]/g, " ")) ? 0.6 : 0) -
    (/\b(flash|mini|lite|tiny|nano|preview|omni|translate)\b/i.test(m.id.replace(/[-_.:/]/g, " ")) ? 0.6 : 0) +
    Math.min(0.3, (m.context ?? 0) / 4_000_000) +
    (m.tier === "paid" ? 1.5 : 0) -
    (m.lite ? 1 : 0);
  return [...candidates].sort((a, b) => score(b) - score(a));
}

async function probe(id: string): Promise<boolean> {
  try {
    const r = await fetch(`${API}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: id, max_tokens: 1, messages: [{ role: "user", content: "ok" }] }),
      signal: AbortSignal.timeout(12000),
    });
    if (r.ok) return true;
    const t = await r.text().catch(() => "");
    if (r.status === 402 || r.status === 403) refused.set(id, { reason: providerMessage(r.status, t), at: Date.now() });
    return false;
  } catch {
    return false;
  }
}

let defaultCache: { at: number; id: string | null } | null = null;

async function pickDefault(models: CatalogModel[], u: Pick<Usage, "plan" | "balance">): Promise<string | null> {
  if (defaultCache && Date.now() - defaultCache.at < 10 * 60_000 && (!defaultCache.id || !isRefused(defaultCache.id))) return defaultCache.id;
  const ranked = rankDefaults(models, u);
  let id: string | null = null;
  for (const m of ranked.slice(0, 5)) {
    if (await probe(m.id)) {
      id = m.id;
      break;
    }
  }
  id ??= ranked.find((m) => m.tier === "free")?.id ?? ranked[0]?.id ?? null;
  defaultCache = { at: Date.now(), id };
  return id;
}

async function resolveModel(requested: unknown): Promise<CatalogModel | { id: string }> {
  let models: CatalogModel[] = [];
  try {
    models = await catalog();
  } catch {
    if (typeof requested === "string" && /^[\w.-]+\/[\w.:-]+$/.test(requested)) return { id: requested };
    throw new Error("Could not load the xKiro model list. Try again in a moment.");
  }
  const hit = models.find((m) => m.id === requested);
  if (hit) return hit;
  const fallback = defaultCache?.id ?? rankDefaults(models, {}).find((m) => m.tier === "free")?.id;
  if (!fallback) throw new Error("xKiro returned no chat models.");
  return models.find((m) => m.id === fallback)!;
}

function effortFor(m: CatalogModel | { id: string }, depth: Depth): string | undefined {
  if (!("efforts" in m) || !m.efforts.length) return undefined;
  if (depth === "fast") return m.efforts[0];
  if (depth === "deep") return m.efforts[m.efforts.length - 1];
  return m.defaultEffort ?? undefined;
}

function maxTokens(m: CatalogModel | { id: string }, want: number) {
  const cap = "maxOutput" in m && m.maxOutput ? m.maxOutput : want;
  return Math.max(256, Math.min(want, cap));
}

function providerMessage(status: number, text: string): string {
  let code = "";
  let msg = "";
  try {
    const j = JSON.parse(text);
    code = String(j?.error?.code ?? j?.error?.type ?? j?.code ?? "");
    msg = String(j?.error?.message ?? j?.message ?? "");
  } catch { /* plain text */ }
  if (status === 401) return "xKiro rejected the API key. Check that the key is valid and active.";
  if (status === 402) {
    if (code.includes("spend_limit")) return "Your xKiro spend limit has been reached for this period.";
    if (code.includes("wallet_locked")) return "Your xKiro wallet is locked. Check your xKiro account.";
    return "Your xKiro balance can't cover this request. Pick a free-tier model or top up your xKiro wallet.";
  }
  if (status === 403) return msg ? `xKiro: ${msg.slice(0, 220)}` : "This model isn't available on your xKiro plan. Pick another model.";
  if (status === 404) return "That model isn't available on xKiro right now. Pick another model.";
  if (status === 429) return "xKiro is rate limiting requests. Wait a few seconds and try again.";
  if (status >= 500) return "xKiro is temporarily unavailable. Try again shortly.";
  return `xKiro error ${status}${msg ? `: ${msg.slice(0, 200)}` : ""}`;
}

async function openStream(payload: Record<string, unknown>, signal?: AbortSignal) {
  const res = await fetch(`${API}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, stream: true }),
    signal,
  });
  if (!res.ok || !res.body) {
    const t = await res.text().catch(() => "");
    if ((res.status === 402 || res.status === 403) && typeof payload.model === "string") {
      refused.set(payload.model, { reason: providerMessage(res.status, t), at: Date.now() });
    }
    throw Object.assign(new Error(providerMessage(res.status, t)), { status: res.status });
  }
  return res.body;
}

async function* sse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const l = line.trim();
      if (!l.startsWith("data:")) continue;
      const p = l.slice(5).trim();
      if (p === "[DONE]") continue;
      try {
        yield JSON.parse(p);
      } catch { /* partial or malformed chunk */ }
    }
  }
}

async function complete(model: CatalogModel | { id: string }, system: string, user: string, want: number, depth: Depth = "balanced", onDelta?: (chars: number, reasoning: boolean) => void, signal?: AbortSignal) {
  const effort = effortFor(model, depth);
  const body = await openStream({
    model: model.id,
    max_tokens: maxTokens(model, want),
    ...(effort ? { reasoning_effort: effort } : {}),
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  }, signal);
  let text = "";
  let finish = "";
  for await (const j of sse(body)) {
    const delta = j?.choices?.[0]?.delta ?? {};
    const d = delta.content;
    if (typeof d === "string") text += d;
    onDelta?.(text.length, !d && !!(delta.reasoning_content || delta.reasoning));
    if (j?.choices?.[0]?.finish_reason) finish = j.choices[0].finish_reason;
  }
  return { text, finish };
}

// Streams keep-alive progress so long code generations never hit the platform's idle timeout.
function streamJsonTask(req: Request, model: CatalogModel | { id: string }, system: string, user: string, want: number, depth: Depth, tooLong: string, parse = true) {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (e: unknown) => {
        if (!closed) controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      };
      let last = 0;
      let chars = 0;
      let phase = "thinking";
      const beat = setInterval(() => send({ type: "progress", phase, chars }), 8000);
      send({ type: "model", id: model.id, lite: "lite" in model ? model.lite : LITE.test(model.id) });
      try {
        const { text, finish } = await complete(model, system, user, want, depth, (n, reasoning) => {
          chars = n;
          phase = reasoning && n === 0 ? "thinking" : "writing";
          if (Date.now() - last > 1200) {
            last = Date.now();
            send({ type: "progress", phase, chars });
          }
        }, req.signal);
        if (finish === "length") send({ type: "error", message: tooLong });
        else {
          try {
            send({ type: "result", result: parse ? extractJson(text) : text, model: model.id, lite: "lite" in model ? model.lite : false });
          } catch {
            send({ type: "error", message: "The model returned unreadable output. Try again or pick a stronger model." });
          }
        }
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : "Unknown error" });
      } finally {
        clearInterval(beat);
        closed = true;
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const src = fenced ? fenced[1] : text;
  const a = src.indexOf("{");
  const b = src.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("no json");
  return JSON.parse(src.slice(a, b + 1));
}

interface InAttachment { name: string; type: string; dataUrl?: string; text?: string; size: number }
interface InMessage { role: "user" | "assistant"; content: string; attachments?: InAttachment[] }

function toChat(m: InMessage, vision: boolean) {
  if (m.role === "assistant" || !m.attachments?.length) return { role: m.role, content: m.content.slice(0, 40000) };
  const parts: unknown[] = [];
  let text = m.content.slice(0, 40000);
  for (const a of m.attachments.slice(0, 8)) {
    if (vision && a.dataUrl && a.type.startsWith("image/") && a.dataUrl.length < 7_000_000) {
      parts.push({ type: "image_url", image_url: { url: a.dataUrl } });
    } else if (a.text) {
      text += `\n\n[Attached file: ${a.name}]\n${a.text.slice(0, 30000)}`;
    } else {
      text += `\n\n[Attached file: ${a.name} (${a.type || "unknown"}, ${a.size} bytes) — contents not readable by this model]`;
    }
  }
  parts.unshift({ type: "text", text });
  return { role: "user", content: parts };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function motionSystem(presets: unknown): string {
  const list = Array.isArray(presets) ? presets.slice(0, 60) : [];
  const lines = list
    .map((p) => {
      const r = p as { id?: unknown; name?: unknown; tagline?: unknown; params?: unknown };
      if (typeof r.id !== "string") return "";
      const params = Array.isArray(r.params)
        ? r.params.map((x: { key?: unknown; min?: unknown; max?: unknown }) => `${String(x.key)} ${Number(x.min)}..${Number(x.max)}`).join(", ")
        : "";
      return `- ${r.id} (${String(r.name ?? "")}: ${String(r.tagline ?? "").slice(0, 80)}) params{${params}}`;
    })
    .filter(Boolean)
    .join("\n");
  return `You direct HINA's procedural kinetic-typography engine. Reply with JSON only, no prose, no code fences:
{"preset":string(one id below),"title":string(<=40 chars),"subtitle":string(<=60),"duration":number(2-30),"fps":24|30|60,"aspect":"9:16"|"16:9"|"1:1",
"params":object,"palette":{"bg":"#rrggbb","ink":"#rrggbb","accent":"#rrggbb"},"effects":{"chromatic":0-24,"grain":0-1,"vignette":0-1,"letterbox":0-1},"notes":string(one sentence explaining choices)}
Available presets:
${lines}
Pick the preset and parameters that best realise the user's description. Choose palettes with strong contrast between bg and ink.`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    if (!(await loadKey())) {
      if (req.method === "GET") return json({ provider: "xKiro", configured: false, verified: false, models: [], error: "Add your xKiro key as the XKIRO_API_KEY secret." });
      return json({ error: "not_configured", message: "HINA's AI isn't connected yet: add your xKiro key as the XKIRO_API_KEY secret." }, 503);
    }

    if (req.method === "GET") {
      const [cat, use] = await Promise.allSettled([catalog(), usage()]);
      const models = cat.status === "fulfilled" ? cat.value : [];
      const u: Usage = use.status === "fulfilled" ? use.value : { ok: false, status: 0 };
      const def = u.ok && models.length ? await pickDefault(models, u) : null;
      return json({
        provider: "xKiro",
        configured: true,
        verified: u.ok,
        error: u.ok ? null : u.status ? providerMessage(u.status, "") : "Could not reach xKiro.",
        catalogError: cat.status === "rejected" ? "Could not load the xKiro model list." : null,
        plan: u.plan ?? null,
        balance: u.balance ?? null,
        held: u.held ?? null,
        freeTokens: u.free ?? null,
        models: models.map((m) => ({ ...m, usable: usable(m, u), reason: unusableReason(m, u) })),
        default: def,
      });
    }

    const body = await req.json();

    if (body?.task === "build") {
      const instruction = String(body?.instruction ?? "").slice(0, 4000);
      if (!instruction.trim()) return json({ error: "bad_request", message: "Describe the change first." }, 400);
      const listing = listFiles(body?.files);
      const model = await resolveModel(body?.model);
      return streamJsonTask(req, model, BUILD_SYSTEM, `Current project files:\n\n${listing || "(empty project)"}\n\nRequested change: ${instruction}`, 32000, "balanced", "The change was too large to finish in one go. Try a smaller request.");
    }

    if (body?.task === "build_agent") {
      const goal = String(body?.goal ?? "").slice(0, 6000);
      if (!goal.trim()) return json({ error: "bad_request", message: "Describe the goal first." }, 400);
      const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);
      const plan = Array.isArray(body?.plan) ? body.plan.slice(0, 12).map((p: { title?: unknown; done?: unknown }) => `- [${p?.done ? "x" : " "}] ${str(p?.title, 80)}`).join("\n") : "";
      const log = Array.isArray(body?.log) ? body.log.slice(-12).map((s: unknown, i: number) => `${i + 1}. ${str(s, 300)}`).join("\n") : "";
      const consoleOut = Array.isArray(body?.console) ? body.console.slice(-30).map((l: unknown) => str(l, 300)).join("\n") : "";
      const step = Math.max(1, Math.min(200, Number(body?.step) || 1));
      const maxSteps = Math.max(step, Math.min(200, Number(body?.maxSteps) || step));
      const user = `GOAL:\n${goal}\n\nSTEP ${step} of at most ${maxSteps}.\n\nPLAN:\n${plan || "(none yet: write one)"}\n\nPREVIOUS STEPS:\n${log || "(none)"}\n\nCONSOLE AFTER LAST RUN:\n${consoleOut || "(no errors or warnings)"}\n\nCURRENT FILES:\n\n${listFiles(body?.files) || "(empty project)"}`;
      const model = await resolveModel(body?.model);
      return streamJsonTask(req, model, AGENT_SYSTEM, user, 32000, "fast", "This step was too large to finish. HINA will retry with a smaller step.");
    }

    if (body?.task === "workflow") {
      const prompt = String(body?.prompt ?? "").slice(0, 8000);
      if (!prompt.trim()) return json({ error: "bad_request", message: "The AI step has no prompt." }, 400);
      const input = String(body?.input ?? "").slice(0, 24000);
      const system = "You are one step inside an automated HINA workflow. Do exactly what the instruction asks with the given input. Reply with only the result: no preamble, no follow-up questions.";
      const model = await resolveModel(body?.model);
      return streamJsonTask(req, model, system, `INSTRUCTION:\n${prompt}\n\nINPUT:\n${input || "(none)"}`, 8000, "fast", "The result was too long for one step. Ask for a shorter output.", false);
    }

    if (body?.task === "storyboard") {
      const brief = String(body?.brief ?? "").slice(0, 4000);
      if (!brief.trim()) return json({ error: "bad_request", message: "Write a brief first." }, 400);
      const model = await resolveModel(body?.model);
      const { text } = await complete(model, STORYBOARD_SYSTEM, brief, 6000);
      try {
        return json({ storyboard: extractJson(text), model: model.id });
      } catch {
        return json({ error: "bad_output", message: "The model returned an unreadable storyboard." }, 502);
      }
    }

    if (body?.task === "motion") {
      const prompt = String(body?.prompt ?? "").slice(0, 2000);
      if (!prompt.trim()) return json({ error: "bad_request", message: "Describe the motion first." }, 400);
      const model = await resolveModel(body?.model);
      const { text } = await complete(model, motionSystem(body?.presets), `Current title: ${String(body?.title ?? "").slice(0, 60)}\nRequest: ${prompt}`, 3000, "fast");
      try {
        return json({ spec: extractJson(text), model: model.id, lite: "lite" in model ? model.lite : false });
      } catch {
        return json({ error: "bad_output", message: "The model returned an unreadable direction." }, 502);
      }
    }

    const messages: InMessage[] = Array.isArray(body?.messages) ? body.messages.slice(-30) : [];
    if (!messages.length) return json({ error: "bad_request", message: "No messages supplied." }, 400);
    const depth: Depth = body?.depth in DEPTHS ? body.depth : "balanced";
    const model = await resolveModel(body?.model);
    const vision = "vision" in model ? model.vision : false;

    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (e: unknown) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
        const stage = (s: string, detail?: string) => send({ type: "stage", stage: s, detail, at: Date.now() });
        try {
          const effort = effortFor(model, depth);
          send({ type: "model", id: model.id, lite: "lite" in model ? model.lite : LITE.test(model.id), tier: "tier" in model ? model.tier : null });
          stage("understanding", `${messages.length} message(s) · ${model.id} · depth ${depth}${effort ? ` · reasoning ${effort}` : ""}`);
          const convo = messages.map((m) => toChat(m, vision));
          const upstream = await openStream(
            {
              model: model.id,
              stream_options: { include_usage: true },
              max_tokens: maxTokens(model, DEPTHS[depth]),
              ...(effort ? { reasoning_effort: effort } : {}),
              messages: [{ role: "system", content: SYSTEM }, ...convo],
            },
            req.signal,
          );
          let finish = "";
          let reasoning = false;
          let writing = false;
          const think = (t: string) => {
            if (!t) return;
            if (!reasoning) {
              reasoning = true;
              stage("planning", "Thinking it through");
            }
            send({ type: "think", text: t });
          };
          const answer = (t: string) => {
            if (!t) return;
            if (!writing) {
              writing = true;
              t = t.replace(/^\s+/, "");
              if (!t) {
                writing = false;
                return;
              }
              stage("executing", "Writing the answer");
            }
            send({ type: "delta", text: t });
          };
          let buf = "";
          let mode: "start" | "think" | "answer" = "start";
          const feed = (chunk: string, end = false) => {
            buf += chunk;
            for (;;) {
              if (mode === "start") {
                const t = buf.trimStart();
                if (t.startsWith("<think>")) {
                  buf = t.slice(7);
                  mode = "think";
                  continue;
                }
                if (!end && "<think>".startsWith(t)) return;
                mode = "answer";
                continue;
              }
              if (mode === "think") {
                const i = buf.indexOf("</think>");
                if (i >= 0) {
                  think(buf.slice(0, i));
                  buf = buf.slice(i + 8);
                  mode = "answer";
                  continue;
                }
                const keep = end ? 0 : 8;
                if (buf.length > keep) {
                  think(buf.slice(0, buf.length - keep));
                  buf = buf.slice(buf.length - keep);
                }
                return;
              }
              answer(buf);
              buf = "";
              return;
            }
          };
          for await (const j of sse(upstream)) {
            const delta = j?.choices?.[0]?.delta ?? {};
            const r = delta.reasoning_content ?? delta.reasoning;
            if (typeof r === "string" && r) think(r);
            if (typeof delta.content === "string" && delta.content) feed(delta.content);

            if (j?.choices?.[0]?.finish_reason) finish = j.choices[0].finish_reason;
            if (j?.usage) send({ type: "usage", input: j.usage.prompt_tokens ?? 0, output: j.usage.completion_tokens ?? 0 });
          }
          feed("", true);
          if (finish === "length") send({ type: "partial", reason: "Response reached the length limit for this depth. Try Deep for longer answers." });
          stage("completed");
        } catch (err) {
          send({ type: "error", message: err instanceof Error ? err.message : "Unknown error" });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
  } catch (err) {
    const status = (err as { status?: number })?.status;
    return json({ error: "server_error", message: err instanceof Error ? err.message : "Unknown error" }, status && status >= 400 ? 502 : 500);
  }
});
