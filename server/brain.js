// Built-in keyless AI engine for INDEXITY AI.
// Uses official keyless public Pollinations text endpoint (text.pollinations.ai/openai)
// and automatically detects local Ollama (127.0.0.1:11434) if the user runs one.
// Never requires API keys and never fakes a reply.

const POLLINATIONS_ENDPOINT = 'https://text.pollinations.ai/openai';
const OLLAMA_BASE = 'http://127.0.0.1:11434';

let ollamaCache = { checkedAt: 0, models: [] };

export async function detectLocalOllama() {
  if (Date.now() - ollamaCache.checkedAt < 60000) {
    return ollamaCache.models;
  }
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/tags`, {
      signal: AbortSignal.timeout(1200),
    });
    if (!res.ok) {
      ollamaCache = { checkedAt: Date.now(), models: [] };
      return [];
    }
    const data = await res.json();
    const models = (data?.models || []).map((m) => m.name).filter(Boolean);
    ollamaCache = { checkedAt: Date.now(), models };
    return models;
  } catch {
    ollamaCache = { checkedAt: Date.now(), models: [] };
    return [];
  }
}

export async function callPollinations({ systemPrompt, messages, temperature = 0.5, maxTokens = 2048, timeoutMs = 40000 }) {
  const apiMessages = [];
  if (systemPrompt?.trim()) {
    apiMessages.push({ role: 'system', content: systemPrompt.trim() });
  }
  for (const m of messages) {
    apiMessages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 6000),
    });
  }

  const started = Date.now();
  const payload = {
    model: 'openai-fast',
    messages: apiMessages,
    temperature,
    max_tokens: maxTokens,
  };

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(POLLINATIONS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      const data = await res.json();
      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!text) throw new Error('Пустой ответ от модели.');
      return {
        ok: true,
        text,
        engine: 'INDEXITY Brain',
        model: data?.model || 'openai-fast',
        latencyMs: Date.now() - started,
        totalTokens: data?.usage?.total_tokens || 0,
      };
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 2200));
      }
    }
  }
  throw lastErr || new Error('Встроенная нейросеть временно недоступна.');
}

export async function callLocalOllama({ model, systemPrompt, messages, temperature = 0.5, timeoutMs = 45000 }) {
  const apiMessages = [];
  if (systemPrompt?.trim()) {
    apiMessages.push({ role: 'system', content: systemPrompt.trim() });
  }
  for (const m of messages) {
    apiMessages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 6000),
    });
  }

  const started = Date.now();
  const res = await fetch(`${OLLAMA_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: apiMessages,
      stream: false,
      options: { temperature },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const data = await res.json();
  const text = String(data?.message?.content || '').trim();
  if (!text) throw new Error('Пустой ответ от локальной модели.');
  return {
    ok: true,
    text,
    engine: 'Локальный мозг (Ollama)',
    model,
    latencyMs: Date.now() - started,
    totalTokens: (data?.prompt_eval_count || 0) + (data?.eval_count || 0),
  };
}

// Safe arithmetic evaluator (no eval/Function with untrusted input)
export function trySafeMath(text) {
  const raw = String(text || '')
    .trim()
    .replace(/^(?:сколько\s+будет|посчитай|вычисли|реши|найди)[:\s]*/i, '')
    .replace(/[=?]+$/g, '')
    .trim();
  // Percentage pattern: "15% от 2400"
  const pct = /^(\d+(?:[.,]\d+)?)\s*%\s*(?:от|of)\s*(\d+(?:[.,]\d+)?)$/i.exec(raw);
  if (pct) {
    const p = Number(pct[1].replace(',', '.'));
    const v = Number(pct[2].replace(',', '.'));
    const ans = (p / 100) * v;
    return { expr: `${p}% от ${v}`, value: Number(ans.toFixed(6)) };
  }

  // Pure expression pattern e.g. "12 * (5 + 3)"
  const cleaned = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '.')
    .replace(/\s+/g, '');

  if (!cleaned || cleaned.length > 64) return null;
  if (!/^[0-9+\-*/().^]+$/.test(cleaned)) return null;
  if (!/[+\-*/^]/.test(cleaned)) return null;

  // Recursive descent parser for safe math evaluation
  let i = 0;
  function peek() { return cleaned[i]; }
  function parseExpr() {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = cleaned[i++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }
  function parseTerm() {
    let val = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = cleaned[i++];
      const rhs = parsePower();
      if (op === '/' && rhs === 0) throw new Error('div0');
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  }
  function parsePower() {
    let base = parseUnary();
    if (peek() === '^') {
      i++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }
  function parseUnary() {
    if (peek() === '-') { i++; return -parseUnary(); }
    if (peek() === '+') { i++; return parseUnary(); }
    return parsePrimary();
  }
  function parsePrimary() {
    if (peek() === '(') {
      i++;
      const val = parseExpr();
      if (cleaned[i] !== ')') throw new Error('paren');
      i++;
      return val;
    }
    const start = i;
    while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) i++;
    if (i === start) throw new Error('num');
    const num = Number(cleaned.slice(start, i));
    if (!Number.isFinite(num)) throw new Error('nan');
    return num;
  }

  try {
    const val = parseExpr();
    if (i !== cleaned.length || !Number.isFinite(val)) return null;
    return { expr: cleaned, value: Number(val.toFixed(8)) };
  } catch {
    return null;
  }
}

export function extractWeatherCity(text) {
  const m = /погод[а-я]*\s+(?:в|во|для)\s+([А-Яа-яA-Za-zЁё\- ]{2,32})/i.exec(String(text || ''));
  if (!m) return null;
  return m[1].replace(/\b(сегодня|завтра|сейчас|на неделе|утром|вечером)\b/gi, '').trim() || null;
}

// Offline/busy-model fallback synthesizer grounded in real search sources
export function buildLocalFallbackAnswer({ userText, sources, mathResult, simpleExplain, mode = 'fast' }) {
  if (mathResult) {
    return `Результат: **${mathResult.expr} = ${mathResult.value}**.`;
  }
  if (sources && sources.length > 0) {
    const wx = sources.find((s) => s.provider === 'Open-Meteo');
    if (wx) {
      return `**${wx.title}**\n\n${wx.snippet}`;
    }
    const isDeep = mode === 'smart' || mode === 'super';
    const rich = sources.filter((s) => (s.fullText || s.snippet || '').length > 40);
    const chosen = rich.length > 0 ? rich : sources;
    if (isDeep) {
      const sections = chosen.slice(0, mode === 'super' ? 4 : 3).map((s, idx) => {
        const body = (s.fullText || s.snippet || '').slice(0, mode === 'super' ? 4500 : 3000);
        return `## ${s.title} [${idx + 1}]\n\n${body}\n\n*Источник: ${s.provider}*`;
      });
      return `Собрал полные материалы из найденных статей по запросу «${userText.slice(0, 100)}»:\n\n${sections.join('\n\n---\n\n')}`;
    }
    const lines = chosen.slice(0, 3).map((s, idx) => {
      const body = (s.snippet || s.fullText || '').slice(0, 360);
      return simpleExplain
        ? `${idx + 1}. **${s.title}:** ${body}`
        : `**${s.title}** [${idx + 1}]: ${body}`;
    });
    return `Кратко из найденных источников:\n\n${lines.join('\n\n')}`;
  }
  return (
    `Сейчас не удалось получить ответ — сервис ненадолго перегружен. ` +
    `Попробуйте отправить вопрос ещё раз через пару секунд.`
  );
}
