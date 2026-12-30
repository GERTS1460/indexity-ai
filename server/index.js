import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {
  db,
  listConversations,
  createConversation,
  getConversation,
  addMessage,
  getMessage,
  renameConversation,
  updateConversationMode,
  deleteConversation,
  listMemories,
  addMemory,
  updateMemory,
  deleteMemory,
  clearMemories,
  listPinnedMessages,
  togglePinMessage,
  listPinnedIds,
} from './db.js';
import { runIndexityCore } from './core.js';

const app = express();
const PORT = Number(process.env.PORT || 3456);

app.use(express.json({ limit: '15mb' }));

app.get('/api/status', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Library: all unique web articles & sources collected across chats
app.get('/api/library', (_req, res) => {
  const rows = db
    .prepare(`SELECT sources_json, created_at FROM messages WHERE sources_json IS NOT NULL ORDER BY created_at DESC LIMIT 120`)
    .all();
  const seen = new Set();
  const items = [];
  for (const r of rows) {
    let list = [];
    try { list = JSON.parse(r.sources_json); } catch {}
    for (const s of list) {
      if (!s?.url || seen.has(s.url)) continue;
      seen.add(s.url);
      items.push({ ...s, savedAt: r.created_at });
    }
  }
  res.json({ items });
});

// Conversations
app.get('/api/conversations', (req, res) => {
  res.json({ conversations: listConversations(req.query.q || '') });
});

app.post('/api/conversations', (req, res) => {
  const { title, mode } = req.body || {};
  const conv = createConversation(title || 'Новый чат', mode || 'fast');
  res.status(201).json({ conversation: conv });
});

app.get('/api/conversations/:id', (req, res) => {
  const conv = getConversation(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Чат не найден.' });
  res.json({ conversation: conv });
});

app.patch('/api/conversations/:id', (req, res) => {
  const { title, mode } = req.body || {};
  const conv = getConversation(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Чат не найден.' });
  if (title !== undefined && String(title).trim()) renameConversation(req.params.id, String(title));
  if (mode !== undefined && ['fast', 'smart', 'super', 'code'].includes(mode)) updateConversationMode(req.params.id, mode);
  res.json({ conversation: getConversation(req.params.id) });
});

app.delete('/api/conversations/:id', (req, res) => {
  deleteConversation(req.params.id);
  res.json({ ok: true });
});

// Memories
app.get('/api/memories', (_req, res) => {
  res.json({ memories: listMemories() });
});

app.post('/api/memories', (req, res) => {
  const { content, category } = req.body || {};
  if (!content || !String(content).trim()) {
    return res.status(400).json({ error: 'Текст записи не может быть пустым.' });
  }
  const memory = addMemory({ content, category: category || 'preference', source: 'user' });
  res.status(201).json({ memory });
});

app.patch('/api/memories/:id', (req, res) => {
  const updated = updateMemory(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Запись не найдена.' });
  res.json({ memory: updated });
});

app.delete('/api/memories/:id', (req, res) => {
  deleteMemory(req.params.id);
  res.json({ ok: true });
});

app.delete('/api/memories', (_req, res) => {
  clearMemories();
  res.json({ ok: true });
});

// Pinned messages
app.get('/api/pins', (_req, res) => {
  res.json({ items: listPinnedMessages(), ids: listPinnedIds() });
});

app.post('/api/pins/:messageId/toggle', (req, res) => {
  const result = togglePinMessage(req.params.messageId);
  if (!result) return res.status(404).json({ error: 'Сообщение не найдено.' });
  res.json({ ...result, ids: listPinnedIds() });
});

// Keyless Image Generation via official public Pollinations endpoint
app.post('/api/image/generate', async (req, res) => {
  try {
    const { prompt = '', conversationId = null } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) {
      return res.status(400).json({ error: 'Опишите, какую картинку нужно создать.' });
    }

    let conv = conversationId ? getConversation(conversationId) : null;
    if (!conv) {
      const title = cleanPrompt.length > 44 ? `${cleanPrompt.slice(0, 44)}…` : cleanPrompt;
      const created = createConversation(`Картинка: ${title}`, 'fast');
      conv = getConversation(created.id);
    }

    const userMsg = addMessage({
      conversationId: conv.id,
      role: 'user',
      content: `Сгенерируй картинку: ${cleanPrompt}`,
      mode: 'fast',
    });

    const seed = Math.floor(Math.random() * 1_000_000);
    const imgUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=1024&nologo=true&seed=${seed}`;

    const imgRes = await fetch(imgUrl, {
      headers: { 'User-Agent': 'INDEXITY-AI/2.2' },
      signal: AbortSignal.timeout(45000),
    });

    if (!imgRes.ok) {
      const errMsg = addMessage({
        conversationId: conv.id,
        role: 'assistant',
        content: 'Не удалось сгенерировать изображение — сервис временно перегружен. Попробуйте ещё раз через пару секунд.',
        mode: 'fast',
      });
      return res.json({
        ok: false,
        conversation: { id: conv.id, title: conv.title, mode: conv.mode },
        userMessage: userMsg,
        assistantMessage: errMsg,
        conversations: listConversations(),
      });
    }

    const ct = imgRes.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const dataUrl = `data:${ct.startsWith('image/') ? ct : 'image/jpeg'};base64,${buf.toString('base64')}`;

    const assistantMsg = addMessage({
      conversationId: conv.id,
      role: 'assistant',
      content: `Готово! Изображение по запросу: **${cleanPrompt}**`,
      mode: 'fast',
      images: [{ name: `${cleanPrompt.slice(0, 40)}.png`, dataUrl }],
      meta: { mode: 'fast', generatedImage: true, thoughts: ['Изображение создано по текстовому описанию.'] },
    });

    res.json({
      ok: true,
      conversation: { id: conv.id, title: conv.title, mode: conv.mode },
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      conversations: listConversations(),
    });
  } catch (err) {
    console.error('[IMAGE GEN ERROR]', err);
    res.status(500).json({ error: err?.message || 'Ошибка генерации изображения.' });
  }
});

// SSE helper
function writeSse(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function makeTitle(text, hasImages) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return hasImages ? 'Изображение' : 'Новый чат';
  return clean.length > 46 ? `${clean.slice(0, 46)}…` : clean;
}

app.post('/api/chat/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const {
      conversationId,
      text = '',
      images = [],
      mode = 'fast',
      simpleExplain = false,
      codeLanguage = 'auto',
      explainMessageId = null,
    } = req.body || {};

    let conv = conversationId ? getConversation(conversationId) : null;
    if (!conv) {
      const created = createConversation(makeTitle(text, images.length > 0), mode);
      conv = getConversation(created.id);
    } else if (conv.messages.length === 0 && (text.trim() || images.length > 0)) {
      renameConversation(conv.id, makeTitle(text, images.length > 0));
      conv.title = makeTitle(text, images.length > 0);
    }
    updateConversationMode(conv.id, mode);

    const history = conv.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    let userPrompt = String(text || '').trim();
    let isFollowUpExplain = false;

    if (explainMessageId) {
      const targetMsg = getMessage(explainMessageId);
      if (!targetMsg) {
        writeSse(res, 'error', { error: 'Исходное сообщение не найдено.' });
        return res.end();
      }
      isFollowUpExplain = true;
      userPrompt =
        `Объясни на пальцах (очень просто, с жизненной аналогией, короткими шагами и примером) вот этот ответ:\n\n` +
        targetMsg.content.slice(0, 4500);
    }

    const sanitizedImages = Array.isArray(images)
      ? images
          .filter((img) => typeof img?.dataUrl === 'string' && img.dataUrl.startsWith('data:image/'))
          .slice(0, 4)
          .map((img) => ({
            name: String(img.name || 'image').slice(0, 80),
            dataUrl: img.dataUrl,
          }))
      : [];

    const userDisplayText = isFollowUpExplain
      ? 'Объясни этот ответ на пальцах'
      : userPrompt || (sanitizedImages.length ? 'Прикреплённое изображение' : '');

    if (!userDisplayText && sanitizedImages.length === 0) {
      writeSse(res, 'error', { error: 'Введите сообщение.' });
      return res.end();
    }

    const savedUserMsg = addMessage({
      conversationId: conv.id,
      role: 'user',
      content: userDisplayText,
      mode,
      simpleExplain: Boolean(simpleExplain || isFollowUpExplain),
      images: sanitizedImages,
    });

    writeSse(res, 'init', {
      conversation: { id: conv.id, title: conv.title, mode },
      userMessage: savedUserMsg,
    });

    const result = await runIndexityCore({
      history,
      userText: userPrompt,
      images: sanitizedImages,
      mode,
      simpleExplain,
      codeLanguage,
      isFollowUpExplain,
      onEvent: (ev) => writeSse(res, ev.type, ev),
    });

    const assistantMsg = addMessage({
      conversationId: conv.id,
      role: 'assistant',
      content: result.answer,
      mode,
      simpleExplain: Boolean(simpleExplain || isFollowUpExplain),
      sources: result.sources || [],
      meta: {
        ...result.meta,
        savedMemory: result.savedMemory || null,
      },
    });

    writeSse(res, 'done', {
      assistantMessage: assistantMsg,
      conversations: listConversations(),
    });
    res.end();
  } catch (err) {
    console.error('[INDEXITY ERROR]', err);
    writeSse(res, 'error', { error: err?.message || 'Произошла ошибка. Попробуйте ещё раз.' });
    res.end();
  }
});

// Serve built frontend
const DIST_DIR = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR, { index: false }));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`INDEXITY AI запущен: http://127.0.0.1:${PORT}`);
});
