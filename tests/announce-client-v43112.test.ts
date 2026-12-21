import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as NL from '../web-app/src/game/notifLog';
import { syncLog, needsSync, annKey, AnnItem } from '../web-app/src/game/announce';
const mkA = (o: Partial<AnnItem> = {}): AnnItem => ({ id: 'a1', kind: 'event', title: 'Turnuva', short: 'Katıl', detail: 'Ayrıntı', icon: 'trophy', image: '', label: 'Katıl', labelNotif: 'Katıl', route: 'cups', startAt: 0, endAt: 0, priority: 1, home: true, notif: true, publishedAt: 1000, rev: 1, ...o });
const sv = () => ({ nlog: [] } as any);
describe('V4.3.112 duyuru (istemci)', () => {
  it('yeni yayın için TEK bildirim; yenileme/yeniden giriş çift kayıt üretmez, sayaç bir kez artar', () => {
    const s = sv(); expect(needsSync(s, [mkA()])).toBe(true); expect(syncLog(s, [mkA()])).toBe(true);
    expect(NL.unreadTotal(s)).toBe(1); expect(needsSync(s, [mkA()])).toBe(false); expect(syncLog(s, [mkA()])).toBe(false); expect(NL.unreadTotal(s)).toBe(1);
    expect(s.nlog.filter((e: any) => e.id.startsWith('ann:'))).toHaveLength(1);
  });
  it('okumak okunmamışı temizler ama duyuruyu listeden kaldırmaz (arşivle/okunmuşları temizle dokunmaz)', () => {
    const s = sv(); syncLog(s, [mkA()]); NL.markRead(s, [annKey(mkA())]); expect(NL.unreadTotal(s)).toBe(0);
    NL.clearRead(s); expect(NL.archive(s, annKey(mkA()))).toBe(false); expect(NL.visible(s).some((e: any) => e.id === annKey(mkA()))).toBe(true);
    expect(NL.prune(s, Date.now() + 400 * 86_400_000, 1)).toBe(0); expect(needsSync(s, [mkA()])).toBe(false);
  });
  it('süresi dolan/kapatılan duyuru bildirim alanından kalkar ve sayaçtan düşer', () => {
    const s = sv(); syncLog(s, [mkA()]); expect(NL.unreadTotal(s)).toBe(1); expect(needsSync(s, [])).toBe(true); syncLog(s, []); expect(NL.visible(s).some((e: any) => e.id.startsWith('ann:'))).toBe(false); expect(NL.unreadTotal(s)).toBe(0);
  });
  it('yeniden yayın (yeni yayın zamanı) yeni bildirim sayılır; "bildirimlerde göster" kapalıysa kayıt yok', () => {
    const s = sv(); syncLog(s, [mkA()]); NL.markRead(s, [annKey(mkA())]); syncLog(s, [mkA({ publishedAt: 5000 })]); expect(NL.unreadTotal(s)).toBe(1);
    const q = sv(); syncLog(q, [mkA({ notif: false })]); expect(q.nlog).toHaveLength(0);
  });
  it('sistem kategorisinde; Tümü ve Sistem sayaçlarına girer', () => { const s = sv(); syncLog(s, [mkA()]); const c = NL.unreadByCat(s); expect(c.system).toBe(1); expect(c.all).toBe(1); });
  it('arayüz: ana sayfada maç kartının altında; bildirimde iğne yok; Tümü+Sistem; buton etiketi', () => {
    const m = readFileSync('web-app/src/screens/main.tsx', 'utf8'); expect(m.indexOf('<HomeMatchCard />')).toBeGreaterThan(0); expect(m.indexOf('<HomeAnnounce />')).toBeGreaterThan(m.indexOf('<HomeMatchCard />'));
    const h = readFileSync('web-app/src/ui/HomeAnnounce.tsx', 'utf8'); expect(h).toContain('if (!l.length) return <div className="ann-home"><CommunityVoteHome /></div>'); /* aktif duyuru yoksa yalnız (varsa) oylama kartı */ expect(h).toContain('scroll'); expect(h).toContain('onClick={() => open(a)}'); expect(h).toContain('go(a.route)');
    const n = readFileSync('web-app/src/screens/notifcenter.tsx', 'utf8'); expect(n).toContain("tab === 'all' || tab === 'system'"); expect(n).toContain('a.labelNotif'); expect(n).not.toMatch(/📌|pin-?icon|Sabitle|unpin/i); expect(n).toContain('Sistem duyurusu');
    expect(readFileSync('web-app/src/ui/AnnIcon.tsx', 'utf8')).toContain('ann-bang');
  });
  it('admin paneli: Duyuru Yönetimi görünümü, konsola kayıtlı, ham textarea yok', () => {
    const a = readFileSync('admin-panel/index.html', 'utf8'); expect(a).toContain("announce:'Duyuru Yönetimi'"); expect(a).toContain('async announce(el)'); expect(a).not.toMatch(/<textarea/i); expect(a).toContain('Süresiz yayınla'); expect(a).toContain('Önizleme');
    const c = readFileSync('admin-panel/console.html', 'utf8'); expect(c).toContain("announce:['📣','Duyuru Yönetimi'"); expect(c).toContain("'c:announce'");
  });
});
