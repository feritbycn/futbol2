// V4.3.11: yönetim paneli bildirim akışı — yeni şikâyet / öneri / hata / destek talebi ve yaptırım (susturma, yasak) olayları.
// Yalnız sunucu olaylarından yazılır; okunma durumu panelde (kullanıcı başına) tutulur. Son 300 olay saklanır.
import type { Store } from './store';
export type FeedType = 'report' | 'feedback' | 'support' | 'ban' | 'mute' | 'case' | 'ads' | 'security';
export interface FeedItem { id: number; at: number; type: FeedType; text: string; go?: string; meta?: Record<string, any> }
export class AdminFeed {
  constructor(private store: Store, private now: () => number = Date.now) {}
  async push(type: FeedType, text: string, go?: string, meta?: Record<string, any>) { try { await this.store.kvUpdate<{ n: number; items: FeedItem[] }>('admfeed', (c) => { const n = (c?.n || 0) + 1; const items = [...(c?.items || []), { id: n, at: this.now(), type, text: String(text).slice(0, 200), go, meta }].slice(-300); return { n, items }; }); } catch { /* bildirim yazılamazsa asıl işlem etkilenmez */ } }
  async list(since = 0): Promise<{ items: FeedItem[]; last: number }> { const c = (await this.store.kvGet('admfeed')) as { n: number; items: FeedItem[] } | undefined; const items = (c?.items || []).filter((x) => x.id > since).reverse(); return { items, last: c?.n || 0 }; }
}
