import { describe,it,expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
import { identityOf } from '../server/src/gmv2';
const p=(ovr:number,i:number)=>S.generatePlayer(S.createRng('reg'+i),{gender:'M',ovr,index:i} as any);
const snap=(p:any)=>({name:p.name,ovr:p.ovr,age:p.age,potential:p.potential,seasonsLeft:p.contract.seasonsLeft,position:p.position,nationality:p.nationality,gender:p.gender,stars:p.stars});
const req=(p:any)=>({assetId:p.id,source:'paid_pack',snap:snap(p),price:100000,card:p,kind:'fixed' as const,hours:24});
const mk=()=>{let t=1700000040000;const st=new MemoryStore(),g=new GlobalMarket(st,()=>t,()=>0.5);g.strictCards=true;return{st,g,adv:(ms:number)=>{t+=ms;}}};
async function verified(st:MemoryStore,p:any,owner='s1'){await st.kvPut('cardreg:'+p.id,{owner,legacy:false,card:p,ovr0:p.ovr,name:p.name,pos:p.position,pid:identityOf(p),hist:[]});}
describe('V4.3.130 kart sicili',()=>{
 it('kayıtsız ve eski istemci beyanı kartı, tutarlı görünse bile satılamaz',async()=>{const {st,g}=mk();const c=p(80,1);expect((await g.list('s1',req(c))).err).toBe('unverified_card'); expect((await g.instantSell('s1',req(c))).err).toBe('unverified_card');expect(await g.cardRecord(c.id)).toBeUndefined();await st.kvPut('cardreg:'+c.id,{owner:'s1',legacy:true,card:c});expect((await g.instantQuote('s1',req(c))).err).toBe('unverified_card');});
 it('başkasının doğrulanmış kartı reddedilir; gerçek sahip ilan verebilir',async()=>{const {st,g}=mk();const c=p(75,2);await verified(st,c);expect((await g.list('s2',req(c))).err).toBe('not_owner');expect((await g.list('s1',req(c))).ok).toBe(true);expect((await g.list('s1',req(c))).err).toBe('locked');});
 it('sahip gerçek olsa da sahte yıldız, potansiyel, yaş, sözleşme değeri kullanılmaz',async()=>{const{st,g}=mk();const c=p(74,3);await verified(st,c);const fake={...c,stars:7,age:16,potential:99,contract:{...c.contract,seasonsLeft:4}};const a=await g.instantQuote('s1',req(c)),b=await g.instantQuote('s1',req(fake));expect(a.ok).toBe(true);expect(b.value).toBe(a.value);const l=await g.list('s1',req(fake));expect(l.ok).toBe(true);expect(l.listing!.snap.age).toBe(c.age);expect(l.listing!.card.stars).toBe(c.stars);});
 it('tek satış, alıcıya gerçek sahiplik, eski satıcı tekrar satamaz',async()=>{const{st,g,adv}=mk();const c=p(72,5);await verified(st,c);const l=await g.list('s1',req(c));expect(l.ok).toBe(true);adv(310000);let b='b1';while(S.poolFor(b)===S.poolFor('s1'))b+='x';await g.earn(b,1000000,'seed');const r=await Promise.all([g.buy(b,l.listing!.id),g.buy(b,l.listing!.id)]);expect(r.filter(x=>x.ok)).toHaveLength(1);expect((await g.cardRecord(c.id)).owner).toBe(b);expect((await g.list('s1',req(c))).err).toBe('not_owner');});
});
