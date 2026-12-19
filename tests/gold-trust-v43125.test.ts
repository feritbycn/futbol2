import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { PlayerOps } from '../server/src/adminOps';
import { creditVerified, debitTrust, getTrust, initVerifiedClub, spendableGold } from '../server/src/trust';
import { StarterCal } from '../server/src/starterCal';
import { applyInbox } from '../web-app/src/game/gmInbox';
import { GlobalMarket } from '../server/src/gmarket';
import { DEFAULT_ECONOMY } from '@fi/shared';
describe('V4.3.130 doğrulanmış Altın', () => {
  it('ilk eşitleme, küçük tekrar, kazanç kaynağı ve para alanı eksik olsa da sahte bakiye yaratmaz', async () => {
    const st = new MemoryStore(), o = new PlayerOps(st); const uid = 1;
    await o.sync(uid, undefined, { money: 999999999, earn: { match: 5000 } });
    await o.sync(uid, undefined, { earn: { match: 5000 } });
    for(let i=0;i<30;i++) await o.sync(uid, undefined, { money: 1e9+i*10000 });
    expect(await spendableGold(st, uid)).toBe(0); expect(await st.kvGet('donbank:1')).toBeUndefined(); expect((await getTrust(st,uid))!.quar).toBeGreaterThan(0);
  });
  it('eski doğrulanmış bakiye korunur, doğrulanmamış profil devralınmaz, temizle kredi vermez', async () => {
    const st=new MemoryStore(), o=new PlayerOps(st);
    await st.kvPut('prof:1',{money:10000000}); await o.sync(1,undefined,{money:10000000}); expect(await spendableGold(st,1)).toBe(0);
    const sus=(await o.suspects({uid:1}))[0]; await o.setSuspect(sus.id,'clean','incelendi','admin'); expect(await spendableGold(st,1)).toBe(0);
    await st.kvPut('trust:2',{money:120000,lastM:120000,quar:0,day:'2026-12-19',dayGain:0,v:1}); await o.sync(2,undefined,{money:1000000}); expect(await spendableGold(st,2)).toBe(120000);
    await o.sync(2,undefined,{money:80000}); expect(await spendableGold(st,2)).toBe(80000); await o.sync(2,undefined,{money:1000000}); expect(await spendableGold(st,2)).toBe(80000);
  });
  it('başlangıç hakkı ve takvim ödülü sunucuda bir defa, tekrar ack ile şişmez',async()=>{
    const st=new MemoryStore(); await st.saveClub({userId:1} as any);
    await initVerifiedClub(st,1); await initVerifiedClub(st,1); expect(await spendableGold(st,1)).toBe(DEFAULT_ECONOMY.startBudget);
    const cal=new StarterCal(st,Date.now,()=>{}); const r:any=await cal.claim(1); expect(r.ok).toBe(true);
    await cal.ack(1,r.rid); await cal.ack(1,r.rid); expect(await spendableGold(st,1)).toBe(DEFAULT_ECONOMY.startBudget + 25000);
  });
  it('eşzamanlı pazar/klan düşümleri aynı Altın\u0027ı iki kez harcayamaz',async()=>{
    const st=new MemoryStore(); await creditVerified(st,1,1000,'verified'); await creditVerified(st,1,1000,'verified');
    expect(await spendableGold(st,1)).toBe(1000);
    const gm=new GlobalMarket(st); const result=await Promise.all([gm.holdFunds('1',700,'market'),debitTrust(st,1,700)]);
    expect(result.filter(Boolean)).toHaveLength(1); expect(await spendableGold(st,1)).toBe(300);
    if(result[0]) { expect(await gm.releaseFunds('1','market')).toBe(700); expect(await gm.releaseFunds('1','market')).toBe(0); }
  });
  it('teslimat aynı kimlikle tekrarlanırsa yerel Altın tekrar artmaz',()=>{
    const s:any={money:1000,players:[]}; const b={receive:[],remove:[],gold:[{id:'g1',amount:500}]};
    applyInbox(s,b); applyInbox(s,b); expect(s.money).toBe(1500);
  });
});
