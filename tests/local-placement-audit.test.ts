import { it, expect } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as K from '../web-app/src/game/contracts';
import * as SF from '../web-app/src/game/seasonFlow';
import * as V2 from '../server/src/gmv2';
import { simulateMatch } from '@fi/match-engine';
it.skipIf(!process.env.KIND)('placement economics (controlled ranking)',()=>{
const kind=process.env.KIND||'starter', target=Number(process.env.TARGET??1); const realistic=process.env.STYLE==='balanced';
const high=kind!=='starter'; const developed=kind==='elite-developed';
const realNow=Date.now; let t=1800000000000; Date.now=()=>t;
const lgid=high?'M-TR-1':'M-TR-4';
const s=G.newSave({lang:'tr',username:high?'EliteTest':'StarterTest',guest:false,club:{name:'Audit FK',short:'AUD',country:'TR',leagueId:lgid,gender:'M',colors:['#123456','#ffcc00'],emblem:{shape:0,icon:0,pattern:0},stadiumName:'Audit',slogan:''}} as any);
if(high){
 s.managerLevel=90; s.xp=0;
 s.players=s.players.map((old,i)=>{const p=S.generatePlayer(S.createRng('elite-card-'+i),{gender:'M',position:old.position,ovr:90+(i%10),index:80000+i});p.id='ELITE-'+i;p.fitness=100;return p;});
 s.chemistry=80;s.morale=80;s.tactical=70;
}
// Stress case: all cards have one remaining season, same number of cards for both squads.
for(const p of s.players){p.contract.seasonsLeft=1;p.marketValue=S.marketValue(p.ovr,p.age,p.potential,1,p.form);p.contract.salary=S.weeklySalary(p.marketValue);}
if(developed){
 s.stadiumStage=6; s.stad={model:'europe',invested:0,sys:{},log:[],traded:false} as any;
 const e=C.ensureEco(s);e.fans=50000;s.fans=50000;e.sat=80;e.rep=75;C.refreshOffers(s,false);
}
G.autoPick(s);
const start={balance:s.money,level:s.managerLevel,league:lgid,stadium:S.stadiumCapacityAt(s.stadiumStage),fans:s.fans,ovr:s.players.map(p=>p.ovr),power:G.lineupPower(s),cards:s.players.length};
const records=new Map<number,any>();const capture=()=>{for(const e of C.ensureEco(s).ledger)records.set(e.id,{...e});};
const bestSponsor=()=>{const e=C.ensureEco(s); for(const list of Object.values(e.sponsors.offers)){const best=[...list].sort((a,b)=>b.pay-a.pay).find(x=>C.signSponsor(s,x.id).ok);void best;}};
if(developed){bestSponsor();}
C.sellCombine(s);capture();
const priority=s.clubsInLeague.filter(id=>id!==G.MY_ID);priority.splice(Math.max(0,target-1),0,G.MY_ID);
const idx=(id:string)=>priority.indexOf(id);
const planned=(home:string,away:string):[number,number]=>{const a=idx(home),b=idx(away),d=Math.abs(a-b); if(realistic && d%4===0)return [1,1];if(realistic && d%5===0)return [2,1]; return a<b?[2,0]:[0,2];};
const gaps:any[]=[]; let lastGap=0; const recordGap=(stage:string)=>{const v=s.money-start.balance-[...records.values()].reduce((a,x)=>a+x.amt,0);if(v!==lastGap){gaps.push({stage,gap:v});lastGap=v;}};recordGap('start');
let min=s.money,att=0,hgames=0,rounds=0;
while(!G.seasonOver(s)){
 const f=G.myFixture(s)!;t= Math.max(t+1000,s.nextMatchAt||0);C.ensureSales(s,t);C.beginMatch(s,f);
 const res=simulateMatch(G.matchConfig(s,f));
 if(target>0){res.score=planned(f.home,f.away);}
 G.finishMyMatch(s,f,res);capture();recordGap('round '+f.round); if(f.home===G.MY_ID){att+=s.lastAttendance;hgames++;}
 // Controlled exact placement: arrange all bot results as consistent round-robin ranking.
 // Match processing, player stats, income, expenses, cups and final rewards still use actual engine.
 if(target>0){
   for(const x of s.fixtures.filter(x=>x.played&&x.round===f.round&&x.id!==f.id)){
     [x.hg,x.ag]=planned(x.home,x.away);
   }
   const table=Object.fromEntries(s.clubsInLeague.map(id=>[id,S.emptyRow(id)]));
   for(const x of s.fixtures.filter(x=>x.played))S.applyResult(table,x.home,x.away,x.hg!,x.ag!);
   s.table=table;
 }
 G.autoPick(s);min=Math.min(min,s.money);rounds++;
 if(rounds%10===0)console.error(kind,target,'round',rounds,'cash',s.money);
}
const preEnd=s.money;const summary=SF.closeSeason(s);capture();recordGap('endSeason');
const end=s.money;const score=s.table[G.MY_ID];
const entries=[...records.values()].filter(x=>x.season===1);
const categories:any={};for(const x of entries){const c=categories[x.cat]??={income:0,expense:0}; if(x.amt>=0)c.income+=x.amt;else c.expense-=x.amt;}
const income=entries.reduce((a,x)=>a+Math.max(0,x.amt),0), expense=entries.reduce((a,x)=>a+Math.max(0,-x.amt),0);
const quotes=s.players.map(p=>({id:p.id,ovr:p.ovr,age:p.age,stars:p.stars,years:p.contract.seasonsLeft,request:K.demand(s,p,1),fee:K.fee(K.demand(s,p,1),1),market:p.marketValue}));
const due=quotes.filter(q=>q.years<=1).reduce((a,q)=>a+q.fee,0);
const xiDue=quotes.filter(q=>q.years<=1&&s.lineupIds.includes(q.id)).reduce((a,q)=>a+q.fee,0);
const renew=structuredClone(s);
let paid=0,renewed=0,failed=0;for(const q of quotes.filter(q=>q.years<=1).sort((a,b)=>b.ovr-a.ovr)){const m=renew.money;const r=K.offer(renew,q.id,{salary:q.request,seasons:1});if(r.status==='accepted'){paid+=m-renew.money;renewed++;}else failed++;}
const transferCandidates=[50,55,60,65,70,75,80,85,90,95,99].map(ovr=>{const snap={ovr,age:25,potential:ovr,seasonsLeft:2,position:'CM',nationality:'TR',gender:'M' as const};const ref=S.refValue(snap);return{ovr,ref,price:V2.sysPrice(ref,0.5),netSale:S.netOf(ref),instant:V2.instantValue(snap,{stars:ovr>=92?7:ovr>=86?6:ovr>=79?5:ovr>=71?4:ovr>=62?3:ovr>=53?2:1,level:1,skills:[]},null).value};});
const dest = process.env.OUTPUT_DIR || ".audit-results"; mkdirSync(dest,{recursive:true});
writeFileSync(join(dest,kind+"-"+target+(realistic?"-balanced":"")+".json"),JSON.stringify({kind,target,realistic,gaps,rank:summary.rank,start,levelEnd:s.managerLevel,rounds,score,attendance:Math.round(att/Math.max(1,hgames)),preEnd,end,net:end-start.balance,income,expense,ledgerGap:end-start.balance-income+expense,categories,leaguePrize:summary.prize,finalIncome:end-preEnd,min,quotes,due,xiDue,renewed,failed,paid,actualEndAfterRenewal:renew.money,surplusAfterAllRenewal:end-start.balance-due,availableAfterAllRenewal:end-due,transferCandidates}));
Date.now=realNow;
expect(summary.rank).toBe(target); expect(end-start.balance-income+expense).toBe(0); expect(failed).toBe(0); expect(paid).toBe(due);
},240000);
