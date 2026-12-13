// Test modu KALDIRILDI (V3.11+). Geriye dönük güvenlik: eski kayıtlarda kalan "demo" işareti, o kaydın çevrimiçi (pazar/klan/mağaza/ödül/sıralama) yazma uçlarına geçmesini engellemeye devam eder.
import type { Save } from './state';
export const isDemo = (s: Save | null | undefined) => !!(s as any)?.demo;
let demoActive = false; export const setDemoActive = (v: boolean) => { demoActive = v; }; export const demoBlocked = () => demoActive;
