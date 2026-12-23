import type { Command, CommandResult, Frame, MatchConfig, MatchEvent, Side } from './types';
import { MatchEngine } from './engine';

/** Adım (step) numaralı komut kaydı. Motorun `tick`i devre arasında ilerlemediği için komutlar step() çağrı sayısıyla tutulur → yeniden oynatma birebir aynı maçı üretir. */
export interface StepCmd { n: number; side: Side; cmd: Command }
/** Canlı klan maçı çalıştırıcısı: aynı yapılandırma + aynı komut kaydı = aynı maç (sunucu yeniden başlasa da). */
export class StepRunner {
  e: MatchEngine; n = 0; private i = 0;
  constructor(cfg: MatchConfig, public cmds: StepCmd[] = []) { this.e = new MatchEngine(cfg); this.flush(); }
  private flush() { while (this.i < this.cmds.length && this.cmds[this.i].n <= this.n) { const c = this.cmds[this.i++]; this.e.command(c.side, c.cmd); } }
  get done() { return this.e.done; }
  step(): { events: MatchEvent[]; frame: Frame } { this.flush(); const r = this.e.step(); this.n++; this.flush(); return r; }
  to(n: number): this { while (!this.done && this.n < n) this.step(); return this; }
  toEnd(max = 6000) { let g = 0; while (!this.done && g++ < max) this.step(); return this.e.result(); }
  /** Şu anki adımda komut uygular; yalnız kabul edilen komut kayda girer. */
  command(side: Side, cmd: Command): CommandResult { this.flush(); const r = this.e.command(side, cmd); if (r.ok) { this.cmds.push({ n: this.n, side, cmd }); this.i = this.cmds.length; } return r; }
}
