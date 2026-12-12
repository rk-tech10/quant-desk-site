/* Quant Desk lab: strategies, portfolio, forecast validation, screener, industries. Pure functions. */
(function(root){
const Q=root.Q||require('./core.js');
const{sma,rsi,macdH,atr,mean,std,med,clamp,sum,tradeStats,perf,pDate}=Q;
const NA=Array;const mp=(v,a,b)=>v===null||v===undefined||isNaN(v)?null:clamp((v-a)/(b-a),0,1)*100;
const avg=a=>{a=a.filter(v=>v!==null&&!isNaN(v));return a.length?mean(a):null};
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
/* ---------- strategy lab ---------- */
function btSig(rows,tg,o){const cost=o.cost/1e4,slip=o.slip/1e4;let cash=o.cap,sh=0,pos=0,en=null;const eq=[],tr=[],ip=[];
 for(let i=0;i<rows.length;i++){if(i>0){const w=tg[i-1];
  if(w&&!pos){const px=rows[i].o*(1+slip),n=Math.floor(cash/(px*(1+cost)));if(n>0){cash-=n*px*(1+cost);sh=n;pos=1;en={px}}}
  else if(!w&&pos){const px=rows[i].o*(1-slip);cash+=sh*px*(1-cost);tr.push({pnl:(px*(1-cost)-en.px*(1+cost))*sh});sh=0;pos=0}}
  eq.push(cash+sh*rows[i].c);ip.push(pos)}
 if(pos)tr.push({pnl:(rows[rows.length-1].c-en.px*(1+cost))*sh});return{eq,tr,ip}}
const hold=(en,ex)=>{let s=0;return en.map((e,i)=>{if(!s&&e)s=1;else if(s&&ex[i])s=0;return s})};
const rstd=(a,n)=>a.map((_,i)=>i>=n-1?std(a.slice(i-n+1,i+1)):NaN);
const prior=(a,n,f)=>a.map((_,i)=>i>=n?f(...a.slice(i-n,i)):NaN);
function supertrend(rows,n=10,m=3){const a=atr(rows,n),d=[];let fu=NaN,fl=NaN,dir=1;
 rows.forEach((r,i)=>{if(isNaN(a[i])){d.push(0);return}const hl=(r.h+r.l)/2,bu=hl+m*a[i],bl=hl-m*a[i],pc=i?rows[i-1].c:r.c;
  fu=(isNaN(fu)||bu<fu||pc>fu)?bu:fu;fl=(isNaN(fl)||bl>fl||pc<fl)?bl:fl;
  if(dir===-1&&r.c>fu)dir=1;else if(dir===1&&r.c<fl)dir=-1;d.push(dir)});return d}
function strategies(rows){const c=rows.map(r=>r.c),n=c.length,h=rows.map(r=>r.h),l=rows.map(r=>r.l);
 const m10=sma(c,10),m20=sma(c,20),m50=sma(c,50),a=atr(rows),r=rsi(c),mh=macdH(c),sd=rstd(c,20),z=c.map((v,i)=>(v-m20[i])/sd[i]);
 const hh=prior(h,20,Math.max),ll=prior(l,10,Math.min),L=[],add=(name,cat,tg)=>L.push({name,cat,tg});
 add('MA crossover 20/50','Trend',hold(m20.map((v,i)=>i>0&&v>m50[i]&&m20[i-1]<=m50[i-1]),m20.map((v,i)=>i>0&&v<m50[i]&&m20[i-1]>=m50[i-1])));
 add('Triple MA 10/20/50','Trend',hold(c.map((_,i)=>m10[i]>m20[i]&&m20[i]>m50[i]),c.map((_,i)=>m10[i]<m20[i])));
 add('Supertrend 10/3','Trend',supertrend(rows).map(d=>d===1?1:0));
 add('Donchian 20/10 breakout','Breakout',hold(c.map((v,i)=>v>hh[i]),c.map((v,i)=>v<ll[i])));
 add('Volatility breakout','Breakout',hold(c.map((v,i)=>v>m20[i]+1.5*a[i]),c.map((v,i)=>v<m20[i])));
 add('MACD momentum','Momentum',mh.map(v=>v>0?1:0));
 if(n>250)add('Price momentum 126d','Momentum',c.map((v,i)=>i>=126&&v>c[i-126]?1:0));
 add('RSI reversal 30/55','Mean reversion',hold(r.map(v=>v<30),r.map(v=>v>55)));
 add('Bollinger reversal','Mean reversion',hold(c.map((v,i)=>v<m20[i]-2*sd[i]),c.map((v,i)=>v>m20[i])));
 add('Z-score reversion','Mean reversion',hold(z.map(v=>v<-1.5),z.map(v=>v>0)));
 add('MA deviation 5%','Mean reversion',hold(c.map((v,i)=>v<0.95*m50[i]),c.map((v,i)=>v>m50[i])));
 return L}
function runLab(rows,o,ppy){const n=rows.length,k=Math.floor(n*.7),out=[];
 for(const s of strategies(rows)){const b=btSig(rows,s.tg,o),p=perf(b.eq,rows,ppy,b.ip),t=tradeStats(b.tr);
  out.push({name:s.name,cat:s.cat,tot:p.tot,cagr:p.cagr,sharpe:p.sharpe,mdd:p.mdd,n:t.n,win:t.win,oos:b.eq[n-1]/b.eq[k-1]-1,exposure:p.exposure,eq:b.eq,
   verdict:t.n<30?'Low sample':(p.tot>0&&b.eq[n-1]/b.eq[k-1]>1&&p.sharpe>0.5?'Consistent':'Unproven')})}
 out.sort((a,b)=>(isNaN(b.sharpe)?-9:b.sharpe)-(isNaN(a.sharpe)?-9:a.sharpe));
 const eq=rows.map(r=>o.cap*r.c/rows[0].c),p=perf(eq,rows,ppy);
 return{list:out,bh:{name:'Buy & hold (baseline)',tot:p.tot,cagr:p.cagr,sharpe:p.sharpe,mdd:p.mdd,oos:eq[n-1]/eq[k-1]-1,eq}}}
/* ---------- portfolio ---------- */
function parseWide(t){const L=t.replace(/^\uFEFF/,'').trim().split(/\r?\n/),sep=L[0].includes('\t')?'\t':(L[0].includes(';')&&!L[0].includes(','))?';':',';
 const H=L[0].split(sep).map(s=>s.trim().replace(/"/g,''));if(H.length<3)throw new Error('Need a Date column and at least 2 instrument columns.');
 const rows=[];for(let i=1;i<L.length;i++){const p=L[i].split(sep).map(s=>s.replace(/"/g,'').trim()),d=pDate(p[0]);if(isNaN(d))continue;rows.push([d.getTime(),...p.slice(1).map(v=>parseFloat(v.replace(/,/g,'')))])}
 rows.sort((a,b)=>a[0]-b[0]);const dates=[],px=H.slice(1).map(()=>[]);
 rows.forEach(r=>{if(dates.length&&dates[dates.length-1]===r[0])return;dates.push(r[0]);px.forEach((a,j)=>a.push(r[j+1]))});
 const keep=[],names=[],out=[];px.forEach((a,j)=>{const miss=a.filter(v=>!(v>0)).length;if(miss/a.length>0.2)return;let last=a.find(v=>v>0);out.push(a.map(v=>{if(v>0)last=v;return last}));names.push(H[j+1])});
 if(dates.length<60||out.length<2)throw new Error('Need 60+ dates and 2+ usable instruments; got '+dates.length+' dates, '+out.length+' instruments.');
 return{dates,names,px:out}}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),mv=(C,w)=>C.map(r=>dot(r,w)),norm=w=>{const s=sum(w);for(let i=0;i<w.length;i++)w[i]/=s;return w};
function capW(w,cap){w=w.slice();for(let k=0;k<60;k++){let ex=0,fr=0;w.forEach(x=>{if(x>cap)ex+=x-cap;else fr+=x});if(ex<1e-12)break;w=w.map(x=>x>cap?cap:x+ex*x/fr)}return norm(w)}
function opt(mu,C,mode,cap,rf){const n=mu.length;cap=Math.max(cap,1/n+1e-6);const sig=C.map((r,i)=>Math.sqrt(r[i]));
 if(mode==='equal')return Array(n).fill(1/n);
 if(mode==='riskparity'){let w=norm(sig.map(s=>1/s));for(let k=0;k<300;k++){const cw=mv(C,w),rc=w.map((x,i)=>x*cw[i]),t=sum(rc)/n;w=norm(w.map((x,i)=>x*Math.sqrt(t/rc[i])))}return capW(w,cap)}
 const sc=w=>{const v=dot(w,mv(C,w)),s=Math.sqrt(v);return mode==='minvar'?-v:mode==='maxsharpe'?(dot(w,mu)-rf)/s:dot(w,sig)/s},R=rng(7);let best=null,bs=-Infinity;
 for(let k=0;k<3000;k++){const p=1+3*R();let w=norm(Array.from({length:n},()=>Math.pow(-Math.log(R()+1e-12),p)));w=capW(w,cap);const s=sc(w);if(s>bs){bs=s;best=w}}
 let step=.1;for(let k=0;k<4000;k++){const i=Math.floor(R()*n),j=Math.floor(R()*n);if(i===j)continue;const d=Math.min(best[i],step*R()),w=best.slice();w[i]-=d;w[j]+=d;if(w[j]>cap+1e-9)continue;const s=sc(w);if(s>bs){bs=s;best=w}if(k%1000===999)step/=2}
 return best}
const METHODS=[['equal','Equal weight'],['minvar','Minimum variance'],['maxsharpe','Maximum Sharpe'],['riskparity','Risk parity'],['maxdiv','Maximum diversification']];
function portfolio(W,o){const bi=W.names.findIndex(x=>/nifty|nsei|benchmark|index/i.test(x)),use=W.names.map((_,i)=>i).filter(i=>i!==bi);
 if(use.length<2)throw new Error('Need at least 2 non-benchmark instruments.');
 const names=use.map(i=>W.names[i]),N=W.dates.length,gap=med(W.dates.slice(1).map((d,i)=>(d-W.dates[i])/864e5)),ppy=gap<=4?252:gap<=10?52:12;
 const ret=use.map(i=>W.px[i].slice(1).map((v,k)=>v/W.px[i][k]-1)),T=ret[0].length,mu=ret.map(r=>mean(r)*ppy),n=use.length;
 const C=ret.map((a,i)=>ret.map((b,j)=>{const ma=mean(a),mb=mean(b);let s=0;for(let k=0;k<T;k++)s+=(a[k]-ma)*(b[k]-mb);return s/(T-1)*ppy}));
 const sig=C.map((r,i)=>Math.sqrt(r[i])),corr=C.map((r,i)=>r.map((v,j)=>v/(sig[i]*sig[j])));
 const br=bi>=0?W.px[bi].slice(1).map((v,k)=>v/W.px[bi][k]-1):null;
 const methods=METHODS.map(([key,name])=>{const w=opt(mu,C,key,o.cap,o.rf),cw=mv(C,w),v=dot(w,cw),vol=Math.sqrt(v),r=dot(w,mu);
  const pr=Array.from({length:T},(_,k)=>sum(w.map((x,a)=>x*ret[a][k])));let e=1,pk=1,mdd=0;pr.forEach(x=>{e*=1+x;pk=Math.max(pk,e);mdd=Math.min(mdd,e/pk-1)});
  const s=[...pr].sort((a,b)=>a-b),h=Math.max(0,Math.floor(s.length*.05));let beta=null;
  if(br){const mb=mean(br),mp_=mean(pr);let c=0,vb=0;for(let k=0;k<T;k++){c+=(pr[k]-mp_)*(br[k]-mb);vb+=(br[k]-mb)**2}beta=c/vb}
  return{key,name,w,ret:r,vol,sharpe:(r-o.rf)/vol,mdd,var95:-s[h],cvar95:-mean(s.slice(0,h+1)),dr:dot(w,sig)/vol,effN:1/sum(w.map(x=>x*x)),rc:w.map((x,i)=>x*cw[i]/v),beta}});
 const R=rng(11),cloud=[];for(let k=0;k<2500;k++){const w=capW(norm(Array.from({length:n},()=>Math.pow(-Math.log(R()+1e-12),1+3*R()))),o.cap);cloud.push([Math.sqrt(dot(w,mv(C,w))),dot(w,mu)])}
 return{names,mu,sig,corr,methods,cloud,ppy,T,hasBench:bi>=0}}
/* ---------- forecast validation ---------- */
function solve(A,b){const n=b.length,M=A.map((r,i)=>[...r,b[i]]);for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;[M[i],M[p]]=[M[p],M[i]];if(Math.abs(M[i][i])<1e-12)return Array(n).fill(0);
 for(let r=0;r<n;r++){if(r===i)continue;const f=M[r][i]/M[i][i];for(let c=i;c<=n;c++)M[r][c]-=f*M[i][c]}}return M.map((r,i)=>r[n]/r[i])}
function forecast(rows,h,minTrain=250,refit=21){const c=rows.map(r=>r.c),n=c.length,lr=c.map((v,i)=>i?Math.log(v/c[i-1]):0);
 if(n<minTrain+h+60)throw new Error(`Need at least ${minTrain+h+60} rows for walk-forward validation; found ${n}.`);
 const F=t=>{let s5=0,s20=0;for(let k=0;k<20;k++){if(k<5)s5+=lr[t-k];s20+=lr[t-k]}return[lr[t],s5,s20,std(lr.slice(t-19,t+1))]},Y=t=>Math.log(c[t+h]/c[t]);
 let model=null;const fit=t=>{const X=[],y=[];for(let s=20;s<=t-h;s++){X.push(F(s));y.push(Y(s))}const m=[0,1,2,3].map(j=>mean(X.map(r=>r[j]))),sd=[0,1,2,3].map(j=>std(X.map(r=>r[j]))||1),my=mean(y),Z=X.map(r=>r.map((v,j)=>(v-m[j])/sd[j])),N=Z.length;
  const A=[0,1,2,3].map(i=>[0,1,2,3].map(j=>sum(Z.map(r=>r[i]*r[j]))+(i===j?N:0))),b=[0,1,2,3].map(i=>sum(Z.map((r,k)=>r[i]*(y[k]-my))));return{m,sd,my,beta:solve(A,b)}};
 const pred=(md,t)=>{const x=F(t);return{zero:0,drift:md.my,ridge:md.my+md.beta.reduce((s,bj,j)=>s+bj*(x[j]-md.m[j])/md.sd[j],0)}};
 const K=['zero','drift','ridge','ens'],P={zero:[],drift:[],ridge:[],ens:[]},A=[];
 for(let t=minTrain;t<n-h;t++){if((t-minTrain)%refit===0)model=fit(t);const p=pred(model,t);p.ens=(p.drift+p.ridge)/2;K.forEach(k=>P[k].push(p[k]));A.push(Y(t))}
 const stat=k=>{const e=A.map((y,i)=>y-P[k][i]),dirs=A.map((y,i)=>[P[k][i],y]).filter(([p])=>p!==0);
  return{mae:mean(e.map(Math.abs)),rmse:Math.sqrt(mean(e.map(x=>x*x))),dir:k==='zero'?null:dirs.filter(([p,y])=>Math.sign(p)===Math.sign(y)).length/dirs.length}};
 const stats={};K.forEach(k=>stats[k]=stat(k));const up=A.filter(y=>y>0).length/A.length;
 const fin=pred(fit(n-1),n-1);fin.ens=(fin.drift+fin.ridge)/2;
 const last=c[n-1],se=stats.ens.rmse;
 const fc=K.map(k=>({k,ret:fin[k],price:last*Math.exp(fin[k])}));
 return{stats,fc,last,lo:last*Math.exp(fin.ens-1.96*se),hi:last*Math.exp(fin.ens+1.96*se),nObs:A.length,up,h,
  beats:stats.ens.rmse<stats.zero.rmse*0.99&&stats.ens.dir>0.52}}
/* ---------- breadth, industries, screener ---------- */
const clean=s=>String(s||'').toUpperCase().replace(/\.(NS|BO)$/,'').trim();
function breadth(W){const o={n:0,a50:0,a200:0,adv:0,dec:0,hi:0};W.px.forEach((a,j)=>{if(/nifty|nsei|benchmark|index/i.test(W.names[j])||a.length<210)return;const L=a.length-1,s=k=>mean(a.slice(L-k+1));o.n++;
 if(a[L]>s(50))o.a50++;if(a[L]>s(200))o.a200++;if(a[L]>a[L-1])o.adv++;else if(a[L]<a[L-1])o.dec++;if(a[L]>=0.98*Math.max(...a.slice(L-251)))o.hi++});return o}
function techScore(a){if(!a||a.length<210)return null;const L=a.length-1;return avg([mp(a[L]/a[L-126]-1,-.1,.4),a[L]>mean(a.slice(L-199))?100:0])}
function sectorMomentum(W,fund){if(!W)return{};const by={};fund.forEach(f=>{const j=W.names.findIndex(x=>clean(x)===clean(f.ticker));if(j>=0&&W.px[j].length>130)(by[f.sector]=by[f.sector]||[]).push(W.px[j])});
 const rt=(a,k)=>a[a.length-1]/a[a.length-1-k]-1,all=Object.values(by).flat(),u3=all.length?mean(all.map(a=>rt(a,63))):0,out={};
 for(const s in by){const A=by[s];out[s]={rs3:mean(A.map(a=>rt(a,63)))-u3,r6:mean(A.map(a=>rt(a,126))),b50:A.filter(a=>a[a.length-1]>mean(a.slice(-50))).length/A.length}}return out}
function industries(fund,mom){const by={};fund.forEach(f=>{if(f.sector)(by[f.sector]=by[f.sector]||[]).push(f)});const m=(A,k)=>{const v=A.map(x=>x[k]).filter(x=>x!==null&&!isNaN(x));return v.length?med(v):null};
 const rows=Object.entries(by).map(([sector,A])=>{const rg=m(A,'rg'),eg=m(A,'eg'),roe=m(A,'roe'),pe=m(A,'pe'),de=m(A,'de'),moat=m(A,'moat');
  const parts=[{n:'Growth',w:20,s:avg([mp(rg,0,25),mp(eg,0,25)])},{n:'Profitability',w:15,s:mp(roe,5,30)},{n:'Competitive advantage',w:15,s:moat===null?null:moat*10},{n:'Valuation',w:10,s:pe===null?null:mp(40-pe,0,28)},{n:'Balance sheet',w:5,s:de===null?null:mp(2-de,0,2)},
   {n:'Demand outlook',w:15,s:null},{n:'Policy & regulation',w:10,s:null},{n:'Earnings visibility',w:5,s:null},{n:'Global competitiveness',w:5,s:null}];
  const av=parts.filter(p=>p.s!==null),W=sum(av.map(p=>p.w)),score=av.length?sum(av.map(p=>p.s*p.w))/W:null,mo=mom[sector];
  let status='No price data';if(mo)status=mo.b50<.35||mo.rs3<-.05?'Weak':(mo.rs3>.03&&mo.b50>.6)?'Strongly improving':mo.rs3>0?'Improving':mo.rs3>-.02?'Stable':'Deteriorating';
  return{sector,n:A.length,rg,eg,roe,pe,de,score,used:W,status,rs3:mo?mo.rs3:null,b50:mo?mo.b50:null,r6:mo?mo.r6:null}}).filter(r=>r.score!==null).sort((a,b)=>b.score-a.score);return rows}
function autoDCF(f){const g=avg([f.rg,f.eg]);if(!(f.fcf>0&&f.shares>0&&f.price>0)||g===null)return null;const gg=clamp(g/100,.04,.15),S=Q.scenarios({fcf:f.fcf,g:gg,wacc:.12,tg:.04,net:f.netdebt||0,sh:f.shares});
 return S.base?{bear:S.bear&&S.bear.ps,base:S.base.ps,bull:S.bull&&S.bull.ps,mos:S.base.ps/f.price-1,g:gg}:null}
function screen(fund,ind,W){const sm={};fund.forEach(f=>{if(f.pe>0)(sm[f.sector]=sm[f.sector]||[]).push(f.pe)});const im={};ind.forEach(r=>im[r.sector]=r.score);
 return fund.map(f=>{const j=W?W.names.findIndex(x=>clean(x)===clean(f.ticker)):-1,tech=f.r6!=null?avg([mp(f.r6,-10,40),f.s200==null?null:(f.s200>0?100:0)]):(j>=0?techScore(W.px[j]):null),spe=sm[f.sector]?med(sm[f.sector]):null;
  const sc=Q.stockScore({moat:f.moat,ind:im[f.sector]??null,rg:f.rg,eg:f.eg,roe:f.roe,roce:f.roce,de:f.de,ocf:f.ocf,np:f.np,capex:f.capex,gov:f.gov,pledge:f.pledge,pe:f.pe,spe,tech}),iv=autoDCF(f);
  const ccr=f.ocf!=null&&f.np>0?f.ocf/f.np:null,chk=[[f.roce??f.roe,v=>v>=18],[f.de,v=>v<=.5],[f.rg,v=>v>=10],[ccr,v=>v>=.8],[f.gov,v=>v<=2]].filter(([v])=>v!==null&&v!==undefined&&!isNaN(v));
  const quality=chk.length>=3&&chk.every(([v,t])=>t(v)),under=f.pe>0&&spe&&f.pe<.85*spe&&(ccr===null||ccr>=.8)&&(f.de==null||f.de<=1)&&iv&&iv.mos>0;
  const trap=f.pe>0&&spe&&f.pe<.7*spe&&((ccr!==null&&ccr<.6)||f.eg<0||f.de>1.5);
  return{...f,spe,tech,score:sc.error?null:sc.total,band:sc.band,flags:sc.flags||[],parts:sc.parts,covered:sc.covered,ccr,iv,quality,under,trap,checks:chk.length,ind:im[f.sector]??null}}).filter(r=>r.score!==null).sort((a,b)=>b.score-a.score)}
function parseFund(t){const L=t.replace(/^\uFEFF/,'').trim().split(/\r?\n/),sep=L[0].includes('\t')?'\t':',',H=L[0].split(sep).map(s=>s.trim().toLowerCase().replace(/"/g,''));
 if(!H.includes('ticker'))throw new Error('Fundamentals CSV needs a "ticker" column.');
 const numK=['mcap','rg','eg','roe','roce','de','pe','ocf','np','capex','fcf','shares','netdebt','price','chg','moat','gov','pledge','r1','r3','r6','r12','s50','s200','vol','dd','hi','lo','rsi'];
 return L.slice(1).map(l=>{const p=l.split(sep).map(s=>s.replace(/"/g,'').trim()),o={};H.forEach((h,i)=>o[h]=p[i]);numK.forEach(k=>{const v=parseFloat(o[k]);o[k]=isNaN(v)?null:v});o.sector=o.sector||'Unclassified';o.name=o.name||o.ticker;return o}).filter(o=>o.ticker)}
function demoUniverse(){const sec=[['Information Technology',.18,.28,22,.05],['Banks',.12,.14,14,.9],['Pharma',.14,.17,28,.15],['Autos',.1,.15,20,.3]],W={dates:[],names:[],px:[]},fund=[],R=rng(5);
 let k=0;sec.forEach(([s,rg,roe,pe,de],si)=>{for(let j=0;j<4;j++){k++;const rows=Q.demo(100+k),nm=`DEMO${k}`;if(!W.dates.length)W.dates=rows.map(r=>r.t);W.names.push(nm);W.px.push(rows.map(r=>r.c));
  const J=()=>.7+.6*R();fund.push({ticker:nm,name:`Demo ${s} ${j+1}`,sector:s,mcap:1e11*J()*10,rg:rg*100*J(),eg:rg*100*J()*1.1,roe:roe*100*J(),roce:roe*100*J()*1.1,de:de*J(),pe:pe*J(),ocf:100*J(),np:90*J(),capex:30*J(),fcf:70*J(),shares:10,netdebt:20,price:rows[rows.length-1].c/10,moat:3+6*R(),gov:1+Math.floor(R()*3),pledge:R()*10})}});
 W.names.push('DEMO-NIFTY');W.px.push(Q.demo(7).map(r=>r.c));return{W,fund,idx:Q.demo(7)}}

function outcomes(px){const n=px.length,h=n>=300?126:63;if(n<h+60)return null;const r=[];for(let i=0;i+h<n;i++)r.push(px[i+h]/px[i]-1);const s=[...r].sort((a,b)=>a-b),q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))];
 return{h,n:r.length,p10:q(.1),p50:q(.5),p90:q(.9),worst:s[0],best:s[s.length-1],pos:r.filter(x=>x>0).length/r.length}}
function report(r,all){const has=v=>v!=null&&!isNaN(v),f1=v=>(+v).toFixed(1),same=all.filter(x=>x.sector===r.sector),peers=same.filter(x=>x.ticker!==r.ticker),M={};
 ['rg','eg','roe','roce','de','pe','ccr','r12','vol'].forEach(k=>{const v=peers.map(x=>x[k]).filter(has);M[k]=v.length>=3?med(v):null});
 const vs=(k,u='%')=>M[k]!=null?` (sector median ${f1(M[k])}${u})`:'',S=[],W=[];
 if(has(r.rg)){if(r.rg>=15)S.push(`Revenue growing ${f1(r.rg)}% year on year${vs('rg')}`);else if(r.rg<0)W.push(`Revenue shrinking ${f1(r.rg)}% year on year${vs('rg')}`);else if(M.rg!=null&&r.rg<M.rg-5)W.push(`Revenue growth of ${f1(r.rg)}% trails peers${vs('rg')}`)}
 if(has(r.eg)){if(r.eg>=15)S.push(`Earnings growing ${f1(r.eg)}% year on year${vs('eg')}`);else if(r.eg<0)W.push(`Earnings falling ${f1(r.eg)}% year on year${vs('eg')}`)}
 if(has(r.roe)){if(r.roe>=18)S.push(`High return on equity ${f1(r.roe)}%${vs('roe')}`);else if(r.roe<8)W.push(`Low return on equity ${f1(r.roe)}%${vs('roe')}`)}
 if(has(r.roce)){if(r.roce>=18)S.push(`High return on capital employed ${f1(r.roce)}%`);else if(r.roce<8)W.push(`Low return on capital employed ${f1(r.roce)}%`)}
 if(has(r.de)){if(r.de<=0.3)S.push(`Low debt: debt-to-equity ${r.de.toFixed(2)}${vs('de','')}`);else if(r.de>1)W.push(`High debt: debt-to-equity ${r.de.toFixed(2)}${vs('de','')}`)}
 if(has(r.ccr)){if(r.ccr>=1)S.push(`Profits are backed by cash: operating cash flow is ${r.ccr.toFixed(2)}x net profit`);else if(r.ccr<0.6)W.push(`Profits not backed by cash: operating cash flow is only ${r.ccr.toFixed(2)}x net profit`)}
 if(has(r.np)&&r.np<=0)W.push('Currently not profitable, so earnings multiples do not apply');
 else if(has(r.pe)&&r.pe>0&&M.pe!=null){if(r.pe<0.8*M.pe)S.push(`Cheaper than sector peers: P/E ${f1(r.pe)} vs median ${f1(M.pe)}`);else if(r.pe>1.3*M.pe)W.push(`More expensive than sector peers: P/E ${f1(r.pe)} vs median ${f1(M.pe)}`)}
 if(r.iv){if(r.iv.mos>=0.2)S.push(`Trades ${f1(r.iv.mos*100)}% below the rough base-case DCF value`);else if(r.iv.mos<=-0.2)W.push(`Trades ${f1(-r.iv.mos*100)}% above the rough base-case DCF value`)}
 if(has(r.r12)){if(r.r12>=20&&r.s200>0)S.push(`Strong price trend: ${f1(r.r12)}% over 12 months and above its 200-day average`);else if(r.r12<=-15||r.s200<-10)W.push(`Weak price trend: ${f1(r.r12)}% over 12 months, ${has(r.s200)?f1(r.s200)+'% vs 200-day average':''}`)}
 if(has(r.dd)&&r.dd<=-40)W.push(`Fell as much as ${f1(-r.dd)}% from a peak within the last two years`);
 if(has(r.hi)&&r.hi<=-30)W.push(`${f1(-r.hi)}% below its 52-week high`);
 if(has(r.vol)&&r.vol>=50)W.push(`Very volatile: about ${f1(r.vol)}% annualised`);
 if(has(r.mcap)&&r.mcap<5e9)W.push('Very small company (market cap below about ₹500 Cr): thin trading and limited disclosure are real risks');
 if(has(r.moat)){if(r.moat>=7)S.push(`Strong competitive-advantage score ${f1(r.moat)}/10 (analyst input)`);else if(r.moat<=3)W.push(`Weak competitive-advantage score ${f1(r.moat)}/10 (analyst input)`)}
 if(r.gov===1)S.push('Low governance risk rating (analyst input)');if(r.gov>=3)W.push('Elevated governance risk rating (analyst input)');
 if(has(r.pledge)&&r.pledge>=25)W.push(`Promoters have pledged ${f1(r.pledge)}% of their shares`);
 const gaps=[['roce','ROCE'],['moat','competitive-advantage (moat) score'],['gov','governance rating'],['pledge','promoter pledge'],['fcf','free cash flow'],['pe','P/E']].filter(([k])=>!has(r[k])).map(x=>x[1]);
 const mon=['Next quarterly results: does revenue growth hold near '+(has(r.rg)?f1(r.rg)+'%':'its recent pace')+' and do margins stay stable?'];
 if(!has(r.ccr)||r.ccr<0.8)mon.push('Operating cash flow versus reported profit (cash conversion)');
 if(!has(r.de)||r.de>0.5)mon.push('Interest cover and when the debt falls due');
 if(!has(r.pledge)||r.pledge>10||!has(r.gov))mon.push('Promoter pledge, auditor remarks, related-party transactions and regulatory notices in exchange filings');
 if(has(r.pe)&&M.pe!=null&&r.pe>M.pe)mon.push('Whether earnings growth justifies the premium valuation to peers');
 mon.push('Sector news that moves every company in this industry together');mon.push('Any new results or filings that change the growth, margin or debt figures used in this report');
 return{S,W,M,rank:[...same].sort((a,b)=>b.score-a.score).findIndex(x=>x.ticker===r.ticker)+1,nSector:same.length,gaps,mon}}
const API={outcomes,report,btSig,strategies,runLab,parseWide,opt,portfolio,forecast,breadth,sectorMomentum,industries,screen,parseFund,demoUniverse,autoDCF,METHODS,capW};
if(typeof module!=='undefined')module.exports=API;else root.L=API;
})(typeof window!=='undefined'?window:this);
