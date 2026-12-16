import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { mkSave } from './simlib';

const calls: { m: string; p: string; b?: any }[] = []; let pending: any[] = []; const claimDb: Record<string, any> = {};
vi.mock('../web-app/src/game/online', () => ({
  getSess: () => ({ token: 't', id: 1, username: 'u', url: 'x' }),
  api: async (m: string, p: string, b?: any) => { calls.push({ m, p, b }); if (p.startsWith('/api/feedback/claim/')) { const id = p.split('/').pop(); const x = claimDb[id!]; if (!x) return { ok: false, status: 404, data: { error: 'unknown' } }; if (x.done) return { ok: false, status: 409, data: { error: 'already_claimed' } }; x.done = true; return { ok: true, status: 200, data: { ok: true, reward: { id, gold: x.gold, dia: x.dia, title: x.title, cat: x.cat } } }; } if (p === '/api/feedback/rewards') return { ok: true, status: 200, data: { pending, history: [], all: pending } }; if (p === '/api/feedback/ack') return { ok: true, status: 200, data: { ok: true } }; return { ok: true, status: 200, data: {} }; },
}));
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('Aşama 88 istemci', () => {
  beforeEach(() => { calls.length = 0; pending = []; });
  it('manuel ödül: yalnız Ödülü Al ile bakiyeye BİR kez eklenir; çift tık/ikinci çağrı eklemez; hata halinde sahte başarı yok', async () => {
    const { useStore } = await import('../web-app/src/game/store'); const F = await import('../web-app/src/game/feedback');
    const s: any = mkSave('M-TR-4'); s.money = 1000; s.diamonds = 5; useStore.getState().setSave(s); const m0 = (useStore.getState().save as any).money, d0 = (useStore.getState().save as any).diamonds;
    claimDb.FBx1 = { gold: 15000, dia: 2, title: 'Maç donması', cat: 'bug' };
    const a = await F.claimReward('FBx1'); expect(a.ok).toBe(true); let v: any = useStore.getState().save; expect(v.money).toBe(m0 + 15000); expect(v.diamonds).toBe(d0 + 2);
    const b = await F.claimReward('FBx1'); expect(b.ok).toBe(false); v = useStore.getState().save; expect(v.money).toBe(m0 + 15000);
    const c = await F.claimReward('NOPE'); expect(c.ok).toBe(false); expect((useStore.getState().save as any).money).toBe(m0 + 15000);
    expect(calls.some((x) => x.p === '/api/feedback/ack')).toBe(true);
  });
  it('pollFb: otomatik bakiye ekleme yok (bekleyen ödül yalnız göstergede)', () => { const f = rd('web-app/src/game/feedback.ts'); expect(f).toContain('claimReward'); expect(f).not.toMatch(/export async function claimRewards/); expect(rd('web-app/src/screens/feedback.tsx')).toContain('Ödülü Al'); });
  it('üst menü: normal oyuncuda Loglar düğmesi yok, Hata & Öneri var; test/demo modunda da başvuru gönderilebilir', () => {
    const c = rd('web-app/src/ui/common.tsx'); const bar = c.slice(c.indexOf('export function ProfileBar'), c.indexOf('export function TopBar'));
    expect(bar).toContain('<FeedbackButton />'); expect(bar).not.toContain('<ErrLogButton />'); expect(bar).not.toContain('StaffLogButton');
    expect(c).toContain('feedback-emblem.webp'); expect(rd('web-app/src/game/online.ts')).toMatch(/DEMO_OK = [^\n]*support\|feedback\|chat\|social/);
  });
  it('ekran: başlık/açıklama metinleri, iki kart, ödül üst sınırı sunucudan; hata kodu görünür; ödül ve okunmamış sayaçları', () => {
    const f = rd('web-app/src/screens/feedback.tsx'); for (const t of ['Oyunu geliştir, ödülleri kap!', 'Doğrulanan hatalar ve değerli öneriler altın kazandırabilir.', 'Hata Bildir', 'Öneri Gönder', 'Başvurularım', 'Ödül Geçmişim', 'Ödül Kuralları', 'Kazanılan altın', 'Ödüllendirilen katkı', 'Okunmamış cevap', 'Hatayı tekrar oluşturma adımları', 'Hatanın meydana geldiği ekran', 'Önerinin oyuna sağlayacağı fayda']) expect(f).toContain(t);
    expect(f).toContain('caps.bug'); expect(f).toContain('caps.idea'); expect(f).toMatch(/Gönderilemedi \(\$\{c\}\)/); expect(f).not.toMatch(/\bconfirm\(/);
  });
});
