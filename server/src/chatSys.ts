// Aşama 89: SİSTEM MODERATÖRÜ otomatik sohbet mesajları (resmi sunucu sistem hesabı, uid 0). Admin yönetimli, yeniden başlatmaya dayanıklı (slot anahtarı depoda; çift gönderim yok),
// çevrimiçi admin gerektirmez (sohbet çekilirken tembel tetiklenir), özel mesajlara GÖNDERİLMEZ, push üretmez ve okunmamış sayıyı artırmaz (isteğe bağlı değil: sayaç dışı bırakılır).
// Normal oyuncular bu kimliği taklit edemez: mesajın "sys" bayrağı yalnız bu sınıfla yazılır; takım adı olarak da "moderatör/sistem/resmi" ifadeleri rezervedir.
import type { Store } from './store';
import type { ChatGate } from './chatGate';

export interface SysMsg { id: string; text: string; on: boolean }
export interface SysCfg { enabled: boolean; everySec: number; order: 'seq' | 'random'; global: boolean; clan: boolean; name: string; color: string; msgs: SysMsg[]; version: number }
const T = (id: string, text: string): SysMsg => ({ id, text, on: true });
export const SYS_DEFAULTS: SysCfg = {
  enabled: true, everySec: 900, order: 'seq', global: true, clan: false, name: 'SİSTEM MODERATÖRÜ', color: '#60BFFF', version: 1,
  msgs: [
    T('r1', 'Değerli menajerler, sohbetimizde küfür, hakaret ve argo ifadeler yasaktır. Lütfen birbirimize saygılı olalım.'),
    T('r2', 'Güvenliğiniz için telefon numaranızı, adresinizi, şifrenizi ve kişisel bilgilerinizi sohbet üzerinden paylaşmayınız.'),
    T('r3', 'Sohbet içerisinde reklam yapmak, izinsiz bağlantı paylaşmak ve spam mesaj göndermek yasaktır.'),
    T('r4', 'Uygunsuz mesajlarla karşılaşırsanız mesajın yanındaki üç nokta menüsünden raporlayabilirsiniz.'),
    T('r5', 'Lütfen diğer oyunculara ve klanlara saygılı davranınız. Herkese iyi oyunlar!'),
    T('r6', 'Hile, dolandırıcılık ve hesap satışı girişimlerini yönetim ekibine bildiriniz.'),
    T('r7', 'Oyunumuzun gelişmesine katkı sağlamak için Hata ve Öneri bölümünden fikirlerinizi paylaşabilirsiniz.'),
    T('r8', 'Doğrulanan hatalar ve yararlı öneriler, değerlendirme sonucunda altın ödülü kazanabilir.'),
    T('r9', 'Sohbet kurallarına aykırı davranışlar yönetim ekibi tarafından incelenebilir.'),
    T('r10', 'Sohbette simülasyon katılımcılarının otomatik mesajları bulunabilir; bu mesajlar yönetim ekibi adına yazılmaz.'),
  ],
};
export class SystemMod {
  constructor(private store: Store, private gate: ChatGate, private now: () => number = Date.now) {}
  audit: (e: any) => void = () => undefined;
  async cfg(): Promise<SysCfg> { const c = ((await this.store.kvGet('chat:sys:cfg')) as Partial<SysCfg>) || {}; return { ...SYS_DEFAULTS, ...c, msgs: Array.isArray(c.msgs) ? c.msgs : SYS_DEFAULTS.msgs }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: SysCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: SysCfg = JSON.parse(JSON.stringify(b));
    for (const k of ['enabled', 'global', 'clan'] as const) if (p[k] !== undefined) { if (typeof p[k] !== 'boolean') return { ok: false, err: `invalid:${k}` }; n[k] = p[k]; }
    if (p.everySec !== undefined) { if (!Number.isInteger(p.everySec) || p.everySec < 60 || p.everySec > 86_400) return { ok: false, err: 'invalid:everySec' }; n.everySec = p.everySec; }
    if (p.order !== undefined) { if (p.order !== 'seq' && p.order !== 'random') return { ok: false, err: 'invalid:order' }; n.order = p.order; }
    if (p.name !== undefined) { const v = String(p.name).trim(); if (v.length < 3 || v.length > 30) return { ok: false, err: 'invalid:name' }; n.name = v; }
    if (p.color !== undefined) { if (!/^#[0-9a-fA-F]{6}$/.test(String(p.color))) return { ok: false, err: 'invalid:color' }; n.color = String(p.color); }
    if (p.msgs !== undefined) { if (!Array.isArray(p.msgs) || p.msgs.length > 60) return { ok: false, err: 'invalid:msgs' }; const seen = new Set<string>(); const out: SysMsg[] = []; for (const m of p.msgs) { const text = String(m?.text ?? '').trim(); if (text.length < 5 || text.length > 300) return { ok: false, err: 'invalid:text' }; const id = /^[a-z0-9_-]{1,16}$/i.test(String(m?.id)) && !seen.has(String(m.id)) ? String(m.id) : `m${Math.random().toString(36).slice(2, 8)}`; seen.add(id); out.push({ id, text, on: m?.on !== false }); } n.msgs = out; }
    n.version = b.version + 1; await this.store.kvPut('chat:sys:cfg', n); this.audit({ method: 'GAME', path: 'chat.sys', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  private async live(c: SysCfg) { const g = await this.gate.cfg(); return c.enabled && g.enabled && !g.readOnly; }
  /** Sıradaki mesaj: sıralı veya rastgele; aynı mesaj arka arkaya tekrarlanmaz. */
  private pickText(c: SysCfg, st: { idx?: number; last?: string }, forceId?: string): { m: SysMsg; idx: number } | null {
    const act = c.msgs.filter((m) => m.on); if (!act.length) return null; if (forceId) { const m = act.find((x) => x.id === forceId); if (m) return { m, idx: st.idx ?? 0 }; }
    if (c.order === 'seq') { const i = ((st.idx ?? -1) + 1) % act.length; return { m: act[i], idx: i }; }
    let i = Math.floor(Math.random() * act.length); if (act.length > 1) for (let k = 0; k < 8 && act[i].id === st.last; k++) i = Math.floor(Math.random() * act.length); return { m: act[i], idx: i };
  }
  /** Dilim başına en çok bir tetik (atomik); nowMark (admin "şimdi gönder") bu anahtarın görmediği daha yeni bir işaretse ek tetik. */
  private async slotFire(key: string, c: SysCfg, nowMark: number): Promise<SysMsg | null> {
    const t = this.now(); const slot = Math.floor(t / (c.everySec * 1000)); let out: SysMsg | null = null;
    await this.store.kvUpdate<any>(key, (cur) => { const st = cur || {}; if ((st.slot ?? -1) >= slot && nowMark <= (st.now ?? 0)) return undefined; const p = this.pickText(c, st); if (!p) return undefined; out = p.m; return { slot, idx: p.idx, last: p.m.id, at: t, now: Math.max(nowMark, st.now ?? 0) }; });
    return out;
  }
  private async writeGlobal(m: SysMsg, c: SysCfg) { const seq = (await this.store.kvUpdate<number>('gchat:seq', (cur) => (cur ?? 0) + 1)) as number; await this.store.kvPut(`gchat:m:${String(seq).padStart(10, '0')}`, { id: seq, ts: this.now(), uid: 0, name: c.name, body: m.text, sys: true, col: c.color }); }
  /** Global sohbet çekilirken çağrılır: dilim (every) başına en çok BİR mesaj; sunucu yeniden başlasa da aynı dilim ikinci kez gönderilmez. */
  async tickGlobal(): Promise<boolean> { const c = await this.cfg(); if (!c.global || !(await this.live(c)) || !(await this.gate.cfg()).channels.global) return false; const m = await this.slotFire('chat:sys:g', c, 0); if (!m) return false; await this.writeGlobal(m, c); return true; }
  /** Klan sohbeti çekilirken (klan açıksa): klan başına ayrı dilim. */
  async tickClan(clanId: number): Promise<boolean> {
    const c = await this.cfg(); if (!c.clan || !(await this.live(c)) || !(await this.gate.cfg()).channels.clan) return false; const nowMark = ((await this.store.kvGet('chat:sys:nowmark')) as number | undefined) ?? 0; const m = await this.slotFire(`chat:sys:c:${clanId}`, c, nowMark); if (!m) return false;
    const key = `clanchat:${clanId}`; await this.store.kvUpdate<any[]>(key, (cur) => { const l = cur || []; l.push({ id: (l[l.length - 1]?.id || 0) + 1, ts: this.now(), uid: 0, name: c.name, body: m.text, sys: true, system: true, col: c.color }); if (l.length > 300) l.shift(); return l; }); return true;
  }
  /** Admin "Şimdi gönder": global hemen; klan açıksa her klan bir sonraki çekişte (nowmark). Özel mesaja asla gönderilmez. */
  async sendNow(by: string, id?: string): Promise<{ ok: true; sent: string } | { ok: false; err: string }> {
    const c = await this.cfg(); if (!(await this.live(c))) return { ok: false, err: 'chat_off' }; const act = c.msgs.filter((m) => m.on); const m = (id && act.find((x) => x.id === id)) || null; const st = ((await this.store.kvGet('chat:sys:g')) as any) || {}; const p = m ? { m } : this.pickText(c, st); if (!p) return { ok: false, err: 'no_active_message' };
    if (c.global) { await this.writeGlobal(p.m, c); await this.store.kvPut('chat:sys:g', { ...st, last: p.m.id, at: this.now(), slot: Math.floor(this.now() / (c.everySec * 1000)), now: st.now ?? 0 }); }
    if (c.clan) await this.store.kvPut('chat:sys:nowmark', this.now()); this.audit({ method: 'GAME', path: 'chat.sys.now', admin: by, after: { id: p.m.id }, reason: 'şimdi gönder', status: 200 }); return { ok: true, sent: p.m.id };
  }
}
