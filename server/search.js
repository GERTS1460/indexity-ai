function decodeEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCharCode(code) : '';
    });
}

function stripHtml(str) {
  return decodeEntities(String(str || '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

const UA =
  'Mozilla/5.0 (compatible; INDEXITY-AI/2.1; +http://127.0.0.1:3456)';

function extractArticleTextFromHtml(html, maxChars = 6000) {
  if (!html) return '';
  const lower = html.toLowerCase();
  // Never attempt to bypass bot/CAPTCHA gates
  if (
    lower.includes('cf-browser-verification') ||
    lower.includes('attention required! | cloudflare') ||
    lower.includes('anomaly-modal') ||
    lower.includes('verify you are human') ||
    lower.includes('g-recaptcha')
  ) {
    return '';
  }

  // Remove scripts, styles, nav, footer, aside, forms, noscript, svg
  let cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|button)[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  // Prefer <article> or <main> container if present and substantial
  const articleMatch = /<article[^>]*>([\s\S]*?)<\/article>/i.exec(cleaned);
  const mainMatch = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(cleaned);
  const scope =
    (articleMatch && articleMatch[1].length > 600 ? articleMatch[1] : null) ||
    (mainMatch && mainMatch[1].length > 600 ? mainMatch[1] : null) ||
    cleaned;

  // Preserve headings and paragraphs cleanly
  const blocks = [];
  const blockRegex = /<(h[1-3]|p|li|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = blockRegex.exec(scope)) !== null) {
    const tag = m[1].toLowerCase();
    const txt = stripHtml(m[2]);
    if (!txt || txt.length < (tag.startsWith('h') ? 4 : 28)) continue;
    // Skip obvious cookie / navigation boilerplate
    if (/^(cookie|cookies|политика конфиденциальности|подписаться|поделиться|читать также|реклама|меню|войти|регистрация)/i.test(txt)) {
      continue;
    }
    if (tag === 'h1' || tag === 'h2') blocks.push(`\n## ${txt}`);
    else if (tag === 'h3') blocks.push(`\n### ${txt}`);
    else if (tag === 'li') blocks.push(`- ${txt}`);
    else blocks.push(txt);
    if (blocks.join('\n').length >= maxChars + 500) break;
  }

  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, maxChars);
}

async function fetchFullWikipediaArticle(title, lang = 'ru', maxChars = 6500) {
  const api = `https://${lang}.wikipedia.org/w/api.php`;
  // Omit exchars because MediaWiki caps exchars at 1200; slice full plain-text extract locally instead!
  const url = `${api}?action=query&prop=extracts|info&explaintext=1&inprop=url&titles=${encodeURIComponent(
    title
  )}&format=json&utf8=1`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const page = pages[0];
    if (!page || page.missing !== undefined || !page.extract) return null;

    const fullText = String(page.extract)
      .replace(/={3,}\s*([^=]+?)\s*={3,}/g, '\n### $1\n')
      .replace(/==\s*([^=]+?)\s*==/g, '\n## $1\n')
      // Drop empty trailing sections like "См. также", "Примечания", "Ссылки"
      .replace(/\n##\s*(См\. также|Примечания|Литература|Ссылки|External links|References|See also)[\s\S]*$/i, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, maxChars);

    return {
      title: page.title || title,
      url:
        page.fullurl ||
        `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(title).replace(/ /g, '_'))}`,
      fullText,
      snippet: fullText.slice(0, 420),
      provider: lang === 'ru' ? 'Википедия (RU)' : 'Wikipedia (EN)',
    };
  } catch {
    return null;
  }
}

async function searchWikipedia(query, lang = 'ru', maxResults = 3, fetchFull = false, maxChars = 6000) {
  const api = `https://${lang}.wikipedia.org/w/api.php`;
  const searchUrl = `${api}?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&format=json&srlimit=${maxResults}&utf8=1`;
  const res = await fetch(searchUrl, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];
  const data = await res.json();
  const hits = data?.query?.search || [];
  if (!hits.length) return [];

  if (fetchFull) {
    const articles = await Promise.all(
      hits.slice(0, maxResults).map((h) => fetchFullWikipediaArticle(h.title, lang, maxChars))
    );
    return articles.filter(Boolean).map((a) => ({
      ...a,
      charCount: a.fullText.length,
    }));
  }

  // Fast mode: short intro extract only
  const titles = hits.map((h) => h.title).join('|');
  const extractUrl = `${api}?action=query&prop=extracts|info&exintro=1&explaintext=1&exchars=650&inprop=url&titles=${encodeURIComponent(
    titles
  )}&format=json&utf8=1`;
  let pageMap = {};
  try {
    const extRes = await fetch(extractUrl, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (extRes.ok) {
      const extData = await extRes.json();
      for (const p of Object.values(extData?.query?.pages || {})) {
        if (p?.title) pageMap[p.title] = p;
      }
    }
  } catch {}

  return hits.slice(0, maxResults).map((h) => {
    const page = pageMap[h.title];
    const extract = page?.extract ? String(page.extract).replace(/\s+/g, ' ').trim() : '';
    const snippet = (extract || stripHtml(h.snippet)).slice(0, 520);
    return {
      title: h.title,
      url:
        page?.fullurl ||
        `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(String(h.title).replace(/ /g, '_'))}`,
      snippet,
      fullText: snippet,
      charCount: snippet.length,
      provider: lang === 'ru' ? 'Википедия (RU)' : 'Wikipedia (EN)',
    };
  });
}

async function fetchWebArticle(url, maxChars = 5500) {
  if (!url || !url.startsWith('http')) return null;
  // Detect Wikipedia URLs and route them through the official MediaWiki API for clean full text
  const wikiMatch = /^https?:\/\/([a-z]{2})\.wikipedia\.org\/wiki\/(.+?)(?:#.*)?$/i.exec(url);
  if (wikiMatch) {
    const lang = wikiMatch[1].toLowerCase();
    let title = wikiMatch[2];
    try {
      title = decodeURIComponent(title).replace(/_/g, ' ');
    } catch {}
    const wikiArt = await fetchFullWikipediaArticle(title, lang, maxChars);
    if (wikiArt) return { ...wikiArt, charCount: wikiArt.fullText.length };
  }

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.7',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(7500),
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('text/html') && !ct.includes('application/xhtml')) return null;

    const html = await res.text();
    const fullText = extractArticleTextFromHtml(html, maxChars);
    if (!fullText || fullText.length < 220) return null;
    return { fullText, charCount: fullText.length };
  } catch {
    return null;
  }
}

async function searchDuckDuckGoInstant(query, maxResults = 3) {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(
      query
    )}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const out = [];

    if (data?.AbstractText && data?.AbstractURL) {
      out.push({
        title: data.Heading || query,
        url: data.AbstractURL,
        snippet: String(data.AbstractText).slice(0, 520),
        fullText: String(data.AbstractText).slice(0, 1200),
        charCount: String(data.AbstractText).length,
        provider: data.AbstractSource || 'DuckDuckGo',
      });
    }

    const topics = Array.isArray(data?.RelatedTopics) ? data.RelatedTopics : [];
    for (const t of topics) {
      if (out.length >= maxResults) break;
      if (t?.Text && t?.FirstURL) {
        out.push({
          title: String(t.Text).split(' - ')[0].slice(0, 80),
          url: t.FirstURL,
          snippet: String(t.Text).slice(0, 380),
          fullText: String(t.Text).slice(0, 500),
          charCount: String(t.Text).length,
          provider: 'DuckDuckGo',
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function searchDuckDuckGoHtml(query, maxResults = 6) {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(8500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const lower = html.toLowerCase();
    if (lower.includes('anomaly-modal') || lower.includes('captcha') || lower.includes('bot check')) {
      return [];
    }

    const results = [];
    const blockRegex =
      /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>)?/gi;

    let match;
    while ((match = blockRegex.exec(html)) !== null && results.length < maxResults) {
      let rawUrl = match[1] || '';
      const uddg = /[?&]uddg=([^&]+)/.exec(rawUrl);
      if (uddg) {
        try {
          rawUrl = decodeURIComponent(uddg[1]);
        } catch {}
      }
      if (!rawUrl.startsWith('http')) continue;
      // Skip video/social links that rarely contain readable articles
      if (/youtube\.com|youtu\.be|tiktok\.com|instagram\.com|vk\.com\/video/i.test(rawUrl)) continue;
      let host = 'Интернет';
      try {
        host = new URL(rawUrl).hostname.replace(/^www\./, '');
      } catch {}
      const title = stripHtml(match[2]);
      const snippet = stripHtml(match[3] || match[4] || '').slice(0, 420);
      if (title) {
        results.push({
          title,
          url: rawUrl,
          snippet,
          fullText: snippet,
          charCount: snippet.length,
          provider: host,
        });
      }
    }
    return results;
  } catch {
    return [];
  }
}

function normalizeRuCity(city) {
  let c = String(city || '').trim();
  const known = {
    москве: 'Москва',
    москву: 'Москва',
    'санкт-петербурге': 'Санкт-Петербург',
    питере: 'Санкт-Петербург',
    петербурге: 'Санкт-Петербург',
    новосибирске: 'Новосибирск',
    екатеринбурге: 'Екатеринбург',
    казани: 'Казань',
    'нижнем новгороде': 'Нижний Новгород',
    самаре: 'Самара',
    ростове: 'Ростов-на-Дону',
    уфе: 'Уфа',
    краснодаре: 'Краснодар',
    минске: 'Минск',
    киеве: 'Киев',
    астане: 'Астана',
    ташкенте: 'Ташкент',
    бишкеке: 'Бишкек',
    лондоне: 'Лондон',
    париже: 'Париж',
    берлине: 'Берлин',
    токио: 'Токио',
    'нью-йорке': 'Нью-Йорк',
    дубае: 'Дубай',
    стамбуле: 'Стамбул',
  };
  const low = c.toLowerCase();
  if (known[low]) return known[low];
  if (/[а-яё]{4,}е$/i.test(c)) c = c.slice(0, -1);
  return c;
}

export async function lookupWeather(cityQuery) {
  const clean = normalizeRuCity(cityQuery);
  if (!clean || clean.length < 2) return null;
  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      clean
    )}&count=5&language=ru&format=json`;
    const geoRes = await fetch(geoUrl, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(7000),
    });
    if (!geoRes.ok) return null;
    const geo = await geoRes.json();
    const results = geo?.results || [];
    if (!results.length) return null;
    const place = results.sort((a, b) => {
      const aExact = String(a.name || '').toLowerCase() === clean.toLowerCase() ? 1 : 0;
      const bExact = String(b.name || '').toLowerCase() === clean.toLowerCase() ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return (b.population || 0) - (a.population || 0);
    })[0];

    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code&timezone=auto`;
    const wxRes = await fetch(wxUrl, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(7000),
    });
    if (!wxRes.ok) return null;
    const wx = await wxRes.json();
    const cur = wx?.current;
    if (!cur) return null;

    const codes = {
      0: 'ясно',
      1: 'преимущественно ясно',
      2: 'переменная облачность',
      3: 'пасмурно',
      45: 'туман',
      48: 'изморозь',
      51: 'лёгкая морось',
      53: 'морось',
      55: 'сильная морось',
      61: 'небольшой дождь',
      63: 'дождь',
      65: 'сильный дождь',
      71: 'небольшой снег',
      73: 'снег',
      75: 'сильный снег',
      80: 'ливень',
      95: 'гроза',
    };
    const desc = codes[cur.weather_code] || 'переменная погода';
    const label = [place.name, place.country].filter(Boolean).join(', ');
    const snippet = `Сейчас в ${label}: ${cur.temperature_2m}°C (ощущается как ${cur.apparent_temperature}°C), ${desc}, влажность ${cur.relative_humidity_2m}%, ветер ${cur.wind_speed_10m} км/ч, осадки ${cur.precipitation} мм.`;

    return {
      title: `Погода: ${label}`,
      url: 'https://open-meteo.com/',
      snippet,
      fullText: snippet,
      charCount: snippet.length,
      provider: 'Open-Meteo',
      isFullArticle: true,
    };
  } catch {
    return null;
  }
}

export async function runKeylessWebSearch(query, { depth = 'fast', onProgress = () => {} } = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return { ok: false, results: [], providers: [], totalCharsRead: 0 };

  const isDeep = depth === 'smart' || depth === 'super';
  const maxResults = depth === 'super' ? 6 : depth === 'smart' ? 4 : 3;
  const maxArticleChars = depth === 'super' ? 10000 : depth === 'smart' ? 7500 : 700;

  // Step 1: Search across live web + Russian Wikipedia + DDG Instant Answer
  const [ddgHtml, ruWiki, ddgInstant] = await Promise.all([
    searchDuckDuckGoHtml(cleanQuery, depth === 'super' ? 8 : 6),
    searchWikipedia(cleanQuery, 'ru', depth === 'super' ? 3 : 2, isDeep, maxArticleChars),
    searchDuckDuckGoInstant(cleanQuery, 2),
  ]);

  let combined = [...ruWiki, ...ddgHtml, ...ddgInstant];

  // If sparse, also check English Wikipedia
  if (combined.length < 2) {
    const enWiki = await searchWikipedia(cleanQuery, 'en', 2, isDeep, maxArticleChars);
    combined = [...combined, ...enWiki];
  }

  // Deduplicate
  const seen = new Set();
  const candidates = [];
  for (const item of combined) {
    const key = String(item.url || item.title)
      .toLowerCase()
      .replace(/#.*$/, '')
      .replace(/\/+$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(item);
    if (candidates.length >= maxResults + 2) break;
  }

  // Step 2: In SMART and SUPER modes, download FULL article text from top web pages!
  let finalResults = candidates.slice(0, maxResults);
  if (isDeep && finalResults.length > 0) {
    const toFetch = finalResults.filter(
      (item) => !item.fullText || item.fullText.length < 900
    );
    if (toFetch.length > 0) {
      onProgress(`Читаю найденные статьи (${toFetch.length})…`);
      await Promise.allSettled(
        toFetch.map(async (item) => {
          const fetched = await fetchWebArticle(item.url, maxArticleChars);
          if (fetched && fetched.fullText && fetched.fullText.length > (item.fullText?.length || 0)) {
            item.fullText = fetched.fullText;
            item.charCount = fetched.fullText.length;
            item.snippet = fetched.fullText.slice(0, 380).replace(/\n+/g, ' ');
            item.isFullArticle = fetched.fullText.length >= 600;
            if (fetched.title && item.title.length < 4) item.title = fetched.title;
          }
        })
      );
    }
    // Mark Wikipedia full articles
    for (const item of finalResults) {
      if ((item.fullText?.length || 0) >= 600) item.isFullArticle = true;
    }
    // Sort so richest full articles appear first
    finalResults.sort((a, b) => (b.charCount || 0) - (a.charCount || 0));
  }

  const totalCharsRead = finalResults.reduce((sum, r) => sum + (r.fullText?.length || r.snippet?.length || 0), 0);
  const providers = [...new Set(finalResults.map((r) => r.provider))];

  return {
    ok: finalResults.length > 0,
    results: finalResults,
    providers,
    provider: providers.join(', ') || null,
    totalCharsRead,
  };
}
