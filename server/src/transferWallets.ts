// V4.0.3: TransferDeals için cüzdan bağdaştırıcıları. Kullanıcı = global pazar bakiyesi (sunucuda doğrulanmış, nakde çevrilemez oyun TL'si).
// Klan = klan kasası (ayrı transfer bütçesi + yetki kontrolü) — clanTransfer.ts. Kişisel bakiye ile klan kasası ASLA karışmaz.
import type { GlobalMarket } from './gmarket';
import type { PartyKey, WalletPort } from './transferDeals';

const uid = (p: PartyKey) => p.slice(2);
export class UserWallet implements WalletPort {
  constructor(private gm: GlobalMarket) {}
  async balance(p: PartyKey) { return p.startsWith('u:') ? this.gm.balance(uid(p)) : 0; }
  async hold(p: PartyKey, amt: number, ref: string) { return p.startsWith('u:') ? this.gm.holdFunds(uid(p), amt, ref) : false; }
  async held(p: PartyKey, ref: string) { return p.startsWith('u:') ? this.gm.heldAmount(uid(p), ref) : 0; }
  async release(p: PartyKey, ref: string) { return p.startsWith('u:') ? this.gm.releaseFunds(uid(p), ref) : 0; }
  async capture(p: PartyKey, ref: string) { return p.startsWith('u:') ? this.gm.captureHold(uid(p), ref) : 0; }
  async credit(p: PartyKey, amt: number, ref: string, kind: 'sale' | 'sellon' | 'refund' | 'loan') { return p.startsWith('u:') ? this.gm.creditExternal(uid(p), amt, ref, kind === 'loan' ? 'sale' : kind) : false; }
}
/** Kullanıcı + klan cüzdanlarını tek porta toplar: taraf anahtarına göre yönlendirir. */
export class RoutedWallet implements WalletPort {
  constructor(private user: WalletPort, private clan: WalletPort) {}
  private w(p: PartyKey) { return p.startsWith('c:') ? this.clan : this.user; }
  balance(p: PartyKey) { return this.w(p).balance(p); } hold(p: PartyKey, a: number, r: string, by?: string) { return this.w(p).hold(p, a, r, by); } held(p: PartyKey, r: string) { return this.w(p).held(p, r); }
  release(p: PartyKey, r: string) { return this.w(p).release(p, r); } capture(p: PartyKey, r: string) { return this.w(p).capture(p, r); } credit(p: PartyKey, a: number, r: string, k: 'sale' | 'sellon' | 'refund' | 'loan') { return this.w(p).credit(p, a, r, k); }
}
