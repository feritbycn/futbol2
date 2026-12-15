// Oyunda görünen ad = TAKIM ADI. Kaynak sırası: sunucudaki kulüp kaydı → istemcinin eşitlediği profil kulüp adı (prof:<uid>.club) → giriş adı (yedek).
// Giriş adı yalnız kimlik doğrulama için saklanır; takım adı tek başına kimlik doğrulamaz.
import type { Store } from './store';
export class DisplayNames {
  private c = new Map<number, { at: number; v: string }>();
  constructor(private store: Store, private now: () => number = Date.now, private ttl = 10_000) {}
  async name(uid: number, fallback?: string): Promise<string> {
    const h = this.c.get(uid); if (h && this.now() - h.at < this.ttl) return h.v;
    const club = await this.store.clubOf(uid); let v = club?.name?.trim();
    if (!v) { const p = (await this.store.kvGet(`prof:${uid}`)) as { club?: string } | undefined; v = p?.club?.trim(); }
    if (!v) v = fallback ?? (await this.store.byId(uid))?.username ?? `#${uid}`;
    this.c.set(uid, { at: this.now(), v }); if (this.c.size > 5000) this.c.clear(); return v;
  }
  forget(uid: number) { this.c.delete(uid); }
}
