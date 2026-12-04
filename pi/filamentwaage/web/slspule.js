/* Filamentspule aus SchichtLohn (app/index.html), übernommen für die Waage – gleiche Zeichnung wie im SL-Lager.
   Erzeugt mit tools/slspule_uebernehmen.py, nicht von Hand ändern. */
(() => {
const S = { get cfg() { return window.SL_SPULE_CFG || {}; } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function leerspuleArt(n) { n = String(n || "").toLowerCase(); return /polymaker|panchroma|pappe/.test(n) ? "pappe" : /bambu/.test(n) ? (/ht|grau|dunkel/.test(n) ? "bambu_dunkel" : ((S.cfg || {}).spuleBambu || "bambu_weiss")) : /marswork/.test(n) ? "marswork" : /sunlu/.test(n) ? "lochplatte" : /tinmorry/.test(n) ? "schlitz" : /filaxix/.test(n) ? "zweifarbig" : ""; }
const FXDEFS=`<linearGradient id="lgFxSilk" x1="0" y1="0" x2="1" y2="1"><stop offset=".22" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity=".62"/><stop offset=".5" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#fff" stop-opacity=".45"/><stop offset=".78" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="lgFxMetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".3" stop-color="#000" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset=".75" stop-color="#000" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient>
<pattern id="lgFxCf" width="2.8" height="2.8" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M.1 .5h1.1M1.3 1.75h.8" stroke="#000" stroke-opacity=".26" stroke-width=".3"/><path d="M.6 1.15h.6" stroke="#fff" stroke-opacity=".1" stroke-width=".25"/></pattern>
<pattern id="lgFxGf" width="2.8" height="2.8" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)"><path d="M.1 .5h1.1M1.3 1.75h.8" stroke="#fff" stroke-opacity=".3" stroke-width=".26"/><path d="M.6 1.15h.5" stroke="#000" stroke-opacity=".08" stroke-width=".25"/></pattern>
<pattern id="lgFxChk" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#c9cdd3"/><rect width="1.5" height="1.5" fill="#868c94"/><rect x="1.5" y="1.5" width="1.5" height="1.5" fill="#868c94"/></pattern>
<pattern id="lgFxMarmor" width="27" height="19" patternUnits="userSpaceOnUse" patternTransform="rotate(23)"><path d="M-1 4.2c3.1-2.3 5.2 1.9 8.4.4s4.6-3.6 7.9-1.5 4.9 2.6 8.1.9 3.2-1.6 4.6-.8M-1 13.4c2.6 1.2 4.4-1.7 7.3-.9s3.9 3 7 2.1 4.2-3.3 6.7-2.7 3.9 1.9 7 .6" fill="none" stroke="#000" stroke-opacity=".3" stroke-width=".34" stroke-linecap="round"/><path d="M7.4 4.6c.6 1.4 1.9 2.1 1.6 3.9M17.8 2.8c-1 1.8-.3 3.4-1.6 4.6M12 14.8c1.1-.9 2.4-.6 3.2-1.8" fill="none" stroke="#000" stroke-opacity=".2" stroke-width=".22" stroke-linecap="round"/><path d="M3 8.6c2.2-.9 3.8.5 6 .1s3.2-1.8 5.4-1.1M15.5 17c1.8-.7 3.3.3 5-.4" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width=".28" stroke-linecap="round"/></pattern>
<pattern id="lgFxHolz" width="5.2" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(4)"><rect x=".3" width="1.1" height="20" fill="#3b220f" fill-opacity=".16"/><rect x="2.6" width=".5" height="20" fill="#3b220f" fill-opacity=".24"/><rect x="3.6" width="1.3" height="20" fill="#fff3df" fill-opacity=".1"/><path d="M1.9 0c.5 5 -.4 9 .2 14s-.3 4 .1 6" fill="none" stroke="#3b220f" stroke-opacity=".3" stroke-width=".22"/></pattern>
<pattern id="lgFxSchaum" width="2.4" height="2.2" patternUnits="userSpaceOnUse"><circle cx=".6" cy=".6" r=".34" fill="#000" fill-opacity=".2"/><circle cx="1.8" cy="1.6" r=".26" fill="#000" fill-opacity=".16"/><circle cx="1.75" cy=".45" r=".16" fill="#fff" fill-opacity=".22"/><circle cx=".5" cy="1.7" r=".14" fill="#fff" fill-opacity=".18"/></pattern>
<linearGradient id="lgFxGlanz" x1="0" y1="0" x2="1" y2=".6"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".44" stop-color="#fff" stop-opacity=".55"/><stop offset=".52" stop-color="#fff" stop-opacity="0"/><stop offset=".64" stop-color="#fff" stop-opacity=".22"/><stop offset=".72" stop-color="#fff" stop-opacity="0"/></linearGradient>
<pattern id="lgFxGlit" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx=".7" cy=".8" r=".32" fill="#fff" fill-opacity=".95"/><circle cx="2.3" cy="2.2" r=".22" fill="#fff" fill-opacity=".75"/><circle cx="2.6" cy=".5" r=".16" fill="#ffe9a8" fill-opacity=".85"/></pattern>
`;
const NEUDEFS=`<linearGradient id="lgNSh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".65" stop-color="#000" stop-opacity=".15"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
<linearGradient id="lgNShV" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".3" stop-color="#fff" stop-opacity=".25"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
<linearGradient id="lgNFlG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
<pattern id="lgBbPerfH" width="1.25" height="1.25" patternUnits="userSpaceOnUse"><circle cx=".62" cy=".62" r=".27" fill="#5a6470" fill-opacity=".55"/></pattern><pattern id="lgBbPerfD" width="1.25" height="1.25" patternUnits="userSpaceOnUse"><circle cx=".62" cy=".62" r=".28" fill="#000" fill-opacity=".75"/></pattern><pattern id="lgNPerf" width="1.5" height="1.3" patternUnits="userSpaceOnUse"><circle cx=".75" cy=".65" r=".33" fill="#000" fill-opacity=".75"/><circle cx="0" cy="0" r=".33" fill="#000" fill-opacity=".75"/><circle cx="1.5" cy="0" r=".33" fill="#000" fill-opacity=".75"/><circle cx="0" cy="1.3" r=".33" fill="#000" fill-opacity=".75"/><circle cx="1.5" cy="1.3" r=".33" fill="#000" fill-opacity=".75"/></pattern>
<pattern id="lgNKarton" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1.2" r=".18" fill="#5a3d1c" fill-opacity=".25"/><circle cx="3.1" cy="2.7" r=".14" fill="#5a3d1c" fill-opacity=".2"/><circle cx="2.2" cy=".4" r=".1" fill="#fff" fill-opacity=".25"/></pattern>
<clipPath id="lgNHalb" clipPathUnits="userSpaceOnUse"><rect x="-40" y="-40" width="80" height="40"/></clipPath>
<linearGradient id="lgNFace" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
<linearGradient id="lgNFl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3f47"/><stop offset=".55" stop-color="#2a2e34"/><stop offset="1" stop-color="#1c1f23"/></linearGradient>
<pattern id="lgNCarb" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width=".8" height=".8" fill="#fff" fill-opacity=".055"/><rect x=".8" y=".8" width=".8" height=".8" fill="#fff" fill-opacity=".055"/><rect x=".8" width=".8" height=".8" fill="#000" fill-opacity=".2"/><rect y=".8" width=".8" height=".8" fill="#000" fill-opacity=".2"/></pattern>`;
/* Neue Spule: Füllstand über die Wicklung, Spulenart je Hersteller/Refill, dreht sich bei laufendem Druck */
function spoolAktiv(){return new Set()}
function spoolInfo(e){if(!e||typeof e!=="object")return {pct:1,art:"dunkel",gewicht:1000,aktiv:false};const cfg=S.cfg||{};
  const gw=e.gewicht>0?e.gewicht:1000,sp=Number(e.spulen)||0;const r=Array.isArray(e.reste)?e.reste.filter(x=>x>0):[];
  const pct=sp<=0?0:r.length?Math.max(.05,Math.min(1,Math.min(...r)/gw)):1;
  const refill=(e.raw&&e.raw.ausfuehrung==="refill")||(e.refills>0&&e.refills>=sp);
  /* Leerspule gilt nur für die angebrochene Rolle: volle Refills bleiben Refill (e._spuleZeigen = Vorschau im Bearbeiten-Fenster) */
  const ls=e.raw&&e.raw.leer_spule;let lsArt="";if(ls&&(r.length||e._spuleZeigen)&&typeof leerspuleArt==="function"){try{lsArt=leerspuleArt(ls)}catch(x){}}
  const art=e._refillBild?"refill":(lsArt||(spBambuHeiss(e)?"bambu_dunkel":spMarkeArt(e.hersteller)));void refill; /* Refills kommen bei ihm immer auf eine Spule – darum immer die Spule zeichnen, Refill zeigt ein Abzeichen */
  const etikett=[e.material,...(e.besonderheiten||[]).filter(b=>!/^(cf|gf)$/i.test(b))].filter(Boolean).join(" ").trim()+((e.besonderheiten||[]).some(b=>/^(cf|gf)$/i.test(b))&&!/-(cf|gf)$/i.test(e.material||"")?"-"+(e.besonderheiten||[]).find(b=>/^(cf|gf)$/i.test(b)).toUpperCase():"");
  const temp=e.duese_min!=null&&e.duese_max!=null?e.duese_min+"-"+e.duese_max+"°C":"";
  return {pct,art,gewicht:gw,aktiv:!!e.uid&&spoolAktiv().has(e.uid),etikett,temp}}
const SP_TYPEN=[["bambu_klar","Bambu Lab transparent"],["bambu_weiss","Bambu Lab weiß"],["bambu_dunkel","Bambu Lab dunkel (HT)"],["klar","Klar"],["milchig","Bambu Spule (alt)"],["rippen","FD3D"],["dunkel","JAYO"],["lochplatte","Sunlu/JAYO"],["schlitz","TINMORRY"],["zweifarbig","FILAXIX"],["pappe","Polymaker"],["marswork","Marswork"],["geeetech","Geeetech"]];
const SP_FARBE={dunkel:{fl:"url(#lgNFl)",flp:[44,48,54],st:"#aab2bd",stp:[139,147,158],lo:"#000",bk:'fill="#202328" stroke="#6f7782"',bkp:[32,35,40],nb:"#3d424a",nbp:[75,80,88],nr:"#8b939e",in:"#101215",bar:"#454a52"},
  pappe:{fl:"#c49a6c",flp:[196,154,108],st:"#a57a4c",stp:[150,112,72],lo:"#5a3d1c",bk:'fill="#b08758" stroke="#a57a4c"',bkp:[176,135,88],nb:"#c49a6c",nbp:[196,154,108],nr:"#a57a4c",in:"#2a1d10",bar:"#9c7244",karton:1},
  lochplatte:{fl:"#202226",flp:[32,34,38],st:"#5d636c",stp:[93,99,108],lo:"#000",bk:'fill="#18191c" stroke="#4b5058"',bkp:[24,25,28],nb:"#202226",nbp:[32,34,38],nr:"#5d636c",in:"#0b0c0e",bar:"#2a2d32",perf:1,glanz:1},
  schlitz:{fl:"#1d1e21",flp:[29,30,33],st:"#4a4e55",stp:[90,95,104],lo:"#000",bk:'fill="#17181a" stroke="#3f434a"',bkp:[23,24,26],nb:"#1d1e21",nbp:[29,30,33],nr:"#4a4e55",in:"#0b0c0e",bar:"#26282c",glanz:1,schlitz:1},
  marswork:{fl:"#e3e5e8",flp:[227,229,232],st:"#b9bdc3",stp:[185,189,195],lo:"#000",bk:'fill="#cfd2d6" stroke="#a9adb3"',bkp:[207,210,214],nb:"#eceef0",nbp:[236,238,240],nr:"#b9bdc3",in:"#3a3d42",bar:"#d5d8dc",perf:1,glanz:1},
  geeetech:{fl:"#18191b",flp:[24,25,27],st:"#3c4046",stp:[80,85,92],lo:"#000",bk:'fill="#141517" stroke="#3a3e44"',bkp:[20,21,23],nb:"#1b1c1f",nbp:[27,28,31],nr:"#43474e",in:"#0a0b0c",bar:"#232528",glanz:1,carbon:1},
  zweifarbig:{fl:"#e9e7e2",flp:[233,231,226],st:"#bdbab3",stp:[120,120,120],lo:"#000",bk:'fill="#2a2b2e" stroke="#6f7782"',bkp:[42,43,46],nb:"#e9e7e2",nbp:[233,231,226],nr:"#9a968e",in:"#0b0c0e",bar:"#c9c5bd",halb:"#2b2c2f"}};
/* Löcher im Flansch in Kreis-Koordinaten (Radius 17.4·d) */
function spLoecher(art,d){const pt=(r,t)=>`${(r*Math.cos(t)).toFixed(2)} ${(r*Math.sin(t)).toFixed(2)}`;
  const sek=(ro,ri,m,w)=>`M${pt(ro,m-w)}A${ro.toFixed(2)} ${ro.toFixed(2)} 0 0 1 ${pt(ro,m+w)}L${pt(ri,m+w)}A${ri.toFixed(2)} ${ri.toFixed(2)} 0 0 0 ${pt(ri,m-w)}Z`;
  const krs=(r0,t,r)=>{const cx=r0*Math.cos(t),cy=r0*Math.sin(t);return `M${(cx+r).toFixed(2)} ${cy.toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2*r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2*r).toFixed(2)} 0Z`};
  const D=Math.PI/180;
  if(art==="schlitz"){let h="";[0,90,180,270].forEach(g=>{const t=g*D,c=Math.cos(t),s2=Math.sin(t),q=(r,w)=>`${(r*c-w*s2).toFixed(2)} ${(r*s2+w*c).toFixed(2)}`;
    [[8.5,10.9],[11.3,13.7],[14.1,16.2]].forEach(([a,b])=>{const w=1.05*d;h+=`M${q(a*d,-w)}L${q(b*d,-w)}L${q(b*d,w)}L${q(a*d,w)}Z`})});return h}
  if(art==="lochplatte")return [0,1,2,3,4,5].map(i=>sek(15.4*d,7.6*d,(i*60+30)*D,10*D)).join("");
  if(art==="marswork")return [0,1,2,3,4,5].map(i=>sek(15.6*d,8.6*d,(i*60)*D,4.2*D)).join("");
  if(art==="geeetech"){const kap=(r0,g,l,w)=>{const t=g*D,c=Math.cos(t),s2=Math.sin(t),q=(u,v)=>`${(r0*c+u*-s2+v*c).toFixed(2)} ${(r0*s2+u*c+v*s2).toFixed(2)}`,h=l/2,rr=w/2;
    return `M${q(-h,-rr)}L${q(h,-rr)}A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 0 ${q(h,rr)}L${q(-h,rr)}A${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 0 ${q(-h,-rr)}Z`};
    return kap(15.2*d,68,3.0*d,0.95*d)+kap(15.2*d,112,3.0*d,0.95*d)}
  if(art==="zweifarbig")return sek(14.6*d,11.2*d,-62*D,9*D)+sek(14.2*d,11.4*d,8*D,10*D)+sek(13.6*d,10.4*d,152*D,10*D)+sek(16.3*d,15.5*d,-42*D,22*D);
  if(art==="pappe")return [...Array(8)].map((_,i)=>krs(16*d,(i*45+22.5)*D,.55*d)).join("")+krs(7.9*d,95*D,.6*d)+sek(12.6*d,10.9*d,205*D,6*D);
  return [0,1,2,3].map(i=>sek(15.1*d,7.6*d,(45+i*90)*D,31*D)).join("")}
function spMarkeArt(h){const cfg=S.cfg||{},m=String(h||"").trim().toLowerCase(),z=cfg.spuleMarken||{};
  if(m&&z[m]&&SP_TYPEN.some(t=>t[0]===z[m]))return z[m];if(/bambu/.test(m))return cfg.spuleBambu||"bambu_weiss";
  const std=[[/sunlu/,"lochplatte"],[/tinmorry/,"schlitz"],[/polymaker|panchroma/,"pappe"],[/filaxix/,"zweifarbig"],[/fd3d|fd 3d|extrudr/,"rippen"],[/geeetech/,"geeetech"]].find(x=>x[0].test(m));return std?std[1]:(cfg.spuleFremd||"dunkel")}
/* Bambu Lab: die dunkle Spule gibt es nur für Filament, das heißer getrocknet werden darf (über 65 °C, also nicht PLA/PETG) – sonst die Bambu-Spule aus den Einstellungen */
function spBambuHeiss(e){const m=String(e&&e.hersteller||"").trim().toLowerCase();if(!/bambu/.test(m))return false;if(((S.cfg||{}).spuleMarken||{})[m])return false;
  const t=Number(e.trocknen_c);if(t>0)return t>65;return /^(abs|asa|pc|pa\d*|paht|ppa|pps|pet)(\b|-|$)/i.test(String(e.material||"").trim())}
window.SP_TYPEN=SP_TYPEN;window.spMarkeArt=spMarkeArt;
function spMasse(g){g=Math.min(g>0?g:1000,20000);return {d:g<=1000?.45+.55*Math.sqrt(g/1000):1+.15*Math.log10(g/1000),w:g<1000?.75+.25*Math.sqrt(g/1000):1+Math.pow(g/1000-1,.6)*.35}}
let SPV_N=0;
/* Gleicher Inhalt → gleiches HTML: keine Uhrzeit und keine Zähler im Markup, sonst zeichnet das Lager bei jeder Druckermeldung alles neu.
   Die gemeinsame Animationsuhr (--lgd) setzt ein Beobachter erst beim Einfügen; Farbverläufe laufen über die Dokumentzeit (begin="0s"). */
const spHash=t=>{let h=5381;for(let i=0;i<t.length;i++)h=((h<<5)+h+t.charCodeAt(i))|0;return (h>>>0).toString(36)};
(()=>{const setz=el=>el.style.setProperty("--lgd",-(Date.now()%36000)+"ms");
  const mo=new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;if(n.classList&&n.classList.contains("lgneu"))setz(n);if(n.firstElementChild)n.querySelectorAll(".lgneu").forEach(setz)}});
  const los=()=>mo.observe(document.body||document.documentElement,{childList:true,subtree:true});if(document.body)los();else document.addEventListener("DOMContentLoaded",los)})();
/* Farben für Farbverlauf/Mehrfarbig: aus den AMS-Farben der Sorte, sonst Nachbarfarbtöne */
function spFarben(c,e,n){const l=[c.toLowerCase()];const am=(e&&Array.isArray(e.ams_farben))?e.ams_farben:[];
  for(const x of am){if(l.length>=n)break;const h=String(x).toLowerCase();if(/^#[0-9a-f]{6}$/.test(h)&&!l.some(y=>spAbst(y,h)<60))l.push(h)}
  const [hh,ss,ll]=spHsl(c);const st=n===2?150:[55,115];for(let i=l.length;i<n;i++){const dh=Array.isArray(st)?st[i-1]:st;l.push(spAusHsl((hh+dh)%360,Math.max(ss,.55),Math.min(.62,Math.max(ll,.42))))}return l}
function spAbst(a,b){const p=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));const A=p(a),B=p(b);return Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2])}
function spHsl(h){const [r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;if(mx===mn)return [0,0,l];
  const d=mx-mn,s=l>.5?d/(2-mx-mn):d/(mx+mn);let hu=mx===r?(g-b)/d+(g<b?6:0):mx===g?(b-r)/d+2:(r-g)/d+4;return [hu*60,s,l]}
function spAusHsl(h,s,l){const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,Math.min(9-k(n),1)));return "#"+[f(0),f(8),f(4)].map(v=>Math.round(v*255).toString(16).padStart(2,"0")).join("")}
/* Verläufe und Muster der Spulen nur einmal auf der Seite statt in jeder Spule (sonst ~110 Elemente je Spule, bei großem Lager
   über 20.000 – zu viel für die Web-Ansicht in der Home-Assistant-App). Nicht display:none, sonst zeichnet Safari die Verläufe nicht. */
const SP_DEFS_ALT=`<linearGradient id="lgSpSh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient>
<linearGradient id="lgSpShM" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".02"/><stop offset=".6" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`;
function spDefs(){if(document.getElementById("lgSpDefs")||!document.body)return;const d=document.createElement("div");
  d.innerHTML=`<svg id="lgSpDefs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none" aria-hidden="true" focusable="false"><defs>${SP_DEFS_ALT}${FXDEFS}${NEUDEFS}</defs></svg>`;
  document.body.appendChild(d.firstChild)}
function spoolNeu(c,cls,f,inf){spDefs();const K=.54,k=.5,{pct,art,aktiv}=inf,{d,w}=spMasse(inf.gewicht),cfg=S.cfg||{};
  const effAn=cfg.spuleEffekte!=="aus"&&!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches);
  let vDef="",grund=c;if(f.farben){const fs=f.farben,id="lgV"+spHash(fs.join("")+(f.multi?"m":"")+(effAn?"a":""));
    const stops=f.multi?fs.map((x,i)=>`<stop offset="${(i/fs.length).toFixed(3)}" stop-color="${x}"/><stop offset="${((i+1)/fs.length).toFixed(3)}" stop-color="${x}"/>`).join(""):fs.concat([fs[0]]).map((x,i,a)=>`<stop offset="${(i/(a.length-1)).toFixed(3)}" stop-color="${x}"/>`).join("");
    vDef=`<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"${f.multi?"":' spreadMethod="repeat"'}>${stops}${!f.multi&&effAn?`<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="1 1" dur="9s" begin="0s" repeatCount="indefinite"/>`:""}</linearGradient>`;grund=`url(#${id})`}
  const ans=["frontal","liegend"].includes(cfg.spuleAnsicht)?cfg.spuleAnsicht:"stehend",o=ans==="liegend"?"y":"x";
  const n2=v=>(+v).toFixed(2);
  const col=sh=>(f.trans?sh.replace("FILL","url(#lgFxChk)"):"")+sh.replace("FILL",grund).replace("/>",f.trans?' fill-opacity=".58"/>':"/>");
  const fx=sh=>[f.marmor&&"lgFxMarmor",f.holz&&"lgFxHolz",f.schaum&&"lgFxSchaum",f.seide&&"lgFxSilk",f.metal&&"lgFxMetal",f.glanz&&"lgFxGlanz",f.cf&&"lgFxCf",f.gf&&"lgFxGf",f.glitzer&&"lgFxGlit"].filter(Boolean).map(u=>sh.replace("FILL","url(#"+u+")").replace("<path ",`<path class="lgfx-${u.slice(4).toLowerCase()}" `).replace("<circle ",`<circle class="lgfx-${u.slice(4).toLowerCase()}" `)).join("");
  const glanz=f.matt||f.schaum?"":`stroke="#fff" stroke-opacity="${f.seide||f.metal||f.glanz||art==="klar"?".85":".5"}" stroke-width="${f.seide||f.metal||f.glanz?1.2:.8}" fill="none" stroke-linecap="round"`;
  const anim=cfg.spuleAnimation||"druck",dreht=anim==="immer"||(anim==="druck"&&aktiv);
  /* Effekte: Leuchtfilament glimmt, Glitzer/Galaxy funkelt, Seide und Metallic schimmern (abschaltbar, ruht bei „Bewegung reduzieren“) */
  const eff=cfg.spuleEffekte!=="aus",efK=eff?[f.leucht&&" lgef-leucht",f.glitzer&&" lgef-glitzer",(f.seide||f.metal||f.glanz)&&" lgef-schimmer"].filter(Boolean).join(""):"";
  const funkeln=eff&&f.glitzer?`<i class="lgstern" style="left:66%;top:30%;animation-delay:var(--lgd,0ms)"></i><i class="lgstern lgk" style="left:73%;top:47%;animation-delay:calc(var(--lgd,0ms) - .9s)"></i><i class="lgstern" style="left:62%;top:62%;animation-delay:calc(var(--lgd,0ms) - 1.7s)"></i><i class="lgstern lgk" style="left:70%;top:72%;animation-delay:calc(var(--lgd,0ms) - 2.4s)"></i><i class="lgstern lgk" style="left:30%;top:36%;animation-delay:calc(var(--lgd,0ms) - .4s)"></i>`:"";
  const wrap=b=>`<span class="${cls} lgspool lgneu${dreht?" lgakt":""}${anim==="immer"&&!aktiv?" lglangsam":""}${efK}" style="--lgd:0ms${eff&&f.leucht?`;--lgglow:${c}`:""}" role="img" aria-label="Filamentfarbe${aktiv?", druckt gerade":""}"><svg viewBox="0 0 44 44" aria-hidden="true">${vDef?`<defs>${vDef}</defs>`:""}${b}</svg>${funkeln}</span>`;
  /* Bausteine entlang der Achse (o="x": stehend, o="y": liegend) */
  const bandD=(x0,x1,F)=>o==="x"?`M${n2(x0)} ${n2(-F)}H${n2(x1)}A${n2(F*K)} ${n2(F)} 0 0 1 ${n2(x1)} ${n2(F)}H${n2(x0)}Z`:`M${n2(-F)} ${n2(x0)}V${n2(x1)}A${n2(F)} ${n2(F*k)} 0 0 0 ${n2(F)} ${n2(x1)}V${n2(x0)}Z`;
  const winds=(x0,x1,F)=>{let p="";for(let x=x0+1.1;x<x1-.2;x+=1.05)p+=o==="x"?`M${n2(x)} ${n2(-F)}A${n2(F*K)} ${n2(F)} 0 0 1 ${n2(x)} ${n2(F)}`:`M${n2(-F)} ${n2(x)}A${n2(F)} ${n2(F*k)} 0 0 0 ${n2(F)} ${n2(x)}`;return p?`<path d="${p}" fill="none" stroke="#000" stroke-opacity=".12" stroke-width=".35"/>`:""};
  const band=(x0,x1,F)=>{const b=bandD(x0,x1,F),kante=o==="x"?`M${n2(x0)} ${n2(-F)}H${n2(x1)}`:`M${n2(-F)} ${n2(x0)}V${n2(x1)}`;
    return col(`<path d="${b}" fill="FILL"/>`)+`<path d="${b}" fill="url(#${o==="x"?"lgNSh":"lgNShV"})"${f.matt?' fill-opacity=".6"':""}/>`+fx(`<path d="${b}" fill="FILL"/>`)+winds(x0,x1,F)
      +`<path d="${kante}" stroke="#fff" stroke-opacity="${f.matt?".15":".35"}" stroke-width=".5"/><path d="${b.slice(0,-1)}" fill="none" stroke="#000" stroke-opacity=".4" stroke-width=".6"/>`};
  const ell=(pos,r,attr)=>o==="x"?`<ellipse cx="${n2(pos)}" cy="0" rx="${n2(r*K)}" ry="${n2(r)}" ${attr}/>`:`<ellipse cx="0" cy="${n2(pos)}" rx="${n2(r)}" ry="${n2(r*k)}" ${attr}/>`;
  const rings=(F,min)=>{let h="";for(let r=F-1.15;r>min+.4;r-=1.15)h+=`<circle r="${n2(r)}" fill="none" stroke="#000" stroke-opacity=".13" stroke-width=".45"/>`;return h};
  const face=(F,min)=>{const r=n2(F);return col(`<circle r="${r}" fill="FILL"/>`)+`<circle r="${r}" fill="url(#lgNFace)"${f.matt?' fill-opacity=".6"':""}/>`+fx(`<circle r="${r}" fill="FILL"/>`)+rings(F,min)+`<circle r="${r}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".6"/>`};
  const glanzKreis=R=>glanz?`<path d="M${n2(-R*.83)} ${n2(-R*.37)}A${n2(R*.91)} ${n2(R*.91)} 0 0 1 ${n2(-R*.37)} ${n2(-R*.83)}" ${glanz}/>`:"";
  /* Inhalte der Stirnseite (in Kreis-Koordinaten) und Tiefe */
  let R,HUB,F,D,vorne,hinten="",barrel="",rueck="";
  if(art==="refill"){const Hc=7*d;R=16*d;F=pct>0?Hc+.8*d+(16*d-Hc-.8*d)*pct:Hc;D=13*w;HUB=Hc;
    vorne=`${pct>0?face(F,Hc):""}<g class="lgrot"><circle r="${n2(Hc)}" fill="#c99a62" stroke="#7a5428" stroke-width=".7"/><circle r="${n2(Hc-1.3*d)}" fill="#3a2a17"/><circle cy="${n2(-(Hc-.65*d))}" r=".45" fill="#7a5428"/></g>${pct>0?glanzKreis(F):""}`;
    rueck=pct>0?band(0,D,F):`${ell(D,Hc,'fill="#a77a45"')}`;R=pct>0?F:Hc}
  else if(/^bambu_/.test(art)){/* echte Bambu-Lab-Mehrwegspule: geschlossene Scheibe mit feinem Lochraster, breiter glatter Nabenring, großes Mittelloch */
    const kl=art==="bambu_klar",dk=art==="bambu_dunkel";R=17.4*d;HUB=6.2*d;F=pct>0?HUB+(15.3*d-HUB)*pct:0;D=9*w;
    const fl=dk?"#3b3e43":kl?"#e4ebf2":"#e7e9ec",flO=kl?".38":"1",st=dk?"#5c6169":kl?"#b4bfcc":"#c3c8cf",ring=dk?"#44474d":kl?"#eef3f8":"#f1f2f4",ringO=kl?".55":"1";
    const rr=`M${n2(R-1*d)} 0A${n2(R-1*d)} ${n2(R-1*d)} 0 1 0 ${n2(-(R-1*d))} 0A${n2(R-1*d)} ${n2(R-1*d)} 0 1 0 ${n2(R-1*d)} 0ZM${n2(8.4*d)} 0A${n2(8.4*d)} ${n2(8.4*d)} 0 1 1 ${n2(-8.4*d)} 0A${n2(8.4*d)} ${n2(8.4*d)} 0 1 1 ${n2(8.4*d)} 0Z`;
    const flansch=`<circle r="${n2(R)}" fill="${fl}" fill-opacity="${flO}"/>${kl?`<circle r="${n2(R)}" fill="url(#lgNFlG)" fill-opacity=".6"/>`:""}<path d="${rr}" fill-rule="evenodd" fill="url(#${dk?"lgBbPerfD":"lgBbPerfH"})"${kl?' fill-opacity=".7"':""}/>
      <circle r="${n2(8.2*d)}" fill="${ring}" fill-opacity="${ringO}" stroke="#000" stroke-opacity="${dk?".45":".18"}" stroke-width=".45"/>
      <circle r="${n2(R)}" fill="none" stroke="${st}" stroke-width=".9"/><circle r="${n2(R-1.1)}" fill="none" stroke="#fff" stroke-opacity="${dk?".08":".35"}" stroke-width=".5"/>
      <text y="${n2(-12.4*d)}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${n2(2.1*d)}" letter-spacing="${n2(.1*d)}" fill="${fl}" fill-opacity="${kl?".9":"1"}" stroke="#000" stroke-opacity="${dk?".5":".22"}" stroke-width=".14">Bambu Lab</text>
      ${(()=>{/* glattes Beschriftungsfeld wie auf der echten Spule: Material, Temperatur, Gewichtsskala, kleines Logo */
        const t=String(inf.etikett||"").slice(0,12);if(!t)return "";const bw=8.4*d,bh=4.4*d,fs=Math.min(1.75*d,(bw*.7)/(t.length*.6)),tx=dk?"#c9ced5":"#2b2f35",ln=dk?"#8a9099":"#59616b";
        const x0=-bw/2+.8*d,sk=[["800g",0],["600g",1],["400g",2],["200g",3]].map(([l,k])=>{const x=x0+1.7*d+k*1.45*d;return `<path d="M${n2(x)} ${n2(1.05*d)}v${n2(k%1?0:.9*d)}" stroke="${ln}" stroke-width=".18"/><text x="${n2(x)}" y="${n2(.75*d)}" text-anchor="middle" font-size="${n2(.62*d)}" font-family="Arial,sans-serif" fill="${tx}" fill-opacity=".8">${l}</text>`}).join("");
        let fein="";for(let k=0;k<=12;k++){const x=x0+1.7*d+k*.3625*d;fein+=`M${n2(x)} ${n2(1.05*d)}v${n2(.45*d)}`}
        return `<g transform="translate(${n2(-12.75*d)} 0)"><rect x="${n2(-bw/2)}" y="${n2(-bh/2)}" width="${n2(bw)}" height="${n2(bh)}" rx="${n2(bh/2)}" fill="${fl}" fill-opacity="${kl?".85":"1"}" stroke="${st}" stroke-width=".3"/>${dk?"":`<rect x="${n2(-bw/2)}" y="${n2(-bh/2)}" width="${n2(bw)}" height="${n2(bh)}" rx="${n2(bh/2)}" fill="#fff" fill-opacity="${kl?".35":".25"}"/>`}
          <text x="${n2(x0)}" y="${n2(-.55*d)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${n2(fs)}" fill="${tx}">${esc(t)}</text>
          ${inf.temp?`<text x="${n2(x0)}" y="${n2(.55*d)}" font-family="Arial,sans-serif" font-size="${n2(.6*d)}" fill="${tx}" fill-opacity=".8">${esc(inf.temp)}</text>`:""}
          <path d="${fein}M${n2(x0+1.7*d)} ${n2(1.95*d)}H${n2(x0+6.05*d)}" stroke="${ln}" stroke-width=".14" fill="none"/>${sk}
          <path d="M${n2(x0)} ${n2(1.05*d)}h${n2(.45*d)}v${n2(.45*d)}h-${n2(.45*d)}zM${n2(x0+.55*d)} ${n2(1.05*d)}h${n2(.45*d)}v${n2(1*d)}h-${n2(.45*d)}zM${n2(x0)} ${n2(1.6*d)}h${n2(.45*d)}v${n2(.45*d)}h-${n2(.45*d)}z" fill="${tx}"/>
          <path d="M${n2(bw/2-1.6*d)} ${n2(-1.3*d)}l${n2(.8*d)} ${n2(.45*d)}l-${n2(.8*d)} ${n2(.45*d)}z" fill="${tx}"/></g>`})()}`;
    const nabe=`<circle r="${n2(4.6*d)}" fill="${dk?"#16181b":"#2a2e33"}" stroke="#000" stroke-opacity=".55" stroke-width=".6"/><path d="M${n2(-4.6*d)} 0A${n2(4.6*d)} ${n2(4.6*d)} 0 0 1 ${n2(4.6*d)} 0" fill="none" stroke="#fff" stroke-opacity="${dk?".1":".25"}" stroke-width=".6"/>`;
    vorne=`${kl?"":`<circle r="${n2(R-.5)}" fill="${dk?"#202326":"#c9ccd1"}"/>`}${F?face(F,HUB):""}<g class="lgrot">${flansch}${nabe}</g>${ans!=="stehend"?glanzKreis(R):""}`;
    hinten=ell(D,R,`fill="${fl}" fill-opacity="${kl?".3":"1"}" stroke="${st}" stroke-width=".9"`);
    barrel=`<path d="${bandD(0,D,HUB)}" fill="${dk?"#2c2f33":"#d5d8dc"}"${kl?' fill-opacity=".5"':""}/>`;rueck=F?band(0,D,F):""}
  else{const milch=art==="milchig",rip=art==="rippen",klar=art==="klar"||milch||rip,T=SP_FARBE[klar?"dunkel":art]||SP_FARBE.dunkel;R=17.4*d;HUB=6.2*d;F=pct>0?HUB+(15.3*d-HUB)*pct:0;D=9*w;
    const win=spLoecher(art,d);
    const disc=`M${n2(R)} 0A${n2(R)} ${n2(R)} 0 1 0 ${n2(-R)} 0A${n2(R)} ${n2(R)} 0 1 0 ${n2(R)} 0Z`;
    const halb=T.halb?`<path d="${disc}${win}" fill-rule="evenodd" fill="${T.halb}" clip-path="url(#lgNHalb)"/>`:"",perf=T.perf?`<path d="${disc}${win}" fill-rule="evenodd" fill="url(#lgNPerf)"/><circle r="${n2(R-.9*d)}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="${n2(.5*d)}"/><circle r="${n2(8.6*d)}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".4"/>`:"",karton=T.karton?`<path d="${disc}${win}" fill-rule="evenodd" fill="url(#lgNKarton)"/>`:"";
    const schl=T.schlitz?(()=>{const pt=(r,g)=>`${n2(r*d*Math.cos(g*Math.PI/180))} ${n2(r*d*Math.sin(g*Math.PI/180))}`;let ril="";[0,90,180,270].forEach(b=>[24,45,66].forEach(o=>{const g=b+o;ril+=`M${pt(8,g)}L${pt(11.6,g)}L${pt(12.4,g+(o===45?0:o<45?2.2:-2.2))}L${pt(16.3,g+(o===45?0:o<45?2.2:-2.2))}`}));
      let tr="";[0,90,180,270].forEach(g=>{tr+=`M${pt(5.2,g-11)}L${pt(7.2,g-9)}L${pt(7.2,g+9)}L${pt(5.2,g+11)}Z`});
      return `<path d="${ril}" fill="none" stroke="#000" stroke-opacity=".7" stroke-width=".55" transform="translate(-.25 -.25)"/><path d="${ril}" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width=".45" transform="translate(.2 .2)"/><circle r="${n2(16.6*d)}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width=".5"/><circle r="${n2(16.85*d)}" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".4"/><circle r="${n2(7.6*d)}" fill="none" stroke="#000" stroke-opacity=".75" stroke-width=".9"/><circle r="${n2(7.95*d)}" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width=".45"/><circle r="${n2(7.6*d)}" fill="#141517"/><path d="${tr}" fill="#050506" stroke="#3a3d42" stroke-width=".4"/>`})():"";
    const flansch=klar?`<circle r="${n2(R)}" fill="${milch?"#eef2f6":"#cfe3ff"}" fill-opacity="${milch?".62":".14"}" stroke="#a8b4c4" stroke-width=".9"/>${milch?`<circle r="${n2(R)}" fill="url(#lgNFlG)"/>`:""}${rip?(()=>{let h="";const ringe=[7.4,10.4,13.4,16.2],sp=[[7.4,10.4,10,0],[10.4,13.4,12,15],[13.4,16.2,24,7.5]],FM=90,FW=27;
      const pt=(r,t)=>`${n2(r*d*Math.cos(t))} ${n2(r*d*Math.sin(t))}`,rad=g=>g*Math.PI/180,frei=g=>{const x=((g-FM)%360+540)%360-180;return Math.abs(x)>FW+2};
      let lin="";sp.forEach(([a,b,n,o])=>{for(let i=0;i<n;i++){const g=o+i*360/n;if(!frei(g))continue;lin+=`M${pt(a,rad(g))}L${pt(b,rad(g))}`}});
      lin+=`M${pt(7.4,rad(FM-FW))}L${pt(16.2,rad(FM-FW))}M${pt(7.4,rad(FM+FW))}L${pt(16.2,rad(FM+FW))}`;
      let bog="";ringe.forEach(r=>{const R2=n2(r*d);bog+=`M${pt(r,rad(FM+FW))}A${R2} ${R2} 0 1 1 ${pt(r,rad(FM-FW))}`});
      const fl=`M${pt(7.4,rad(FM-FW))}L${pt(16.2,rad(FM-FW))}A${n2(16.2*d)} ${n2(16.2*d)} 0 0 1 ${pt(16.2,rad(FM+FW))}L${pt(7.4,rad(FM+FW))}A${n2(7.4*d)} ${n2(7.4*d)} 0 0 0 ${pt(7.4,rad(FM-FW))}Z`;
      h+=`<path d="${fl}" fill="#e6eef6" fill-opacity=".2"/><path d="M${pt(15.4,rad(FM-FW+6))}A${n2(15.4*d)} ${n2(15.4*d)} 0 0 1 ${pt(15.4,rad(FM+FW-14))}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".7" stroke-linecap="round"/>`;
      h+=`<path d="${lin}${bog}" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="1" transform="translate(.33 .33)"/><path d="${lin}${bog}" fill="none" stroke="#f2f6fa" stroke-opacity=".72" stroke-width=".68"/>`;
      return h})():""}<circle r="${n2(R-1.2)}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width=".45"/><path d="${win}" fill="none" stroke="#8e9aaa" stroke-opacity=".45" stroke-width=".5"/>`
      :`<path d="${disc}${win}" fill-rule="evenodd" fill="${T.fl}"/>${halb}${karton}${perf}${schl}${T.carbon?`<path d="${disc}${win}" fill-rule="evenodd" fill="url(#lgNCarb)"/>`:""}${T.glanz?`<path d="${disc}${win}" fill-rule="evenodd" fill="url(#lgNFlG)"/>`:""}${T.karton||T.halb?"":`<circle r="${n2(R-1.1)}" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width=".6"/>`}<circle r="${n2(R)}" fill="none" stroke="${T.st}" stroke-width=".9"/><path d="${win}" fill="none" stroke="${T.lo}" stroke-opacity=".6" stroke-width=".7"/>`;
    const nabe=T.schlitz?`<circle r="${n2(5.2*d)}" fill="#202226" stroke="#000" stroke-opacity=".6" stroke-width=".6"/><circle r="${n2(4.3*d)}" fill="#0b0c0e" stroke="#4a4e55" stroke-width=".55"/><path d="M${n2(-4.3*d)} 0A${n2(4.3*d)} ${n2(4.3*d)} 0 0 1 ${n2(4.3*d)} 0" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width=".6"/>`:rip?`<circle r="${n2(6.6*d)}" fill="#dfe8f2" fill-opacity=".18" stroke="#e8eef5" stroke-opacity=".8" stroke-width=".7"/><circle r="${n2(4.6*d)}" fill="#0d0e10" fill-opacity=".55" stroke="#e8eef5" stroke-opacity=".7" stroke-width=".6"/><path d="M${n2(-4.6*d)} 0A${n2(4.6*d)} ${n2(4.6*d)} 0 0 1 ${n2(4.6*d)} 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".6"/>`:T.karton||T.halb?`<circle r="${n2(4.4*d)}" fill="#0d0e10" stroke="#000" stroke-opacity=".5" stroke-width=".6"/><path d="M${n2(-4.4*d)} 0A${n2(4.4*d)} ${n2(4.4*d)} 0 0 1 ${n2(4.4*d)} 0" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".7"/>`:`<circle r="${n2(5.6*d)}" fill="${T.nb}" stroke="#000" stroke-opacity=".45" stroke-width=".6"/><circle r="${n2(4.1*d)}" fill="none" stroke="${T.nr}" stroke-width=".5"/><circle r="${n2(2.3*d)}" fill="#15171a" stroke="#a3abb6" stroke-width=".6"/><circle cy="${n2(-4.85*d)}" r=".5" fill="${T.nr}"/>`;
    vorne=`${klar?"":`<circle r="${n2(R-.5)}" fill="${T.in}"/>`}${F?face(F,HUB):""}<g class="lgrot">${flansch}${nabe}</g>${ans!=="stehend"?glanzKreis(R):""}`;
    hinten=ell(D,R,(klar?(milch?'fill="#e6ebf0" fill-opacity=".55" stroke="#97a3b3" stroke-opacity=".8"':'fill="#cfe3ff" fill-opacity=".1" stroke="#97a3b3" stroke-opacity=".75"'):T.bk)+' stroke-width=".9"');
    barrel=`<path d="${bandD(0,D,HUB)}" fill="${T.bar}"/>`;rueck=F?band(0,D,F):""}
  if(ans==="frontal"){const s=Math.min(1,21.5/R);return wrap(`<g transform="translate(22 22) scale(${n2(s)})">${vorne}</g>`)}
  if(ans==="liegend"){const s=Math.min(1,42/(2*R),40/(2*R*k+D));
    return wrap(`<g transform="translate(22 ${n2(41-s*(D+R*k))}) scale(${n2(s)})" stroke-linejoin="round">${hinten}${barrel}${rueck}<g transform="scale(1 ${k})">${vorne}</g></g>`)}
  const W=D+2*R*K,H=2*R,a=16*Math.PI/180,bw=W*Math.cos(a)+H*Math.sin(a),bh=W*Math.sin(a)+H*Math.cos(a),s=Math.min(1,42/bw,41/bh);
  const hl=glanz?`<path d="M${n2(-6.6*d)} ${n2(-8.5*d)}c${n2(1.2*d)} ${n2(-3.6*d)} ${n2(3.2*d)} ${n2(-6.2*d)} ${n2(5.4*d)} ${n2(-7*d)}" ${glanz}/>`:"";
  const faden=aktiv&&F&&art!=="refill"?`<path d="M${n2(D-.5)} ${n2(-F+.4)}c3.5-1.2 6.5.3 8.2 3s2.4 6.6 5.6 7.4" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/><path d="M${n2(D-.5)} ${n2(-F+.4)}c3.5-1.2 6.5.3 8.2 3s2.4 6.6 5.6 7.4" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width=".4" stroke-linecap="round"/>`:"";
  return wrap(`<g transform="translate(22 ${n2(41-s*bh/2)}) scale(${n2(s)}) rotate(-16) translate(${n2(-D/2)} 0)" stroke-linejoin="round">${hinten}${barrel}${rueck}<g transform="scale(${K} 1)">${vorne}</g>${art==="refill"?"":hl}${faden}</g>`)}
const spool=(hex,cls="lgsw",bes,e)=>{const c=/^#[0-9a-f]{6}$/i.test(String(hex||""))?hex:"#9e9e9e";
  const fl=(bes||[]).map(x=>String(x).toLowerCase());const has=re=>fl.some(x=>re.test(x));
  const trans=has(/^(transparent|klar|translucent)$/),matt=has(/^matte?$/),seide=has(/^(seide|silk)$/),cf=has(/^cf$/),gf=has(/^gf$/),glitzer=has(/^(glitzer|sparkle|galaxy)$/),metal=has(/^(metallic|metall)$/),leucht=has(/^(leuchtend|glow|nachleuchtend)$/),
    marmor=has(/^(marmor|marble)$/),holz=has(/^(holz|wood)$/),verlauf=has(/^(farbverlauf|gradient|regenbogen|rainbow)$/),multi=has(/^(mehrfarbig|multicolor|dual ?color|tri ?color|zweifarbig|dreifarbig)$/),
    glanz=has(/^(glänzend|glossy|glanz)$/),schaum=has(/^(schäumend|lw|aero)$/);
  const farben=(verlauf||multi)?spFarben(c,e,multi&&has(/^(tri ?color|dreifarbig)$/)?3:multi?2:3):null;
  if(S.cfg&&S.cfg.lagerFarbe==="quadrat"){const lay=[];
    if(seide)lay.push("linear-gradient(115deg,transparent 30%,rgba(255,255,255,.55) 48%,transparent 62%)");
    if(metal)lay.push("linear-gradient(180deg,rgba(255,255,255,.35),rgba(0,0,0,.15) 50%,rgba(255,255,255,.25))");
    if(cf)lay.push("repeating-linear-gradient(35deg,rgba(0,0,0,.28) 0 1px,transparent 1px 4px)");
    if(gf)lay.push("repeating-linear-gradient(35deg,rgba(255,255,255,.35) 0 1px,transparent 1px 4px)");
    if(glitzer)lay.push("radial-gradient(circle,rgba(255,255,255,.9) 0 .8px,transparent 1.3px) 0 0/6px 6px");
    if(marmor)lay.push("linear-gradient(125deg,transparent 30%,rgba(0,0,0,.3) 33%,transparent 36%,transparent 62%,rgba(255,255,255,.35) 64%,transparent 67%)");
    if(holz)lay.push("repeating-linear-gradient(172deg,rgba(59,34,15,.28) 0 1px,transparent 1px 4px)");
    if(farben){const fs=farben;lay.push(multi?`linear-gradient(135deg,${fs.map((x,i)=>`${x} ${Math.round(i*100/fs.length)}% ${Math.round((i+1)*100/fs.length)}%`).join(",")})`:`linear-gradient(135deg,${fs.join(",")})`)}
    if(trans){const ca=c+"99";return `<span class="${cls}" style="background:${lay.concat(["linear-gradient("+ca+","+ca+")","conic-gradient(#cfd3d8 25%,#8d939b 0 50%,#cfd3d8 0 75%,#8d939b 0) 0 0/8px 8px"]).join(",")}"></span>`}
    return `<span class="${cls}" style="background:${lay.concat([c]).join(",")}"></span>`}
  if(((S.cfg&&S.cfg.lagerFarbe)||"spule")==="spule")return spoolNeu(c,cls,{trans,matt,seide,cf,gf,glitzer,metal,leucht,marmor,holz,verlauf,multi,glanz,schaum,farben},spoolInfo(e));
  const ov=[];if(seide)ov.push("url(#lgFxSilk)");if(metal)ov.push("url(#lgFxMetal)");if(cf)ov.push("url(#lgFxCf)");if(gf)ov.push("url(#lgFxGf)");if(glitzer)ov.push("url(#lgFxGlit)");
  const BAND="M18 6.4H27A8.3 15.6 0 0 1 27 37.6H18Z";
  const lay=(shape)=>ov.map(u=>shape.replace("FILL",u)).join("");
  spDefs();
  return `<span class="${cls} lgspool" role="img" aria-label="Filamentfarbe"><svg viewBox="0 0 44 44" aria-hidden="true"><g transform="rotate(-16 22 22)" stroke-linejoin="round">
<ellipse cx="27" cy="22" rx="9.4" ry="17.4" fill="#2b2f35" stroke="#7d8591" stroke-width="1"/>
${trans?`<path d="${BAND}" fill="url(#lgFxChk)"/>`:""}<path d="${BAND}" fill="${c}"${trans?' fill-opacity=".58"':""}/>
<path d="${BAND}" fill="url(#${matt?"lgSpShM":"lgSpSh"})"/>
${lay(`<path d="${BAND}" fill="FILL"/>`)}
<path d="M21.5 6.4A8.3 15.6 0 0 1 21.5 37.6M25 6.4A8.3 15.6 0 0 1 25 37.6" fill="none" stroke="#000" stroke-opacity=".1" stroke-width=".55"/>
<path d="M18 6.4H27A8.3 15.6 0 0 1 27 37.6H18" fill="none" stroke="#000" stroke-opacity=".45" stroke-width=".7" stroke-linecap="round"/>
<ellipse cx="18" cy="22" rx="9.4" ry="17.4" fill="#33373e" stroke="#a3abb6" stroke-width="1"/>
${trans?`<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="url(#lgFxChk)"/>`:""}<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="${c}"${trans?' fill-opacity=".58"':""}/>
${matt?`<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="#000" fill-opacity=".06"/>`:""}
${lay(`<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="FILL"/>`)}
<ellipse cx="18" cy="22" rx="6.9" ry="12.9" fill="none" stroke="#000" stroke-opacity=".14" stroke-width=".6"/>
<ellipse cx="18" cy="22" rx="8.3" ry="15.6" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".7"/>
<ellipse cx="18" cy="22" rx="5.2" ry="9.6" fill="#4b5058" stroke="#000" stroke-opacity=".45" stroke-width=".8"/>
<ellipse cx="18" cy="22" rx="2.6" ry="4.8" fill="#1d2024" stroke="#a3abb6" stroke-width=".7"/>
<ellipse cx="18" cy="22" rx="1" ry="1.9" fill="#0b0c0e"/>
${matt?"":`<path d="M12.2 11.6c1.3-2.9 3.1-4.7 4.9-5.1" stroke="#fff" stroke-opacity="${seide||metal?".85":".5"}" stroke-width="${seide||metal?"1.3":".9"}" fill="none" stroke-linecap="round"/>`}</g></svg></span>`};

window.slSpule = spool;
window.slSpulenArt = spMarkeArt;
window.slSpuleDefs = SP_DEFS_ALT + FXDEFS + NEUDEFS;  // für Spulen als Bild (app.js: spuleBild)
})();
