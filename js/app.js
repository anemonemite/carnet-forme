// ---------- Carnet Forme : logique de l'app (rendu, repas, musculation, catalogue, séance proposée, minuteur) ----------
// Repris de l'artefact d'origine ; seuls le stockage, les comptes et l'IA ont changé.
import { SPORTS, QUICK, DEFAULT_EX, GROUPS, EQUIP, CATALOG, TEMPLATES, BASE_EX, ISO_EX, CLASSICS } from "./data.js";
import * as storage from "./storage.js";
import { initAuth, showAuth, hideAuth, cachedUser, forgetUser, signOut, changePassword, deleteAccount, frError } from "./auth.js";

const pad=n=>String(n).padStart(2,"0");
const keyOf=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const fromKey=k=>{const[y,m,d]=k.split("-").map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const fmt1=n=>(Math.round(n*10)/10).toLocaleString("fr-FR");
const $=id=>document.getElementById(id);

const state={days:{},settings:{weight:null,factor:1.8,dose:5,weekGoal:3},sel:keyOf(new Date()),month:null};
state.month=(()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),1)})();

// ---------- stockage : tout passe par js/storage.js ----------
function saveDay(k){storage.saveDay(k,state.days[k]||{date:k,protein:[],creatine:false,sports:[]})}
let setTimer=null;
function saveSettings(){
  clearTimeout(setTimer);
  setTimer=setTimeout(()=>storage.saveSettings({...state.settings}),500);
}
function day(k){return state.days[k]||{date:k,protein:[],creatine:false,sports:[]}}
function editDay(k,fn){const d=JSON.parse(JSON.stringify(day(k)));fn(d);state.days[k]=d;saveDay(k);render()}

// ---------- calculs ----------
const target=()=>state.settings.weight?Math.round(state.settings.weight*state.settings.factor):null;
const total=d=>(d.protein||[]).reduce((s,e)=>s+(+e.g||0),0);
function streak(){
  let d=new Date(); if(!day(keyOf(d)).creatine) d=addDays(d,-1);
  let n=0; while(day(keyOf(d)).creatine){n++;d=addDays(d,-1)} return n;
}

// ---------- rendu ----------
function render(){
  const k=state.sel, d=day(k), date=fromKey(k), todayK=keyOf(new Date());
  const lbl=date.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  const ago=Math.round((fromKey(todayK)-date)/864e5);
  $("dayRel").textContent=ago===0?"Aujourd'hui":ago===1?"Hier":"Il y a "+ago+" jours";
  $("dayLabel").textContent=lbl;
  $("nextDay").disabled=k>=todayK;

  const t=target(), tot=total(d);
  $("pTotal").innerHTML=fmt1(tot)+"<small> g</small>";
  $("targetLbl").textContent=t?"/ "+t+" g":"";
  $("setupNote").hidden=!!t;
  $("welcome").hidden=!!state.settings.weight||welcomeOff();
  $("pBar").firstElementChild.style.width=(t?Math.min(100,tot/t*100):0)+"%";
  $("pBar").classList.toggle("done",!!t&&tot>=t);
  $("pStatus").innerHTML=!t?"Objectif à définir":tot>=t?"<b>Objectif atteint</b>":"Encore <b>"+fmt1(t-tot)+" g</b>";

  const kt=state.settings.kcalTarget||null, ktot=(d.kcal||[]).reduce((s,e)=>s+(+e.kcal||0),0);
  $("kTotal").innerHTML=Math.round(ktot).toLocaleString("fr-FR")+"<small> kcal</small>";
  $("kTargetLbl").textContent=kt?"/ "+kt.toLocaleString("fr-FR"):"";
  $("kBar").firstElementChild.style.width=(kt?Math.min(100,ktot/kt*100):0)+"%";
  $("kBar").classList.toggle("done",!!kt&&ktot>=kt);
  $("kStatus").innerHTML=!kt?"Objectif facultatif":ktot>=kt?"<b>Objectif atteint</b>":"Encore <b>"+Math.round(kt-ktot).toLocaleString("fr-FR")+" kcal</b>";

  // liste unique : une ligne par repas, kcal et protéines liées réunies
  const items=[], usedP=new Set();
  (d.kcal||[]).forEach((e,i)=>{
    const pi=e.link?(d.protein||[]).findIndex(p=>p.link===e.link):-1;
    if(pi>=0)usedP.add(pi);
    items.push({label:e.label,kcal:e.kcal,g:pi>=0?d.protein[pi].g:null,est:e.est,desc:e.desc,field:"kcal",i});
  });
  (d.protein||[]).forEach((e,i)=>{if(!usedP.has(i))items.push({label:e.label,kcal:null,g:e.g,field:"protein",i})});
  const ul=$("entries"); ul.innerHTML="";
  if(!items.length){const li=document.createElement("li");li.className="empty";li.style.borderTop="0";li.textContent="Aucun repas noté ce jour. Saisis les kcal et les protéines de ton repas, ou ajoute un shaker.";ul.appendChild(li)}
  items.forEach(it=>{
    const li=document.createElement("li");
    const n=document.createElement("span");n.textContent=it.label||"Repas";
    if(it.est){const tg=document.createElement("span");tg.className="est-tag";tg.textContent="estimé";tg.title=it.desc||"";n.appendChild(tg)}
    const g=document.createElement("span");g.className="g";
    g.textContent=[it.kcal!=null?Math.round(it.kcal)+" kcal":null,it.g!=null?fmt1(it.g)+" g":null].filter(Boolean).join(" · ");
    const b=document.createElement("button");b.className="del";b.setAttribute("aria-label","Supprimer "+(it.label||"ce repas"));b.textContent="×";
    b.onclick=()=>removeEntry(k,it.field,it.i,(it.label||"Repas")+" retiré");
    li.append(n,g,b);ul.appendChild(li);
  });

  const cb=$("creaBtn");cb.classList.toggle("on",!!d.creatine);cb.setAttribute("aria-pressed",d.creatine?"true":"false");
  $("creaTxt").textContent=d.creatine?"Créatine prise":"Pas encore prise";
  $("creaDose").textContent=fmt1(state.settings.dose)+" g de monohydrate";
  $("streak").innerHTML=streak()+"<small>jours d'affilée</small>";

  const chips=$("chips");chips.innerHTML="";
  const rest=Array.isArray(d.sports)&&d.sports.length===0&&d.rest;
  SPORTS.forEach(s=>{
    const b=document.createElement("button");b.className="chip";b.style.setProperty("--c","var(--"+s.id+")");
    const on=(d.sports||[]).includes(s.id);b.setAttribute("aria-pressed",on);
    b.innerHTML='<span class="dot"></span>';b.append(s.name);
    b.onclick=()=>editDay(k,x=>{x.sports=x.sports||[];const i=x.sports.indexOf(s.id);if(i>=0)x.sports.splice(i,1);else{x.sports.push(s.id);x.rest=false}});
    chips.appendChild(b);
  });
  const r=document.createElement("button");r.className="chip rest";r.style.setProperty("--c","var(--repos)");
  r.setAttribute("aria-pressed",!!rest);r.innerHTML='<span class="dot"></span>';r.append("Repos");
  r.onclick=()=>editDay(k,x=>{x.rest=!x.rest;if(x.rest)x.sports=[]});
  chips.appendChild(r);

  renderWorkout();
  renderCatalog();
  renderPlan();
  renderCal();
  renderHome();
  renderGymSettings();
  applyDisplay();
}

function renderCal(){
  const m=state.month, y=m.getFullYear(), mo=m.getMonth(), todayK=keyOf(new Date()), t=target();
  $("hM").textContent=m.toLocaleDateString("fr-FR",{month:"long",year:"numeric"});
  const now=new Date();$("nextMonth").disabled=y>now.getFullYear()||(y===now.getFullYear()&&mo>=now.getMonth());
  const cal=$("cal");cal.innerHTML="";
  ["lun","mar","mer","jeu","ven","sam","dim"].forEach(n=>{const e=document.createElement("div");e.className="dow";e.textContent=n;cal.appendChild(e)});
  const first=(new Date(y,mo,1).getDay()+6)%7, nd=new Date(y,mo+1,0).getDate();
  for(let i=0;i<first;i++){const e=document.createElement("div");e.className="day out";cal.appendChild(e)}
  const counts={};SPORTS.forEach(s=>counts[s.id]=0);
  let trainedDays=0,protHit=0,creaDays=0,elapsed=0;
  for(let dn=1;dn<=nd;dn++){
    const k=y+"-"+pad(mo+1)+"-"+pad(dn), d=day(k), sp=d.sports||[];
    const b=document.createElement("button");b.className="day";
    if(k>todayK)b.classList.add("future"); else elapsed++;
    if(k===todayK)b.classList.add("today");
    if(k===state.sel)b.classList.add("sel");
    if(sp.length){b.classList.add("trained");b.style.setProperty("--c1","var(--"+sp[0]+")");trainedDays++;sp.forEach(s=>counts[s]++)}
    const hit=t&&total(d)>=t; if(hit)protHit++; if(d.creatine)creaDays++;
    b.innerHTML='<span class="n">'+dn+'</span><span class="dots">'+sp.map(s=>'<i style="--c:var(--'+s+')"></i>').join("")+'</span><span class="marks">'+(hit?'<span class="p"></span>':'')+(d.creatine?'<span class="c"></span>':'')+'</span>';
    const label=fromKey(k).toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
    b.setAttribute("aria-label",label+" : "+(sp.length?sp.map(s=>SPORTS.find(x=>x.id===s).name).join(", "):"pas de séance")+(hit?", objectif protéines atteint":"")+(d.creatine?", créatine prise":""));
    if(k<=todayK)b.onclick=()=>{state.sel=k;render();window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}; else b.disabled=true;
    cal.appendChild(b);
  }
  $("legend").innerHTML=SPORTS.map(s=>'<span><i style="--c:var(--'+s.id+')"></i>'+s.name+'</span>').join("")+'<span><i class="bar" style="--c:var(--ok)"></i>Objectif protéines</span><span><i style="--c:var(--accent);width:5px;height:5px"></i>Créatine</span>';
  const el=Math.max(elapsed,1);
  const max=Math.max(1,...Object.values(counts));
  $("bysport").innerHTML=SPORTS.map(s=>'<div class="bs"><span>'+s.name+'</span><span class="t"><i style="--c:var(--'+s.id+');width:'+(counts[s.id]/max*100)+'%"></i></span><span class="v">'+counts[s.id]+'</span></div>').join("");
}

function renderSettings(){
  $("sWeight").value=state.settings.weight??"";
  $("sFactor").value=state.settings.factor;
  $("sDose").value=state.settings.dose;
  $("sKcal").value=state.settings.kcalTarget??"";
  $("sWeekGoal").value=state.settings.weekGoal||3;
}

// ---------- saisie des repas ----------
const newLink=()=>"m"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function addMeal(label,kcal,g,extra){
  editDay(state.sel,x=>{const link=newLink();
    if(kcal>0){x.kcal=x.kcal||[];x.kcal.push(Object.assign({label,kcal:Math.round(kcal),link},extra||{}))}
    if(g>0){x.protein=x.protein||[];x.protein.push({label,g:Math.round(g*10)/10,link})}});
}
const num=id=>parseFloat(String($(id).value).replace(",","."));
$("manualForm").addEventListener("submit",e=>{e.preventDefault();
  const kc=num("kVal"), g=num("cGrams");
  if(!(kc>0)&&!(g>0)){$("manualStatus").hidden=false;$("manualStatus").textContent="Indique au moins les kcal ou les grammes de protéines.";return}
  $("manualStatus").hidden=true;
  addMeal($("kLabel").value.trim()||"Saisie libre",kc,g);
  $("kVal").value="";$("cGrams").value="";$("kLabel").value=""});


// ---------- interactions ----------
$("quick").innerHTML="";
QUICK.forEach(q=>{const b=document.createElement("button");b.className="qbtn";b.innerHTML="<span></span><span></span>";b.firstChild.textContent=q.name;b.lastChild.textContent="+"+fmt1(q.g)+" g";b.title=(q.p?q.p+" · ":"")+fmt1(q.g)+" g de protéines · "+q.kcal+" kcal";b.setAttribute("aria-label","Ajouter "+q.name+(q.p?" ("+q.p+")":"")+" : "+fmt1(q.g)+" g de protéines, "+q.kcal+" kcal");
  b.onclick=()=>addMeal(q.name,q.kcal,q.g);$("quick").appendChild(b)});
$("creaBtn").onclick=()=>editDay(state.sel,x=>{x.creatine=!x.creatine});
$("prevDay").onclick=()=>{state.sel=keyOf(addDays(fromKey(state.sel),-1));syncMonth();render()};
$("nextDay").onclick=()=>{const n=keyOf(addDays(fromKey(state.sel),1));if(n<=keyOf(new Date())){state.sel=n;syncMonth();render()}};
$("goToday").onclick=()=>{state.sel=keyOf(new Date());syncMonth();render()};
$("prevMonth").onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()-1,1);renderCal()};
$("nextMonth").onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()+1,1);renderCal()};
$("openSettings").onclick=()=>openSettingsAt("sWeight"); // Réglages : en bas de l'Accueil
function syncMonth(){const d=fromKey(state.sel);state.month=new Date(d.getFullYear(),d.getMonth(),1)}
[["sWeight","weight"],["sFactor","factor"],["sDose","dose"],["sKcal","kcalTarget"],["sWeekGoal","weekGoal"]].forEach(([id,f])=>$(id).addEventListener("input",()=>{
  const v=parseFloat(String($(id).value).replace(",","."));state.settings[f]=v>0?v:((f==="weight"||f==="kcalTarget")?null:state.settings[f]);render();saveSettings()}));

// ---------- suppression avec annulation ----------
let undo=null, toastTimer=null;
function removeEntry(k,field,i,msg){
  const before=JSON.parse(JSON.stringify(day(k)));
  const link=(before[field]||[])[i]&&before[field][i].link;
  editDay(k,x=>{if(link){x.protein=(x.protein||[]).filter(e=>e.link!==link);x.kcal=(x.kcal||[]).filter(e=>e.link!==link)}else x[field].splice(i,1)});
  undo={k,before};
  $("toastTxt").textContent=msg;$("toast").hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$("toast").hidden=true;undo=null},6000);
}
// bandeau « Annuler » pour une action qui ne touche pas une journée (ex. retirer un exercice de la proposition)
function showUndo(msg,fn){
  undo={fn};
  $("toastTxt").textContent=msg;$("toast").hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$("toast").hidden=true;undo=null},6000);
}
$("undoBtn").onclick=()=>{
  if(!undo)return;const u=undo;undo=null;
  if(u.fn)u.fn();
  else editDay(u.k,x=>{Object.keys(x).forEach(f=>delete x[f]);Object.assign(x,JSON.parse(JSON.stringify(u.before)))});
  clearTimeout(toastTimer);$("toast").hidden=true;
};

// ---------- musculation ----------
const norm=x=>String(x||"").trim().toLowerCase();
const shortDate=k=>fromKey(k).toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"});
const fmtSets=sets=>sets.map(x=>fmt1(x.kg)+" kg × "+x.reps).join(" · ");
// séries d'échauffement (w:true) : comptées dans le tonnage, mais exclues des records, de la progression et des comptes de séries
const work=sets=>(sets||[]).filter(s=>!s.w);
const best=sets=>Math.max(0,...work(sets).map(x=>+x.kg||0));
// tonnage = somme charge × reps ; pour les tractions, la charge = poids de corps + lest
// exercices au poids du corps : part du poids de corps comptée dans le tonnage (le champ kg sert alors au lest)
const BW_SHARE=[[/traction|pull[- ]?up|chin[- ]?up/i,1],[/^\s*dips\s*$/i,1],[/pompe|push[- ]?up/i,0.65]];
const bwShare=ex=>{const o=origOf(ex||""),m=BW_SHARE.find(([r])=>r.test(ex||"")||r.test(o));return m?m[1]:0}; // nom d'origine si renommé
const isBW=ex=>bwShare(ex)>0;
const effKg=(ex,kg)=>bwShare(ex)*(+state.settings.weight||0)+(+kg||0);
// exercices faits bras par bras (haltères) : tonnage ×2 ; réglable par exercice
const DEF_ARM=/halt[eè]re|dumbbell|unilat|curl(?!.*barre)/i;
const perArm=ex=>{const o=(state.settings.perArm||{})[norm(ex)];return o===undefined?DEF_ARM.test(ex||"")||DEF_ARM.test(origOf(ex||"")):!!o};
const vol=(ex,sets)=>(sets||[]).reduce((s,x)=>s+effKg(ex,x.kg)*(+x.reps||0),0)*(perArm(ex)?2:1);
const fmtKg=n=>Math.round(n).toLocaleString("fr-FR")+" kg";
// une série en texte : 60×10, PDC×15 (sans charge), PDC+10×8 (lest), 45 s (gainage)
const setTxt=(ex,x)=>isHold(ex)&&!(+x.kg)?x.reps+" s":(+x.kg>0?(isBW(ex)?"PDC+":"")+fmt1(x.kg):"PDC")+"×"+x.reps;
// séries d'une séance passée, pour l'affichage : échauffement en jaune, dégressive en violet (nom au survol)
function setsLine(ex,sets){
  const f=document.createDocumentFragment();
  (sets||[]).forEach((x,i)=>{
    if(i)f.append("  ");
    const s=document.createElement("span");s.textContent=setTxt(ex,x);
    if(x.w){s.className="h-warm";s.title="échauffement"}else if(x.d){s.className="h-drop";s.title="dégressive"}
    f.appendChild(s);
  });
  return f;
}
// ---------- salles de sport ----------
// machines et poulies : charges pas comparables d'une salle à l'autre, on ne compare qu'avec les séances de la même salle
// (réglages gyms = liste des salles, lastGym = dernière utilisée ; chaque jour garde sa salle dans day.gym)
const gyms=()=>Array.isArray(state.settings.gyms)?state.settings.gyms:[];
const gymOf=k=>(state.days[k]&&state.days[k].gym)||null;
const gymDep=ex=>gyms().length>0&&["machine","poulie"].includes(equipOf(ex));
// salle de comparaison d'un exercice pour le jour k (null = toutes les salles)
const cmpGym=(ex,k)=>gymDep(ex)?(gymOf(k)||state.settings.lastGym||null):null;
// une séance de muscu qui commence prend la dernière salle utilisée
function stampGym(x){const g=state.settings.lastGym;if(!x.gym&&g&&gyms().includes(g))x.gym=g}
const gymMsg=(t,kind)=>{const m=$("gymMsg");m.hidden=!t;m.textContent=t||"";m.className="msg"+(kind?" "+kind:"")};
// ajoute une salle (nom unique, accents et majuscules ignorés) ; renvoie le nom retenu ou null
function addGym(name){
  const n=String(name||"").trim().replace(/ +/g," ");if(!n)return null;
  const same=gyms().find(g=>fold(g)===fold(n));if(same)return same;
  state.settings.gyms=gyms().concat(n);saveSettings();return n;
}
// choisir la salle du jour (toucher la salle déjà choisie l'enlève) ; elle devient la salle par défaut
function pickGym(k,g){
  const cur=gymOf(k);
  editDay(k,x=>{if(cur===g)delete x.gym;else x.gym=g});
  if(cur!==g){state.settings.lastGym=g;saveSettings()}
}
// renommer une salle : liste, salle par défaut et toutes les séances
function renameGym(old,nw){
  state.settings.gyms=gyms().map(g=>g===old?nw:g);
  if(state.settings.lastGym===old)state.settings.lastGym=nw;
  Object.keys(state.days).forEach(k=>{if(state.days[k].gym===old){state.days[k].gym=nw;saveDay(k)}});
  saveSettings();render();
}
let gymAdding=false, gymEditing=null;
// ligne « Salle » de la fiche Musculation
const typingIn=el=>{const a=document.activeElement;return !!(a&&el.contains(a)&&a.matches("input,select"))};
function renderGymRow(){
  const k=state.sel, el=$("woGym"), cur=gymOf(k);
  if(typingIn(el))return; // ne pas effacer un nom de salle en cours de saisie
  el.innerHTML='<span class="lbl">Salle</span><div class="chips hscroll gymchips"></div>';
  const box=el.querySelector(".gymchips");
  gyms().forEach(g=>{const b=document.createElement("button");b.type="button";b.className="chip";b.textContent=g;b.setAttribute("aria-pressed",cur===g);b.onclick=()=>pickGym(k,g);box.appendChild(b)});
  if(gymAdding){
    const f=document.createElement("form");f.className="gymadd inline";
    f.innerHTML='<input type="text" maxlength="40" placeholder="Nom de la salle" aria-label="Nom de la nouvelle salle" autocomplete="off" autocapitalize="sentences"><button type="submit" class="addset">OK</button>';
    const i=f.querySelector("input");
    f.addEventListener("submit",e=>{e.preventDefault();const g=addGym(i.value);gymAdding=false;if(g){if(gymOf(k)!==g)pickGym(k,g);else render()}else renderGymRow()});
    i.addEventListener("keydown",e=>{if(e.key==="Escape"){gymAdding=false;renderGymRow()}});
    el.appendChild(f);setTimeout(()=>i.focus(),0);
  }else{
    const a=document.createElement("button");a.type="button";a.className="chip gym-add";a.textContent=gyms().length?"+ Salle":"+ Ajouter ta salle";
    a.setAttribute("aria-label","Ajouter une salle");a.onclick=()=>{gymAdding=true;renderGymRow()};box.appendChild(a);
  }
}
// section « Mes salles » des Réglages
function renderGymSettings(){
  if(typingIn($("gymList")))return;
  const ul=$("gymList");ul.innerHTML="";
  if(!gyms().length){const li=document.createElement("li");li.className="empty";li.textContent="Aucune salle pour l'instant.";ul.appendChild(li)}
  gyms().forEach(g=>{
    const li=document.createElement("li");
    if(gymEditing===g){
      const f=document.createElement("form");f.className="gymadd";
      f.innerHTML='<input type="text" maxlength="40" aria-label="Nouveau nom de la salle"><button type="submit" class="ghost">OK</button>';
      const i=f.querySelector("input");i.value=g;
      f.addEventListener("submit",e=>{e.preventDefault();const n=i.value.trim().replace(/ +/g," ");
        if(n&&n!==g&&gyms().some(x=>x!==g&&fold(x)===fold(n)))return gymMsg("Une salle porte déjà ce nom.","err");
        gymEditing=null;gymMsg("");if(n&&n!==g)renameGym(g,n);else renderGymSettings()});
      li.appendChild(f);setTimeout(()=>{i.focus();i.select()},0);
    }else{
      const nm=document.createElement("span");nm.className="gname";nm.textContent=g;
      const used=Object.keys(state.days).filter(k=>state.days[k].gym===g).length;
      const c=document.createElement("span");c.className="gcount";c.textContent=used?plural(used,"séance","séances"):"";
      const rn=document.createElement("button");rn.type="button";rn.className="linkbtn";rn.textContent="Renommer";rn.onclick=()=>{gymEditing=g;renderGymSettings()};
      const del=document.createElement("button");del.type="button";del.className="del";del.textContent="×";del.setAttribute("aria-label","Retirer "+g+" de la liste");
      // retirer de la liste ; les séances gardent le nom de leur salle
      del.onclick=()=>{const before=gyms().slice(),last=state.settings.lastGym;
        state.settings.gyms=gyms().filter(x=>x!==g);if(last===g)state.settings.lastGym=null;saveSettings();render();
        showUndo(g+" retirée de la liste",()=>{state.settings.gyms=before;state.settings.lastGym=last;saveSettings();render()})};
      li.append(nm,c,rn,del);
    }
    ul.appendChild(li);
  });
  // séances de muscu passées sans salle : les attribuer en une fois
  const past=Object.keys(state.days).filter(k=>!state.days[k].gym&&(state.days[k].workout||[]).some(e=>(e.sets||[]).length));
  $("gymPast").hidden=!past.length||!gyms().length;
  if(!$("gymPast").hidden){
    $("gymPastTxt").textContent=past.length>1?past.length+" séances de musculation n'ont pas de salle. Elles étaient à :":"1 séance de musculation n'a pas de salle. Elle était à :";
    const sel=$("gymPastSel"), keep=sel.value;sel.innerHTML="";gyms().forEach(g=>sel.add(new Option(g,g)));if(gyms().includes(keep))sel.value=keep;
  }
}
$("gymAddForm").addEventListener("submit",e=>{e.preventDefault();const g=addGym($("gymNew").value);$("gymNew").value="";if(g){gymMsg("");render()}});
$("gymPastGo").onclick=()=>{
  const g=$("gymPastSel").value;if(!g)return;
  const keys=Object.keys(state.days).filter(k=>!state.days[k].gym&&(state.days[k].workout||[]).some(e=>(e.sets||[]).length));
  keys.forEach(k=>{state.days[k].gym=g;saveDay(k)});render();
  gymMsg(plural(keys.length,"séance attribuée","séances attribuées")+" à "+g+".","ok");
  showUndo(plural(keys.length,"séance attribuée","séances attribuées")+" à "+g,()=>{keys.forEach(k=>{delete state.days[k].gym;saveDay(k)});gymMsg("");render()});
};
// séances passées d'un exercice, les plus récentes d'abord (gym : seulement celles de cette salle)
function prevSessions(ex,k,n,gym){
  const out=[];
  Object.keys(state.days).filter(x=>x<k&&(!gym||gymOf(x)===gym)).sort().reverse().some(dk=>{
    const w=(state.days[dk].workout||[]).find(e=>norm(e.ex)===norm(ex)&&work(e.sets).length);
    if(w)out.push({k:dk,sets:work(w.sets),all:w.sets}); // sets : séries de travail, all : avec l'échauffement (tonnage)
    return out.length>=n;
  });
  return out;
}
let woDirty=false;
// pour la recherche : minuscules, sans accents (« developpe » trouve « Développé », « oeuf » trouve « œuf »)
const fold=s=>norm(s).normalize("NFD").replace(/\p{M}/gu,"").replace(/œ/g,"oe").replace(/æ/g,"ae");
// tous les exercices connus : les plus faits d'abord, puis les classiques, puis le reste du catalogue et tes exercices perso
function allNames(){
  const count={};
  Object.values(state.days).forEach(x=>(x.workout||[]).forEach(e=>{if(e.ex)count[e.ex]=(count[e.ex]||0)+1}));
  const used=Object.keys(count).sort((a,b)=>count[b]-count[a]||a.localeCompare(b,"fr"));
  const seen=new Set(used.map(fold));
  const rest=DEFAULT_EX.filter(n=>!isHidden(n)).map(shown).concat(fullCatalog().filter(c=>c[5]!=="wait").map(c=>c[0]));
  return used.concat(rest.filter(n=>!seen.has(fold(n))&&seen.add(fold(n))));
}
function addExercise(name){
  name=name.trim();if(!name)return;
  const known=allNames().find(v=>fold(v)===fold(name)); // même exercice malgré les accents ou majuscules
  name=known||name.charAt(0).toUpperCase()+name.slice(1);
  // un exercice du catalogue supprimé puis retapé revient dans le catalogue
  const back=!known&&CATALOG.find(c=>isHidden(c[0])&&fold(shown(c[0]))===fold(name));
  if(back){name=shown(back[0]);state.settings.hiddenEx=hiddenEx().filter(h=>h!==norm(back[0]));plan=null;saveSettings()}
  (day(state.sel).workout||[]).forEach(e=>folded.add(state.sel+"|"+e.ex));folded.delete(state.sel+"|"+name);woCardOpen=true;
  editDay(state.sel,x=>{x.workout=x.workout||[];x.workout.push({ex:name,sets:[]});x.sports=x.sports||[];if(!x.sports.includes("muscu"))x.sports.push("muscu");x.rest=false;stampGym(x)});
  $("woName").value="";renderSugg();
}
function renderSugg(){
  const q=fold($("woName").value), words=q.split(/\s+/).filter(Boolean);
  const today=new Set((day(state.sel).workout||[]).map(e=>fold(e.ex)));
  const names=allNames().filter(n=>!today.has(fold(n)));
  let list;
  if(!words.length)list=names.slice(0,8);
  else{
    // d'abord les noms qui contiennent tous les mots tapés, puis les exercices dont les muscles ou le groupe correspondent
    const gName=Object.fromEntries(GROUPS), info=new Map(fullCatalog().map(c=>[fold(c[0]),fold((c[3]||"")+" "+(gName[c[1]]||""))]));
    const has=(txt)=>words.every(w=>txt.includes(w));
    const byName=names.filter(n=>has(fold(n))), byMuscle=names.filter(n=>!has(fold(n))&&has(info.get(fold(n))||""));
    list=byName.concat(byMuscle).slice(0,12);
  }
  $("suggLbl").textContent=q?(list.length?"Suggestions":"Nouvel exercice : touche Ajouter pour le créer"):"Exercices fréquents · touche pour ajouter";
  const box=$("exSugg");box.innerHTML="";
  list.forEach(n=>{const b=document.createElement("button");b.type="button";b.className="chip";b.textContent=n;b.onclick=()=>addExercise(n);box.appendChild(b)});
}
$("woName").addEventListener("input",renderSugg);
const folded=new Set(); let woCardOpen=true, lastAdded=null;
const setMode=new Map(); // type choisi pour la prochaine série de chaque exercice (jour|nom → "w" échauffement, "d" dégressive)
// ↻ dans la séance : exercice suivant du même groupe (mêmes critères que la séance proposée : tes habitudes, puis les classiques),
// sans doublon dans la séance ; on fait défiler les choix, puis on repart du début
let swapAsk=null, swapCands=null; const swapSeen={};
function swapPick(k,wi){
  const list=day(k).workout||[], w=list[wi], g=w&&groupOf(w.ex);
  if(!g)return null; // exercice pas encore classé : pas de groupe, pas de remplaçant
  swapCands=swapCands||buildPlan(k,0).candsFor; // calculé une fois par affichage
  const inDay=new Set(list.map(e=>norm(e.ex))), pool=swapCands(g).filter(n=>!inDay.has(norm(n)));
  const seen=swapSeen[k+"|"+wi]||[];
  return pool.find(n=>!seen.includes(norm(n)))||pool[0]||null;
}
function swapExercise(k,wi){
  const n=swapPick(k,wi), old=(day(k).workout||[])[wi];if(!n||!old)return;
  const key=k+"|"+wi, seen=swapSeen[key]||[norm(old.ex)];
  swapSeen[key]=seen.includes(norm(n))?[norm(old.ex),norm(n)]:seen.concat(norm(n)); // liste parcourue : on repart du début
  if(folded.has(k+"|"+old.ex))folded.add(k+"|"+n);
  // un exercice venu de la séance proposée garde un objectif, recalculé pour le nouvel exercice
  const p=old.plan?progression(n,k):null;
  undoable(k,old.ex+" remplacé par "+n,x=>{x.workout[wi]=p?{ex:n,sets:[],plan:Object.assign({sets:p.sets,reps:p.reps,kg:p.kg},p.deload?{deload:true}:{})}:{ex:n,sets:[]}});
  const c=$("woList").querySelectorAll(".ex")[wi];const b=c&&c.querySelector(".mv-swap:not(:disabled)");b&&b.focus();
}
function renderWorkout(){
  const k=state.sel, d=day(k), list=d.workout||[];
  const show=(d.sports||[]).includes("muscu");
  $("woCard").hidden=!show;
  if(!show)return;
  const box=$("woList");
  if(box.contains(document.activeElement)&&document.activeElement.tagName==="INPUT"){woDirty=true;return}
  woDirty=false;swapCands=null;
  renderSugg();
  const nSets=list.reduce((s,e)=>s+work(e.sets).length,0);
  const tot=list.reduce((s,e)=>s+vol(e.ex,e.sets),0);
  $("woCount").textContent=list.length?list.length+" exo"+(list.length>1?"s":"")+" · "+nSets+" série"+(nSets>1?"s":"")+(tot?" · "+fmtKg(tot):""):"";
  $("woTotal").hidden=!tot;
  if(tot){
    const prevDay=Object.keys(state.days).filter(x=>x<k&&(state.days[x].workout||[]).some(e=>(e.sets||[]).length)).sort().pop();
    const pt=prevDay?(state.days[prevDay].workout||[]).reduce((s,e)=>s+vol(e.ex,e.sets),0):0;
    $("woTotal").innerHTML='<span class="lbl">Tonnage de la séance</span><b>'+fmtKg(tot)+'</b>'+(pt?'<span class="cmp">séance précédente ('+shortDate(prevDay)+') : '+fmtKg(pt)+'</span>':'');
  }
  renderWoTime();
  renderGymRow();
  $("woToggle").setAttribute("aria-expanded",woCardOpen);
  $("woBody").hidden=!woCardOpen;
  // « Tout replier » (ou « Tout déplier » si tout est déjà replié), affiché dès 2 exercices
  const allFolded=list.length>0&&list.every(w=>folded.has(k+"|"+w.ex));
  $("foldAll").hidden=list.length<2;$("foldAll").textContent=allFolded?"Tout déplier":"Tout replier";
  box.innerHTML="";
  if(!list.length){
    const p=document.createElement("p");p.className="empty";p.style.margin="0";p.textContent="Ajoute ton premier exercice ci-dessous, ou laisse l'app te proposer une séance avec les charges à viser.";box.appendChild(p);
    // raccourci vers la séance proposée (onglet Exercices), qui revient ici avec « Ajouter à la séance »
    const b=document.createElement("button");b.type="button";b.className="primary wo-plan";b.textContent="Proposer une séance";
    b.onclick=()=>{showView("exercices");planShift=0;plan=buildPlan(state.sel,0);renderPlan();window.scrollTo({top:0})};
    b.hidden=tabHidden("exercices"); // onglet Exercices masqué dans les Réglages : pas de raccourci
    box.appendChild(b);
  }
  list.forEach((w,wi)=>{
    const g=cmpGym(w.ex,k), sets=w.sets||[], prev=prevSessions(w.ex,k,5,g), last=prev[0];
    const elsewhere=g&&!last?prevSessions(w.ex,k,1)[0]:null; // jamais fait dans cette salle : la dernière fois ailleurs, pour info
    const id=k+"|"+w.ex, open=!folded.has(id);
    const ex=document.createElement("div");ex.className="ex";
    const head=document.createElement("div");head.className="ex-head";
    const tg=document.createElement("button");tg.type="button";tg.className="ex-toggle";tg.setAttribute("aria-expanded",open);
    tg.innerHTML='<span class="chev" aria-hidden="true">›</span><span class="ex-name"></span><span class="ex-meta"></span>';
    tg.querySelector(".ex-name").textContent=w.ex;
    const wk=work(sets), nWarm=sets.length-wk.length; // séries de travail / d'échauffement
    let meta=wk.length?wk.length+" série"+(wk.length>1?"s":"")+" · "+fmtKg(vol(w.ex,sets)):nWarm?"échauffement · "+fmtKg(vol(w.ex,sets)):"à faire";
    if(last&&wk.length){const diff=best(sets)-best(last.sets);if(diff>0)meta+=" ↑";}
    tg.querySelector(".ex-meta").textContent=meta;
    tg.onclick=()=>{open?folded.add(id):folded.delete(id);renderWorkout()};
    const del=document.createElement("button");del.className="del";del.setAttribute("aria-label","Supprimer l'exercice "+w.ex);del.textContent="×";
    del.onclick=()=>undoable(k,w.ex+" retiré",x=>x.workout.splice(wi,1));
    // monter / descendre l'exercice dans la séance ; le focus reste sur le bouton pour enchaîner
    const move=(to,cls)=>{editDay(k,x=>{x.workout.splice(to,0,x.workout.splice(wi,1)[0])});
      const b=$("woList").querySelectorAll(".ex")[to];const f=b&&b.querySelector("."+cls+":not(:disabled)");f&&f.focus()};
    const up=document.createElement("button");up.type="button";up.className="del mv mv-up";up.textContent="↑";up.setAttribute("aria-label","Monter "+w.ex);up.disabled=wi===0;up.onclick=()=>move(wi-1,"mv-up");
    const down=document.createElement("button");down.type="button";down.className="del mv mv-down";down.textContent="↓";down.setAttribute("aria-label","Descendre "+w.ex);down.disabled=wi===list.length-1;down.onclick=()=>move(wi+1,"mv-down");
    if(list.length<2){up.hidden=down.hidden=true}
    // remplacer par un autre exercice du même groupe ; confirmation seulement si des séries sont déjà notées
    const next=swapPick(k,wi), rr=document.createElement("button");rr.type="button";rr.className="del mv mv-swap";rr.textContent="↻";
    rr.setAttribute("aria-label","Remplacer "+w.ex+" par un autre exercice");rr.title=next?"Autre exercice":"Pas d'autre exercice dans ce groupe";rr.disabled=!next;
    rr.onclick=()=>{if(sets.length){swapAsk=id;renderWorkout();const c=$("woList").querySelectorAll(".ex")[wi];c&&c.querySelector(".swap-go").focus()}else swapExercise(k,wi)};
    head.append(tg,up,down,rr,del);ex.appendChild(head);
    if(swapAsk===id&&next){
      const c=document.createElement("div");c.className="confirm";
      c.innerHTML='<p></p><div class="btnrow"><button type="button" class="danger solid swap-go">Remplacer</button><button type="button" class="ghost swap-no">Annuler</button></div>';
      c.querySelector("p").textContent="Remplacer "+w.ex+" par "+next+" ? "+(sets.length>1?"Les "+sets.length+" séries notées seront supprimées.":"La série notée sera supprimée.");
      c.querySelector(".swap-go").onclick=()=>{swapAsk=null;swapExercise(k,wi)};
      c.querySelector(".swap-no").onclick=()=>{swapAsk=null;renderWorkout()};
      ex.appendChild(c);
    }
    if(open){
      const body=document.createElement("div");body.className="ex-body";
      const info=document.createElement("div");info.className="last";
      if(last){info.textContent="Dernière fois ("+shortDate(last.k)+(g?", "+g:"")+") : ";const b=document.createElement("b");b.appendChild(setsLine(w.ex,last.all));info.appendChild(b)}
      else if(elsewhere){info.textContent="Nouveau à "+g+" · ailleurs ("+(gymOf(elsewhere.k)||"salle non notée")+", "+shortDate(elsewhere.k)+") : ";const b=document.createElement("b");b.appendChild(setsLine(w.ex,elsewhere.all));info.appendChild(b)}
      else info.textContent="Premier enregistrement de cet exercice.";
      if(last&&wk.length){const diff=best(sets)-best(last.sets);if(diff>0){const u=document.createElement("span");u.className="up";u.textContent=" ↑ +"+fmt1(diff)+" kg";info.appendChild(u)}}
      body.appendChild(info);
      // objectif : celui enregistré (séance proposée, ou fixé à la 1re série), sinon calculé tant qu'aucune série de travail n'est notée
      const calc=!w.plan&&!wk.length?progression(w.ex,k):null, goal=w.plan||calc;
      if(goal){const g=document.createElement("div");g.className="ex-goal";g.textContent="Objectif : ";const b=document.createElement("b");b.textContent=planTxt(w.ex,goal);g.appendChild(b);
        if(calc&&calc.why)g.title=calc.why;
        if(wk.length)g.appendChild(document.createTextNode(" · "+wk.length+"/"+goal.sets+" séries"));body.appendChild(g)}
      if(sets.length){
        const v=vol(w.ex,sets), vl=document.createElement("div");vl.className="last";
        vl.textContent="Total : ";const b=document.createElement("b");b.textContent=fmtKg(v);vl.appendChild(b);
        if(last){const pv=vol(w.ex,last.all||last.sets);if(pv){const d=Math.round((v-pv)/pv*100);const c=document.createElement("span");c.className=d>0?"up":"";c.textContent=" ("+(d>0?"+":"")+d+" % vs dernière fois : "+fmtKg(pv)+")";vl.appendChild(c)}}
        if(perArm(w.ex))vl.appendChild(document.createTextNode(" · ×2 (par bras)"));
        if(isBW(w.ex)){const sh=bwShare(w.ex);vl.appendChild(document.createTextNode(state.settings.weight?" · "+(sh<1?Math.round(sh*100)+" % du ":"")+"poids de corps ("+fmt1(state.settings.weight*sh)+" kg) inclus":" · renseigne ton poids dans les Réglages pour compter le poids de corps"))}
        body.appendChild(vl);
      }
      if(sets.length){
        const row=document.createElement("div");row.className="setchips";
        sets.forEach((st,si)=>{
          const kind=st.w?"warm":st.d?"drop":""; // w : échauffement, d : dégressive (simple étiquette)
          const c=document.createElement("span");c.className="setchip"+(kind?" "+kind:"");
          // toucher la série fait défiler son type : travail → échauffement → dégressive → travail
          const t=document.createElement("button");t.type="button";t.className="st";t.textContent=setTxt(w.ex,st);
          if(kind){const tag=document.createElement("span");tag.className="wtag";tag.textContent=st.w?"échauff.":"dégressive";t.prepend(tag)}
          const nextLbl=st.w?"dégressive":st.d?"série de travail":"échauffement";
          t.setAttribute("aria-label","Série "+(si+1)+" : "+setTxt(w.ex,st)+(st.w?", échauffement":st.d?", dégressive":"")+". Toucher pour la passer en "+nextLbl);
          t.onclick=()=>undoable(k,"Série "+(si+1)+" : "+nextLbl,x=>{const s=x.workout[wi].sets[si];if(s.w){delete s.w;s.d=true}else if(s.d)delete s.d;else s.w=true});
          const b=document.createElement("button");b.type="button";b.className="sdel";b.setAttribute("aria-label","Supprimer la série "+(si+1));b.textContent="×";
          b.onclick=()=>undoable(k,"Série "+(si+1)+" retirée",x=>x.workout[wi].sets.splice(si,1));
          c.append(t,b);row.appendChild(c);
        });
        body.appendChild(row);
      }
      // préremplissage : dernière série de travail du jour, sinon l'objectif, sinon la dernière série de la fois précédente
      const mode=setMode.get(id)||"", warm=mode==="w", drop=mode==="d", warms=sets.filter(s=>s.w);
      // (en mode échauffement : la dernière série de chauffe du jour)
      const ref=warm&&warms.length?warms[warms.length-1]:wk.length?wk[wk.length-1]:(goal&&goal.kg!=null?{kg:goal.kg,reps:goal.reps}:(last?last.sets[last.sets.length-1]:null));
      const pdc=isBW(w.ex)||equipOf(w.ex)==="pdc"; // exercice au poids du corps : le champ kg sert au lest
      const f=document.createElement("form");f.className="setform";
      f.innerHTML='<input id="kg-'+wi+'" type="number" inputmode="decimal" min="0" step="0.5" placeholder="'+(pdc?"lest":"kg")+'" aria-label="'+(pdc?"Lest en kg, laisser vide pour le poids du corps":"Charge en kg")+'"><span class="x" aria-hidden="true">kg ×</span><input id="rp-'+wi+'" type="number" inputmode="numeric" min="1" step="1" placeholder="reps" aria-label="Répétitions"><button class="addset'+(warm?" warm":drop?" drop":"")+'" type="submit">'+(warm?"+ Échauff.":drop?"+ Dégressive":"+ Série")+'</button>';
      if(ref){f.querySelector("#kg-"+wi).value=pdc&&!(+ref.kg)?"":ref.kg;f.querySelector("#rp-"+wi).value=ref.reps}
      f.addEventListener("submit",e=>{e.preventDefault();
        let kg=parseFloat(String(f.querySelector("#kg-"+wi).value).replace(",",".")), r=parseInt(f.querySelector("#rp-"+wi).value,10);
        // exercice au poids du corps : charge vide = sans lest ; ailleurs la charge reste obligatoire
        if(String(f.querySelector("#kg-"+wi).value).trim()===""&&pdc)kg=0;
        if(!(kg>=0)){f.querySelector("#kg-"+wi).focus();return}
        if(!(r>0)){f.querySelector("#rp-"+wi).focus();return}
        document.activeElement&&document.activeElement.blur();
        editDay(k,x=>{const it=x.workout[wi];it.sets=it.sets||[];
          // 1re série de travail sans objectif enregistré : on fige l'objectif calculé (il ne bouge plus pendant la séance)
          if(!warm&&!it.plan&&!work(it.sets).length){const p=progression(it.ex,k);it.plan=Object.assign({sets:p.sets,reps:p.reps,kg:p.kg},p.deload?{deload:true}:{})}
          it.sets.push(Object.assign({kg,reps:r,t:Date.now()},warm?{w:true}:drop?{d:true}:{}));stampGym(x); // t : heure de la série, w : échauffement, d : dégressive
          // une série notée après la fin enregistrée : la séance reprend (la fin redevient automatique)
          if(x.muscuTime&&x.muscuTime.end&&k===keyOf(new Date())&&toMin(x.muscuTime.end)<=toMin(hhmm(Date.now()))){delete x.muscuTime.end;if(!x.muscuTime.start)delete x.muscuTime}});
        if(!drop)startRest(restDur); // une dégressive s'enchaîne sans repos
      });
      body.appendChild(f);
      // type de la prochaine série ; il reste choisi pour enchaîner (plusieurs chauffes, plusieurs dégressives)
      const sm=document.createElement("div");sm.className="setmode";
      sm.innerHTML='<span class="lbl">Type</span><div class="restchips" role="group" aria-label="Type de la prochaine série"></div>';
      [["","Travail","Série normale"],["w","Échauff.","Échauffement : compté dans le tonnage, mais pas dans les records, la progression ni le compte de séries"],["d","Dégressive","Série normale, simplement notée dégressive (pas de minuteur de repos)"]].forEach(([m,l,tip])=>{
        const b=document.createElement("button");b.type="button";b.textContent=l;b.title=tip;b.setAttribute("aria-pressed",mode===m);
        b.onclick=()=>{if(m)setMode.set(id,m);else setMode.delete(id);renderWorkout();const e=$("woList").querySelectorAll(".ex")[wi];const s=e&&e.querySelector(".addset");s&&s.focus()};
        sm.lastChild.appendChild(b);
      });
      body.appendChild(sm);
      const arm=document.createElement("button");arm.type="button";arm.className="armtoggle";arm.setAttribute("aria-pressed",perArm(w.ex));
      arm.innerHTML='<span class="sw" aria-hidden="true"></span>Charge et reps par bras (tonnage ×2)';
      arm.onclick=()=>{const m=Object.assign({},state.settings.perArm||{});m[norm(w.ex)]=!perArm(w.ex);state.settings.perArm=m;saveSettings();renderWorkout()};
      body.appendChild(arm);
      if(prev.length>1){
        const det=document.createElement("details");det.className="hist";
        det.innerHTML="<summary>Historique</summary><ul></ul>";
        prev.forEach(pv=>{const li=document.createElement("li");li.innerHTML="<span></span><span></span>";li.firstChild.textContent=shortDate(pv.k);li.lastChild.appendChild(setsLine(w.ex,pv.all));det.querySelector("ul").appendChild(li)});
        // petite légende des couleurs, seulement si l'historique contient des séries d'échauffement ou dégressives
        const hasW=prev.some(pv=>pv.all.some(x=>x.w)), hasD=prev.some(pv=>pv.all.some(x=>x.d));
        if(hasW||hasD){const lg=document.createElement("li");lg.className="h-legend";lg.innerHTML=(hasW?"<span class=\"h-warm\">■ échauffement</span>":"")+(hasD?"<span class=\"h-drop\">■ dégressive</span>":"");det.querySelector("ul").appendChild(lg)}
        body.appendChild(det);
      }
      ex.appendChild(body);
    }
    box.appendChild(ex);
  });
}
$("woList").addEventListener("focusout",()=>setTimeout(()=>{if(woDirty&&!$("woList").contains(document.activeElement))renderWorkout()},0));
$("woToggle").onclick=()=>{woCardOpen=!woCardOpen;renderWorkout()};
// ---------- heures de la séance de musculation ----------
// automatiques : début = heure de la 1re série, fin = heure de la dernière (champ t de chaque série) ;
// corrigeables d'un tap, la correction est gardée dans day.muscuTime = {start:"HH:MM", end:"HH:MM"}
const hhmm=ms=>{const d=new Date(ms);return pad(d.getHours())+":"+pad(d.getMinutes())};
const toMin=s=>{const [h,m]=String(s).split(":").map(Number);return h*60+m};
const fmtDur=m=>m>=60?Math.floor(m/60)+" h "+pad(m%60):m+" min";
const LIVE_MS=20*60000; // aujourd'hui, une série notée il y a moins de 20 min : la séance est « en cours »
function sessionTime(k){
  const d=day(k), o=d.muscuTime||{}, ts=[];
  (d.workout||[]).forEach(e=>(e.sets||[]).forEach(s=>{if(s.t)ts.push(s.t)}));
  const first=ts.length?Math.min(...ts):null, last=ts.length?Math.max(...ts):null;
  const live=!o.end&&last!=null&&k===keyOf(new Date())&&Date.now()-last<LIVE_MS;
  const start=o.start||(first!=null?hhmm(first):null), end=o.end||(last!=null?hhmm(last):null);
  const until=live?hhmm(Date.now()):end;
  const dur=start&&until&&toMin(until)>toMin(start)?toMin(until)-toMin(start):null;
  return {start,end,live,dur};
}
let timeEdit=null; // "start" ou "end" pendant la correction d'une heure
function renderWoTime(){
  const k=state.sel, el=$("woTime"), hasSets=(day(k).workout||[]).some(e=>(e.sets||[]).length), st=sessionTime(k);
  el.hidden=!hasSets&&!st.start;
  if(el.hidden)return;
  const part=(which,val,empty)=>{
    if(timeEdit===which)return '<input type="time" class="t-in" data-w="'+which+'" value="'+(val||"")+'" aria-label="'+(which==="start"?"Heure de début":"Heure de fin")+'">';
    return '<button type="button" class="t-btn" data-w="'+which+'" aria-label="'+(which==="start"?"Modifier l\'heure de début":"Modifier l\'heure de fin")+'">'+(val||empty)+'</button>';
  };
  el.innerHTML='<span aria-hidden="true">🕒</span> '+part("start",st.start,"début ?")+' → '+(st.live&&timeEdit!=="end"?'<button type="button" class="t-btn live" data-w="end" aria-label="Séance en cours, modifier l\'heure de fin">en cours</button>':part("end",st.end,"fin ?"))+
    (st.dur?' <span class="t-dur">· '+fmtDur(st.dur)+'</span>':'')+
    (st.live&&!timeEdit?' <button type="button" class="t-end">Terminer</button>':'');
  const endBtn=el.querySelector(".t-end");
  // « Terminer » : la fin est maintenant (sans attendre les 20 min), le minuteur de repos s'arrête
  if(endBtn)endBtn.onclick=()=>{
    const now=hhmm(Date.now()), d=sessionTime(k).dur;
    if(tInt||!$("timer").hidden)stopRest();
    undoable(k,"Séance terminée"+(d?" · "+fmtDur(d):""),x=>{x.muscuTime=Object.assign({},x.muscuTime||{},{end:now})});
  };
  el.querySelectorAll(".t-btn").forEach(b=>b.onclick=()=>{timeEdit=b.dataset.w;renderWoTime();const i=el.querySelector(".t-in");i&&i.focus()});
  const inp=el.querySelector(".t-in");
  if(inp){
    // enregistré en quittant le champ (« OK » sur iPhone, Entrée sur ordinateur) ; champ vidé = retour à l'heure automatique ; Échap annule
    const w=inp.dataset.w, before=inp.value;
    const save=()=>{
      if(timeEdit!==w)return;timeEdit=null;
      const v=inp.value;if(v===before){renderWoTime();return}
      editDay(k,x=>{const o=Object.assign({},x.muscuTime||{});if(v)o[w]=v;else delete o[w];if(Object.keys(o).length)x.muscuTime=o;else delete x.muscuTime});
    };
    inp.addEventListener("blur",save);
    inp.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();inp.blur()}else if(e.key==="Escape"){timeEdit=null;renderWoTime()}});
  }
}
// pendant une séance en cours, la durée avance toute seule ; « en cours » laisse place à l'heure de fin 20 min après la dernière série
setInterval(()=>{if(!document.hidden&&!$("woTime").hidden&&!timeEdit&&(sessionTime(state.sel).live||$("woTime").querySelector(".live")))renderWoTime()},30000);
$("foldAll").onclick=()=>{
  const k=state.sel, ids=(day(k).workout||[]).map(w=>k+"|"+w.ex), all=ids.every(id=>folded.has(id));
  ids.forEach(id=>all?folded.delete(id):folded.add(id));renderWorkout();
};
$("woForm").addEventListener("submit",e=>{e.preventDefault();addExercise($("woName").value)});
// ---------- minuteur de repos ----------
let restDur=90, tEnd=0, tTotal=0, tInt=null, actx=null, wlock=null, tHide=null;
try{const v=parseInt(localStorage.getItem("carnet-forme-rest"),10);if(v>0)restDur=v}catch(e){}
function paintRestChips(){[...$("restChips").children].forEach(b=>b.setAttribute("aria-pressed",+b.dataset.s===restDur))}
$("restChips").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;restDur=+b.dataset.s;try{localStorage.setItem("carnet-forme-rest",restDur)}catch(_){}paintRestChips();if(tInt)startRest(restDur)});
paintRestChips();
const mmss=s=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
// sons du minuteur : un bip court à 3, 2 et 1 s, puis un signal plus long et plus aigu pour la reprise
// volume réglable par appareil (Réglages > Minuteur) : timbre plus riche et plus fort quand on monte
const BIP={doux:{wave:"sine",vol:.3},normal:{wave:"triangle",vol:.7},fort:{wave:"square",vol:.5}};
let bipLevel="normal";
try{const v=localStorage.getItem("carnet-forme-bip");if(BIP[v])bipLevel=v}catch(e){}
function tone(freq,at,dur,vol){
  const b=BIP[bipLevel], o=actx.createOscillator(),g=actx.createGain();o.type=b.wave;o.frequency.value=freq;o.connect(g);g.connect(actx.destination);
  const st=actx.currentTime+at;g.gain.setValueAtTime(.0001,st);g.gain.exponentialRampToValueAtTime(vol*b.vol,st+.02);g.gain.exponentialRampToValueAtTime(.0001,st+dur);o.start(st);o.stop(st+dur+.02);
}
// fréquences vers 2 000 Hz : là où l'oreille et les haut-parleurs de téléphone portent le mieux
function beep(kind){
  if(!actx)return;
  try{
    if(actx.state==="suspended")actx.resume();
    if(kind==="tick")tone(1600,0,.14,1);
    else{tone(2000,0,.18,1);tone(2000,.24,.18,1);tone(2600,.48,.55,1)}
  }catch(e){}
}
// réglage du volume : boutons Doux / Normal / Fort, et « Tester » joue le signal de reprise
function renderBipSetting(){[...$("bipChips").children].forEach(b=>b.setAttribute("aria-pressed",b.dataset.v===bipLevel))}
$("bipChips").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;bipLevel=b.dataset.v;try{localStorage.setItem("carnet-forme-bip",bipLevel)}catch(_){}renderBipSetting();testBip()});
function testBip(){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();beep("go")}catch(e){}}
$("bipTest").onclick=testBip;
renderBipSetting();
let lastCue=null; // dernière seconde déjà signalée (évite de bipper deux fois la même)
function startRest(sec){
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();if(actx.state==="suspended")actx.resume()}catch(e){actx=null}
  clearTimeout(tHide);clearInterval(tInt);
  tTotal=sec;tEnd=Date.now()+sec*1000;lastCue=null;
  $("timer").classList.remove("done");$("tLbl").textContent="Repos";$("timer").hidden=false;document.body.classList.add("timing");
  try{if(navigator.wakeLock&&!wlock)navigator.wakeLock.request("screen").then(l=>{wlock=l;l.addEventListener("release",()=>{wlock=null})}).catch(()=>{})}catch(e){}
  tick();tInt=setInterval(tick,250);
}
function tick(){
  const rem=Math.ceil((tEnd-Date.now())/1000);
  // compte à rebours sonore sur les 3 dernières secondes, le chiffre pulse en même temps
  if(rem>3)lastCue=null;
  else if(rem>=1&&lastCue!==rem){lastCue=rem;beep("tick");try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}}
  $("timer").classList.toggle("soon",rem>=1&&rem<=3);
  if(rem<=0){
    clearInterval(tInt);tInt=null;beep("go");try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}
    $("tTime").textContent="0:00";$("tLbl").textContent="C'est reparti !";$("tProg").style.width="0%";$("timer").classList.add("done");
    tHide=setTimeout(stopRest,8000);return;
  }
  $("tTime").textContent=mmss(rem);
  $("tProg").style.width=Math.max(0,(tEnd-Date.now())/(tTotal*1000)*100)+"%";
}
function stopRest(){
  clearInterval(tInt);tInt=null;clearTimeout(tHide);$("timer").hidden=true;$("timer").classList.remove("soon");document.body.classList.remove("timing");
  try{wlock&&wlock.release()}catch(e){}wlock=null;
}
$("restGo").onclick=()=>startRest(restDur);
$("tPlus").onclick=()=>{if(tInt){tEnd+=15000;tTotal+=15}else startRest(15);tick()};
$("tStop").onclick=stopRest;
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&tInt){try{actx&&actx.state!=="running"&&actx.resume()}catch(e){}tick()}});

function undoable(k,msg,fn){
  const before=JSON.parse(JSON.stringify(day(k)));
  editDay(k,fn);
  undo={k,before};
  $("toastTxt").textContent=msg;$("toast").hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$("toast").hidden=true;undo=null},6000);
}

// ---------- catalogue d'exercices ----------
const cat={q:"",group:null,equip:null,open:new Set()};
// ---------- exercices ajoutés depuis les séances : classés à la main (pas d'IA en phase 1) ----------
const customEx=()=>Array.isArray(state.settings.customEx)?state.settings.customEx:[];
// exercices du catalogue renommés : réglage renamed = {nom d'origine en minuscules : nouveau nom}
const renamedMap=()=>state.settings.renamed&&typeof state.settings.renamed==="object"?state.settings.renamed:{};
const shown=n=>renamedMap()[norm(n)]||n; // nom affiché d'un exercice du catalogue
// nom d'origine d'un exercice renommé (sert aux règles qui dépendent du nom : type, classiques, poids du corps…)
const origOf=n=>{const r=renamedMap(),k=Object.keys(r).find(o=>norm(r[o])===norm(n));if(!k)return n;const c=CATALOG.find(c=>norm(c[0])===k);return c?c[0]:n};
// exercices du catalogue supprimés par l'utilisateur : réglage hiddenEx = [noms d'origine en minuscules]
const hiddenEx=()=>Array.isArray(state.settings.hiddenEx)?state.settings.hiddenEx:[];
const isHidden=orig=>hiddenEx().includes(norm(orig));
const inCatalog=n=>CATALOG.some(c=>!isHidden(c[0])&&norm(shown(c[0]))===norm(n))||customEx().some(c=>norm(c.n)===norm(n));
const usedNames=()=>{const m=new Map();Object.values(state.days).forEach(x=>(x.workout||[]).forEach(e=>{if(e.ex&&!m.has(norm(e.ex)))m.set(norm(e.ex),e.ex)}));return [...m.values()]};
const unclassified=()=>usedNames().filter(n=>!inCatalog(n));
function fullCatalog(){
  const mine=customEx().map(c=>[c.n,c.g,c.e,c.m||"",c.c||[],"mine"]);
  const wait=unclassified().map(n=>[n,"autres",null,"Touche pour choisir son groupe et son matériel",[],"wait"]);
  return CATALOG.filter(c=>!isHidden(c[0])).map(c=>[shown(c[0])].concat(c.slice(1))).concat(mine,wait);
}
// séances où un exercice est enregistré (dates, de la plus récente à la plus ancienne)
const daysWith=n=>Object.keys(state.days).filter(k=>(state.days[k].workout||[]).some(e=>norm(e.ex)===norm(n))).sort().reverse();
// supprimer un exercice : retiré du catalogue (ou de tes exercices perso) et de toutes les séances où il est noté
function deleteExercise(n){
  const before={settings:JSON.parse(JSON.stringify(state.settings)),days:{}};
  const base=CATALOG.find(c=>!isHidden(c[0])&&norm(shown(c[0]))===norm(n));
  if(base)state.settings.hiddenEx=hiddenEx().concat(norm(base[0]));
  state.settings.customEx=customEx().filter(c=>norm(c.n)!==norm(n));
  const pa=Object.assign({},state.settings.perArm||{});if(norm(n) in pa){delete pa[norm(n)];state.settings.perArm=pa}
  daysWith(n).forEach(k=>{
    const d=state.days[k];before.days[k]=JSON.parse(JSON.stringify(d));
    d.workout=d.workout.filter(e=>norm(e.ex)!==norm(n));saveDay(k);
  });
  cat.open.delete(n);deleting=null;plan=null;saveSettings();render();
  showUndo(n+" supprimé",()=>{
    state.settings=before.settings;
    Object.keys(before.days).forEach(k=>{state.days[k]=before.days[k];saveDay(k)});
    plan=null;saveSettings();render();
  });
}
let deleting=null; // exercice dont la confirmation de suppression est ouverte
function deleteForm(n){
  const ks=daysWith(n), nSets=ks.reduce((t,k)=>t+(state.days[k].workout||[]).filter(e=>norm(e.ex)===norm(n)).reduce((a,e)=>a+(e.sets||[]).length,0),0);
  const c=document.createElement("div");c.className="confirm del-ex";
  const p=document.createElement("p");c.appendChild(p);
  const btns=document.createElement("div");btns.className="btnrow";
  const go=document.createElement("button");go.type="button";go.className="danger solid";
  const no=document.createElement("button");no.type="button";no.className="ghost";
  no.onclick=()=>{deleting=null;renderCatalog()};
  if(!ks.length){
    p.textContent="Supprimer "+n+" du catalogue ? Il n'a jamais été noté dans une séance.";
    go.textContent="Oui, supprimer";no.textContent="Non";
    go.onclick=()=>deleteExercise(n);
    btns.append(go,no);c.appendChild(btns);
    setTimeout(()=>no.focus(),0);
    return c;
  }
  const b=document.createElement("b");b.textContent="Attention : ";p.appendChild(b);
  p.appendChild(document.createTextNode(n+" est enregistré dans "+plural(ks.length,"séance","séances")+" (dernière le "+shortDate(ks[0])+")"+
    (nSets?", avec "+plural(nSets,"série notée","séries notées"):"")+". Le supprimer l'effacera aussi de "+(ks.length>1?"ces séances":"cette séance")+" et de ton historique."));
  const lbl=document.createElement("label");lbl.className="del-type";lbl.textContent="Tape CONFIRMER pour valider";
  const inp=document.createElement("input");inp.type="text";inp.autocomplete="off";inp.setAttribute("autocapitalize","characters");inp.setAttribute("autocorrect","off");inp.spellcheck=false;inp.placeholder="CONFIRMER";
  lbl.appendChild(inp);c.appendChild(lbl);
  const ok=()=>inp.value.trim().toUpperCase()==="CONFIRMER";
  go.textContent="Supprimer définitivement";no.textContent="Annuler";go.disabled=true;
  inp.addEventListener("input",()=>{go.disabled=!ok()});
  inp.addEventListener("keydown",ev=>{if(ev.key==="Enter"&&ok()){ev.preventDefault();inp.blur();deleteExercise(n)}});
  go.onclick=()=>{if(ok()){inp.blur();deleteExercise(n)}};
  btns.append(go,no);c.appendChild(btns);
  setTimeout(()=>inp.focus(),0);
  return c;
}
// renommer un exercice : catalogue (réglage renamed), exercice perso, et tout l'historique des séances
function renameExercise(old,nw){
  const base=CATALOG.find(c=>!isHidden(c[0])&&norm(shown(c[0]))===norm(old));
  if(base){const r=Object.assign({},renamedMap()),k=norm(base[0]);if(norm(nw)===k)delete r[k];else r[k]=nw;state.settings.renamed=r}
  else if(customEx().some(c=>norm(c.n)===norm(old)))state.settings.customEx=customEx().map(c=>norm(c.n)===norm(old)?Object.assign({},c,{n:nw}):c);
  const pa=Object.assign({},state.settings.perArm||{});
  if(norm(old) in pa&&norm(old)!==norm(nw)){pa[norm(nw)]=pa[norm(old)];delete pa[norm(old)];state.settings.perArm=pa}
  Object.keys(state.days).forEach(k=>{
    const d=state.days[k];
    if((d.workout||[]).some(e=>norm(e.ex)===norm(old))){d.workout=d.workout.map(e=>norm(e.ex)===norm(old)?Object.assign({},e,{ex:nw}):e);saveDay(k)}
  });
  if(cat.open.delete(old))cat.open.add(nw);
  plan=null;saveSettings();render();
}
let renaming=null; // exercice dont le formulaire « Renommer » est ouvert
function renameForm(n){
  const f=document.createElement("form");f.className="classify";
  f.innerHTML='<label class="full">Nouveau nom<input name="nm" type="text" maxlength="60" autocomplete="off" autocapitalize="sentences"></label>'+
    '<p class="msg err full" hidden></p><div class="acts"><button class="addset" type="submit">Renommer</button><button class="ghost" type="button">Annuler</button></div>';
  const inp=f.elements.nm, msg=f.querySelector(".msg");inp.value=n;
  f.querySelector(".ghost").onclick=()=>{renaming=null;renderCatalog()};
  f.addEventListener("submit",ev=>{ev.preventDefault();
    const nw=inp.value.trim().replace(/ +/g," ");
    if(!nw){msg.hidden=false;msg.textContent="Indique un nom.";return}
    if(nw===n){renaming=null;renderCatalog();return}
    // pas deux exercices du même nom (accents et majuscules ignorés), sauf pour changer la casse ou un accent du même exercice
    if(fold(nw)!==fold(n)&&allNames().concat(fullCatalog().map(c=>c[0])).some(x=>fold(x)===fold(nw))){msg.hidden=false;msg.textContent="Un exercice porte déjà ce nom.";return}
    renaming=null;document.activeElement&&document.activeElement.blur();
    renameExercise(n,nw);
    showUndo(n+" renommé en "+nw,()=>renameExercise(nw,n));
  });
  setTimeout(()=>{inp.focus();inp.select()},0);
  return f;
}
let editing=null; // exercice perso dont le formulaire de classement est rouvert
// enregistre (ou corrige) le groupe, le matériel et les muscles d'un exercice créé par l'utilisateur
function saveCustom(n,g,e,m){
  const old=customEx().find(c=>norm(c.n)===norm(n));
  state.settings.customEx=customEx().filter(c=>norm(c.n)!==norm(n)).concat({n,g,e:e||null,m:m.slice(0,80),c:old&&old.c||[]});
  editing=null;saveSettings();render();
}
function classifyForm(n,cur){
  const f=document.createElement("form");f.className="classify";
  f.innerHTML='<label>Groupe musculaire<select name="g"></select></label><label>Matériel<select name="e"></select></label>'+
    '<label class="full">Muscles travaillés (facultatif)<input name="m" type="text" maxlength="80" placeholder="ex. Moyen fessier"></label>'+
    '<p class="msg err full" hidden></p><div class="acts"><button class="addset" type="submit">Enregistrer</button></div>';
  const el=f.elements;
  el.g.add(new Option("Choisir…",""));GROUPS.forEach(([v,l])=>el.g.add(new Option(l,v)));
  [["","Aucun / autre"]].concat(EQUIP).forEach(([v,l])=>el.e.add(new Option(l,v)));
  if(cur){el.g.value=cur.g;el.e.value=cur.e||"";el.m.value=cur.m||""}
  if(cur){const c=document.createElement("button");c.type="button";c.className="ghost";c.textContent="Annuler";c.onclick=()=>{editing=null;renderCatalog()};f.querySelector(".acts").appendChild(c)}
  f.addEventListener("submit",ev=>{ev.preventDefault();
    if(!el.g.value){const m=f.querySelector(".msg");m.hidden=false;m.textContent="Choisis un groupe musculaire.";return}
    document.activeElement&&document.activeElement.blur();
    saveCustom(n,el.g.value,el.e.value,el.m.value.trim())});
  return f;
}
function filterBtns(id,list,key){
  const box=$(id);box.innerHTML="";
  [[null,"Tous"]].concat(list).forEach(([v,l])=>{const b=document.createElement("button");b.type="button";b.textContent=l;b.setAttribute("aria-pressed",cat[key]===v);
    b.onclick=()=>{cat[key]=v;filterBtns(id,list,key);renderCatalog()};box.appendChild(b)});
}
filterBtns("fEquip",EQUIP,"equip");
$("exSearch").addEventListener("input",()=>{cat.q=norm($("exSearch").value);renderCatalog()});
function lastDone(name){const k=Object.keys(state.days).filter(x=>(state.days[x].workout||[]).some(e=>norm(e.ex)===norm(name)&&(e.sets||[]).length)).sort().pop();return k||null}
function renderCatalog(){
  // ne pas effacer un formulaire de classement en cours de saisie
  const act=document.activeElement;if($("catList").contains(act)&&act.matches("input,select"))return;
  const k=state.sel, today=new Set((day(k).workout||[]).map(e=>norm(e.ex)));
  const isToday=k===keyOf(new Date());
  $("exTarget").textContent="Les exercices s'ajoutent à la séance "+(isToday?"d'aujourd'hui":"du "+shortDate(k))+". Ceux que tu crées dans une séance s'ajoutent ici : choisis leur groupe pour qu'ils entrent dans les séances proposées.";
  const gName=Object.fromEntries(GROUPS), eName=Object.fromEntries(EQUIP);
  const all=fullCatalog();
  filterBtns("fGroup",GROUPS.filter(([id])=>id!=="autres"||all.some(c=>c[1]==="autres")),"group");
  const list=all.filter(([n,g,e,m])=>(!cat.group||g===cat.group)&&(!cat.equip||e===cat.equip)&&(!cat.q||norm(n+" "+m+" "+gName[g]).includes(cat.q)));
  $("exCount").textContent=list.length+" exercice"+(list.length>1?"s":"");
  const box=$("catList");box.innerHTML="";
  if(!list.length){const p=document.createElement("p");p.className="empty";p.textContent="Aucun exercice ne correspond. Essaie un autre filtre, ou crée l'exercice depuis l'onglet Séances.";box.appendChild(p);return}
  list.forEach(([n,g,e,m,cues,kind])=>{
    const open=cat.open.has(n);
    const it=document.createElement("div");it.className="cat";
    const row=document.createElement("div");row.className="cat-row";
    const main=document.createElement("button");main.type="button";main.className="cat-main";main.setAttribute("aria-expanded",open);
    main.innerHTML='<span class="cat-name"><span class="chev" aria-hidden="true">›</span><span></span></span><span class="cat-sub"></span>';
    main.querySelector(".cat-name span:last-child").textContent=n;
    main.querySelector(".cat-sub").textContent=m;
    main.onclick=()=>{open?cat.open.delete(n):cat.open.add(n);renderCatalog()};
    const add=document.createElement("button");add.type="button";add.className="cat-add";
    const inDay=today.has(norm(n));add.disabled=inDay;add.textContent=inDay?"✓ Ajouté":"+ Séance";
    add.setAttribute("aria-label",inDay?n+" est déjà dans la séance":"Ajouter "+n+" à la séance");
    add.onclick=()=>{const before=JSON.parse(JSON.stringify(day(k)));addExercise(n);undo={k,before};
      $("toastTxt").textContent=n+" ajouté à la séance";$("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$("toast").hidden=true;undo=null},6000)};
    row.append(main,add);it.appendChild(row);
    const tags=document.createElement("div");tags.className="tags";
    if(e){const eq=document.createElement("span");eq.className="eq";eq.textContent=eName[e];tags.appendChild(eq)}
    if(kind){const t=document.createElement("span");t.className="eq "+kind;t.textContent=kind==="mine"?"Ajouté par toi":"À classer";tags.appendChild(t)}
    if(tags.children.length)it.appendChild(tags);
    if(open){
      const ul=document.createElement("ul");ul.className="cues";cues.forEach(c=>{const li=document.createElement("li");li.textContent=c;ul.appendChild(li)});it.appendChild(ul);
      if(renaming===n)it.appendChild(renameForm(n));
      else if(deleting===n)it.appendChild(deleteForm(n));
      else{
        if(kind==="wait"||(kind==="mine"&&editing===n))it.appendChild(classifyForm(n,kind==="mine"?customEx().find(c=>norm(c.n)===norm(n)):null));
        const acts=document.createElement("div");acts.className="cat-acts";
        if(kind==="mine"&&editing!==n){const b=document.createElement("button");b.type="button";b.className="cat-act";b.textContent="Modifier le classement";b.onclick=()=>{editing=n;renderCatalog()};acts.appendChild(b)}
        const rn=document.createElement("button");rn.type="button";rn.className="cat-act";rn.textContent="Renommer";rn.onclick=()=>{renaming=n;editing=null;deleting=null;renderCatalog()};acts.appendChild(rn);
        const dl=document.createElement("button");dl.type="button";dl.className="cat-act danger-link";dl.textContent="Supprimer";dl.setAttribute("aria-label","Supprimer "+n);dl.onclick=()=>{deleting=n;renaming=null;editing=null;renderCatalog()};acts.appendChild(dl);
        it.appendChild(acts);
      }
      const ld=lastDone(n);const l=document.createElement("div");l.className="cat-last";l.textContent=ld?"Dernière fois : "+shortDate(ld):"Jamais fait pour l'instant";it.appendChild(l);
    }
    box.appendChild(it);
  });
}

// ---------- séance proposée ----------
// Réglages retenus : objectif prise de muscle, séance d'environ 45 min (5 exercices), 48 h de repos par groupe.
const REST_DAYS=2;  // un groupe travaillé il y a moins de 2 jours est encore en récupération
// full body : jambes, pecs, dos, épaules, plus le bras (biceps ou triceps) le moins travaillé récemment
function fullBody(since){
  const oldest=gs=>gs.map((g,i)=>({g,i,d:since(g)==null?999:since(g)})).sort((a,b)=>b.d-a.d||a.i-b.i)[0].g;
  return {id:"full",name:"Full body",groups:[["jambes",1],["pecs",1],["dos",1],["epaules",1],[oldest(["biceps","triceps"]),1]]};
}
// groupes principaux d'une séance : ceux qui doivent être reposés pour la proposer
const mainGroups=t=>t.main||(t.id==="full"?["jambes","pecs","dos","epaules"]:t.groups.filter(([,c])=>c>=2).map(([g])=>g));
// séances qu'on ne propose qu'à la demande (bouton + de « Prochaine séance ») ; only : seulement ce matériel
const UPPER={id:"upper",name:"Haut du corps",main:["pecs","dos","epaules"],groups:[["pecs",1],["dos",1],["epaules",1],["biceps",1],["triceps",1]]};
const BODYW={id:"pdc",name:"Poids du corps",main:["jambes","pecs","dos"],only:"pdc",groups:[["jambes",1],["pecs",1],["dos",1],["triceps",1],["abdos",1]]};
// choix du bouton + : [id, libellé]
const PLAN_TYPES=[["full","Full body"],["upper","Haut du corps"],["pull","Pull (tirage)"],["push","Push (poussée)"],["legs","Legs (jambes)"],["pdc","Poids du corps"]];
const groupOf=n=>{const c=fullCatalog().find(c=>norm(c[0])===norm(n));return c?c[1]:null};
const equipOf=n=>{const c=fullCatalog().find(c=>norm(c[0])===norm(n));return c?c[2]:null};
const dayDiff=(a,b)=>Math.round((fromKey(a)-fromKey(b))/864e5);
const isHold=ex=>/gainage|planche/i.test(ex||"")||/gainage|planche/i.test(origOf(ex||"")); // exercice tenu : le champ reps contient des secondes
const planTxt=(ex,p)=>p.sets+" × "+p.reps+(isHold(ex)?" s":"")+(p.kg==null?"":(isBW(ex)||!p.kg)?(p.kg>0?" · PDC+"+fmt1(p.kg)+" kg":isHold(ex)?"":" · PDC"):" · "+fmt1(p.kg)+" kg");
let plan=null, planShift=0;

// type d'exercice → fourchette de reps (prise de muscle)
const inList=(list,n)=>list.some(x=>norm(x)===norm(n));
function exType(ex){
  const g=groupOf(ex);
  if(g==="abdos")return "abdos";
  if(inList(BASE_EX,origOf(ex)))return "base";
  if(inList(ISO_EX,origOf(ex))||["biceps","triceps","mollets"].includes(g))return "iso";
  return "autre";
}
const RANGES={base:[6,10],autre:[8,12],iso:[10,15],abdos:[12,20]};
const TYPE_ORDER={base:0,autre:1,iso:2,abdos:3};

function sessionLog(k){
  return Object.keys(state.days).filter(x=>x<=k&&(state.days[x].workout||[]).some(e=>(e.sets||[]).length)).sort().reverse();
}
// dernières séances d'un exercice (la plus récente d'abord), avec l'objectif qui avait été proposé
function exHistory(ex,k,n,gym){
  const out=[];
  Object.keys(state.days).filter(x=>x<k&&(!gym||gymOf(x)===gym)).sort().reverse().some(dk=>{
    const w=(state.days[dk].workout||[]).find(e=>norm(e.ex)===norm(ex)&&work(e.sets).length);
    if(w)out.push({k:dk,sets:work(w.sets),plan:w.plan});
    return out.length>=n;
  });
  return out;
}
// performance d'une séance : charge max, puis total de reps à cette charge
function perf(sets){const t=best(sets);return {t,r:sets.filter(x=>(+x.kg||0)===t).reduce((a,x)=>a+(+x.reps||0),0)}}
const beats=(a,b)=>a.t>b.t||(a.t===b.t&&a.r>b.r);
// stagnation : les 3 dernières séances n'ont pas battu la meilleure performance d'avant
// (sauf si une séance allégée a déjà été proposée récemment : on laisse le temps de remonter)
function stalled(h){
  if(h.length<4||h.slice(0,3).some(x=>x.plan&&x.plan.deload))return false;
  const ref=h.slice(3).map(x=>perf(x.sets)).reduce((m,p)=>beats(p,m)?p:m);
  return !h.slice(0,3).some(x=>beats(perf(x.sets),ref));
}
function progression(ex,k){
  const type=exType(ex), hold=isHold(ex), [lo,hi]=hold?[30,60]:RANGES[type], unit=hold?" s":" reps";
  const gym=cmpGym(ex,k), h=exHistory(ex,k+"~",8,gym), prev=h[0];
  if(!prev){
    const other=gym&&exHistory(ex,k+"~",1)[0]; // déjà fait, mais dans une autre salle
    if(other)return {sets:3,reps:lo,kg:null,why:"Nouveau à "+gym+" : trouve ta charge pour "+lo+" à "+hi+" reps (ailleurs le "+shortDate(other.k)+" : "+other.sets.map(x=>setTxt(ex,x)).join(", ")+")."};
    return {sets:3,reps:lo,kg:null,why:hold?"Nouveau : tiens "+lo+" à "+hi+" s par série.":"Nouveau : choisis une charge qui te permet "+lo+" à "+hi+" reps propres."};
  }
  const s=prev.sets, top=best(s), topSets=s.filter(x=>(+x.kg||0)===top);
  const minR=Math.min(...topSets.map(x=>+x.reps||0)), n=Math.max(3,Math.min(4,s.length));
  const gap=dayDiff(k,prev.k), when=shortDate(prev.k), last=s.map(x=>setTxt(ex,x)).join(", ");
  const said="Le "+when+" : "+last+" → ";
  if(gap>21)return {sets:n,reps:minR,kg:top,why:"Reprise après "+gap+" jours : mêmes charges que le "+when+"."};
  // stagnation : on allège de 10 % et on ajoute une série, en visant le haut de la fourchette
  if(stalled(h)){
    const kg=top>0?Math.round(top*0.9*2)/2:top;
    return {sets:Math.min(6,s.length+1),reps:hold?Math.max(lo,minR):hi,kg,deload:true,stall:true,
      why:"⚠ Pas de progrès depuis 3 séances : "+(top>0?"on allège de 10 % ("+fmt1(top)+" → "+fmt1(kg)+" kg) et ":"")+"on ajoute une série"+(hold?"":" en visant "+hi+" reps")+" pour relancer."};
  }
  if(hold)return {sets:n,reps:minR+5,kg:top,why:said+"tiens 5 s de plus.",up:true};
  // sans charge (poids du corps) : lest de 2,5 kg pour les tractions et dips en haut de fourchette, sinon une rep de plus
  if(!top){
    if(bwShare(ex)===1&&minR>=hi)return {sets:n,reps:lo,kg:2.5,why:said+hi+" reps tenues : ajoute 2,5 kg de lest et repars à "+lo+" reps.",up:true};
    return {sets:n,reps:minR+1,kg:0,why:said+"vise une rep de plus.",up:true};
  }
  // double progression : on monte les reps jusqu'au haut de la fourchette, puis la charge
  if(minR>=hi){
    const step=(equipOf(ex)==="halteres"||perArm(ex))?2:2.5;
    return {sets:n,reps:lo,kg:top+step,why:said+hi+" reps tenues sur toutes les séries : +"+fmt1(step)+" kg et on repart à "+lo+" reps.",up:true};
  }
  const r=Math.min(hi,Math.max(lo,minR+1));
  return {sets:n,reps:r,kg:top,why:said+"même charge, vise "+r+unit+" (fourchette "+lo+"-"+hi+").",up:true};
}
// forced : type de séance imposé par le bouton + (sinon choix automatique selon la récupération)
function buildPlan(k,shift,forced){
  const log=sessionLog(k), lastDate={}, gName=Object.fromEntries(GROUPS);
  log.slice().reverse().forEach(dk=>(state.days[dk].workout||[]).forEach(e=>{if((e.sets||[]).length){const g=groupOf(e.ex);if(g)lastDate[g]=dk}}));
  const since=g=>lastDate[g]?dayDiff(k,lastDate[g]):null;
  const tired=g=>{const d=since(g);return d!=null&&d<REST_DAYS};
  const rest=t=>Math.min(...mainGroups(t).map(g=>since(g)==null?999:since(g)));
  // séances possibles : celles dont les groupes principaux sont reposés passent devant ;
  // parmi elles, le full body d'abord, puis la séance ciblée la plus reposée. « Autre proposition » fait défiler la liste.
  const ranked=[fullBody(since)].concat(log.length?TEMPLATES:[])
    .map((t,i)=>({t,i,ok:!mainGroups(t).some(tired),r:rest(t)}))
    .sort((a,b)=>(b.ok-a.ok)||(a.ok&&(a.t.id==="full")!==(b.t.id==="full")?(a.t.id==="full"?-1:1):0)||b.r-a.r||a.i-b.i);
  let pick=ranked[shift%ranked.length];
  if(forced){const t=forced==="full"?fullBody(since):forced==="upper"?UPPER:forced==="pdc"?BODYW:TEMPLATES.find(x=>x.id===forced);pick={t,ok:!mainGroups(t).some(tired),r:rest(t)}}
  const tpl=pick.t, allTired=!forced&&!ranked.some(x=>x.ok);
  const tiredMain=mainGroups(tpl).filter(tired).map(g=>gName[g].toLowerCase());
  const tiredOther=Object.keys(lastDate).filter(g=>tired(g)&&!mainGroups(tpl).includes(g)).map(g=>gName[g].toLowerCase());
  const reason=forced?"Séance choisie : "+tpl.name.toLowerCase()+"."+(tiredMain.length?" Attention : "+tiredMain.join(", ")+" "+(tiredMain.length>1?"ont":"a")+" travaillé il y a moins de 48 h.":"")
    :!log.length?"":allTired?"Tous tes groupes ont travaillé il y a moins de 48 h : repos ou cardio conseillé. Si tu y vas quand même, voici la séance la plus reposée."
    :!pick.ok?"Attention : "+tiredMain.join(", ")+" "+(tiredMain.length>1?"ont":"a")+" travaillé il y a moins de 48 h."
    :tpl.id==="full"?"Tes groupes principaux sont reposés : full body."
    :"Séance "+tpl.name.toLowerCase()+" : "+mainGroups(tpl).map(g=>gName[g].toLowerCase()).join(" et ")+" reposés"+(tiredOther.length?", "+tiredOther.join(", ")+" encore en récupération":"")+".";
  // habitudes sur 60 jours : fréquence de chaque exercice et matériel utilisé
  const freq={}, recent={}, equipUsed={};
  log.filter(dk=>dayDiff(k,dk)<=60).forEach(dk=>(state.days[dk].workout||[]).forEach(e=>{if((e.sets||[]).length){const n=norm(e.ex);freq[n]=(freq[n]||0)+1;if(!recent[n])recent[n]=dk;const q=equipOf(e.ex);if(q)equipUsed[q]=1}}));
  const items=[], used=new Set();
  // on alterne toujours : pour chaque groupe, les exercices de la dernière séance qui l'a travaillé passent en dernier
  // (d'abord tes autres habituels, puis un classique jamais fait ; chaque exercice garde sa propre progression)
  const lastOfGroup={};
  log.forEach(dk=>(state.days[dk].workout||[]).forEach(e=>{
    const g=(e.sets||[]).length&&groupOf(e.ex);if(!g)return;
    if(!lastOfGroup[g])lastOfGroup[g]={k:dk,ex:new Set()}; // log va du plus récent au plus ancien
    if(lastOfGroup[g].k===dk)lastOfGroup[g].ex.add(norm(e.ex));
  }));
  const doneLast=n=>{const g=groupOf(n);return !!(g&&lastOfGroup[g]&&lastOfGroup[g].ex.has(norm(n)))};
  const rank=n=>doneLast(n)?3:!freq[norm(n)]?2:0;
  // jamais faits : les grands classiques d'abord, avec le matériel que tu utilises déjà
  const classic=n=>{const o=origOf(n),i=CLASSICS.findIndex(c=>norm(c)===norm(o));return i<0?999:i};
  const candsFor=g=>fullCatalog().filter(c=>c[1]===g&&c[5]!=="wait"&&(!tpl.only||c[2]===tpl.only)).map(c=>c[0])
    .sort((a,b)=>rank(a)-rank(b)||(freq[norm(b)]||0)-(freq[norm(a)]||0)||String(recent[norm(b)]||"").localeCompare(String(recent[norm(a)]||""))
      ||(classic(a)<999?0:1)-(classic(b)<999?0:1)||(equipUsed[equipOf(a)]?0:1)-(equipUsed[equipOf(b)]?0:1)||classic(a)-classic(b));
  tpl.groups.forEach(([g,count])=>{
    candsFor(g).filter(n=>!used.has(norm(n))).slice(0,count).forEach(n=>{used.add(norm(n));items.push({ex:n,g,p:progression(n,k),seen:[norm(n)]})});
  });
  // ordre de la séance : exercices de base d'abord, puis les autres, l'isolation et les abdos à la fin
  items.sort((a,b)=>TYPE_ORDER[exType(a.ex)]-TYPE_ORDER[exType(b.ex)]);
  const lastK=log.find(dk=>dk<k)||log[0]||null;
  const lastGroups=lastK?[...new Set((state.days[lastK].workout||[]).filter(e=>(e.sets||[]).length).map(e=>groupOf(e.ex)).filter(Boolean))].map(g=>gName[g]):[];
  const recov=tpl.groups.map(([g])=>{const d=since(g);return gName[g]+" "+(d==null?"jamais travaillé":d===0?"travaillé aujourd'hui":"il y a "+d+" j")});
  const gym=gyms().length?gymOf(k)||state.settings.lastGym||null:null;
  return {k,tpl,items,lastK,lastGroups,recov,reason,allTired,gym,forced:forced||null,first:!log.length,candsFor};
}
function renderPlan(){
  const box=$("planBox");
  if(plan&&plan.k!==state.sel)plan=null;
  $("planBtn").hidden=!!plan;$("planIntro").hidden=!!plan;
  box.hidden=!plan;box.innerHTML="";
  if(!plan)return;
  const inDay=new Set((day(plan.k).workout||[]).map(e=>norm(e.ex)));
  const head=document.createElement("div");head.className="plan-head";
  head.innerHTML='<b></b><span class="lbl"></span>';
  head.firstChild.textContent=plan.tpl.name;head.lastChild.textContent=plural(plan.items.length,"exercice","exercices");
  const ctx=document.createElement("div");ctx.className="plan-ctx";
  const l1=document.createElement("span");
  if(plan.first)l1.textContent="Aucune séance de muscu enregistrée : un full body pour démarrer.";
  else{l1.textContent="Dernière séance ("+shortDate(plan.lastK)+") : ";const b=document.createElement("b");b.textContent=plan.lastGroups.join(", ")||"exercices non classés";l1.appendChild(b)}
  const l2=document.createElement("span");l2.textContent=plan.first?"":"Récupération : "+plan.recov.join(" · ");
  if(plan.reason){const l0=document.createElement("span");l0.className="plan-why"+(plan.allTired?" warn":"");l0.textContent=plan.reason;ctx.append(l0)}
  ctx.append(l1);if(!plan.first)ctx.append(l2);
  if(plan.gym){const l3=document.createElement("span");l3.textContent="Salle : ";const b=document.createElement("b");b.textContent=plan.gym;l3.append(b," (charges des machines et poulies de cette salle)");ctx.append(l3)}
  const ul=document.createElement("ul");ul.className="plan-list";
  // après un clic, on redonne le focus au même bouton (sur la ligne qui a bougé) pour enchaîner au clavier
  const refocus=(i,cls)=>{const b=$("planBox").querySelectorAll(".plan-list li")[i];const x=b&&b.querySelector("."+cls+":not(:disabled)");x&&x.focus()};
  const btn=(cls,txt,label,title,on)=>{const b=document.createElement("button");b.type="button";b.className="reroll "+cls;b.textContent=txt;b.setAttribute("aria-label",label);b.title=title;b.onclick=on;return b};
  plan.items.forEach((it,i)=>{
    const li=document.createElement("li");
    const n=document.createElement("span");n.className="pn";n.textContent=it.ex+(inDay.has(norm(it.ex))?" ✓":"");
    const t=document.createElement("span");t.className="pt";t.textContent=planTxt(it.ex,it.p);
    const w=document.createElement("span");w.className="pw"+(it.p.stall?" warn":"");w.textContent=it.p.why;
    const acts=document.createElement("span");acts.className="pa";
    // monter / descendre : change l'ordre des exercices (repris tel quel par « Ajouter à la séance »)
    const up=btn("p-up","↑","Monter "+it.ex,"Monter",()=>{plan.items.splice(i-1,0,plan.items.splice(i,1)[0]);renderPlan();refocus(i-1,"p-up")});
    const down=btn("p-down","↓","Descendre "+it.ex,"Descendre",()=>{plan.items.splice(i+1,0,plan.items.splice(i,1)[0]);renderPlan();refocus(i+1,"p-down")});
    up.disabled=i===0;down.disabled=i===plan.items.length-1;
    const r=btn("p-reroll","↻","Remplacer "+it.ex+" par un autre exercice","Autre exercice",()=>{const n=rerollPick(i);if(!n)return;it.ex=n;it.p=progression(n,plan.k);it.seen.push(norm(n));renderPlan();refocus(i,"p-reroll")});
    r.disabled=!rerollPick(i,true);
    // retirer de la proposition, avec « Annuler » dans le bandeau du bas
    const x=btn("p-del","×","Retirer "+it.ex+" de la proposition","Retirer",()=>{
      const p=plan;p.items.splice(i,1);renderPlan();
      showUndo(it.ex+" retiré de la proposition",()=>{if(plan===p){p.items.splice(i,0,it);renderPlan()}});
    });
    acts.append(up,down,r,x);
    li.append(n,t,w,acts);ul.appendChild(li);
  });
  if(!plan.items.length){const li=document.createElement("li");li.className="empty";li.textContent="Tous les exercices ont été retirés. Touche « Autre proposition » pour repartir d'une nouvelle séance.";ul.appendChild(li)}
  const acts=document.createElement("div");acts.className="plan-acts";
  const todo=plan.items.filter(it=>!inDay.has(norm(it.ex)));
  const isToday=plan.k===keyOf(new Date());
  const add=document.createElement("button");add.type="button";add.className="primary";
  add.disabled=!todo.length;add.textContent=todo.length?"Ajouter à la séance "+(isToday?"du jour":"du "+shortDate(plan.k)):"✓ Déjà dans la séance";
  add.onclick=()=>{
    const k=plan.k, before=JSON.parse(JSON.stringify(day(k)));
    (day(k).workout||[]).forEach(e=>folded.add(k+"|"+e.ex));
    todo.forEach((it,i)=>{if(i>0)folded.add(k+"|"+it.ex);else folded.delete(k+"|"+it.ex)});
    woCardOpen=true;
    editDay(k,x=>{x.workout=x.workout||[];stampGym(x);todo.forEach(it=>x.workout.push({ex:it.ex,sets:[],plan:Object.assign({sets:it.p.sets,reps:it.p.reps,kg:it.p.kg},it.p.deload?{deload:true}:{})}));
      x.sports=x.sports||[];if(!x.sports.includes("muscu"))x.sports.push("muscu");x.rest=false});
    undo={k,before};
    $("toastTxt").textContent="Séance "+plan.tpl.name.toLowerCase()+" ajoutée";$("toast").hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$("toast").hidden=true;undo=null},6000);
    showView("seances");window.scrollTo({top:0});
  };
  const other=document.createElement("button");other.type="button";other.className="ghost";other.textContent="Autre proposition";
  other.hidden=plan.first||!!plan.forced; // séance choisie avec + : on garde ce type (↻ pour changer un exercice)
  other.onclick=()=>{planShift++;plan=buildPlan(state.sel,planShift);renderPlan()};
  const close=document.createElement("button");close.type="button";close.className="ghost";close.textContent="Fermer";
  close.onclick=()=>{plan=null;renderPlan()};
  acts.append(add,other,close);
  box.append(head,ctx,ul,acts);
}
// remplace un exercice par le suivant du même groupe, sans doublon dans la séance ; repart au début une fois la liste parcourue
function rerollPick(i,dry){
  const it=plan.items[i], others=new Set(plan.items.filter((_,j)=>j!==i).map(x=>norm(x.ex)));
  const pool=plan.candsFor(it.g).filter(n=>!others.has(norm(n))&&norm(n)!==norm(it.ex));
  if(!pool.length)return null;
  if(dry)return pool[0];
  const fresh=pool.find(n=>!it.seen.includes(norm(n)));
  if(fresh)return fresh;
  it.seen=[norm(it.ex)];return pool[0];
}
$("planBtn").onclick=()=>{planShift=0;plan=buildPlan(state.sel,0);renderPlan()};
// bouton + : choisir soi-même le type de séance
function togglePlanMenu(show){
  const m=$("planMenu");m.hidden=!show;$("planPick").setAttribute("aria-expanded",show);$("planPick").textContent=show?"×":"+";
  if(!show)return;
  m.innerHTML="";
  PLAN_TYPES.forEach(([id,l])=>{const b=document.createElement("button");b.type="button";b.className="chip";b.textContent=l;
    if(plan&&plan.forced===id)b.setAttribute("aria-pressed","true");
    b.onclick=()=>{togglePlanMenu(false);planShift=0;plan=buildPlan(state.sel,0,id);renderPlan();$("planPick").focus()};m.appendChild(b)});
  m.firstChild.focus();
}
$("planPick").onclick=()=>togglePlanMenu($("planMenu").hidden);
$("planMenu").addEventListener("keydown",e=>{if(e.key==="Escape"){togglePlanMenu(false);$("planPick").focus()}});

// ---------- accueil : la journée en un coup d'œil, la semaine, le tonnage, les records ----------
const sportName=id=>(SPORTS.find(s=>s.id===id)||{name:id}).name;
const sportShort=id=>{const s=SPORTS.find(x=>x.id===id);return s?s.short||s.name:id};
const mondayOf=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-(x.getDay()+6)%7);return x};
const weekKeys=mon=>[0,1,2,3,4,5,6].map(i=>keyOf(addDays(mon,i)));
const trainedOn=k=>(day(k).sports||[]).length>0;
const dayVol=k=>(day(k).workout||[]).reduce((s,e)=>s+vol(e.ex,e.sets),0);
const weekGoal=()=>Math.max(1,Math.round(+state.settings.weekGoal||3));
const plural=(n,s,p)=>n+" "+(n>1?p:s);
// pour donner une idée du tonnage : le plus gros objet dont on a soulevé au moins l'équivalent
const EQUIV=[[150000,"baleine bleue","baleines bleues","🐋"],[6000,"éléphant","éléphants","🐘"],[1200,"voiture","voitures","🚗"],[400,"piano à queue","pianos à queue","🎹"],[70,"personne de 70 kg","personnes de 70 kg","🧍"]];
function equiv(kg){
  for(const [w,s,p,ic] of EQUIV){const n=kg/w;if(n>=1){const r=n>=10?Math.round(n):Math.round(n*2)/2;return ic+" Soit le poids de "+fmt1(r)+" "+(r>=2?p:s)+"."}}
  return "";
}
function fillTile(el,lbl,big,sub,extra){
  el.innerHTML='<span class="lbl"></span><b></b><small></small>';
  el.children[0].textContent=lbl;el.children[1].textContent=big;el.children[2].textContent=sub;
  if(extra)el.insertBefore(extra,el.children[2]);
}
// records : séances où la charge max d'un exercice dépasse tout ce qui avait été fait avant (30 derniers jours)
function recentPRs(){
  const since=keyOf(addDays(new Date(),-30)), top={}, out=[];
  Object.keys(state.days).sort().forEach(dk=>(state.days[dk].workout||[]).forEach(e=>{
    if(!(e.sets||[]).length)return;
    // machines et poulies : un record par salle
    const gym=gymDep(e.ex)?gymOf(dk)||"":null, n=norm(e.ex)+(gym!==null?"|"+gym:""), b=best(e.sets);
    if(top[n]!==undefined&&b>top[n]&&dk>=since)out.push({ex:e.ex,gym,key:n,k:dk,kg:b,gain:b-top[n]});
    if(top[n]===undefined||b>top[n])top[n]=b;
  }));
  const seen=new Set(); // le plus récent record par exercice (et par salle)
  return out.reverse().filter(r=>!seen.has(r.key)&&seen.add(r.key)).slice(0,4);
}
let tonPick=null; // barre touchée dans le graphique du bilan (détail affiché dessous)
let homePeriod="week"; // période du bilan : week, month ou year (retenue sur l'appareil)
try{const v=localStorage.getItem("carnet-forme-period");if(["week","month","year"].includes(v))homePeriod=v}catch(e){}
$("bilSel").addEventListener("change",e=>{homePeriod=e.target.value;tonPick=null;try{localStorage.setItem("carnet-forme-period",homePeriod)}catch(_){}renderHome()});
function renderHome(){
  const k=state.sel, d=day(k), todayK=keyOf(new Date());
  $("hToday").textContent=k===todayK?"Aujourd'hui":fromKey(k).toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});

  // tuiles du jour
  const sp=d.sports||[], nSets=(d.workout||[]).reduce((s,e)=>s+work(e.sets).length,0);
  let dots=null;
  if(sp.length){dots=document.createElement("span");dots.className="dots";sp.forEach(s=>{const i=document.createElement("i");i.style.setProperty("--c","var(--"+s+")");dots.appendChild(i)})}
  fillTile($("tileSport"),"Séance",sp.length?sp.map(sportShort).join(" + "):d.rest?"Repos":"—",
    nSets?plural(nSets,"série","séries")+" · "+(sessionTime(k).dur?fmtDur(sessionTime(k).dur):fmtKg(dayVol(k))):sp.length?"Bien joué !":d.rest?"Récupération":"Pas encore de séance",dots);
  $("tileSport").setAttribute("aria-label","Séance : "+(sp.length?sp.map(sportName).join(", "):d.rest?"repos":"aucune")+". Ouvrir l'onglet Séances");
  const t=target(), tot=total(d), bar=document.createElement("span");
  bar.className="bar"+(t&&tot>=t?" done":"");bar.innerHTML="<i></i>";bar.firstChild.style.width=(t?Math.min(100,tot/t*100):0)+"%";
  fillTile($("tileProt"),"Protéines",fmt1(tot)+" g",t?(tot>=t?"Objectif atteint":"sur "+t+" g"):"Objectif à définir",bar);
  $("tileProt").setAttribute("aria-label","Protéines : "+fmt1(tot)+" g"+(t?" sur "+t:"")+". Ouvrir l'onglet Nutrition");
  const st=streak();
  fillTile($("tileCrea"),"Créatine",d.creatine?"✓ Prise":"À prendre",st?plural(st,"jour","jours")+" d'affilée":"Touche quand c'est pris");
  $("tileCrea").classList.toggle("on",!!d.creatine);$("tileCrea").setAttribute("aria-pressed",!!d.creatine);
  $("tileCrea").setAttribute("aria-label","Créatine "+(d.creatine?"prise":"pas encore prise")+", "+st+" jours d'affilée. Touche pour changer");

  // la semaine (lundi → dimanche) du jour affiché
  const mon=mondayOf(fromKey(k)), keys=weekKeys(mon), goal=weekGoal(), n=keys.filter(trainedOn).length;
  const thisWeek=keyOf(mon)===keyOf(mondayOf(new Date()));
  $("hWeek").textContent=thisWeek?"Cette semaine":"Semaine du "+fromKey(keyOf(mon)).toLocaleDateString("fr-FR",{day:"numeric",month:"short"});
  $("weekCount").textContent=n+" / "+plural(goal,"séance","séances");
  const strip=$("weekStrip");strip.innerHTML="";
  keys.forEach((dk,i)=>{
    const x=day(dk), s=x.sports||[], b=document.createElement("button");b.type="button";b.className="wday";
    if(s.length){b.classList.add("done");b.style.setProperty("--c","var(--"+s[0]+")")}else if(x.rest)b.classList.add("rest");
    if(dk===todayK)b.classList.add("today");if(dk===k)b.classList.add("sel");
    b.innerHTML='<span>'+"LMMJVSD"[i]+'</span><span class="c">'+(s.length>1?s.length:s.length?"✓":"")+'</span>';
    b.setAttribute("aria-label",fromKey(dk).toLocaleDateString("fr-FR",{weekday:"long",day:"numeric"})+" : "+(s.length?s.map(sportName).join(", "):x.rest?"repos":"pas de séance"));
    if(dk>todayK)b.disabled=true;else b.onclick=()=>{state.sel=dk;syncMonth();render()};
    strip.appendChild(b);
  });
  // série de semaines à l'objectif, en comptant la semaine en cours seulement si elle est déjà réussie
  let wk=mondayOf(new Date()), run=0;
  if(weekKeys(wk).filter(trainedOn).length>=goal)run++;
  for(wk=addDays(wk,-7);run<520&&weekKeys(wk).filter(trainedOn).length>=goal;wk=addDays(wk,-7))run++;
  $("weekGoalTxt").textContent=(n>=goal?"Objectif de la semaine atteint 🎉":thisWeek?"Encore "+plural(goal-n,"séance","séances")+" pour atteindre ton objectif.":"Objectif non atteint cette semaine-là.")+
    (run>=2?" 🔥 "+run+" semaines d'affilée à l'objectif.":"");

  // ---------- bilan : séances et tonnage sur la semaine, le mois ou l'année du jour affiché ----------
  const sel=fromKey(k), Y=sel.getFullYear(), M=sel.getMonth(), now=new Date();
  const span=(a,b)=>{const out=[];for(let x=new Date(a);x<b;x=addDays(x,1))out.push(keyOf(x));return out}; // jours de a (inclus) à b (exclu)
  const month=(y,m)=>span(new Date(y,m,1),new Date(y,m+1,1));
  const isThisMonth=Y===now.getFullYear()&&M===now.getMonth(), isThisYear=Y===now.getFullYear();
  const P={
    week:{lbl:"Semaine",cur:thisWeek?"cette semaine":"cette semaine-là",prev:"la semaine d'avant",keys,prevKeys:weekKeys(addDays(mon,-7)),
      buckets:[7,6,5,4,3,2,1,0].map(i=>{const m=addDays(mon,-7*i);return {keys:weekKeys(m),short:m.getDate()+"/"+(m.getMonth()+1),long:"Semaine du "+m.toLocaleDateString("fr-FR",{day:"numeric",month:"long"}),cur:!i}})},
    month:{lbl:"Mois",cur:isThisMonth?"ce mois-ci":"en "+sel.toLocaleDateString("fr-FR",{month:"long"}),prev:"le mois d'avant",keys:month(Y,M),prevKeys:month(Y,M-1),
      buckets:[5,4,3,2,1,0].map(i=>{const a=new Date(Y,M-i,1);return {keys:month(Y,M-i),short:a.toLocaleDateString("fr-FR",{month:"short"}),long:a.toLocaleDateString("fr-FR",{month:"long",year:"numeric"}),cur:!i}})},
    year:{lbl:"Année",cur:isThisYear?"cette année":"en "+Y,prev:"l'année d'avant",keys:span(new Date(Y,0,1),new Date(Y+1,0,1)),prevKeys:span(new Date(Y-1,0,1),new Date(Y,0,1)),
      buckets:[0,1,2,3,4,5,6,7,8,9,10,11].map(i=>{const a=new Date(Y,i,1);return {keys:month(Y,i),short:a.toLocaleDateString("fr-FR",{month:"narrow"}),long:a.toLocaleDateString("fr-FR",{month:"long",year:"numeric"}),cur:i===M}})}
  };
  const per=P[homePeriod]||P.week;
  // menu Semaine / Mois / Année, compteur de séances (jours avec au moins un sport) et tonnage ;
  // une barre touchée dans le graphique recentre le compteur et le tonnage sur cette semaine ou ce mois-là
  $("bilSel").value=P[homePeriod]?homePeriod:"week";
  const sum=ks=>ks.reduce((s,x)=>s+dayVol(x),0);
  const vals=per.buckets.map(b=>Object.assign(b,{v:sum(b.keys)})), maxV=Math.max(...vals.map(b=>b.v));
  const pi=vals.findIndex(b=>b.long===tonPick), pick=pi>=0?vals[pi]:null;
  const nS=(pick?pick.keys:per.keys).filter(trainedOn).length;
  $("bilCount").textContent=plural(nS,"séance","séances"); // la barre en couleur suffit à situer la période touchée
  const cur=pick?pick.v:sum(per.keys), prev=pick?(pi>0?vals[pi-1].v:0):sum(per.prevKeys);
  const curLbl=pick?"":per.cur, prevLbl=pick?(homePeriod==="week"?"la semaine d'avant":"le mois d'avant"):per.prev;
  const head=$("tonHead");
  if(!maxV&&!cur){
    head.innerHTML='<span class="empty">Note tes séries en musculation (kg × reps) pour voir ici ton tonnage.</span>';
    $("tonChart").innerHTML="";$("tonInfo").textContent="";
  }else{
    head.innerHTML='<span class="lbl">Tonnage</span><b></b><span></span>';
    head.children[1].textContent=fmtKg(cur);
    head.children[2].textContent=[curLbl,prev?fmtKg(prev)+" "+prevLbl+(cur>prev?" ↑":""):""].filter(Boolean).join(" · ");
    const wrap=document.createElement("div");wrap.className="tw";
    const bars=document.createElement("div");bars.className="tw-bars";bars.style.gridTemplateColumns="repeat("+vals.length+",minmax(0,1fr))";
    const labels=document.createElement("div");labels.className="tw-labels";labels.style.gridTemplateColumns=bars.style.gridTemplateColumns;labels.setAttribute("aria-hidden","true");
    vals.forEach(b=>{
      const lbl=b.long+" : "+fmtKg(b.v);
      const c=document.createElement("button");c.type="button";c.className="tw-col"+(b.cur?" cur":"")+(tonPick===b.long?" on":"");
      c.setAttribute("aria-label",lbl);c.title=lbl;
      const bar=document.createElement("i");bar.style.height=(b.v?Math.max(3,b.v/(maxV||1)*100):0)+"%";c.appendChild(bar);
      c.onclick=()=>{tonPick=tonPick===b.long?null:b.long;renderHome()};
      bars.appendChild(c);
      const l=document.createElement("span");l.textContent=b.short;labels.appendChild(l);
    });
    wrap.append(bars,labels);$("tonChart").innerHTML="";$("tonChart").appendChild(wrap);
    $("tonInfo").textContent=pick?"Touche à nouveau la barre pour revoir toute la période.":equiv(cur);
  }

  // records récents
  const prs=recentPRs(), ul=$("prList");ul.innerHTML="";
  if(!prs.length){const li=document.createElement("li");li.className="empty";li.textContent=maxV||Object.keys(state.days).length?"Pas de nouveau record ces 30 derniers jours. Ça viendra !":"Tes records en musculation s'afficheront ici.";ul.appendChild(li)}
  prs.forEach(r=>{
    const li=document.createElement("li");li.innerHTML='<span class="pr-ex"></span><span class="pr-kg"></span><span class="pr-d"></span>';
    li.children[0].textContent="🏆 "+r.ex+(r.gym?" · "+r.gym:"");
    li.children[1].textContent=(isBW(r.ex)?"PDC+"+fmt1(r.kg):fmt1(r.kg))+" kg (+"+fmt1(r.gain)+")";
    li.children[2].textContent=shortDate(r.k);
    ul.appendChild(li);
  });

  // aperçu de la séance proposée
  const p=buildPlan(k,0), nb=$("nextBox");nb.innerHTML='<div class="plan-head"><b></b><span class="lbl"></span></div><p class="status"></p><p class="next-ex"></p>';
  nb.querySelector("b").textContent=p.tpl.name;nb.querySelector(".lbl").textContent=plural(p.items.length,"exercice","exercices");
  nb.querySelector(".status").textContent=p.first?"Aucune séance de muscu notée : un full body pour démarrer.":p.reason||("Dernière séance le "+shortDate(p.lastK)+".");
  nb.querySelector(".next-ex").textContent=p.items.map(it=>it.ex).join(" · ");
}
$("tileSport").onclick=()=>{showView("seances");window.scrollTo({top:0})};
$("tileProt").onclick=()=>{showView("nutrition");window.scrollTo({top:0})};
$("tileCrea").onclick=()=>editDay(state.sel,x=>{x.creatine=!x.creatine});
$("nextGo").onclick=()=>{showView("exercices");planShift=0;plan=buildPlan(state.sel,0);renderPlan();window.scrollTo({top:0})};

// ---------- onglets principaux ----------
const VIEWS={accueil:["tabHome","viewHome"],nutrition:["tabNutri","viewNutri"],seances:["tabSport","viewSport"],exercices:["tabExo","viewExo"]};
function showView(v){
  if(!VIEWS[v]||tabHidden(v))v="accueil"; // un onglet masqué dans les Réglages n'est plus accessible
  Object.entries(VIEWS).forEach(([name,[t,p]])=>{$(t).setAttribute("aria-selected",name===v);$(p).hidden=name!==v});
  try{localStorage.setItem("carnet-forme-tab",v)}catch(e){}
}
$("tabHome").onclick=()=>showView("accueil");
$("tabNutri").onclick=()=>showView("nutrition");
$("tabSport").onclick=()=>showView("seances");
$("tabExo").onclick=()=>showView("exercices");
(()=>{let v=location.hash.slice(1);if(!VIEWS[v]){try{v=localStorage.getItem("carnet-forme-tab")}catch(e){}}showView(v)})();

// ---------- affichage : onglets et blocs de l'Accueil masquables ----------
// réglages hiddenTabs / hiddenBlocks (propres au compte) ; l'Accueil et les Réglages restent toujours visibles
const TAB_OPTS=[["seances","Séances"],["exercices","Exercices"],["nutrition","Nutrition"]];
const BLOCK_OPTS=[["secToday","Aujourd'hui"],["secWeek","Cette semaine"],["secBilan","Bilan"],["secRecords","Records récents"],["secNext","Prochaine séance conseillée"]];
function hiddenList(key){return Array.isArray(state.settings[key])?state.settings[key]:[]}
function tabHidden(v){return v!=="accueil"&&hiddenList("hiddenTabs").includes(v)}
function applyDisplay(){
  Object.entries(VIEWS).forEach(([name,[t,p]])=>{$(t).hidden=tabHidden(name);if(tabHidden(name)&&!$(p).hidden)showView("accueil")});
  BLOCK_OPTS.forEach(([id])=>{$(id).hidden=hiddenList("hiddenBlocks").includes(id)});
  $("nextGo").hidden=tabHidden("exercices"); // « Voir la séance » mène à l'onglet Exercices
  renderDisplaySettings();
}
function renderDisplaySettings(){
  [["tabToggles","hiddenTabs",TAB_OPTS],["blockToggles","hiddenBlocks",BLOCK_OPTS]].forEach(([box,key,opts])=>{
    const el=$(box);el.innerHTML="";
    opts.forEach(([id,l])=>{
      const shown=!hiddenList(key).includes(id), b=document.createElement("button");b.type="button";b.className="armtoggle";b.setAttribute("aria-pressed",shown);
      b.innerHTML='<span class="sw" aria-hidden="true"></span>';b.append(l);b.title=shown?"Affiché : toucher pour masquer":"Masqué : toucher pour afficher";
      b.onclick=()=>{const cur=hiddenList(key);state.settings[key]=shown?cur.concat(id):cur.filter(x=>x!==id);saveSettings();applyDisplay();
        const n=$(box).querySelectorAll(".armtoggle")[opts.findIndex(o=>o[0]===id)];n&&n.focus()};
      el.appendChild(b);
    });
  });
}

// ---------- accueil d'un nouveau compte ----------
const WELCOME_KEY="carnet-forme-welcome-off";
function welcomeOff(){try{return localStorage.getItem(WELCOME_KEY)==="1"}catch(e){return false}}
function openSettingsAt(id){showView("accueil");$("settingsBox").open=true;$("settingsBox").scrollIntoView({block:"start"});id&&$(id).focus()}
$("welcomeGo").onclick=()=>openSettingsAt("sWeight");
$("welcomeLater").onclick=()=>{try{localStorage.setItem(WELCOME_KEY,"1")}catch(e){}render()};

// ---------- mes données : export / import ----------
const isDayKey=k=>/^\d{4}-\d{2}-\d{2}$/.test(k);
function exportData(){
  const payload={app:"carnet-forme",version:1,exported:new Date().toISOString(),settings:state.settings,days:state.days};
  const name="carnet-forme-"+keyOf(new Date())+".json";
  const blob=new Blob([JSON.stringify(payload)],{type:"application/json"});
  const file=new File([blob],name,{type:"application/json"});
  // sur iPhone, la feuille de partage propose « Enregistrer dans Fichiers » ; sur ordinateur, téléchargement classique
  if(matchMedia("(pointer:coarse)").matches&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).catch(()=>{});return}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);
}
// accepte l'export de cette app ({days:{…}, settings:{…}}), celui de l'artefact, ou une simple liste de jours
function parseImport(text){
  const raw=JSON.parse(text), days={};
  const src=raw&&raw.days!==undefined?raw.days:raw;
  if(Array.isArray(src))src.forEach(d=>{if(d&&isDayKey(String(d.date||"")))days[d.date]=d});
  else if(src&&typeof src==="object")Object.entries(src).forEach(([k,d])=>{if(isDayKey(k)&&d&&typeof d==="object")days[k]={...d,date:k}});
  const settings=raw&&raw.settings&&typeof raw.settings==="object"&&!Array.isArray(raw.settings)?raw.settings:null;
  if(!Object.keys(days).length&&!settings)throw new Error("vide");
  return {days,settings};
}
let pendingImport=null;
function importMsg(t,kind){const m=$("importMsg");m.hidden=!t;m.textContent=t||"";m.className="msg"+(kind?" "+kind:"")}
function readImport(text){
  try{pendingImport=parseImport(text)}catch(e){pendingImport=null;importMsg("Ce fichier n'est pas une sauvegarde Carnet Forme lisible.","err");return}
  const ks=Object.keys(pendingImport.days).sort(), clash=ks.filter(k=>state.days[k]).length;
  $("importTxt").textContent=(ks.length?ks.length+" jour"+(ks.length>1?"s":"")+" trouvé"+(ks.length>1?"s":"")+" (du "+shortDate(ks[0])+" au "+shortDate(ks[ks.length-1])+")"+
    (clash?", dont "+clash+" déjà présent"+(clash>1?"s":"")+" ici qui ser"+(clash>1?"ont":"a")+" remplacé"+(clash>1?"s":""):"")+". ":"Aucun jour trouvé. ")+
    (pendingImport.settings?"Tes réglages (poids, objectifs, exercices perso) seront remplacés par ceux du fichier. ":"")+"Les autres jours ne changent pas.";
  $("importConfirm").hidden=false;importMsg("");
}
$("exportBtn").onclick=exportData;
$("importBtn").onclick=()=>$("importFile").click();
$("importFile").addEventListener("change",async()=>{const f=$("importFile").files[0];if(f)readImport(await f.text());$("importFile").value=""});
$("pasteBtn").onclick=()=>{$("pasteBox").hidden=!$("pasteBox").hidden;if(!$("pasteBox").hidden)$("pasteText").focus()};
$("pasteRead").onclick=()=>{const t=$("pasteText").value.trim();if(t)readImport(t)};
$("importCancel").onclick=()=>{pendingImport=null;$("importConfirm").hidden=true};
$("importGo").onclick=()=>{
  const imp=pendingImport;if(!imp)return;pendingImport=null;$("importConfirm").hidden=true;
  Object.entries(imp.days).forEach(([k,d])=>{state.days[k]=d;saveDay(k)});
  if(imp.settings){Object.assign(state.settings,imp.settings);storage.saveSettings({...state.settings})}
  $("pasteText").value="";$("pasteBox").hidden=true;
  renderSettings();render();
  const n=Object.keys(imp.days).length;importMsg("Import terminé : "+n+" jour"+(n>1?"s":"")+" ajouté"+(n>1?"s":"")+".","ok");
};

// ---------- compte ----------
function accMsg(t,kind){const m=$("accMsg");m.hidden=!t;m.textContent=t||"";m.className="msg"+(kind?" "+kind:"")}
$("pwBtn").onclick=()=>{$("pwForm").hidden=!$("pwForm").hidden;accMsg("")};
$("pwForm").addEventListener("submit",async e=>{e.preventDefault();
  const p=$("pwNew").value,p2=$("pwNew2").value;
  if(p.length<8)return accMsg("Le mot de passe doit faire au moins 8 caractères.","err");
  if(p!==p2)return accMsg("Les deux mots de passe ne sont pas identiques.","err");
  try{await changePassword(p);$("pwNew").value=$("pwNew2").value="";$("pwForm").hidden=true;accMsg("Mot de passe modifié.","ok")}
  catch(err){accMsg(frError(err),"err")}});
$("logoutBtn").onclick=async()=>{
  await storage.flush();
  const n=storage.pendingCount();
  if(!n)return signOut();
  $("logoutTxt").textContent=n+" modification"+(n>1?"s":"")+" pas encore envoyée"+(n>1?"s":"")+" (pas de réseau ?) ser"+(n>1?"ont":"a")+" perdue"+(n>1?"s":"")+" si tu te déconnectes maintenant.";
  $("logoutConfirm").hidden=false;
};
$("logoutGo").onclick=()=>signOut();
$("logoutCancel").onclick=()=>{$("logoutConfirm").hidden=true};
$("deleteBtn").onclick=()=>{$("deleteConfirm").hidden=false;accMsg("")};
$("deleteCancel").onclick=()=>{$("deleteConfirm").hidden=true};
$("deleteGo").onclick=async()=>{
  if(!navigator.onLine)return accMsg("Il faut être connecté à internet pour supprimer ton compte.","err");
  $("deleteGo").disabled=true;
  try{sessionStorage.setItem("carnet-forme-bye","1");await deleteAccount()}
  catch(err){sessionStorage.removeItem("carnet-forme-bye");accMsg(frError(err),"err");$("deleteGo").disabled=false}
};

// ---------- démarrage ----------
let ready=null, currentUser=null, lastToday=keyOf(new Date());
async function openApp(user){
  await storage.open(user.id);
  const c=await storage.getAll();
  state.days=c.days;if(c.settings)Object.assign(state.settings,c.settings);
  storage.onStatus(t=>{$("sync").textContent=t});
  hideAuth();renderSettings();render();
}
// appelé au démarrage (compte mémorisé sur l'appareil) puis quand Supabase confirme la session
async function startApp(user,fromCache){
  if(currentUser&&user.id!==currentUser.id){await storage.wipe();location.reload();return}
  if(!ready){currentUser=user;ready=openApp(user)}
  await ready;
  $("accEmail").textContent=user.email||"";
  if(!fromCache)refresh();
}
// récupère les données à jour (saisies faites sur un autre appareil), puis envoie ce qui attend
async function refresh(){
  try{
    const r=await storage.pull();
    if(r){
      Object.entries(r.days).forEach(([k,v])=>{if(!storage.isPending("day:"+k))state.days[k]=v});
      if(r.settings&&!storage.isPending("settings")){Object.assign(state.settings,r.settings);if(!document.activeElement||!document.activeElement.closest(".settings"))renderSettings()}
      render();
    }
  }catch(e){$("sync").textContent="Impossible de récupérer tes données pour l'instant. Tes saisies restent sur ce téléphone."}
  storage.flush();
}
async function onSignedOut(){
  await storage.wipe();forgetUser();
  try{localStorage.removeItem(WELCOME_KEY)}catch(e){}
  if(ready){location.replace(location.pathname);return} // repart d'une page propre pour le compte suivant
  let bye=false;try{bye=sessionStorage.getItem("carnet-forme-bye")==="1";sessionStorage.removeItem("carnet-forme-bye")}catch(e){}
  showAuth("login",bye?"Ton compte et toutes tes données ont été supprimés.":"",bye?"ok":"");
}
// au retour dans l'app : nouvelle journée et données des autres appareils
document.addEventListener("visibilitychange",()=>{
  if(document.hidden||!ready)return;
  const t=keyOf(new Date());
  if(t!==lastToday){if(state.sel===lastToday){state.sel=t;syncMonth()}lastToday=t;render()}
  if(storage.sincePull()>30000)refresh();
});
const cu=cachedUser();
if(cu)startApp(cu,true); // ouverture immédiate depuis le cache, même sans réseau
initAuth({onSignedIn:u=>startApp(u,false),onSignedOut});
// mises à jour de l'app : à chaque retour dans l'app, on regarde si une nouvelle version est en ligne ;
// dès qu'elle est installée, la page se recharge une fois pour l'afficher (en attendant la fin d'une saisie en cours)
if("serviceWorker" in navigator){
  const hadSW=!!navigator.serviceWorker.controller; let reloading=false;
  const reloadWhenIdle=()=>{const a=document.activeElement;if(a&&a.matches("input,textarea,select"))return setTimeout(reloadWhenIdle,2000);location.reload()};
  navigator.serviceWorker.addEventListener("controllerchange",()=>{if(hadSW&&!reloading){reloading=true;reloadWhenIdle()}});
  addEventListener("load",()=>navigator.serviceWorker.register("sw.js").then(reg=>{
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)reg.update().catch(()=>{})});
  }).catch(()=>{}));
}
