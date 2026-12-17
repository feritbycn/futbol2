import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ChatConv, applyStyle, styleOf } from '../server/src/chatConv';
import { CONV_V1 } from '../server/src/chatConvData';
import { POOL_V2 } from '../server/src/chatPoolData';
import { normText } from '../server/src/chatPool';

const rows = Array.from({ length: 8 }, (_, i) => ({ id: -(100 + i), club: `Bot FK ${i}`, name: `Bot ${i}`, logo: '', tag: '' }));
const mk = (extra: any = {}) => { let t = 1_700_000_000_000; const store = new MemoryStore(); const cv = new ChatConv(store, CONV_V1, () => t); const sent: any[] = []; const post = async (r: any, body: string, m: any) => { sent.push({ uid: r.id, body, sid: m.sid, t }); }; return { store, cv, sent, post, adv: (ms: number) => { t += ms; }, now: () => t, ...extra }; };
const run = async (h: any, ms: number, step = 5000) => { for (let e = 0; e < ms; e += step) { await h.cv.tick(rows, h.post); h.adv(step); } };

describe('V4.3.15 karşılıklı sohbet', () => {
  it('en az 2.000 benzersiz senaryo; 2-6 mesaj; ayrı veri dosyası; mevcut havuz korunuyor', () => {
    expect(CONV_V1.length).toBeGreaterThanOrEqual(2000); expect(new Set(CONV_V1.map((s) => s[0])).size).toBe(CONV_V1.length);
    expect(new Set(CONV_V1.map((s) => JSON.stringify(s[2]))).size).toBe(CONV_V1.length);
    for (const [, , l] of CONV_V1) { expect(l.length).toBeGreaterThanOrEqual(2); expect(l.length).toBeLessThanOrEqual(6); expect(l[0][0]).toBe(0); for (let i = 1; i < l.length; i++) expect(l[i][0]).not.toBe(l[i - 1][0]); /* kendi sorusunu cevaplamaz */ expect(new Set(l.map((x) => x[0])).size).toBeGreaterThanOrEqual(2); }
    expect(POOL_V2.length).toBeGreaterThanOrEqual(2000); // mevcut 2.000 mesaj silinmedi
    expect(CONV_V1.some((s) => new Set(s[2].map((x) => x[0])).size >= 3)).toBe(true); // 3. karakter katılıyor
    expect(CONV_V1.filter((s) => s[2].length === 3).length).toBeGreaterThan(0); expect(CONV_V1.filter((s) => s[2].length === 5).length).toBeGreaterThan(0); /* V4.3.19: elle yazılmış 3-5 mesajlık akışlar */
  });
  it('senaryo metinlerinde bağlantı/telefon yok; yazım tarzları çeşitli', () => {
    for (const [, , l] of CONV_V1) for (const [, t] of l) { expect(/https?:|www\.|@|\d{7}/.test(t)).toBe(false); expect(t.length).toBeLessThan(120); }
    const set = new Set(Array.from({ length: 40 }, (_, i) => styleOf(-(i + 1)))); expect(set.size).toBeGreaterThanOrEqual(4);
    expect(applyStyle('sağ ol çok güzel', 1)).toBe('sag ol cok guzel'); expect(applyStyle('tamam, sağ ol?', 2)).toBe('tamam sağ ol');
  });
  it('kuyruk: ilk mesaj hemen, cevaplar 15-120 sn sonra; farklı karakterler; konuşma biter; yeni konu 3-15 dk sonra', async () => {
    const h = mk(); expect(await h.cv.tick(rows, h.post)).toBe('sent'); expect(h.sent.length).toBe(1);
    expect(await h.cv.tick(rows, h.post)).toBe('wait'); h.adv(10_000); expect(await h.cv.tick(rows, h.post)).toBe('wait'); expect(h.sent.length).toBe(1); // anında cevap yok
    const first = h.sent[0].sid; let last = h.sent[0].t; const gaps: number[] = [];
    for (let i = 0; i < 1500 && h.sent.every((x: any) => x.sid === first); i++) { const n = h.sent.length; await h.cv.tick(rows, h.post); if (h.sent.length > n) { gaps.push(h.sent.at(-1).t - last); last = h.sent.at(-1).t; } h.adv(1000); if (await h.cv.active() === null && h.sent.length > 1) break; }
    const conv = h.sent.filter((x: any) => x.sid === first); expect(conv.length).toBeGreaterThanOrEqual(2); expect(conv.length).toBeLessThanOrEqual(6);
    for (const g of gaps) { expect(g).toBeGreaterThanOrEqual(14_000); expect(g).toBeLessThanOrEqual(125_000); }
    for (let i = 1; i < conv.length; i++) expect(conv[i].uid).not.toBe(conv[i - 1].uid);
    expect(await h.cv.active()).toBeNull(); const na = await h.store.kvGet('chatconv:newAt'); expect(na - h.now()).toBeLessThanOrEqual(15 * 60_000 + 5000);
    const before = h.sent.length; h.adv(60_000); await h.cv.tick(rows, h.post); expect(h.sent.length).toBe(before); // yeni konu 3 dk'dan önce başlamaz
    h.adv(16 * 60_000); expect(await h.cv.tick(rows, h.post)).toBe('sent');
  });
  it('aynı anda çok sayıda oyuncu tetiklese de her adım tek kez gönderilir', async () => {
    const h = mk(); await Promise.all(Array.from({ length: 12 }, () => h.cv.tick(rows, h.post))); expect(h.sent.length).toBe(1);
    h.adv(125_000); await Promise.all(Array.from({ length: 12 }, () => h.cv.tick(rows, h.post))); expect(h.sent.length).toBe(2);
  });
  it('sayfa yenileme/sunucu yeniden başlama: durum kv\'den devam eder (baştan başlamaz)', async () => {
    const h = mk(); await h.cv.tick(rows, h.post); h.adv(125_000); const cv2 = new ChatConv(h.store, CONV_V1, h.now); await cv2.tick(rows, h.post);
    expect(h.sent.length).toBe(2); expect(h.sent[0].sid).toBe(h.sent[1].sid); expect(h.sent[0].body).not.toBe(h.sent[1].body);
  });
  it('son 100 otomatik mesajda aynı metin yok; aynı senaryo 7 günde tekrar etmez; uygun senaryo yoksa bekler', async () => {
    const h = mk(); const bodies: string[] = []; const sids: string[] = [];
    for (let k = 0; k < 40; k++) { h.adv(20 * 60_000); for (let i = 0; i < 120; i++) { await h.cv.tick(rows, h.post); h.adv(30_000); if (!(await h.cv.active())) break; } }
    for (const s of h.sent) { bodies.push(normText(s.body)); }
    for (let i = 0; i < bodies.length; i++) for (let j = Math.max(0, i - 99); j < i; j++) expect(bodies[j] === bodies[i] && h.sent[j].uid !== undefined && applyStyleSame(h.sent[j], h.sent[i])).toBe(false);
    const sc = [...new Set(h.sent.map((x: any) => x.sid))]; expect(sc.length).toBeGreaterThan(10); expect(new Set(sc).size).toBe(sc.length);
    const small = new ChatConv(new MemoryStore(), [CONV_V1[0]], () => 1_700_000_000_000); const out: any[] = []; let tt = 1_700_000_000_000; (small as any).now = () => tt;
    for (let i = 0; i < 300; i++) { await small.tick(rows, async (r, b, m) => { out.push(m.sid); }); tt += 20_000; } expect(new Set(out).size).toBe(1); expect(out.length).toBeLessThanOrEqual(6); // tek senaryo: 7 gün içinde yeniden oynamaz
  });
  it('kapatınca bekleyen mesaj gitmez; bağımsız mesajlar konuşma sürerken engellenir; günlük sınır', async () => {
    const h = mk(); await h.cv.tick(rows, h.post); expect(await h.cv.busy()).toBe(true);
    const r = await h.cv.setCfg({ reason: 'test kapat', cfg: { conv: false } }, 'a'); expect(r.ok).toBe(true); h.adv(300_000); expect(await h.cv.tick(rows, h.post)).toBe('off'); expect(h.sent.length).toBe(1); expect(await h.cv.busy()).toBe(false);
    expect((await h.cv.setCfg({ reason: 'x', cfg: { r1: [5, 2] } }, 'a')).ok).toBe(false); expect((await h.cv.setCfg({ cfg: { conv: true } }, 'a')).ok).toBe(false);
    await h.cv.setCfg({ reason: 'aç ve sınırla', cfg: { conv: true, dailyMax: 2 } }, 'a'); h.adv(30 * 60_000); await h.cv.tick(rows, h.post); h.adv(130_000); await h.cv.tick(rows, h.post); expect(h.sent.length).toBe(2);
  });
  it('admin: özel senaryo ekle/düzenle/kapat; geçersiz ve link içeren reddedilir; yasaklı içerik reddedilir', async () => {
    const h = mk(); h.cv.clean = async (t) => !/küfürlü/.test(t);
    expect((await h.cv.save({ reason: 'ok ekle', topic: 't', lines: [[0, 'selam nasılsınız'], [1, 'iyiyiz sen']] }, 'a')).ok).toBe(true);
    expect((await h.cv.save({ reason: 'tamam', lines: [[0, 'a b'], [0, 'cc dd']] }, 'a')).err).toBe('invalid_lines'); expect((await h.cv.save({ reason: 'tamam', lines: [[0, 'selam'], [1, 'bak https://x.com']] }, 'a')).err).toBe('invalid_lines');
    expect((await h.cv.save({ reason: 'tamam', lines: [[0, 'selam'], [1, 'küfürlü laf']] }, 'a')).err).toBe('content_blocked'); expect((await h.cv.save({ lines: [[0, 'selam'], [1, 'iyi']] }, 'a')).err).toBe('reason_required');
    const all = await h.cv.scenarios(); const cu = all.find((s) => s.custom)!; expect(all.length).toBe(CONV_V1.length + 1);
    expect(await h.cv.toggle(cu.id, false, 'a')).toBe(true); expect((await h.cv.scenarios()).find((s) => s.id === cu.id)!.enabled).toBe(false);
    await h.cv.toggle(CONV_V1[0][0], false, 'a'); expect((await h.cv.scenarios())[0].enabled).toBe(false);
    expect((await h.cv.save({ id: CONV_V1[1][0], reason: 'düzenle', topic: 'yeni', lines: [[0, 'merhaba herkese'], [1, 'merhaba']] }, 'a')).ok).toBe(true); expect((await h.cv.scenarios())[1].topic).toBe('yeni');
    const st = await h.cv.stats(); expect(st.total).toBe(CONV_V1.length + 1); expect(st.cfg.enabled).toBe(true);
  });
  it('bağlantı: app.ts kuyruğu sohbet çekimine bağlı; bağımsız mesaj kapısı; admin rotaları ve yetki kuralı', async () => {
    const { readFileSync } = await import('node:fs'); const app = readFileSync('server/src/app.ts', 'utf8'); const auth = readFileSync('server/src/adminAuth.ts', 'utf8'); const ai = readFileSync('server/src/chatAi.ts', 'utf8');
    expect(app).toContain('await convTick().catch'); expect(app).toContain("'/admin/chatconv/cfg'"); expect(app).toContain('chatAi.allowIndep'); expect(auth).toContain('chatconv'); expect(ai).toContain('allowIndep'); expect(ai).toContain('allowClan');
    expect(readFileSync('admin-panel/index.html', 'utf8')).toContain('async chatconv(el)'); expect(readFileSync('admin-panel/console.html', 'utf8')).toContain('chatconv');
  });
});
function applyStyleSame(a: any, b: any) { return a.body === b.body; }
