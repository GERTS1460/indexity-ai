import type {
  ConversationDetail,
  ConversationSummary,
  ImageAttachment,
  MemoryItem,
  ModeId,
  SourceItem,
} from './types';

async function jsonFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Ошибка HTTP ${res.status}`);
  }
  return data as T;
}

export async function fetchConversations(q = ''): Promise<{ conversations: ConversationSummary[] }> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return jsonFetch(`/api/conversations${qs}`);
}

export async function fetchConversation(id: string): Promise<{ conversation: ConversationDetail }> {
  return jsonFetch(`/api/conversations/${encodeURIComponent(id)}`);
}

export async function renameConversation(id: string, title: string): Promise<{ conversation: ConversationDetail }> {
  return jsonFetch(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
}

export async function deleteConversation(id: string): Promise<void> {
  await jsonFetch(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchMemories(): Promise<{ memories: MemoryItem[] }> {
  return jsonFetch('/api/memories');
}

export async function createMemory(content: string, category: string): Promise<{ memory: MemoryItem }> {
  return jsonFetch('/api/memories', {
    method: 'POST',
    body: JSON.stringify({ content, category }),
  });
}

export async function patchMemory(
  id: string,
  patch: Partial<{ content: string; category: string; active: boolean }>
): Promise<{ memory: MemoryItem }> {
  return jsonFetch(`/api/memories/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function removeMemory(id: string): Promise<void> {
  await jsonFetch(`/api/memories/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function clearAllMemories(): Promise<void> {
  await jsonFetch('/api/memories', { method: 'DELETE' });
}

export async function fetchLibrary(): Promise<{ items: SourceItem[] }> {
  return jsonFetch('/api/library');
}

export async function fetchPins(): Promise<{ items: any[]; ids: string[] }> {
  return jsonFetch('/api/pins');
}

export async function togglePin(messageId: string): Promise<{ messageId: string; pinned: boolean; ids: string[] }> {
  return jsonFetch(`/api/pins/${encodeURIComponent(messageId)}/toggle`, { method: 'POST' });
}

export async function generateImage(payload: {
  prompt: string;
  conversationId: string | null;
}): Promise<{
  ok: boolean;
  conversation: { id: string; title: string; mode: ModeId };
  userMessage: any;
  assistantMessage: any;
  conversations: ConversationSummary[];
}> {
  return jsonFetch('/api/image/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface StreamCallbacks {
  onInit?: (data: { conversation: { id: string; title: string; mode: ModeId }; userMessage: any }) => void;
  onStage?: (data: { stage: string; label: string }) => void;
  onSources?: (data: { sources: SourceItem[] }) => void;
  onMemorySaved?: (data: { memory: MemoryItem }) => void;
  onDone?: (data: { assistantMessage: any; conversations: ConversationSummary[] }) => void;
  onError?: (data: { error: string }) => void;
}

export async function streamChat(
  payload: {
    conversationId: string | null;
    text: string;
    images?: ImageAttachment[];
    mode: ModeId;
    simpleExplain: boolean;
    codeLanguage?: string;
    explainMessageId?: string | null;
  },
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error('Не удалось связаться с INDEXITY AI.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventName = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      let parsed: any;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (eventName === 'init') callbacks.onInit?.(parsed);
      else if (eventName === 'stage') callbacks.onStage?.(parsed);
      else if (eventName === 'sources') callbacks.onSources?.(parsed);
      else if (eventName === 'memory_saved') callbacks.onMemorySaved?.(parsed);
      else if (eventName === 'done') callbacks.onDone?.(parsed);
      else if (eventName === 'error') callbacks.onError?.(parsed);
    }
  }
}
