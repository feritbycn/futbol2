import './gmcardpatch';
import { describe, it, expect, beforeEach } from 'vitest';
import { classify, raise, nextAlert, ack, snooze, wake, expire, setOwner, useAlerts, routeNotify, syncServer, careerAlerts, _reset } from '../web-app/src/game/alerts';

const mem = new Map<string, string>(); if (typeof (globalThis as any).localStorage === 'undefined') (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
beforeEach(() => { _reset(); });
describe('V4.0.3 ortak onaylı uyarı sistemi', () => {
  it('sınıflandırma: hata/yetersiz bakiye/kapalı dönem → onaylı uyarı; kopyalandı gibi mikro geri bildirim → sessiz toast', () => {
    expect(classify('Yetersiz bakiye').mode).toBe('alert'); expect(classify('Transfer dönemi kapalı').mode).toBe('alert'); expect(classify('Not authorized').sev).toBe('blocking');
    expect(classify('Kopyalandı').mode).toBe('toast'); expect(classify('Kaydedildi').mode).toBe('toast'); expect(classify('Teklif gönderildi; tutar emanette tutulur').mode).toBe('alert'); expect(classify('Güvenlik uyarısı: şüpheli giriş').sev).toBe('security');
    expect(classify('Klan başvurun kabul edilmedi').cat).toBe('clan'); expect(classify('Tamam').mode).toBe('toast');
  });
  it('tek pencere, öncelik sırası: güvenlik > engelleyici > zaman > bilgi; Tamam olmadan kapanmaz (zaman aşımı/ekran değişimi yok)', () => {
    raise({ key: 'a', sev: 'info', cat: 'general', title: 'T', msg: 'bilgi' }); raise({ key: 'b', sev: 'time', cat: 'transfer', title: 'T', msg: 'zaman' }); raise({ key: 'c', sev: 'blocking', cat: 'balance', title: 'T', msg: 'hata' }); raise({ key: 'd', sev: 'security', cat: 'security', title: 'T', msg: 'güvenlik' });
    const order: string[] = []; for (let i = 0; i < 4; i++) { const a = nextAlert()!; order.push(a.msg); expect(nextAlert()!.id).toBe(a.id); /* ack yapılmadan aynı pencere */ ack(a.id); } expect(order).toEqual(['güvenlik', 'hata', 'zaman', 'bilgi']); expect(nextAlert()).toBeUndefined();
  });
  it('aynı neden tek olay olarak gruplanır; 10 uyarı çakışması kuyruğa girer, tek tek gösterilir', () => {
    for (let i = 0; i < 5; i++) raise({ key: 'same', sev: 'blocking', cat: 'balance', title: 'T', msg: 'Yetersiz bakiye' }); expect(useAlerts.getState().pending.length).toBe(1); expect(useAlerts.getState().pending[0].count).toBe(5);
    for (let i = 0; i < 10; i++) raise({ key: 'k' + i, sev: 'info', cat: 'general', title: 'T', msg: 'm' + i }); expect(useAlerts.getState().pending.length).toBe(11); let shown = 0; while (nextAlert()) { ack(nextAlert()!.id); shown++; } expect(shown).toBe(11);
  });
  it('canlı maçta güvenlik dışı uyarılar bekletilir, maç çıkışında gösterilir', () => {
    raise({ key: 'x', sev: 'blocking', cat: 'general', title: 'T', msg: 'hata' }); expect(nextAlert({ live: true })).toBeUndefined(); expect(nextAlert({ live: false })).toBeDefined(); raise({ key: 's', sev: 'security', cat: 'security', title: 'T', msg: 'g' }); expect(nextAlert({ live: true })!.msg).toBe('g');
  });
  it('kalıcılık ve hesap izolasyonu: yeniden açılışta bekleyen uyarı geri gelir; başka hesapta görünmez; Detayları Gör onay sayılmaz', () => {
    setOwner('u1'); raise({ key: 'p', sev: 'blocking', cat: 'general', title: 'T', msg: 'bekleyen' }); const id = nextAlert()!.id; snooze(id); expect(nextAlert()).toBeUndefined(); expect(useAlerts.getState().pending.length).toBe(1); // onaylanmadı
    setOwner('u2'); expect(useAlerts.getState().pending.length).toBe(0); setOwner('u1'); expect(useAlerts.getState().pending.length).toBe(1); wake(); expect(nextAlert()!.msg).toBe('bekleyen');
  });
  it('geçerliliği biten uyarı geçmişe düşer (yüzlerce eski popup yok)', () => {
    raise({ key: 'e', sev: 'time', cat: 'transfer', title: 'T', msg: 'eski', ttlMs: -1000 }); expect(useAlerts.getState().pending.length).toBe(1); expire(); expect(useAlerts.getState().pending.length).toBe(0); expect(useAlerts.getState().hist.length).toBe(1);
  });
  it('Tamam yalnız onay kaydıdır: oyun durumunu değiştirmez; sunucu onayı idempotent ve çevrimdışıysa sonra gönderilir', async () => {
    const items = [{ id: 'i1', requiresAck: true, tpl: 'transferWin', at: Date.now(), title: 'Transfer dönemi uyarısı', body: 'Online transfer dönemi açıldı', go: 'gmarket', cat: 'transfer' }, { id: 'i2', requiresAck: true, ackAt: 1, at: Date.now(), tpl: 'transfer', title: 'x', body: 'y' }, { id: 'i3', requiresAck: true, tpl: 'transferWin', at: Date.now() - 7 * 3600_000, title: 'eski', body: 'eski' }];
    const calls: string[] = []; let online = false; const api = async (m: string, p: string, b?: any) => { calls.push(m + ' ' + p + (b ? JSON.stringify(b) : '')); if (!online && m === 'POST') return { ok: false, data: {} }; return { ok: true, data: p.endsWith('inbox') ? items : { ok: true } }; };
    await syncServer(api as any); expect(useAlerts.getState().pending.map((a) => a.serverId)).toEqual(['i1']); // onaylı ve bayat olmayanlar
    ack(nextAlert()!.id); expect(useAlerts.getState().ackq).toEqual(['i1']); await syncServer(api as any); expect(useAlerts.getState().ackq).toEqual(['i1']); // çevrimdışı: kuyrukta kalır, tekrar gösterilmez
    expect(useAlerts.getState().pending.length).toBe(0); online = true; await syncServer(api as any); expect(useAlerts.getState().ackq).toEqual([]); expect(calls.some((c) => c.includes('inbox/ack{"ids":["i1"]}'))).toBe(true);
    await syncServer(api as any); expect(useAlerts.getState().pending.length).toBe(0); // eski/duplikasyon yok
  });
  it('kariyer eşikleri: 5/3/2/1 oyun içi gün, tek sefer; atlanan eşikler için en güncel olay; açılışla çakışan eşik birleşik; kapandı olayı; kapalı döneme "kaldı" yok', () => {
    const W = (daysLeft: number, open = true, periodId = 'career:2026-summer') => ({ periodId, kind: 'summer', open, daysLeft, label: '' });
    const e1 = careerAlerts(W(20)); expect(e1.length).toBe(1); expect(e1[0].msg[0]).toContain('açıldı'); expect(careerAlerts(W(20)).length).toBe(0);
    const e2 = careerAlerts(W(4)); expect(e2.length).toBe(1); expect(e2[0].msg[0]).toContain('5 oyun içi gün'); expect(careerAlerts(W(4)).length).toBe(0);
    const e3 = careerAlerts(W(1)); expect(e3.length).toBe(1); expect(e3[0].msg[0]).toContain('2 oyun içi gün'); // 3 ve 2 atlandı → yalnız güncel (2)
    expect(careerAlerts(W(0)).map((x) => x.msg[0])[0]).toContain('1 oyun içi gün'); const cl = careerAlerts(W(0, false), { periodId: 'career:2026-summer', open: true }); expect(cl[0].msg[0]).toContain('kapandı'); expect(careerAlerts(W(0, false), { periodId: 'career:2026-summer', open: true }).length).toBe(0);
    const j = careerAlerts(W(2, true, 'career:2027-winter')); expect(j.length).toBe(1); expect(j[0].msg[0]).toContain('açıldı'); expect(j[0].msg[0]).toContain('3 oyun içi gün'); // birleşik
  });
  it('V4.3.209 notify yönlendirici: yalnız kritik iletiler düğmeli kalır, diğerleri kısa bildirimdir', () => { for (const m of ['Yetersiz bakiye', 'Maç hazır (test yetkisi).', 'Kupa maçı günü geldi', 'Kopyalandı', 'Klan başvurun gönderildi']) expect(routeNotify(m), m).toBe('toast'); expect(nextAlert()).toBeUndefined(); expect(routeNotify('Kayıt başarısız: depolama dolu.')).toBe('alert'); expect(nextAlert()!.sev).toBe('security'); });
});
