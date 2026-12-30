export type ModeId = 'fast' | 'smart' | 'super' | 'code';
export type BaseTheme = 'light' | 'dark';
export type ThemeColor =
  | 'blue'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'cyan'
  | 'violet'
  | 'rainbow'
  | 'neutral';

export interface ImageAttachment {
  name: string;
  dataUrl: string;
}

export interface SourceItem {
  title: string;
  url: string;
  snippet: string;
  provider?: string;
  charCount?: number;
  isFullArticle?: boolean;
  savedAt?: string;
}

export interface MemoryItem {
  id: string;
  content: string;
  category: 'preference' | 'profile' | 'context' | 'goal' | string;
  active: boolean;
  source: 'user' | 'auto' | string;
  createdAt: string;
  updatedAt: string;
}

export interface MessageMeta {
  mode?: ModeId;
  simpleExplain?: boolean;
  generatedImage?: boolean;
  codeLanguage?: string | null;
  thoughts?: string[];
  searchUsed?: boolean;
  totalCharsRead?: number;
  elapsedMs?: number;
  savedMemory?: MemoryItem | null;
}

export interface PinnedMessage extends ChatMessage {
  conversationTitle: string;
  pinnedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  mode: ModeId | null;
  simpleExplain: boolean;
  images: ImageAttachment[];
  sources: SourceItem[];
  meta: MessageMeta | null;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  mode: ModeId;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetail extends ConversationSummary {
  messages: ChatMessage[];
}
