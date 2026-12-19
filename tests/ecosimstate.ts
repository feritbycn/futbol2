// Donanım durumu: mock ile paylaşılır (döngüsel içe aktarma olmasın diye ayrı dosya).
export const sim = { real: true, bot: null as any, n: 0 };
/** vi.mock fabrikası: botlar arası maçlar hızlı örnek sonuçla (rastgele skor) çalışır; gerçek motor yalnız örnek üretirken. */
export function fastSim(real: (cfg: any) => any) { return (cfg: any) => { if (sim.real) return real(cfg); if (!sim.bot) { sim.real = true; sim.bot = real(cfg); sim.real = false; } const r = structuredClone(sim.bot); let x = (++sim.n * 2654435761) >>> 0; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; r.score = [x % 4 === 3 ? 0 : x % 3, (x >>> 5) % 3]; return r; }; }
