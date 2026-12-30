import { listMemories, addMemory } from './db.js';
import {
  callPollinations,
  callLocalOllama,
  detectLocalOllama,
  trySafeMath,
  extractWeatherCity,
  buildLocalFallbackAnswer,
} from './brain.js';
import { runKeylessWebSearch, lookupWeather } from './search.js';

export function extractExplicitMemory(text) {
  const raw = String(text || '').trim();
  const patterns = [
    /(?:запомни(?:\s+пожалуйста)?[,:\s]+что\s+)(.{4,220})/i,
    /(?:запомни(?:\s+пожалуйста)?[,:\s]+)(.{4,220})/i,
    /(?:сохрани в память[,:\s]+)(.{4,220})/i,
  ];
  for (const re of patterns) {
    const m = re.exec(raw);
    if (m && m[1]) {
      const cleaned = m[1].replace(/[.!?\s]+$/, '').trim();
      if (cleaned.length >= 4) {
        const lower = cleaned.toLowerCase();
        let category = 'preference';
        if (/меня зовут|я работаю|я живу|я из |я студент|мой город|моя профессия/.test(lower)) {
          category = 'profile';
        } else if (/моя цель|хочу научиться|планирую|строю|делаю проект/.test(lower)) {
          category = 'goal';
        }
        return { content: cleaned, category };
      }
    }
  }
  return null;
}

function detectProgrammingLanguage(text, preferredLang = 'auto') {
  if (preferredLang && preferredLang !== 'auto') {
    return preferredLang;
  }
  const q = String(text || '').toLowerCase();
  const rules = [
    ['Lua / Luau', /\b(luau|lua|roblox|robux|localscript|serverscript|metatable|replicatedstorage|game\.players)\b/],
    ['C++', /\b(c\+\+|cpp|std::|#include|cout|cin|nullptr|указател|шаблон\s+c\+\+)\b/],
    ['C#', /\b(c#|csharp|unity|monobehaviour|\.net|linq|asp\.net)\b/],
    ['Python', /\b(python|питон|пайтон|def |pip |django|flask|fastapi|pandas|numpy|pygame)\b/],
    ['TypeScript', /\b(typescript|ts|tsx|interface |type \w+ =)\b/],
    ['JavaScript', /\b(javascript|js|node\.?js|react|vue|svelte|const |let |document\.)\b/],
    ['Rust', /\b(rust|cargo|fn main|borrow checker|tokio|impl )\b/],
    ['Go', /\b(golang|\bgo\b|goroutine|func main|fmt\.print)\b/],
    ['Java', /\b(java|spring|public static void|minecraft plugin|spigot|paper)\b/],
    ['Kotlin', /\b(kotlin|jetpack compose|fun main)\b/],
    ['Swift', /\b(swift|swiftui|xcode|ios)\b/],
    ['C', /\b(язык си|\bc\b|printf|malloc|struct )\b/],
    ['PHP', /\b(php|laravel|wordpress|\$_\w+)\b/],
    ['SQL', /\b(sql|postgres|mysql|sqlite|select .+ from|join |insert into)\b/],
    ['HTML/CSS', /\b(html|css|tailwind|flexbox|grid|вёрстк|верстк)\b/],
    ['Bash / PowerShell', /\b(bash|shell|sh|powershell|ps1|cmd|bat)\b/],
    ['Ruby', /\b(ruby|rails)\b/],
    ['GLSL / HLSL', /\b(glsl|hlsl|шейдер|shader)\b/],
    ['Assembly', /\b(assembly|ассемблер|x86|nasm)\b/],
  ];
  for (const [label, re] of rules) {
    if (re.test(q)) return label;
  }
  return 'Универсальный (любой язык)';
}

function classifyQuery(text, mode, simpleExplain) {
  const q = String(text || '').toLowerCase().trim();
  const isGreeting = /^(привет|здравствуй|здравствуйте|хай|добрый\s+\S+|спасибо|ок|хорошо|пока)[\s!.?]*$/i.test(q);
  const isCoding = /```|напиши код|исправь код|python скрипт|javascript|typescript|react|sql запрос|html|css|\blua\b|\bc\+\+\b|\bc#\b|\brust\b/.test(q);

  let needsSearch = false;
  if (!isGreeting && q.length >= 4) {
    if (mode === 'code') {
      // Search docs/articles in code mode only if asking about a specific library/API/error/version
      needsSearch = /документац|верси|ошибк|error|library|библиотек|api|sdk|roblox|godot|unreal|unity|как настроить|пример/.test(q);
    } else if (mode === 'smart') needsSearch = !isCoding;
    else if (mode === 'super') needsSearch = true;
    else needsSearch = /найди|поищи|погод|кто такой|что такое|новости|сегодня|когда |где |сколько стоит|вышел|релиз/.test(q);
  }

  return {
    isGreeting,
    isCoding: mode === 'code' || isCoding,
    needsSearch,
    simpleExplain: Boolean(simpleExplain),
  };
}

function cleanSearchQuery(text) {
  return String(text || '')
    .replace(
      /^(?:привет[,!\s]*)?(?:объясни(?: мне)? на пальцах|объясни просто|расскажи(?: мне)?(?: всё| подробно| коротко)?|найди(?: в интернете)?(?: всё| подробно)?|поищи|проанализируй|подробно|пожалуйста|кто такой|что такое|всю информацию о(?:б)?|про )[,:\s]*/gi,
      ''
    )
    .replace(/[?!.]+$/g, '')
    .trim()
    .slice(0, 140);
}

function packSourcesForPrompt(sources, totalBudget = 8500) {
  if (!sources?.length) return '';
  let used = 0;
  const blocks = [];
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    const raw = String(s.fullText || s.snippet || '').trim();
    if (!raw) continue;
    const remaining = totalBudget - used;
    if (remaining < 300) break;
    const chunk = raw.slice(0, remaining);
    used += chunk.length;
    blocks.push(
      `=== СТАТЬЯ [${i + 1}]: ${s.title} (${s.provider}) ===\nURL: ${s.url}\n${chunk}`
    );
  }
  return blocks.join('\n\n');
}

function buildSystemPrompt({
  mode,
  simpleExplain,
  memories,
  sources,
  mathResult,
  isFollowUpExplain,
  codeLang,
}) {
  const today = new Date().toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const blocks = [
    `Ты — INDEXITY AI, умный, спокойный и подробный русскоязычный ИИ-помощник со встроенным поиском и чтением целых статей из интернета. Сегодня ${today}.`,
    `Пиши ИСКЛЮЧИТЕЛЬНО на чистом, грамотном русском языке — никаких случайных слов на других языках (кроме терминов, названий и кода).`,
    `Не упоминай API-ключи, токены или внутреннюю инфраструктуру.`,
    `Никогда не выдумывай факты, даты, числа или ссылки.`,
  ];

  if (simpleExplain || isFollowUpExplain) {
    blocks.push(
      `РЕЖИМ «ОБЪЯСНИТЬ НА ПАЛЬЦАХ»:\n` +
        `1. Сначала суть в одном простом предложении.\n` +
        `2. Наглядная аналогия из повседневной жизни.\n` +
        `3. Объяснение по шагам (3–6 коротких понятных пунктов), без заумных терминов (если нужен термин — сразу поясни в скобках).\n` +
        `4. Живой пример и короткий вывод.`
    );
  } else if (mode === 'code') {
    const langHint =
      codeLang && codeLang !== 'Универсальный (любой язык)' && codeLang !== 'auto'
        ? `Выбранный/определённый язык: ${codeLang}.`
        : `Автоматически выбери наиболее подходящий язык программирования (поддерживаются все языки: Lua/Luau, C++, C, C#, Python, JavaScript, TypeScript, Rust, Go, Java, Kotlin, Swift, PHP, SQL, HTML/CSS, Bash, PowerShell, Ruby, GLSL, Assembly и любые другие).`;
    blocks.push(
      `РЕЖИМ «ИНДЕКСИТИ-КОД» — ТЫ ОПЫТНЫЙ ИНЖЕНЕР-ПРОГРАММИСТ:\n` +
        `- ${langHint}\n` +
        `- Пиши ПОЛНЫЙ, ЧИСТЫЙ, РАБОЧИЙ код без заглушек «...» или «добавь сам». Всегда оборачивай код в тройные кавычки с точным названием языка (\`\`\`lua, \`\`\`cpp, \`\`\`python и т. д.).\n` +
        `- После кода кратко и понятно объясни на русском языке: 1) Как это работает, 2) Куда вставить / как запустить, 3) Возможные ошибки или советы по улучшению.\n` +
        `- Если пользователь прислал ошибку или баг — найди точную причину, покажи исправленный код целиком и объясни, что именно было не так.`
    );
  } else if (mode === 'fast') {
    blocks.push(
      `РЕЖИМ «БЫСТРЫЙ»:\n` +
        `- Отвечай КРАТКО, чётко и сразу по делу.\n` +
        `- Оптимум: 1–2 коротких абзаца или 3–5 лаконичных пунктов.\n` +
        `- Не расписывай длинные вступления.`
    );
  } else if (mode === 'smart') {
    blocks.push(
      `РЕЖИМ «УМНЫЙ»:\n` +
        `- Дай ПОЛНЫЙ, обстоятельный и хорошо структурированный ответ на основе ВСЕХ прочитанных статей.\n` +
        `- Не сокращай важную информацию: включи определения, историю/причины, как это работает, классификации, ключевые факты, числа, даты, примеры и нюансы из статей.\n` +
        `- Используй понятные заголовки (##, ###), списки и выделение главного. Ставь ссылки на источники в виде [1], [2], [3].`
    );
  } else {
    blocks.push(
      `РЕЖИМ «СУПЕРУМНЫЙ»:\n` +
        `- Дай МАКСИМАЛЬНО ИСЧЕРПЫВАЮЩИЙ, глубокий, энциклопедический ответ, собрав ВСЮ полезную информацию из ВСЕХ прочитанных статей.\n` +
        `- Обязательно раскрой все разделы темы: определение, историю/контекст, устройство или механизм, виды/типы, важные числа и даты, практическое значение, спорные моменты, плюсы/минусы и частые заблуждения.\n` +
        `- Сопоставляй разные статьи и отмечай любые расхождения или дополнения между ними.\n` +
        `- Оформляй как идеальную структурированную статью с подзаголовками (##, ###), таблицами (где уместно), списками и ссылками [1], [2], [3].`
    );
  }

  if (mathResult) {
    blocks.push(
      `ТОЧНЫЙ РАСЧЁТ: ${mathResult.expr} = ${mathResult.value}. Обязательно используй именно это число.`
    );
  }

  if (memories?.length) {
    const lines = memories.slice(0, 15).map((m) => `- ${m.content}`).join('\n');
    blocks.push(`Что ты помнишь о пользователе:\n${lines}`);
  }

  if (sources?.length) {
    const budget = mode === 'super' ? 11000 : mode === 'smart' ? 8000 : 1800;
    const packed = packSourcesForPrompt(sources, budget);
    if (packed) {
      blocks.push(
        `ПРОЧИТАННЫЕ СТАТЬИ ИЗ ИНТЕРНЕТА:\n\n${packed}\n\n` +
          (mode === 'fast'
            ? `Ответь кратко, опираясь на эти факты.`
            : `Обязательно изложи ВСЮ существенную информацию из этих статей, ничего важного не упуская. Указывай номера источников [1], [2].`)
      );
    }
  }

  return blocks.join('\n\n');
}

async function generateWithBrain({ systemPrompt, messages, temperature, maxTokens, timeoutMs }) {
  try {
    return await callPollinations({ systemPrompt, messages, temperature, maxTokens, timeoutMs });
  } catch (pollErr) {
    const ollamaModels = await detectLocalOllama();
    if (ollamaModels.length > 0) {
      return await callLocalOllama({
        model: ollamaModels[0],
        systemPrompt,
        messages,
        temperature,
        timeoutMs,
      });
    }
    throw pollErr;
  }
}

export async function runIndexityCore({
  history,
  userText,
  images = [],
  mode = 'fast',
  simpleExplain = false,
  codeLanguage = 'auto',
  isFollowUpExplain = false,
  onEvent = () => {},
}) {
  const startedAt = Date.now();
  const effectiveMode = ['fast', 'smart', 'super', 'code'].includes(mode) ? mode : 'fast';
  const thoughts = [];
  const detectedLang =
    effectiveMode === 'code' ? detectProgrammingLanguage(userText, codeLanguage) : null;

  onEvent({
    type: 'stage',
    stage: 'thinking',
    label:
      effectiveMode === 'code'
        ? `Анализирую задачу (${detectedLang})…`
        : 'Думаю…',
  });

  let savedMemory = null;
  if (!isFollowUpExplain && userText) {
    const extracted = extractExplicitMemory(userText);
    if (extracted) {
      const saved = addMemory({ ...extracted, source: 'auto' });
      if (saved && !saved.duplicate) {
        savedMemory = saved;
        onEvent({ type: 'memory_saved', memory: saved });
        thoughts.push(`Запомнил: «${saved.content}».`);
      }
    }
  }

  if (Array.isArray(images) && images.length > 0) {
    return {
      ok: true,
      answer:
        'Сейчас встроенный режим работает с текстом, поиском, целыми статьями и точными расчётами, но пока не просматривает изображения напрямую. ' +
        'Опишите, что изображено на картинке, или вставьте текст со скриншота — и я сразу подробно разберу задачу.',
      sources: [],
      savedMemory,
      meta: {
        mode: effectiveMode,
        simpleExplain: Boolean(simpleExplain || isFollowUpExplain),
        thoughts: ['Прикреплено изображение — честно сообщил о текстовом режиме.'],
        elapsedMs: Date.now() - startedAt,
      },
    };
  }

  const mathResult = !isFollowUpExplain ? trySafeMath(userText) : null;
  if (mathResult && !simpleExplain && !isFollowUpExplain) {
    thoughts.push(`Точный расчёт: ${mathResult.expr} = ${mathResult.value}.`);
    return {
      ok: true,
      answer: `**${mathResult.expr} = ${mathResult.value}**`,
      sources: [],
      savedMemory,
      meta: {
        mode: effectiveMode,
        simpleExplain: false,
        thoughts,
        elapsedMs: Date.now() - startedAt,
      },
    };
  }

  const cls = classifyQuery(userText, effectiveMode, simpleExplain || isFollowUpExplain);

  let sources = [];
  let totalCharsRead = 0;

  const city = !isFollowUpExplain ? extractWeatherCity(userText) : null;
  if (city) {
    onEvent({ type: 'stage', stage: 'searching', label: 'Проверяю погоду…' });
    const wx = await lookupWeather(city);
    if (wx) {
      sources.push(wx);
      totalCharsRead += wx.charCount || wx.snippet.length;
      thoughts.push(`Получил актуальную погоду: ${wx.title}.`);
      if (effectiveMode === 'fast' && !simpleExplain && userText.length < 45) {
        return {
          ok: true,
          answer: `**${wx.title}**\n\n${wx.snippet}`,
          sources,
          savedMemory,
          meta: {
            mode: effectiveMode,
            simpleExplain: false,
            thoughts,
            searchUsed: true,
            totalCharsRead,
            elapsedMs: Date.now() - startedAt,
          },
        };
      }
    }
  }

  if (cls.needsSearch && !isFollowUpExplain && !mathResult) {
    onEvent({
      type: 'stage',
      stage: 'searching',
      label: effectiveMode === 'fast' ? 'Ищу в интернете…' : 'Ищу и читаю полные статьи…',
    });

    const query = cleanSearchQuery(userText) || userText.slice(0, 120);
    const searchRes = await runKeylessWebSearch(query, {
      depth: effectiveMode === 'code' ? 'smart' : effectiveMode,
      onProgress: (label) => onEvent({ type: 'stage', stage: 'reading', label }),
    });

    if (searchRes.ok) {
      const seen = new Set(sources.map((s) => s.url));
      for (const item of searchRes.results) {
        if (!seen.has(item.url)) {
          sources.push(item);
          seen.add(item.url);
        }
      }
      totalCharsRead += searchRes.totalCharsRead || 0;
      const fullCount = sources.filter((s) => s.isFullArticle).length;
      if (effectiveMode === 'fast') {
        thoughts.push(`Нашёл ${sources.length} источников (${searchRes.provider}).`);
      } else {
        thoughts.push(
          `Найдено ${sources.length} источников, полностью прочитано статей: ${fullCount} (около ${totalCharsRead.toLocaleString('ru-RU')} символов текста).`
        );
      }
      onEvent({ type: 'sources', sources });
    } else {
      thoughts.push('Поиск не вернул подходящих статей — отвечаю по собственным знаниям.');
    }
  }

  const memories = listMemories({ onlyActive: true });
  if (effectiveMode === 'code' && detectedLang) {
    thoughts.push(`Режим «Индексити-Код»: язык — ${detectedLang}.`);
  }
  const systemPrompt = buildSystemPrompt({
    mode: effectiveMode,
    simpleExplain,
    memories,
    sources,
    mathResult,
    isFollowUpExplain,
    codeLang: detectedLang,
  });

  const maxHistory = effectiveMode === 'fast' ? 8 : 12;
  const chatMessages = [
    ...(history || []).slice(-maxHistory).map((m) => ({
      role: m.role,
      content: String(m.content || '').slice(0, 2500),
    })),
    { role: 'user', content: userText },
  ];

  // Store lightweight sources (without dumping huge fullText into UI payload)
  const uiSources = sources.map((s) => ({
    title: s.title,
    url: s.url,
    snippet: s.snippet,
    provider: s.provider,
    charCount: s.charCount || (s.snippet?.length || 0),
    isFullArticle: Boolean(s.isFullArticle),
  }));

  let finalAnswer = '';
  try {
    if (effectiveMode === 'fast') {
      onEvent({ type: 'stage', stage: 'generating', label: 'Отвечаю кратко…' });
      const res = await generateWithBrain({
        systemPrompt,
        messages: chatMessages,
        temperature: simpleExplain || isFollowUpExplain ? 0.5 : 0.35,
        maxTokens: 900,
        timeoutMs: 30000,
      });
      finalAnswer = res.text;
    } else if (effectiveMode === 'code') {
      onEvent({ type: 'stage', stage: 'generating', label: `Пишу рабочий код (${detectedLang})…` });
      const res = await generateWithBrain({
        systemPrompt,
        messages: chatMessages,
        temperature: 0.22,
        maxTokens: 3600,
        timeoutMs: 55000,
      });
      finalAnswer = res.text;
      thoughts.push('Сгенерировал полный рабочий код с пояснениями на русском языке.');
    } else if (effectiveMode === 'smart') {
      onEvent({ type: 'stage', stage: 'generating', label: 'Собираю подробный ответ из статей…' });
      const res = await generateWithBrain({
        systemPrompt,
        messages: chatMessages,
        temperature: simpleExplain || isFollowUpExplain ? 0.45 : 0.35,
        maxTokens: 3200,
        timeoutMs: 50000,
      });
      finalAnswer = res.text;
      if (sources.length > 0) {
        thoughts.push('Подробно переработал и структурировал всю ключевую информацию из статей.');
      }
    } else {
      // SUPER mode: deep synthesis covering ALL article info + verification pass
      onEvent({ type: 'stage', stage: 'generating', label: 'Собираю полную информацию из всех статей…' });
      const draft = await generateWithBrain({
        systemPrompt,
        messages: chatMessages,
        temperature: 0.35,
        maxTokens: 3600,
        timeoutMs: 55000,
      });

      onEvent({ type: 'stage', stage: 'verifying', label: 'Проверяю полноту, факты и противоречия…' });
      const checkPrompt =
        `Ты — строгий редактор INDEXITY AI. Проверь ответ по прочитанным статьям: ` +
        `1) Не упущены ли важные факты, даты, цифры или разделы из статей? Если упущены — добавь их.\n` +
        `2) Нет ли противоречий или выдуманных сведений?\n` +
        `3) Сделай структуру идеально читаемой (заголовки, списки, таблицы).\n` +
        `Пиши только на чистом русском языке, выдай только итоговый полный ответ.` +
        (simpleExplain || isFollowUpExplain
          ? ' Сохрани простой стиль «Объяснить на пальцах».'
          : '');

      const packedCheck = packSourcesForPrompt(sources, 7000);
      try {
        const refined = await generateWithBrain({
          systemPrompt: checkPrompt,
          messages: [
            {
              role: 'user',
              content: `ВОПРОС:\n${userText}\n\n${packedCheck ? `СТАТЬИ:\n${packedCheck}\n\n` : ''}ЧЕРНОВИК:\n${draft.text}`,
            },
          ],
          temperature: 0.25,
          maxTokens: 3800,
          timeoutMs: 55000,
        });
        finalAnswer = refined.text;
        thoughts.push('Проверил полноту изложения, факты и отсутствие противоречий между статьями.');
      } catch {
        finalAnswer = draft.text;
        thoughts.push('Показан основной глубокий разбор из всех найденных статей.');
      }
    }
  } catch {
    finalAnswer = buildLocalFallbackAnswer({
      userText,
      sources,
      mathResult,
      simpleExplain: simpleExplain || isFollowUpExplain,
      mode: effectiveMode,
    });
    thoughts.push(
      sources.length > 0
        ? 'Ответил напрямую полными материалами из найденных статей.'
        : 'Сервис генерации временно перегружен.'
    );
  }

  return {
    ok: true,
    answer: finalAnswer,
    sources: uiSources,
    savedMemory,
    meta: {
      mode: effectiveMode,
      simpleExplain: Boolean(simpleExplain || isFollowUpExplain),
      codeLanguage: detectedLang,
      thoughts,
      searchUsed: uiSources.length > 0,
      totalCharsRead,
      elapsedMs: Date.now() - startedAt,
    },
  };
}
