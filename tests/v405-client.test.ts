import { describe, it, expect } from 'vitest';
import { priceOf, validateName, DEFAULT_PRICES, isFirst } from '../web-app/src/game/profileFees';
import { groupGoals } from '../web-app/src/game/liveBubble';

describe('V4.0.5 istemci kuralları', () => {
  it('fiyat: ilk logo bedava (bayrak açıksa), tekrar ücretli; bayrak kapalıysa ücretli', () => {
    const first: any = { avatar: '', club: { logo: '' } }, owned: any = { avatar: 'a1', club: { logo: 'l1' } };
    expect(isFirst(first, 'avatar')).toBe(true);
    expect(priceOf(first, 'avatar', DEFAULT_PRICES)).toBe(0);
    expect(priceOf(owned, 'avatar', DEFAULT_PRICES)).toBe(25_000);
    expect(priceOf(first, 'teamLogo', { ...DEFAULT_PRICES, firstLogoFree: false })).toBe(25_000);
    expect(priceOf(owned, 'managerName', DEFAULT_PRICES)).toBe(50_000);
    expect(priceOf(owned, 'clubName', DEFAULT_PRICES)).toBe(100_000);
  });
  it('isim doğrulama: aynı isim ücretsiz "same", kötü biçim reddedilir', () => {
    expect(validateName('managerName', 'Ferit', 'Ferit')).toBe('same');
    expect(validateName('managerName', 'ab', 'Ferit')).toBe('format');
    expect(validateName('managerName', 'Yeni_Ad', 'Ferit')).toBe('ok');
    expect(validateName('clubName', 'Yeni FK', 'Eski FK')).toBe('ok');
  });
  it('gol gruplama: oyuncu başına tek satır, iptal edilen gol sayılmaz', () => {
    const g: any[] = [{ id: '1', side: 'home', kind: 'goal', playerId: 'a', player: 'A', minute: 24 }, { id: '2', side: 'home', kind: 'goal', playerId: 'a', player: 'A', minute: 60 }, { id: '3', side: 'home', kind: 'goal', playerId: 'b', player: 'B', minute: 70, cancelled: true }];
    const r = groupGoals(g, 'home'); expect(r).toHaveLength(1); expect(r[0].n).toBe(2); expect(r[0].minutes).toEqual(['24′', '60′']);
  });
});
