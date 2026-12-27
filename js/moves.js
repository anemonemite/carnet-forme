// ---------- mouvements 3D : quel mouvement et quels muscles pour quel exercice ----------
// Une animation décrit un MOUVEMENT (squat, développé…), pas un exercice : plusieurs exercices partagent le même,
// avec un matériel ou une prise qui change. Un exercice ajouté par l'utilisateur est rattaché à un mouvement
// d'après son nom ; en cas de doute on ne devine pas : on montre seulement les muscles.

export const fold=s=>String(s||"").trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/œ/g,"oe").replace(/\s+/g," ");

const smooth=t=>t*t*(3-2*t);

// steps : [durée en s, position de départ, position d'arrivée, nom de la phase, consigne]
export const MOVES={
  squat:{name:"Squat",view:.85,steps:[
    [2,0,1,"Descente","Hanches en arrière, genoux dans l'axe des pieds"],
    [.4,1,1,"En bas","Cuisses au moins parallèles au sol"],
    [1.2,1,0,"Montée","Pousse le sol, talons ancrés"],
    [.5,0,0,"En haut","Reprends ton souffle, gaine les abdos"]]},
  couche:{name:"Développé couché",view:.95,steps:[
    [2,0,1,"Descente","Coudes à environ 45° du buste, omoplates serrées"],
    [.3,1,1,"En bas","Avant-bras à la verticale, sans rebond"],
    [1.1,1,0,"Poussée","Pousse vers le haut, pieds ancrés au sol"],
    [.5,0,0,"En haut","Bras tendus, omoplates toujours serrées"]]},
  curl:{name:"Curl",view:.7,steps:[
    [1.1,0,1,"Montée","Coudes fixes le long du corps"],
    [.4,1,1,"En haut","Contracte les biceps"],
    [2,1,0,"Descente","Freine la charge, sans balancer le buste"],
    [.4,0,0,"En bas","Bras presque tendus"]]}
};

// position 0…1 et phase en cours à l'instant t (en secondes)
export const duration=m=>MOVES[m].steps.reduce((a,s)=>a+s[0],0);
export function phaseAt(m,t){
  t=((t%duration(m))+duration(m))%duration(m);
  for(const [d,a,b,name,cue] of MOVES[m].steps){
    if(t<d)return {s:a+(b-a)*smooth(t/d),name,cue};
    t-=d;
  }
  return {s:0,name:"",cue:""};
}

// rattache un exercice à un mouvement : {move, load, …} ou null si on n'est pas sûr
export function guessMove(name,equip){
  const n=fold(name), has=re=>re.test(n);
  // variantes dont le geste ou l'appui est différent : pas encore animées
  if(has(/bulgare|hack|sissy|pistol|une jambe|unilateral|saute|sumo|smith|guide|decline/)||equip==="machine"||equip==="poulie")return null;
  const h=equip==="halteres"||has(/halt/);
  if(has(/\bsquat/)){
    if(has(/goblet/))return {move:"squat",load:"goblet"};
    if(has(/overhead|avant|front/)||(h&&equip!=="barre"))return null;
    return {move:"squat",load:equip==="pdc"||has(/poids du corps|air squat/)?"pdc":"barre"};
  }
  if(has(/couche|bench|developpe incline/)&&!has(/ecarte|triceps ext|floor|sol\b/)){
    if(has(/leg|curl|tirage|rowing/))return null;
    return {move:"couche",load:h?"halteres":"barre",incline:has(/incline/)?30:0,serre:has(/serre/)};
  }
  if(has(/\bcurl/)){
    if(has(/leg|ischio|nordi|poignet|wrist|incline|pupitre|larry|concentr|spider|araignee|inverse|zottman/))return null;
    return {move:"curl",load:equip==="barre"||(!h&&has(/barre|ez\b/))?"barre":"halteres",marteau:has(/marteau|hammer/)};
  }
  return null;
}

// ---------- muscles ----------
export const MUSCLES={pecs:"Pectoraux",dos:"Dorsaux",trapezes:"Trapèzes",epaules:"Épaules",biceps:"Biceps",triceps:"Triceps",
  avantbras:"Avant-bras",abdos:"Abdos",obliques:"Obliques",lombaires:"Lombaires",quadris:"Quadriceps",ischios:"Ischio-jambiers",fessiers:"Fessiers",mollets:"Mollets"};
const WORDS=[[/pec/,"pecs"],[/dorsal|\bdos\b/,"dos"],[/trapeze|rhombo|milieu du dos|epaisseur/,"trapezes"],[/epaule|deltoide|coiffe/,"epaules"],
  [/triceps/,"triceps"],[/biceps|brachial|longue portion/,"biceps"],[/avant-bras/,"avantbras"],[/oblique/,"obliques"],
  [/abdo|grand droit|sangle|gainage/,"abdos"],[/lombaire/,"lombaires"],[/quadri/,"quadris"],[/ischio/,"ischios"],[/fessier/,"fessiers"],[/mollet|soleaire/,"mollets"]];
const BY_GROUP={pecs:["pecs"],dos:["dos"],epaules:["epaules"],biceps:["biceps"],triceps:["triceps"],jambes:["quadris","ischios"],
  fessiers:["fessiers"],mollets:["mollets"],abdos:["abdos"]};
// lit le texte « muscles travaillés » du catalogue : le premier cité est le principal, les autres sont secondaires
export function musclesOf(text,group){
  const ids=[];
  fold(text).split(",").forEach(part=>{
    if(/chaine arriere/.test(part))ids.push("lombaires","fessiers","ischios");
    // « triceps, longue portion » parle du triceps, pas du biceps
    WORDS.forEach(([re,id])=>{if(re.test(part)&&!(id==="biceps"&&/longue portion/.test(part)&&ids.includes("triceps"))&&!(id==="biceps"&&/triceps/.test(part))&&!ids.includes(id))ids.push(id)});
  });
  const own=BY_GROUP[group]||[];
  if(!ids.length)return {main:own.slice(),second:[]};
  if(/chaine arriere/.test(fold(text)))return {main:ids,second:["dos"]};
  return {main:ids.slice(0,1),second:ids.slice(1)};
}
