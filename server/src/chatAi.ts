// Aşama 85: yapay zekâ (simülasyon) sohbet mesajları. Sunucuda tembel üretilir (sohbet çekilirken, aralıkta bir); AI sistemi veya AI sohbeti kapalıysa üretim durur.
// Mesajlar küfür/tehdit/spam içermez (şablonlar sabit ve güvenli), gerçek kişi/yetkili taklit etmez, sıralama verilerinden beslenir; uid negatiftir (gerçek hesap değildir).
import type { Store } from './store';
import type { ChatGate } from './chatGate';
import type { ChatPool } from './chatPool';
export const T = [
  (c: any) => `Bu hafta ${c.top} çok formda, sıralamada zirveyi bırakmıyor.`, (c: any) => `${c.a} ile ${c.b} arasındaki puan farkı çok az, hafta sonu belli olur.`,
  () => 'Bugün 4-3-3 denedim, kanatlar çok verimli çalıştı.', () => 'Orta saha dengesi olmadan savunma yük altında kalıyor bence.', () => 'Transfer döneminde genç yetenekleri takip etmek uzun vadede kazandırıyor.',
  () => 'Maç öncesi kadro gücünü kontrol etmek çoğu zaman işe yarıyor.', (c: any) => `${c.clan} klanı bu hafta oldukça hareketli görünüyor.`, () => 'Turnuva takvimine bakan var mı? Hazırlık yapmak lazım.',
  () => 'Baskılı oyun taktiği bu hafta bana iyi sonuç verdi.', () => 'Altyapıdan çıkan oyuncuların gelişimi şaşırtıcı oldu.', (c: any) => `Haftalık sıralamada ${c.me} ${c.rank}. sıradayım, daha yukarı çıkmaya bakıyorum.`,
  () => 'Savunma hattını biraz geri çekince kontra atakta çok gol buldum.', () => 'Hangi formasyonu tercih ediyorsunuz bu sezon?', () => 'Klan görevlerini tamamlamak haftalık puana güzel katkı yapıyor.',
];
const CT = ['Bugün klan görevlerine bakan var mı?', 'Savaş öncesi kadro gücünü kontrol etmek işe yarıyor.', 'Maçını başlatmayı unutma, süre akıyor.', 'Bu hafta klan sıralamasında yukarı çıkabiliriz.', 'Taktik önerisi olan var mı?', 'Kasaya katkı yapan herkese teşekkürler.'];
export class ChatAi {
  /** V4.3.15: karşılıklı sohbet kuyruğu — konuşma sürerken veya bağımsız mesajlar kapalıyken bağımsız mesaj gönderilmez. */
  allowIndep?: () => Promise<boolean>; allowClan?: () => Promise<boolean>; origin?: (clanId: number) => Promise<unknown>; note?: (t: string, uid?: number) => Promise<void>; last?: () => Promise<{ uid: number; at: number } | null>;
  pool?: ChatPool; // varsa mesajlar ortak havuzdan (eski + yeni) seçilir; yoksa eski şablon davranışı
  constructor(private store: Store, private gate: ChatGate, private now: () => number = Date.now, private rows: () => Promise<any[]>, private clanRows: () => Promise<any[]>, private enabled: () => Promise<boolean>) {}
  async tick(lastRealAt: number): Promise<boolean> {
    const c = await this.gate.cfg(); if (!c.enabled || c.readOnly || !c.channels.global || !c.ai.enabled || !(await this.enabled())) return false;
    const t = this.now(); const nx = ((await this.store.kvGet('chat:ai:next')) as number | undefined) || 0; if (t < nx) return false; if (this.allowIndep && !(await this.allowIndep())) return false; if (lastRealAt && t - lastRealAt < 20_000) return false; /* gerçek oyunculara öncelik */
    const day = new Date(t + 3 * 3600_000).toISOString().slice(0, 10); const dk = `chat:ai:day:${day}`; const used = ((await this.store.kvGet(dk)) as number | undefined) || 0; if (used >= c.ai.dailyMax) return false;
    let all = (await this.rows()).slice(0, Math.max(0, c.ai.actives)); if (!all.length) return false; const ls = this.last ? await this.last().catch(() => null) : null; const cand = ls && all.length > 1 ? all.filter((r) => r.id !== ls.uid) : all; /* aynı karakter art arda iki otomatik mesaj yazmaz */
    await this.store.kvPut('chat:ai:next', t + Math.round(c.ai.everySec * 1000 * (0.5 + Math.random() * 1.2)));
    const w = cand.map((r, i) => ({ r, w: 0.3 + ((Math.abs(Number(r.id)) * 2654435761) % 100) / 60 + (i < 3 ? 0.2 : 0) })); let x = Math.random() * w.reduce((a, b) => a + b.w, 0); let pick = w[0].r; for (const e of w) { x -= e.w; if (x <= 0) { pick = e.r; break; } }
    const clans = await this.clanRows().catch(() => []); const ctx = { top: all[0]?.club || all[0]?.name || 'lider', a: all[0]?.club || all[0]?.name || 'A', b: all[1]?.club || all[1]?.name || 'B', clan: clans[0]?.name || 'lider', me: pick.club || pick.name, rank: all.findIndex((r) => r.id === pick.id) + 1 };
    let body = ''; if (this.pool) { const r = await this.pool.next(ctx); if (!r) return false; /* uygun mesaj yok: gönderim ertelenir, sayaç artmaz */ body = r.text; await this.store.kvPut(dk, used + 1); }
    else { const recent = ((await this.store.kvGet('chat:ai:recent')) as number[] | undefined) || []; let idx = Math.floor(Math.random() * T.length); for (let k = 0; k < 6 && recent.includes(idx); k++) idx = Math.floor(Math.random() * T.length); await this.store.kvPut('chat:ai:recent', [idx, ...recent].slice(0, 6)); await this.store.kvPut(dk, used + 1); body = T[idx](ctx); }
    if (this.clean && !(await this.clean(body).catch(() => true))) return false; // yasaklı içerik: gönderilmez
    const seq = (((await this.store.kvGet('gchat:seq')) as number | undefined) || 0) + 1; await this.store.kvPut('gchat:seq', seq);
    await this.store.kvPut(`gchat:m:${String(seq).padStart(10, '0')}`, { id: seq, ts: t, uid: pick.id, name: String(pick.club || pick.name).slice(0, 24), body, sim: true, logo: pick.logo || '', tag: pick.tag || '' }); await this.note?.(body, pick.id).catch(() => undefined); return true;
  }
  /** Klan sohbeti simülasyonu (varsayılan kapalı): yalnız simülasyon klanından doğan klanlarda, açıkça simülasyon etiketli ve gerçek kişi/yetkili taklidi yapmayan mesajlar. */
  /** Otomatik moderasyon taraması: NPC mesajları da içerik denetiminden geçer (true = temiz). */
  clean?: (text: string) => Promise<boolean>;
  async tickClan(clanId: number, tag: string): Promise<boolean> {
    const c = await this.gate.cfg(); if (!c.enabled || c.readOnly || !c.channels.clan || !c.ai.enabled || !c.ai.clanSim) return false; if (this.allowClan && !(await this.allowClan())) return false; if (!(await (this.origin ? this.origin(clanId) : this.store.kvGet(`simclan:real:${clanId}`)))) return false;
    const t = this.now(); const nk = `chat:ai:cnext:${clanId}`; const nx = ((await this.store.kvGet(nk)) as number | undefined) || 0; if (t < nx) return false;
    await this.store.kvPut(nk, t + Math.round(c.ai.everySec * 1000 * (0.7 + Math.random()))); const k = 1 + Math.floor(Math.random() * 5); const body = CT[Math.floor(Math.random() * CT.length)];
    if (this.clean && !(await this.clean(body).catch(() => true))) return false;
    await this.store.kvUpdate<any[]>(`clanchat:${clanId}`, (cur) => { const l = cur || []; l.push({ id: (l[l.length - 1]?.id || 0) + 1, ts: t, uid: -(clanId * 100 + k), name: `${tag}-${k}`, body, sim: true }); if (l.length > 300) l.shift(); return l; }); return true;
  }
}
