// Grows the tree behind the Setup section and saves it as assets/brain.bin.
//   node tools/grow-brain.mjs
// The brain (seen from the side, facing left) is drawn first, as an outline (O),
// folds (S), a brainstem and the six main limbs. Then the space inside is filled
// with points and one tree is grown through all of them, out from the limbs.
// Running along a fold or the outline is cheap, so that is where branches go.
// The same seed always grows the same brain.
import { writeFileSync } from 'node:fs';
let seed=7; const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const R=(a,b)=>a+(b-a)*rnd();
const parse=s=>s.trim().split(/\s+/).map(p=>p.split(',').map(Number));
const spline=(P,step=6)=>{const o=[];for(let i=0;i<P.length-1;i++){const a=P[Math.max(0,i-1)],b=P[i],c=P[i+1],d=P[Math.min(P.length-1,i+2)];const n=Math.max(2,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/2));for(let k=0;k<n;k++){const t=k/n,t2=t*t,t3=t2*t;o.push([0,1].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3)))}}o.push(P.at(-1));
  const r=[o[0]];let acc=0;for(let i=1;i<o.length;i++){acc+=Math.hypot(o[i][0]-o[i-1][0],o[i][1]-o[i-1][1]);if(acc>=step){r.push(o[i]);acc=0}}if(acc>step*.5)r.push(o.at(-1));return r};
const wob=(L,amp,len,ph,ends=1)=>L.map((q,i)=>{const a=L[Math.max(0,i-1)],b=L[Math.min(L.length-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/d,(b[0]-a[0])/d],s=i*6/len*6.283+ph,e=ends?Math.min(1,i/5,(L.length-1-i)/5):1,v=amp*e*(Math.sin(s)*.75+Math.sin(s*1.73+ph*2)*.45);return[q[0]+n[0]*v,q[1]+n[1]*v]});
const soft=(L,n=3)=>{for(let k=0;k<n;k++)L=L.map((q,i)=>i&&i<L.length-1?[0,1].map(j=>q[j]*.5+(L[i-1][j]+L[i+1][j])*.25):q);return L};
const O={ // outline, by the part of the tree that draws it
 F:'316,456 268,474 214,482 158,472 116,446 90,406 82,356 90,300 112,245 149,193 200,147 262,110 330,83 400,67 470,59 541,59',
 P:'541,59 604,65 668,81 726,105 784,141',
 V:'784,141 830,182 868,232 893,290 905,350 901,406 880,450 848,480 806,497 764,506 720,512',
 T:'720,512 670,533 610,559 545,581 480,593 415,593 355,581 304,556 271,522 261,488 280,464 316,456',
 C:'648,590 676,560 720,542 772,532 824,526 868,516 896,536 901,576 884,620 848,660 797,688 742,696 692,682 657,652 643,618 648,590'};
const S={ // folds
 sylvian:'316,456 370,443 425,428 478,407 528,381 580,357 625,331 657,300 668,262',
 sylA:'384,440 380,412 362,392', sylB:'436,424 436,396 424,374',
 central:'545,64 538,102 556,142 536,184 548,224 520,264 514,306 488,346 474,382',
 pre:'462,98 474,138 450,178 460,218 432,258 428,300 402,336 392,360',
 sf:'452,152 408,134 360,152 312,146 266,178 222,190 184,228',
 sf2:'350,86 338,112 300,118', mf:'412,206 366,222 316,204 268,232 222,238 178,280 150,286',
 inf:'424,290 380,272 336,290 290,268 246,296 204,300 166,342 128,346',
 orb:'352,378 304,352 258,376 210,360 166,394 130,392', orb2:'330,428 286,410 240,430 196,420',
 post:'628,82 624,122 644,162 620,202 632,242 602,282 588,322',
 ips:'634,206 676,192 718,222 762,212 800,248 838,240', sp:'694,98 704,138 742,152 748,188',
 ang:'700,262 742,282 734,326 694,342 658,372', po:'776,146 794,186 782,224', 
 fr1:'500,84 508,124 494,164 504,206 484,250 474,290', pa1:'584,86 590,132 578,176 586,226 566,262 552,310', fr2:'118,262 152,262 176,238 204,246', fr3:'112,318 142,322 160,306', pa2:'664,240 684,262 672,300 690,318', oc4:'846,206 832,242 850,276', oc5:'790,470 826,462 846,474', te1:'600,470 640,448 680,428', te2:'350,456 392,466 440,456 484,436 530,412', te3:'300,540 336,560 380,568 430,570 480,566', occ1:'890,300 852,290 818,312 778,300', occ2:'900,372 860,350 826,372 788,356 752,380', occ3:'870,452 836,420 798,436 758,418 722,438',
 sts:'300,512 352,494 408,498 462,474 518,462 574,432 630,412 680,392 716,388', its:'326,548 388,546 444,552 500,530 558,518 616,490 664,474 700,470',
 its2:'420,520 452,512 486,502', fus:'520,566 560,548 604,536 640,514',
};
// the little brain at the back: folds fanning out from the AWS neuron
const TOP=spline(parse('664,600 690,566 730,551 776,542 826,536 866,527 890,540')),BOT=spline(parse('664,600 672,634 700,664 744,683 794,676 838,650 872,612'));for(let n=0;n<11;n++){const u=n/10,P=[];for(let k=0;k<=8;k++){const t=k/8,a=TOP[Math.round(t*(TOP.length-1))],b=BOT[Math.round(t*(BOT.length-1))];P.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u].join())}S['cb'+n]=P.slice(n%2?1:0,n%3===1?8:9).join(' ')}
const stem=['606,868 594,836 591,780 586,730 576,696 561,668 549,638 550,606 560,580', '606,868 598,836 596,780 593,730 585,696 573,668 564,638 565,606 573,578', '606,868 602,836 602,780 600,730 594,696 586,668 579,638 580,606 587,572', '606,868 606,836 608,780 607,730 604,696 598,668 594,638 596,606 600,578', '606,868 611,836 613,780 614,730 613,696 610,668 609,638 611,606 613,565', '606,868 615,836 618,780 621,730 622,696 623,668 624,638 626,606 627,563', '606,868 619,836 624,780 628,730 631,696 635,668 639,638 641,606 640,550'];
// limbs: each grows out of the step before it in the workflow
const limbs=[
 {r:0,p:'606,868 607,820 604,772 597,724 590,676 588,628 584,580 574,532 570,486'},
 {r:1,p:'570,486 556,446 526,410 484,388 446,352 398,338 352,312 304,306 262,268'},
 {r:2,p:'562,460 570,418 564,378 576,340 572,298 590,262 594,224 622,176'},
 {r:3,p:'568,402 548,430 518,446 490,474 452,482 428,508 396,524'},
 {r:4,p:'574,312 606,296 642,306 672,326 712,322 744,336 786,328 828,336'},
 {r:5,p:'730,330 752,364 744,404 730,440 742,484 728,520 708,552 664,600'}];
const inside=(q,poly)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const[a,b]=poly[i],[d,e]=poly[j];if((b>q[1])!==(e>q[1])&&q[0]<(d-a)*(q[1]-b)/(e-b)+a)c=!c}return c};
let run=0;const out=Object.fromEntries(['F','P','V','T','C'].map(k=>{const L=spline(parse(O[k]));if(k==='C')return[k,wob(L,1.2,60,2)];
 return[k,L.map((q,i)=>{run+=6;const u=run/76+.22*Math.sin(run/131),c=Math.abs(Math.sin(u*3.1416)),v=4.5*c-9*Math.pow(1-c,4),e=k==='T'&&i>L.length-7?(L.length-1-i)/6:1,a=L[Math.max(0,i-1)],b=L[Math.min(L.length-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[q[0]+(b[1]-a[1])/d*v*e,q[1]-(b[0]-a[0])/d*v*e]})]}));
const cere=[...out.F,...out.P,...out.V,...out.T], cb=out.C, st=[...spline(parse(stem[0])),...spline(parse(stem.at(-1))).reverse()];
const SY=spline(parse(S.sylvian)), CE=spline(parse(S.central));
const yAt=(L,x)=>{let b=null,d=1e9;for(const p of L)if(Math.abs(p[0]-x)<d){d=Math.abs(p[0]-x);b=p[1]}return b}, xAt=(L,y)=>{let b=null,d=1e9;for(const p of L)if(Math.abs(p[1]-y)<d){d=Math.abs(p[1]-y);b=p[0]}return b};
const region=q=>{const[x,y]=q;if(inside(q,cb))return 5;if(!inside(q,cere))return inside(q,st)?0:-1;
 const back=690+(y<330?(330-y)*.5:-(y-330)*.02); if(x>back+30&&y>120&&!(y<200&&x<770))return 4;
 if(x<=668&&y>yAt(SY,x))return 3; if(x>668&&y>380)return x>716?4:3; if(y<385&&x<xAt(CE,y))return 1; if(x<474)return 1; return 2};
// points
const pts=[],cell=new Map(),key=(x,y)=>((x/20)|0)+','+((y/20)|0);
const add=(x,y,o)=>{const p={x,y,i:pts.length,...o};pts.push(p);const k=key(x,y);(cell.get(k)||cell.set(k,[]).get(k)).push(p);return p};
const near=(x,y,r)=>{const o=[];const n=Math.ceil(r/20);const cx=(x/20)|0,cy=(y/20)|0;for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const p of cell.get((cx+i)+','+(cy+j))||[]){const d=Math.hypot(p.x-x,p.y-y);if(d<r)o.push([d,p])}return o};
const barriers=[],links=[];
const line=(L,o)=>{let prev=null;for(const q of L){const p=add(q[0],q[1],{...o});if(prev){links.push([prev,p]);if(o.fold)barriers.push([prev,p])}prev=p}};
// limbs first, joined at their forks
const limbPts=[];limbs.forEach((l,k)=>{const L=spline(parse(l.p),7);const arr=[];L.forEach((q,i)=>{if(k&&i===0){let b=null,d=1e9;for(const p of limbPts.flat()){const e=Math.hypot(p.x-q[0],p.y-q[1]);if(e<d){d=e;b=p}}arr.push(b);return}arr.push(add(q[0],q[1],{limb:k,r:l.r,s:i/(L.length-1)}))});limbPts.push(arr)});
const rr={F:1,P:2,V:4,T:3,C:5};
for(const k in out)line(out[k],{fold:1,edge:1,r:rr[k]});
let fi=0;for(const k in S){fi++;const L=k.startsWith('cb')?wob(spline(parse(S[k])),1.4,46,fi):soft(wob(spline(parse(S[k])),k==='sylvian'?3:5.6,k==='sylvian'?70:56,fi*1.7));const r=k.startsWith('cb')?5:null;let run=[];let cur=null;for(const q of L){let g=r??region(q);if(g<0)g=cur??1;if(k==='sylvian')g=q[0]<560?1:2;if(k==='central')g=1;if(cur!==null&&g!==cur){line(run,{fold:1,r:cur});run=[]}cur=g;run.push(q)}line(run,{fold:1,r:cur})}
const root=limbPts[0][0];stem.forEach((s,i)=>{const k=pts.length;line(spline(parse(s)),{fold:1,stem:1,r:0,edge:i===0||i===stem.length-1});links.push([root,pts[k]])});
// fill
for(let t=0;t<90000;t++){const x=R(70,915),y=R(50,800);const g=region([x,y]);if(g<0)continue;if(g===0)continue;const rad=g===5?9:10.5;let ok=true;for(const[d,p]of near(x,y,rad)){if(d<(p.fold?8.5:p.limb!==undefined?8:rad)){ok=false;break}}if(ok)add(x,y,{r:g})}
// neighbours that do not cross a fold
const bc=new Map();for(const b of barriers){const k=key((b[0].x+b[1].x)/2,(b[0].y+b[1].y)/2);(bc.get(k)||bc.set(k,[]).get(k)).push(b)}
const cr=(a,b,c,d)=>{const o=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0};
const blocked=(a,b)=>{const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,cx=(mx/20)|0,cy=(my/20)|0;for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(const s of bc.get((cx+i)+','+(cy+j))||[]){if(s[0]===a||s[1]===a||s[0]===b||s[1]===b)continue;if(cr(a,b,s[0],s[1]))return true}return false};
const adj=pts.map(()=>[]);
const cheap=new Set();for(const[a,b]of links){adj[a.i].push([b,.08]);adj[b.i].push([a,.08]);cheap.add(a.i+'_'+b.i).add(b.i+'_'+a.i)}
for(const p of pts)for(const[d,q]of near(p.x,p.y,26)){if(q.i<=p.i||cheap.has(p.i+'_'+q.i))continue;if(p.fold&&q.fold&&d>14)continue;if(blocked(p,q))continue;const m=R(.7,1.9)*(p.fold||q.fold?2.6:1);adj[p.i].push([q,m]);adj[q.i].push([p,m])}
// tree: limbs are given, the rest grows out from them region by region
const par=pts.map(()=>null),dist=pts.map(()=>Infinity),done=pts.map(()=>false);
limbPts[0].forEach(p=>{done[p.i]=true;dist[p.i]=60});done[limbPts[0][0].i]=false;
limbPts.forEach((L)=>{for(let i=1;i<L.length;i++)par[L[i].i]=L[i-1]});
const cc=pts.map(()=>0);const heap=[];const push=(k,p,f,z)=>{heap.push([k,p,f,z]);let i=heap.length-1;while(i){const j=(i-1)>>1;if(heap[j][0]<=heap[i][0])break;[heap[i],heap[j]]=[heap[j],heap[i]];i=j}};const pop=()=>{const t=heap[0],e=heap.pop();if(heap.length){heap[0]=e;let i=0;for(;;){let a=2*i+1;if(a>=heap.length)break;if(a+1<heap.length&&heap[a+1][0]<heap[a][0])a++;if(heap[a][0]>=heap[i][0])break;[heap[i],heap[a]]=[heap[a],heap[i]];i=a}}return t};
limbPts.forEach((L,k)=>L.forEach((p,i)=>{if(k&&i===0)return;const q=i/(L.length-1);if(k===0&&i)return;push(k===0?0:(1-q)*90,p,null)}));
while(heap.length){const[k,p,f,z]=pop();if(done[p.i])continue;if(f&&!z&&!p.fold&&cc[f.i]>=(f.fold?1:2)){push(k+7*cc[f.i],p,f,1);continue}if(f)cc[f.i]++;done[p.i]=true;if(f){par[p.i]=f}dist[p.i]=f?dist[f.i]+Math.hypot(p.x-f.x,p.y-f.y)*(cheap.has(p.i+'_'+f.i)?.5:1):k;
 for(const[q,m]of adj[p.i]){if(done[q.i]||q.limb!==undefined||q.r!==p.r||(p.edge&&!p.stem&&!q.edge))continue;const l=Math.hypot(p.x-q.x,p.y-q.y);push(.3*dist[p.i]+l*m,q,p)}}
// smooth the twigs
const kids=pts.map(()=>[]);for(const p of pts)if(par[p.i])kids[par[p.i].i].push(p);
for(let n=0;n<7;n++){const nx=pts.map(p=>{if(p.fold||p.limb!==undefined||!par[p.i]||!kids[p.i].length)return null;const a=par[p.i],k=kids[p.i];const mx=k.reduce((s,q)=>s+q.x,0)/k.length,my=k.reduce((s,q)=>s+q.y,0)/k.length;return[p.x*.5+(a.x+mx)*.25,p.y*.5+(a.y+my)*.25]});nx.forEach((v,i)=>{if(v){pts[i].x=v[0];pts[i].y=v[1]}})}
for(const p of pts)if(done[p.i]&&!p.fold&&p.limb===undefined&&!kids[p.i].length&&par[p.i]?.fold&&rnd()<.8){done[p.i]=false;kids[par[p.i].i]=kids[par[p.i].i].filter(q=>q!==p)}
const meet=links.filter(([a,b])=>done[a.i]&&done[b.i]&&par[a.i]!==b&&par[b.i]!==a&&a!==root&&b!==root);
// thickness from how much hangs off each branch
const w=pts.map(()=>1);
const order=[];const stack=[limbPts[0][0]];while(stack.length){const p=stack.pop();order.push(p);stack.push(...kids[p.i])}
for(let i=order.length-1;i>=0;i--){const p=order[i];if(par[p.i])w[par[p.i].i]+=w[p.i]}
const lo={},hi={};for(const p of order)if(p.edge&&!p.stem){lo[p.r]=Math.min(lo[p.r]??1e9,dist[p.i]);hi[p.r]=Math.max(hi[p.r]??0,dist[p.i])}
const maxd=[0,0,0,0,0,0];for(const p of order)if(p.limb===undefined&&!(p.edge&&!p.stem))maxd[p.r]=Math.max(maxd[p.r],dist[p.i]);
const L=[];for(const p of order){const main=p.limb!==undefined;const t=p.edge&&!p.stem?.9*(dist[p.i]-lo[p.r])/(hi[p.r]-lo[p.r]):main?p.s*.4:.34+.66*dist[p.i]/maxd[p.r];
 const back=p.limb===3?Math.min(1,Math.max(0,(Math.min(...limbPts[1].map(q=>Math.hypot(q.x-p.x,q.y-p.y)))-6)/9)):1;
 let rad=main?(p.limb===0?3.2-1*p.s:[0,2.1,2.0,1.45,1.6,1.4][p.limb]*(1-.55*p.s)):Math.min(1.5,.36*Math.pow(w[p.i],.3));if(p.fold)rad=p.stem?.95:p.edge?1.3:Math.min(1.5,.42+.15*Math.log2(w[p.i]));
 const b=main?back:p.edge?.97:p.fold?Math.min(.86,.6+.04*Math.log2(w[p.i])):Math.min(.8,.3+.1*Math.log2(w[p.i]));
 L.push({x:p.x,y:p.y,r:p.edge&&!p.stem?6:p.r,p:par[p.i]?order.indexOf(par[p.i]):-1,t,rad,b,leaf:kids[p.i].length===0,fork:kids[p.i].length>2,fold:!!p.fold,limb:main,stem:!!p.stem})}
// loose ends of the outline and folds, joined up
const at=new Map(order.map((p,i)=>[p,i]));for(const[a,b]of meet){const i=at.get(a),j=at.get(b);if(i===undefined||j===undefined)continue;const A=L[i],B=L[j],[p,q]=A.t<=B.t?[i,B]:[j,A];L.push({...q,p,t:Math.min(1,Math.max(A.t,B.t)+.01),r:q.r,leaf:false,fork:false,join:true})}
// fine links between neighbours, for the look of a network
const spots=order.filter(p=>!p.fold&&p.limb===undefined&&(kids[p.i].length!==1||p.i%3===0));const web=[],seen=new Set();
for(const p of spots){const c=spots.filter(q=>q!==p&&q.r===p.r&&Math.hypot(p.x-q.x,p.y-q.y)<34&&par[p.i]!==q&&par[q.i]!==p&&!blocked(p,q)).sort((a,b)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(p.x-b.x,p.y-b.y)).slice(0,2);for(const q of c){const k=[p.i,q.i].sort().join();if(seen.has(k))continue;seen.add(k);web.push([at.get(p),at.get(q)])}}
// two thin strands wound round each limb
limbPts.forEach((A,k)=>{for(const ph of [0,2.4]){let prev=-1;A.forEach((p,i)=>{const a=A[Math.max(0,i-1)],b=A[Math.min(A.length-1,i+1)],d=Math.hypot(b.x-a.x,b.y-a.y)||1,u=i/(A.length-1),v=Math.sin(u*Math.PI)**.6*(k?5.5:4)*Math.sin(i*.42+ph),n=L[at.get(p)];const m={...n,x:p.x-(b.y-a.y)/d*v,y:p.y+(b.x-a.x)/d*v,r:k,t:u*.4+.01,rad:.75-.3*u,b:.55*(i>1&&k===3?n.b:1),limb:true,strand:true,leaf:false,fork:false,p:i?prev:at.get(p)};L.push(m);prev=L.length-1})}});
for(const n of L){n.x=+n.x.toFixed(1);n.y=+n.y.toFixed(1);n.t=+n.t.toFixed(4);n.rad=+n.rad.toFixed(2);n.b=+n.b.toFixed(2)}
// Twelve bytes a point (brain.js unpacks them): x, y, the point it grows from, when, how thick, how bright, what it is. Then the links.
const file=Buffer.alloc(4+L.length*12+web.length*4);
file.writeUInt16LE(L.length,0);file.writeUInt16LE(web.length,2);
L.forEach((n,i)=>{
  const o=4+i*12;
  [Math.round(n.x*10),Math.round(n.y*10),n.p<0?65535:n.p,Math.round(Math.min(1,n.t)*65535)].forEach((v,k)=>file.writeUInt16LE(v,o+k*2));
  file[o+8]=Math.round(n.rad*50);file[o+9]=Math.round(n.b*255);
  file[o+10]=n.r|(n.leaf?8:0)|(n.fork?16:0)|(n.fold?32:0)|(n.limb?64:0)|(n.stem?128:0);
  file[o+11]=(n.join?1:0)|(n.strand?2:0);
});
web.forEach(([a,b],i)=>{const o=4+L.length*12+i*4;file.writeUInt16LE(a,o);file.writeUInt16LE(b,o+2)});
writeFileSync(new URL('../assets/brain.bin',import.meta.url),file);
console.log(L.length,'points,',web.length,'links,',file.length,'bytes');
