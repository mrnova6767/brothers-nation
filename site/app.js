/* Brothers Nation app. Loads news.json (rebuilt automatically every ~15 minutes) and draws the page. */

const REFRESH_MIN = 15;      // how often the news file is rebuilt on GitHub
const CHECK_MS = 5 * 60000;  // how often the app looks for a newer file
const APP_URL = location.origin + location.pathname.replace(/index\.html$/, '');

const CATS=[["all","All","#1e3fe0"],["saved","Saved","#0b1130"],["breaking","Breaking","#ff2e43"],["orlando","Orlando","#2e9a3e"],["politics","Politics","#2c55c9"],["world","World","#0d8587"],["money","Money","#11804a"],["viral","Viral","#d42a86"],["youtube","YouTube","#e8482c"],["movies","Movies & TV","#6a3bd0"],["celebs","Celebs","#c98a0a"],["tech","Tech & AI","#0b78b8"],["sports","Sports","#e0621a"]];
const EMOJI={all:"📰",saved:"🔖",breaking:"🚨",orlando:"🌴",politics:"🏛️",world:"🌍",money:"💰",viral:"🔥",youtube:"📺",movies:"🎬",celebs:"⭐",tech:"🤖",sports:"🏈"};
const NAME=Object.fromEntries(CATS.map(c=>[c[0],c[1]])),COL=Object.fromEntries(CATS.map(c=>[c[0],c[2]]));

/* icon art: shown while a photo loads, or when a story has no photo / the photo is broken */
const W='fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"';
const ICON={
 chip:`<rect x="18" y="18" width="28" height="28" rx="4" ${W}/><rect x="26" y="26" width="12" height="12" fill="#fff"/><path d="M24 10v8M32 10v8M40 10v8M24 46v8M32 46v8M40 46v8M10 24h8M10 32h8M10 40h8M46 24h8M46 32h8M46 40h8" ${W}/>`,
 ship:`<path d="M6 40h52l-7 12H13z" ${W}/><path d="M16 40V28h22v12M38 32h10v8M24 28v-8h8v8" ${W}/><path d="M4 58c5 0 5-3 10-3s5 3 10 3 5-3 10-3 5 3 10 3 5-3 10-3 5 3 10 3" ${W}/>`,
 capitol:`<path d="M14 30a18 14 0 0 1 36 0" ${W}/><path d="M32 6v10M10 30h44M14 30v20M24 30v20M40 30v20M50 30v20M6 54h52" ${W}/>`,
 gavel:`<path d="M30 10l14 14M22 18l14 14M26 14l12 12M34 22L12 44" ${W}/><path d="M8 56h28" ${W}/>`,
 coin:`<circle cx="32" cy="32" r="24" ${W}/><path d="M26 20v24M26 20h9a5 5 0 0 1 0 11h-9h10a6 6 0 0 1 0 13H26M30 15v5M30 44v5" ${W}/>`,
 down:`<path d="M8 12v44h48" ${W}/><path d="M16 20l10 10 8-6 14 16" ${W}/><path d="M38 40h10V30" ${W}/>`,
 up:`<path d="M8 12v44h48" ${W}/><path d="M16 44l10-12 8 6 14-18" ${W}/><path d="M38 20h10v10" ${W}/>`,
 robot:`<rect x="14" y="20" width="36" height="28" rx="8" ${W}/><circle cx="25" cy="33" r="3.5" fill="#fff"/><circle cx="39" cy="33" r="3.5" fill="#fff"/><path d="M26 41h12M32 20v-8M8 30v8M56 30v8" ${W}/><circle cx="32" cy="10" r="3" fill="#fff"/>`,
 play:`<rect x="6" y="14" width="52" height="36" rx="10" ${W}/><path d="M27 23v18l15-9z" fill="#fff"/>`,
 film:`<rect x="8" y="24" width="48" height="30" rx="3" ${W}/><path d="M8 24l6-12 42-2-4 12M20 12l8 10M34 11l8 10" ${W}/>`,
 star:`<path d="M32 6l7.6 16.4L57 24.6 44 37l3.4 18L32 46.2 16.6 55 20 37 7 24.6l17.4-2.2z" ${W}/>`,
 ball:`<ellipse cx="32" cy="32" rx="26" ry="16" transform="rotate(-35 32 32)" ${W}/><path d="M24 40l16-16M28 30l6 6M32 26l6 6M24 34l6 6" ${W}/>`,
 globe:`<circle cx="32" cy="32" r="24" ${W}/><path d="M8 32h48M32 8c-9 8-9 40 0 48M32 8c9 8 9 40 0 48" ${W}/>`,
 rain:`<path d="M18 36a10 10 0 0 1 2-20 14 14 0 0 1 26 2 9 9 0 0 1 0 18z" ${W}/><path d="M22 44l-3 8M32 44l-3 8M42 44l-3 8" ${W}/>`,
 sun:`<circle cx="32" cy="32" r="11" ${W}/><path d="M32 6v7M32 51v7M6 32h7M51 32h7M14 14l5 5M45 45l5 5M14 50l5-5M45 19l5-5" ${W}/>`,
 phone:`<rect x="18" y="6" width="28" height="52" rx="6" ${W}/><path d="M28 50h8" ${W}/><path d="M50 18c4 4 4 12 0 16M55 13c7 7 7 19 0 26" ${W}/>`,
 mic:`<rect x="24" y="6" width="16" height="30" rx="8" ${W}/><path d="M14 30a18 18 0 0 0 36 0M32 48v10M22 58h20" ${W}/>`,
 book:`<path d="M8 14h18a6 6 0 0 1 6 6v34a5 5 0 0 0-5-5H8zM56 14H38a6 6 0 0 0-6 6v34a5 5 0 0 1 5-5h19z" ${W}/>`,
 trophy:`<path d="M20 8h24v14a12 12 0 0 1-24 0zM20 12H10a10 10 0 0 0 10 12M44 12h10a10 10 0 0 1-10 12M32 34v10M22 56h20M26 44h12v12H26z" ${W}/>`,
 palm:`<path d="M32 58c0-14 1-26 4-34" ${W}/><path d="M36 24c-6-8-16-10-26-6 8 0 16 2 20 8M36 24c4-8 14-12 24-8-8 0-15 3-18 9M36 24c-2-9-10-15-20-16 7 3 12 8 14 15M36 24c6-6 15-6 22-1-7-1-14 1-18 6" ${W}/><path d="M18 58h28" ${W}/>`,
 alert:`<path d="M32 8l26 46H6z" ${W}/><path d="M32 26v12" ${W}/><circle cx="32" cy="46" r="3" fill="#fff"/>`,
 bookmark:`<path d="M18 8h28v48L32 46 18 56z" ${W}/>`
};
const CATICON={breaking:"alert",orlando:"palm",politics:"capitol",world:"globe",money:"up",viral:"phone",youtube:"play",movies:"film",celebs:"star",tech:"robot",sports:"ball",saved:"bookmark"};
const KEYS=[[/nvidia|\bchip|semiconductor/i,"chip"],[/word of the year|dictionary/i,"book"],[/movie|box office|\bfilm|premiere|dune|avengers|hunger games|trailer/i,"film"],[/\bstocks?\b.*\b(slide|slides|fall|falls|drop|drops|sink|tumble)/i,"down"],[/tanker|\bship|hormuz|navy|strait/i,"ship"],[/bitcoin|crypto/i,"coin"],[/\b(slide|slides|falls?|drops?|plunges?|crash(es)?|tumbles?)\b/i,"down"],[/\b(rally|record high|soars?|surges?)\b/i,"up"],[/court|execution|judge|trial|lawsuit|sentenc/i,"gavel"],[/congress|senate|shutdown|white house|democrat|republican|election|president/i,"capitol"],[/\brain|flood|storm|hurricane|snow|cold snap/i,"rain"],[/el ni|heatwave|climate|weather/i,"sun"],[/\bai\b|avatar|robot|chatbot|openai|anthropic/i,"robot"],[/youtube|youtuber|creator|mrbeast/i,"play"],[/interview|speaks out|podcast/i,"mic"],[/playoff|championship|bracket|trophy/i,"trophy"],[/football|\bnfl\b|\bnba\b|soccer/i,"ball"]];
function icon(i){if(i.icon&&ICON[i.icon])return i.icon;if(i.cat==="orlando"&&!/hospital|mayor|court|launch/i.test(i.headline))return"palm";const t=i.headline+" "+(i.summary||"");for(const [re,k] of KEYS)if(re.test(t))return k;return CATICON[i.cat]||"alert"}

/* helpers */
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe=u=>/^https:\/\//.test(u||"")?u:"";
const $=id=>document.getElementById(id);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const say=t=>{$("msg").textContent=t};
const key=i=>i.url||i.headline;

let data={items:[],markets:[],ticker:[]},pending=null,cat="all",q="";
const savedMap=load("bn-saved-items",{});   // saved stories are kept whole, so they survive after the feed moves on
const seen=new Set(load("bn-seen",[]));
const isSaved=k=>Object.hasOwn(savedMap,k);
const byKey=k=>data.items.find(i=>key(i)===k)||savedMap[k];

/* pictures: real photo over the category gradient; broken photo -> icon art shows instead */
function pic(i,eager){
  const u=safe(i.image);
  return `<div class="pic${u?" has-img":""}" style="--c:${COL[i.cat]||"#ff2e43"}"><svg viewBox="0 0 64 64" aria-hidden="true">${ICON[icon(i)]}</svg>${u?`<img src="${esc(u)}" alt="" loading="${eager?"eager":"lazy"}" decoding="async" referrerpolicy="no-referrer">`:""}</div>`;
}
document.addEventListener("load",e=>{const t=e.target;if(t.tagName==="IMG"&&t.parentElement?.classList.contains("pic")){if(t.naturalWidth<80)dropImg(t);else t.classList.add("ok")}},true);
document.addEventListener("error",e=>{const t=e.target;if(t.tagName!=="IMG")return;if(t.classList.contains("fav"))t.remove();else if(t.parentElement?.classList.contains("pic"))dropImg(t)},true);
function dropImg(img){img.parentElement.classList.remove("has-img");img.remove()}

/* times */
function rel(iso,fallback){const t=Date.parse(iso);if(isNaN(t))return fallback||"";const m=Math.max(0,Math.round((Date.now()-t)/6e4));
  if(m<1)return"just now";if(m<60)return`${m} min ago`;const h=Math.round(m/60);if(h<24)return`${h} hr ago`;const d=Math.round(h/24);return d===1?"yesterday":`${d} days ago`}
const when=i=>`<time data-t="${esc(i.publishedAt||"")}" data-f="${esc(i.time||"")}">${esc(rel(i.publishedAt,i.time))}</time>`;
const badge=i=>`<div class="meta">${safe(i.sourceLogo)?`<img class="fav" src="${esc(i.sourceLogo)}" alt="" width="18" height="18" loading="lazy" referrerpolicy="no-referrer">`:""}<b>${esc(i.source)}</b><span>·</span>${when(i)}</div>`;
const agoUpd=()=>{const r=rel(data.updated);return r?"Updated "+r:"Updated recently"};
function nextIn(){const t=Date.parse(data.updated);if(isNaN(t))return REFRESH_MIN;const m=(Date.now()-t)/6e4;return Math.max(1,Math.round(REFRESH_MIN-(m%REFRESH_MIN)))}
const status=()=>`${agoUpd()} · next auto-update in ~${nextIn()} min`;
const tickClock=()=>{$("clock").textContent=new Date().toLocaleString([],{weekday:"long",month:"long",day:"numeric",hour:"numeric",minute:"2-digit"})};
tickClock();
setInterval(()=>{tickClock();if(data.updated)$("upd").textContent=agoUpd();document.querySelectorAll("time[data-t]").forEach(el=>{el.textContent=rel(el.dataset.t,el.dataset.f)})},60000);

/* header, ticker, markets */
function header(){
  $("upd").textContent=agoUpd();
  const t=(data.ticker||[]).map(s=>`<span>${esc(s)}</span>`).join("");$("tick").innerHTML=t+t;
  $("mk").innerHTML=(data.markets||[]).map(m=>{const up=m.dir==="up";return`<div style="--c:var(${up?"--up":"--down"})"><small>${esc(m.name)}${m.note?" · "+esc(m.note):""}</small><b>${esc(m.value||m.change)}</b>${m.value?`<em>${up?"▲":"▼"} ${esc(m.change)}</em>`:""}</div>`}).join("");
}

/* top stories deck */
function deck(){
  const tops=(data.items.filter(i=>i.top).length?data.items.filter(i=>i.top):data.items).slice(0,8);
  $("deck").innerHTML=tops.map((i,n)=>`<button type="button" class="slide" data-k="${esc(key(i))}" style="--c:${COL[i.cat]}">${pic(i,n<2)}<div class="tx"><small>${esc(NAME[i.cat]||i.cat)}</small><h3>${esc(i.headline)}</h3><p>${esc(i.summary)}</p>${badge(i)}</div></button>`).join("");
  $("dots").innerHTML=tops.map((_,n)=>`<i class="${n?"":"on"}"></i>`).join("");
  cur=0;$("deck").scrollLeft=0;
}
const slides=()=>[...$("deck").children];
let cur=0;
function go(n){const s=slides();if(!s.length)return;cur=(n+s.length)%s.length;$("deck").scrollTo({left:s[cur].offsetLeft-$("deck").offsetLeft,behavior:"smooth"})}
$("prev").onclick=()=>go(cur-1);$("next").onclick=()=>go(cur+1);
$("deck").addEventListener("keydown",e=>{if(e.key==="ArrowRight"){e.preventDefault();go(cur+1)}if(e.key==="ArrowLeft"){e.preventDefault();go(cur-1)}});
$("deck").addEventListener("scroll",()=>{const s=slides(),x=$("deck").scrollLeft;if(!s.length)return;let best=0;s.forEach((el,n)=>{if(Math.abs(el.offsetLeft-$("deck").offsetLeft-x)<Math.abs(s[best].offsetLeft-$("deck").offsetLeft-x))best=n});cur=best;[...$("dots").children].forEach((d,n)=>d.classList.toggle("on",n===best))},{passive:true});
let auto=setInterval(()=>{if(!document.hidden&&!$("sheet").open)go(cur+1)},7000);
$("deck").addEventListener("pointerdown",()=>{clearInterval(auto)});

/* section buttons and feed */
const pool=k=>k==="saved"?Object.values(savedMap):data.items;
const inCat=(i,k)=>k==="all"||k==="saved"||i.cat===k;
function chips(){$("chips").innerHTML=CATS.map(([k,v,c])=>{const n=pool(k).filter(i=>inCat(i,k)).length;
  return n||k==="saved"?`<button type="button" data-k="${k}" style="--c:${c}" aria-pressed="${k===cat}"><span class="em" aria-hidden="true">${EMOJI[k]||"📰"}</span>${v}<small>${n} ${n===1?"story":"stories"}</small></button>`:""}).join("")}
const match=i=>inCat(i,cat)&&(!q||(i.headline+" "+i.summary+" "+i.source).toLowerCase().includes(q));
const card=i=>{const k=esc(key(i)),sv=isSaved(key(i));return`<article class="it${seen.has(key(i))?" seen":""}" data-k="${k}" style="--c:${COL[i.cat]}" tabindex="0" role="button" aria-label="${esc(i.headline)}"><span class="tag">${esc(NAME[i.cat]||i.cat)}</span>${pic(i)}<div class="tx"><h3>${esc(i.headline)}</h3><p>${esc(i.summary)}</p>${badge(i)}</div><div class="acts"><button type="button" data-save="${k}" aria-pressed="${sv}">${sv?"Saved":"Save"}</button><button type="button" data-copy="${k}">Copy link</button></div></article>`};
function feed(){
  chips();
  const list=pool(cat).filter(match);
  let groups;
  if(cat==="all"&&!q)groups=CATS.slice(2).map(c=>[c[0],list.filter(i=>i.cat===c[0])]).filter(g=>g[1].length);
  else groups=[[cat==="all"?"all":cat,list]];
  $("feed").innerHTML=list.length?groups.map(([k,arr])=>`<section class="sec" style="--c:${COL[k]}"><h2><i></i>${esc(q?`Results for “${q}”`:NAME[k])}<small>${arr.length} ${arr.length>1?"stories":"story"}</small></h2><div class="grid">${arr.map(card).join("")}</div></section>`).join(""):`<p class="empty">${q?`Nothing matches “${esc(q)}”.`:cat==="saved"?"No saved stories yet. Tap Save on any story to keep it here.":"No stories here right now. Check back soon."}</p>`;
}
function render(){header();deck();feed()}
$("chips").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;cat=b.dataset.k;history.replaceState(null,"",cat==="all"?location.pathname:"#"+cat);feed();window.scrollTo({top:$("feed").getBoundingClientRect().top+scrollY-10,behavior:"smooth"})});
$("q").addEventListener("input",e=>{q=e.target.value.trim().toLowerCase();feed()});
addEventListener("hashchange",()=>{const h=location.hash.slice(1);if(NAME[h]){cat=h;feed()}});

function toggleSave(k){if(isSaved(k))delete savedMap[k];else{const i=byKey(k);if(i)savedMap[k]=i}store("bn-saved-items",savedMap)}
async function copy(text,btn){const o=btn.textContent;try{await navigator.clipboard.writeText(text);btn.textContent="Copied!"}catch(e){btn.textContent="Copy failed"}setTimeout(()=>btn.textContent=o,1500)}
document.addEventListener("click",e=>{
  const sv=e.target.closest("[data-save]");if(sv){e.stopPropagation();const k=sv.dataset.save;toggleSave(k);const on=isSaved(k);
    document.querySelectorAll(`[data-save="${CSS.escape(k)}"]`).forEach(b=>{b.setAttribute("aria-pressed",on);b.textContent=on?"Saved":"Save"});
    if(cat==="saved"&&!sv.closest("dialog"))feed();else chips();return}
  const cp=e.target.closest("[data-copy]");if(cp){e.stopPropagation();const i=byKey(cp.dataset.copy);if(i)copy(safe(i.url)||i.headline,cp);return}
  const it=e.target.closest(".it,.slide");if(it){const i=byKey(it.dataset.k);if(i)openSheet(i)}
});
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.classList?.contains("it")){e.preventDefault();const i=byKey(e.target.dataset.k);if(i)openSheet(i)}});

/* story sheet */
function openSheet(i){
  seen.add(key(i));store("bn-seen",[...seen].slice(-300));
  document.querySelectorAll(`.it[data-k="${CSS.escape(key(i))}"]`).forEach(el=>el.classList.add("seen"));
  const k=esc(key(i)),sv=isSaved(key(i)),u=safe(i.url);
  $("sheetbody").innerHTML=`${pic(i,true)}<div class="tx" style="--c:${COL[i.cat]}"><small style="font-weight:800;color:var(--c);text-transform:uppercase">${esc(NAME[i.cat]||i.cat)}</small><h2>${esc(i.headline)}</h2><p>${esc(i.summary)}</p>${badge(i)}<div class="row2">${u?`<a class="main" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Read full story at ${esc(i.source)}</a>`:""}<button type="button" data-save="${k}" aria-pressed="${sv}">${sv?"Saved":"Save"}</button><button type="button" data-copy="${k}">Copy link</button></div></div>`;
  $("sheet").showModal();
}
$("xclose").onclick=()=>$("sheet").close();
$("sheet").addEventListener("click",e=>{if(e.target===$("sheet"))$("sheet").close()});
$("sheet").addEventListener("close",()=>{if(cat==="saved")feed()});

/* loading news: on open, every 5 minutes, when the app is reopened, and on "Update now" */
async function loadNews(){const r=await fetch("news.json?t="+Date.now(),{cache:"no-store"});if(!r.ok)throw new Error(r.status);return r.json()}
const sig=d=>(d.items||[]).map(key).join("|");
function apply(d){data=d;pending=null;$("newpill").hidden=true;render()}
async function check(){
  if(document.hidden)return;
  let d;try{d=await loadNews()}catch(e){return}
  if(!d.updated||d.updated===data.updated||(pending&&pending.updated===d.updated))return;
  if(!data.items.length){apply(d);return}
  if(sig(d)===sig(data)){data=d;header();return}       // same stories, fresher markets: no jump
  pending=d;$("newpill").hidden=false;                   // new stories: let the reader choose when
}
$("newpill").onclick=()=>{if(pending)apply(pending);window.scrollTo({top:0,behavior:"smooth"})};
setInterval(check,CHECK_MS);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)check()});
addEventListener("online",check);

$("upbtn").addEventListener("click",async()=>{
  const b=$("upbtn");b.disabled=true;b.textContent="Updating…";say("");
  try{const d=await loadNews();const fresh=d.updated!==data.updated;apply(d);say((fresh?"Fresh news loaded. ":"You have the latest. ")+status())}
  catch(e){say(navigator.onLine===false?"You're offline. Showing the last saved news.":"Couldn't reach the news right now. Showing the last saved copy.")}
  b.disabled=false;b.textContent="Update now";
});

/* share */
$("shareapp").onclick=async e=>{
  const btn=e.currentTarget;
  if(navigator.share){try{await navigator.share({title:"Brothers Nation",text:"Get on Brothers Nation. Same news feed as me.",url:APP_URL});return}catch(err){if(err?.name==="AbortError")return}}
  copy(APP_URL,btn);
};

/* install as an app */
const standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
let installEvt=null;
addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e});
addEventListener("appinstalled",()=>{installEvt=null;$("install").hidden=true;say("Installed! Open Brothers Nation from your apps.")});
// The button always shows (except inside the installed app). If the browser can't pop up its own
// install box, the button explains how to install in that browser instead.
// On a Windows computer the button downloads the real Brothers Nation app (an installer file).
// On phones and other computers it installs the page as an app instead.
const DOWNLOAD="https://github.com/mrnova6767/brothers-nation/releases/latest/download/Brothers-Nation-Setup.exe";
let inApp=new URLSearchParams(location.search).has("app");
try{if(inApp)sessionStorage.setItem("bn-app","1");else inApp=sessionStorage.getItem("bn-app")==="1"}catch(e){}
const isWinPC=/Windows NT/.test(navigator.userAgent)&&!/Mobile|Android/i.test(navigator.userAgent);
$("install").hidden=standalone||inApp;
if(isWinPC)$("install").textContent="Download app";
function installHelp(){
  const ua=navigator.userAgent;
  if(isIOS)return"On iPhone: open this page in Safari, tap the Share button (the square with an arrow), then choose “Add to Home Screen”.";
  if(/Claude\//.test(ua))return"This is Claude's built-in browser, which can't install apps. Open "+APP_URL+" in Chrome or Edge, then click Install app there.";
  if(/Android/i.test(ua))return"In Chrome, tap the three dots at the top right, then “Add to Home screen” or “Install app”.";
  if(/Edg\//.test(ua))return"In Edge, click the three dots at the top right, then Apps, then “Install Brothers Nation”.";
  if(/Firefox\//.test(ua))return"Firefox can't install apps. Open this page in Chrome or Edge, then click Install app there.";
  if(/Chrome\//.test(ua))return"If it's already installed, open Brothers Nation from your Start menu. If not: click the three dots at the top right of Chrome, then “Cast, save and share”, then “Install page as app”.";
  return"On a Mac in Safari: click Share, then “Add to Dock”. In other browsers, open this page in Chrome and click Install app.";
}
$("install").onclick=async()=>{
  if(isWinPC){
    const a=document.createElement("a");a.href=DOWNLOAD;a.download="";document.body.append(a);a.click();a.remove();
    say("Downloading Brothers-Nation-Setup.exe. When it finishes, open it from your Downloads to install. If Windows shows a blue “Windows protected your PC” box, click “More info”, then “Run anyway”. (Nothing downloading? Open this page in Chrome and click Download app again.)");
    return}
  if(installEvt){installEvt.prompt();const r=await installEvt.userChoice.catch(()=>null);if(r?.outcome==="accepted")$("install").hidden=true;installEvt=null;return}
  if(/Claude\//.test(navigator.userAgent)){ // Claude's built-in browser can't install: hand over the link instead
    let copied=false;try{await navigator.clipboard.writeText(APP_URL);copied=true}catch(e){}
    say((copied?"Link copied. ":"")+"Claude's built-in browser can't install apps. Open Google Chrome, paste the link into the address bar, press Enter, then click Install app there.");return}
  say(installHelp());
};
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});

/* first load */
loadNews().then(d=>{const h=location.hash.slice(1);if(NAME[h])cat=h;apply(d)})
  .catch(()=>{$("upd").textContent="Couldn't load";$("feed").innerHTML='<p class="empty">The news didn\'t load. Check your connection and tap Update now.</p>'});
