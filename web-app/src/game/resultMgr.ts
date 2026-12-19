// V4.3.132: Merkezi işlem sonucu penceresi yöneticisi. Yalnız GÖSTERİM: pencereyi açmak/kapatmak hiçbir oyun durumunu değiştirmez
// (karar/ödül/ceza işlemi çağıran tarafta bir kez uygulanır; buraya yalnız gerçek sonuç verileri gelir).
import { create } from 'zustand';
export type RTone = 'success' | 'info' | 'warning' | 'error';
export interface RBox { label: string; value: string; tone?: 'bad' | 'good' | 'neu' }
export interface RSpec {
  tone: RTone; title: string; icon?: 'scales' | 'heal' | 'shield' | 'gavel' | 'bolt' | 'coin' | 'ad' | 'contract' | 'info';
  player?: string; action?: string;
  before?: RBox; after?: RBox; status?: { text: string; tone: RTone };
  reason?: { title?: string; text: string };
  list?: { title: string; items: { text: string; tone: RTone }[] };
  factors?: { k: string; v: number }[];
  rows?: { k: string; v: string; tone?: 'bad' | 'good' | 'neu' }[];
  spent?: { text: string; tone: RTone }; next?: string;
}
interface St { cur: (RSpec & { id: number }) | null; show: (s: RSpec) => void; close: () => void }
let seq = 0;
export const useResult = create<St>((set) => ({ cur: null, show: (s) => set({ cur: { ...s, id: ++seq } }), close: () => set({ cur: null }) }));
export const showResult = (s: RSpec) => useResult.getState().show(s);
