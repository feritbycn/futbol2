// V4.3.255: mevki değişince karttaki etkin GEN'in kısa sayı animasyonu. YALNIZ görsel: değerler ovrAt/teamStrength'ten gelir, burada güç hesaplanmaz ve kaydedilmez.
import { useLayoutEffect, useRef, useState } from 'react';
import { ovrAt, type Player } from '@fi/shared';
import { useStore } from '../game/store';

export const GEN_MS = 800;
/** from: animasyonun başladığı değer; key: her değişimde artar (aynı key ikinci kez oynatılmaz). */
export type GenMove = { from: number; key: number };
let seq = 0;
/** t (0–1) anında gösterilecek sayı; `dec` = ondalık basamak. */
export const stepVal = (from: number, to: number, t: number, dec = 0): number => { const k = 10 ** dec; return t >= 1 ? to : Math.round((from + (to - from) * Math.max(0, t)) * k) / k; };

type Cell = { id: string; pos: string; eff: number };
/** Saf karşılaştırma: ekran ilk açıldığında (prev yok) animasyon yok; yalnız mevkisi değişen veya sahaya yeni giren futbolcu oynar. Sahaya giren, doğal GEN'inden başlar. */
export function nextMoves(prev: Map<string, Cell> | null, cells: (Cell & { ovr: number })[], old: Map<string, GenMove>): Map<string, GenMove> {
  const out = new Map<string, GenMove>(); if (!prev) return out;
  for (const c of cells) { const b = prev.get(c.id); if (b && b.pos === c.pos) { const o = old.get(c.id); if (o && b.eff === c.eff) out.set(c.id, o); continue; } const from = b ? b.eff : c.ovr; if (from !== c.eff) out.set(c.id, { from, key: ++seq }); }
  return out;
}
/** Sahadaki kartlar için: önceki render'daki mevkilerle karşılaştırır. Ekrana yeniden girilince sıfırdan başlar → animasyon tekrarlanmaz. */
export function useGenMoves(list: { p?: Player | null; pos?: string }[]): Map<string, GenMove> {
  const prev = useRef<Map<string, Cell> | null>(null), moves = useRef(new Map<string, GenMove>());
  const cells = list.filter((x) => x.p && x.pos).map(({ p, pos }) => ({ id: p!.id, pos: pos!, ovr: p!.ovr, eff: p!.attrs ? ovrAt(p!, pos as any) : p!.ovr }));
  moves.current = nextMoves(prev.current, cells, moves.current); prev.current = new Map(cells.map((c) => [c.id, c])); return moves.current;
}
/** Tek bir sayı (takım gücü) için: değer ekran açıkken değişirse eski değerden sayar. */
export function useNumMove(v: number): GenMove | undefined {
  const prev = useRef(v), mv = useRef<GenMove | undefined>(undefined); if (prev.current !== v) { mv.current = { from: prev.current, key: ++seq }; prev.current = v; } return mv.current;
}

/** Düşüş kırmızı, artış yeşil; bitince yalnız son değer, kartın kendi renginde. "Animasyonları azalt" açıksa doğrudan son değer. */
export function GenNum({ v, move, dec = 0 }: { v: number; move?: GenMove; dec?: number }) {
  const reduce = useStore((s) => !!s.save?.settings.reduceMotion); const [cur, setCur] = useState<number | null>(null); const key = move?.key;
  useLayoutEffect(() => {
    if (!move || reduce || move.from === v) { setCur(null); return; }
    const from = move.from; let raf = 0; const t0 = performance.now(); setCur(from);
    const tick = () => { const t = (performance.now() - t0) / GEN_MS; if (t >= 1) { setCur(null); return; } setCur(stepVal(from, v, t, dec)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, v, reduce]);
  return cur === null || !move ? <>{v}</> : <span className={`gen-an ${v < move.from ? 'dn' : 'up'}`}>{cur}</span>;
}
