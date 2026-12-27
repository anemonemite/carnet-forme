// ---------- mannequin 3D animé (three.js) ----------
// Repère : mètres, y vers le haut, le mannequin debout regarde vers +z. Chaque image : on place bassin, buste,
// pieds et mains selon le mouvement, puis genoux et coudes sont calculés (cinématique inverse à deux os).
import * as T from "./vendor/three.js";
import { MOVES, phaseAt, duration } from "./moves.js";

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const L={thigh:.43,shin:.43,ankle:.08,arm:.29,fore:.33,shoulder:.185,hip:.095,torso:.49};
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const bump=(x,c,w)=>{const d=(x-c)/w;return Math.exp(-d*d)};
const band=(x,a,b,e=.05)=>clamp((x-a)/e+.5,0,1)*clamp((b-x)/e+.5,0,1);

// volume fait d'anneaux le long de y : rings = [y, demi-largeur x, demi-profondeur z, décalage z]
// paint(y, angle, côté) → [[muscle, poids]…] ; angle 0 = devant (+z), ±PI = derrière, + = extérieur du corps
function loft(rings,paint,side=1){
  const NR=56,NA=40,pos=[],idx=[],tags=[];
  const y0=rings[0][0],y1=rings[rings.length-1][0];
  const at=y=>{ // interpolation Catmull-Rom entre anneaux
    let i=0;while(i<rings.length-2&&y>rings[i+1][0])i++;
    const a=rings[Math.max(0,i-1)],b=rings[i],c=rings[i+1],d=rings[Math.min(rings.length-1,i+2)],t=(y-b[0])/(c[0]-b[0]);
    return [1,2,3].map(k=>{const p=a[k]||0,q=b[k]||0,r=c[k]||0,s=d[k]||0;
      return .5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t*t*t)});
  };
  for(let r=0;r<=NR;r++){
    const y=lerp(y0,y1,r/NR),[rx,rz,oz]=at(y);
    // extrémités arrondies
    const cap=Math.sqrt(clamp(1-Math.pow(Math.max(0,1-Math.min(r,NR-r)/4),2),0,1));
    for(let a=0;a<=NA;a++){
      const th=a/NA*Math.PI*2-Math.PI, out=th*side;
      const m=paint?paint(y,out):[];
      let k=1;for(const [,w,b] of m)k+=w*(b||0);
      pos.push(Math.sin(th)*Math.max(rx,.001)*cap*k,y,Math.cos(th)*Math.max(rz,.001)*cap*k+oz);
      tags.push(m);
    }
  }
  for(let r=0;r<NR;r++)for(let a=0;a<NA;a++){const i=r*(NA+1)+a,j=i+NA+1;idx.push(i,i+1,j,i+1,j+1,j)}
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  g.setAttribute("color",new T.Float32BufferAttribute(new Float32Array(pos.length).fill(1),3));
  g.setIndex(idx);g.computeVertexNormals();
  // couture : même normale au premier et au dernier point de chaque anneau
  const nn=g.attributes.normal;
  for(let r=0;r<=NR;r++){const i=r*(NA+1),j=i+NA,n=V(nn.getX(i)+nn.getX(j),nn.getY(i)+nn.getY(j),nn.getZ(i)+nn.getZ(j)).normalize();nn.setXYZ(i,n.x,n.y,n.z);nn.setXYZ(j,n.x,n.y,n.z)}
  g.userData.tags=tags;
  return g;
}

// ---------- formes et zones musculaires ----------
const F=(a,c,w)=>{let d=Math.abs(a-c);if(d>Math.PI)d=2*Math.PI-d;return bump(d,0,w)*1.35>1?1:bump(d,0,w)*1.35}; // zone autour d'un angle
const torsoPaint=(y,a)=>{
  const f=Math.abs(a), pec=band(y,.315,.47,.05)*band(f,.06,1.12,.12), abs=band(y,.02,.30,.04)*band(f,.025,.52,.05);
  const lines=1-.75*Math.max(bump(y,.10,.008),bump(y,.17,.008),bump(y,.24,.008));
  return [["pecs",pec,.10],["abdos",abs*lines,.045],["obliques",band(y,.03,.26,.05)*band(f,.62,1.45,.14),.02],
    ["dos",band(y,.14,.41,.07)*band(f,1.6,2.72,.18),.07],["trapezes",band(y,.33,.56,.06)*band(f,2.45,3.3,.25),.04],
    ["lombaires",band(y,.0,.2,.06)*band(f,2.65,3.09,.12),.05]];
};
const GEO=()=>{
  const parts={};
  parts.torso=loft([[-.10,.10,.09,0],[-.04,.155,.112,-.004],[.04,.152,.105,0],[.13,.132,.095,.004],[.22,.143,.102,.006],[.32,.166,.115,.004],[.40,.176,.112,0],[.46,.165,.092,-.006],[.51,.105,.07,-.012],[.55,.06,.055,-.012]],
    (y,a)=>torsoPaint(y,a).concat([["fessiers",band(y,-.13,.05,.09)*band(Math.abs(a),1.8,3.05,.3),.12]]));
  parts.neck=loft([[-.05,.062,.06,0],[.03,.052,.054,0],[.11,.05,.056,.006]],(y,a)=>[["trapezes",band(Math.abs(a),1.7,3.3,.3)*band(y,-.1,.06,.06),0]]);
  parts.head=loft([[-.115,.03,.035,.035],[-.09,.052,.06,.026],[-.04,.068,.084,.01],[.03,.076,.096,0],[.08,.066,.082,-.004],[.115,.03,.04,-.006]]);
  for(const [k,s] of [["R",-1],["L",1]]){
    // membres : y = 0 à l'articulation du haut, négatif vers le bas ; « devant » = +z
    parts["thigh"+k]=loft([[-.45,.05,.054,0],[-.40,.056,.06,0],[-.30,.069,.075,.004],[-.18,.084,.09,.004],[-.06,.092,.098,-.004],[.03,.075,.085,-.008]],
      (y,a)=>[["quadris",band(y,-.40,-.05,.08)*F(a,.18,.95),.06],["ischios",band(y,-.38,-.08,.08)*F(a,Math.PI,.72),.06],["fessiers",band(y,-.09,.08,.05)*F(a,2.5,1),.08]],s);
    parts["shin"+k]=loft([[-.44,.034,.038,-.004],[-.37,.037,.042,-.006],[-.26,.048,.056,-.014],[-.14,.057,.066,-.018],[-.05,.052,.056,-.004],[.03,.045,.05,0]],
      (y,a)=>[["mollets",band(y,-.28,-.05,.07)*F(a,Math.PI,1),.08]],s);
    parts["arm"+k]=loft([[-.305,.034,.036,0],[-.25,.039,.043,0],[-.16,.045,.053,0],[-.08,.05,.056,0],[-.01,.058,.062,0],[.05,.04,.046,0]],
      (y,a)=>[["biceps",band(y,-.265,-.10,.05)*F(a,0,.8),.13],["triceps",band(y,-.265,-.08,.05)*F(a,Math.PI,.85),.12],["epaules",band(y,-.115,.08,.05),.12]],s);
    parts["fore"+k]=loft([[-.29,.024,.029,0],[-.22,.027,.032,0],[-.12,.038,.041,0],[-.05,.043,.044,0],[.02,.035,.037,0]],
      (y,a)=>[["avantbras",band(y,-.2,-.02,.06),.03]],s);
    parts["hand"+k]=loft([[-.045,.024,.03,0],[-.02,.036,.043,0],[.02,.036,.042,0],[.05,.024,.03,0]]);
  }
  return parts;
};

// deux os a et b entre p et q ; pole : côté vers lequel plie l'articulation
function bend(p,q,a,b,pole){
  const d=q.clone().sub(p);let D=d.length();const u=d.multiplyScalar(1/D);
  D=clamp(D,Math.abs(a-b)+.001,(a+b)*.9995);
  const x=(a*a-b*b+D*D)/(2*D), h=Math.sqrt(Math.max(0,a*a-x*x));
  const n=pole.clone().addScaledVector(u,-pole.dot(u)).normalize();
  return p.clone().addScaledVector(u,x).addScaledVector(n,h);
}
const M=new T.Matrix4();
// oriente un objet : y local le long de « up », z local au plus près de « front »
function orient(o,at,up,front){
  const y=up.clone().normalize(), z=front.clone().addScaledVector(y,-front.dot(y)).normalize(), x=y.clone().cross(z);
  o.position.copy(at);o.quaternion.setFromRotationMatrix(M.makeBasis(x,y,z));
}

// ---------- poses : s de 0 (départ) à 1 (fin) ----------
function frame(P,pitch){ // pitch 0 = debout, + = penché en avant, -PI/2 = sur le dos
  return {P,u:V(0,Math.cos(pitch),Math.sin(pitch)),f:V(0,-Math.sin(pitch),Math.cos(pitch))};
}
const on=(b,y,z=0,x=0)=>b.P.clone().addScaledVector(b.u,y).addScaledVector(b.f,z).add(V(x,0,0));
const POSES={
  squat(s,o){
    const hipY=lerp(.932,.445,s), hipZ=lerp(-.005,-.205,s);
    // le buste se penche juste assez pour garder la charge au-dessus du milieu du pied
    const ry=o.load==="goblet"?.36:.5, rz=o.load==="goblet"?.2:o.load==="pdc"?.0:-.10, R=Math.hypot(ry,rz);
    const target=o.load==="goblet"?lerp(.17,.12,s):o.load==="pdc"?lerp(-.01,.09,s):lerp(-.02,.04,s);
    const pitch=Math.asin(clamp((target-hipZ)/R,-1,1))-Math.atan2(rz,ry);
    const b=frame(V(0,hipY,hipZ),pitch), out={b,look:-pitch*.55};
    out.foot=k=>({at:V(k*.17,L.ankle,-.03),dir:V(k*.38,0,1),pole:V(k*.52,0,1)});
    if(o.load==="barre"){out.bar=on(b,.5,-.105);out.hand=k=>({grip:out.bar.clone().add(V(k*.37,0,0)),pole:V(k*.15,-1,-.35),axis:V(1,0,0)})}
    else if(o.load==="goblet"){const c=on(b,.36,.2);out.bells=[{at:c.clone().addScaledVector(b.u,-.07),axis:b.u}];out.hand=k=>({grip:c.clone().add(V(k*.045,0,0)),pole:V(k*.35,-1,.1),axis:V(0,0,1)})}
    else out.hand=k=>{const S=on(b,L.torso,0,k*L.shoulder);return {grip:S.clone().add(V(-k*.03,lerp(-.60,-.02,clamp(s*1.8,0,1)),lerp(.06,.58,clamp(s*1.8,0,1)))),pole:V(k,-.6,-.4),axis:V(1,0,0)}};
    return out;
  },
  couche(s,o){
    const inc=(o.incline||0)*Math.PI/180, b=frame(V(0,.565,0),-Math.PI/2+inc), S=on(b,L.torso);
    const gx=o.serre?.215:o.load==="halteres"?lerp(.21,.40,s):.39;
    const top=S.clone().add(V(0,Math.sqrt(.612**2-(gx-L.shoulder)**2),0)), low=on(b,inc?.43:o.serre?.31:.35,o.load==="halteres"?.13:.15);
    const c=top.clone().lerp(low,s);if(s>0)c.z+=Math.sin(s*Math.PI)*.012;
    const out={b,look:0,bench:inc};
    out.foot=k=>({at:V(k*.27,L.ankle,.33),dir:V(k*.25,0,1),pole:V(k*.25,1,.7)});
    if(o.load==="barre")out.bar=c;
    else out.bells=[-1,1].map(k=>({at:V(k*gx,c.y,c.z),axis:V(1,0,0)}));
    out.hand=k=>({grip:V(k*gx,c.y,c.z),pole:o.serre?V(k*.25,-1,.9):V(k*.55,-1,.32),axis:V(1,0,0)});
    return out;
  },
  curl(s,o){
    const b=frame(V(0,.932,-.005),-.02), out={b,look:0};
    out.foot=k=>({at:V(k*.12,L.ankle,-.02),dir:V(k*.2,0,1),pole:V(k*.1,0,1)});
    const th=lerp(.16,2.35,s), swing=lerp(-.02,.10,s);
    const elbow=k=>on(b,L.torso,0,k*L.shoulder).add(V(k*.035,-Math.cos(swing)*L.arm*.992,Math.sin(swing)*L.arm));
    const dir=k=>V(k*(o.load==="barre"?.05:.06)*Math.sin(th/2),-Math.cos(th),Math.sin(th)).normalize();
    out.hand=k=>{
      const e=elbow(k),d=dir(k),side=V(0,0,1).multiplyScalar(-d.y).add(V(0,d.z,0)).normalize(); // axe « marteau », dans le plan du bras
      const turn=o.load==="barre"?1:o.marteau?0:clamp((s-.05)/.45,0,1);
      const axis=side.multiplyScalar(Math.cos(turn*Math.PI/2)).add(V(Math.sin(turn*Math.PI/2),0,0)).normalize();
      return {elbow:e,grip:e.clone().addScaledVector(d,L.fore),axis};
    };
    const R=out.hand(-1),Lh=out.hand(1);
    if(o.load==="barre")out.bar=R.grip.clone().add(Lh.grip).multiplyScalar(.5);
    else out.bells=[R,Lh].map(h=>({at:h.grip,axis:h.axis}));
    return out;
  },
  // exercice sans animation : mannequin debout, muscles colorés
  debout(){
    const b=frame(V(0,.932,-.005),0);
    return {b,look:0,foot:k=>({at:V(k*.13,L.ankle,-.02),dir:V(k*.3,0,1),pole:V(k*.1,0,1)}),
      hand:k=>({grip:on(b,L.torso,0,k*L.shoulder).add(V(k*.2,-.575,.05)),pole:V(k*.3,0,-1),axis:V(k*.3,0,1)})};
  }
};

// ---------- scène ----------
const BEHIND=new Set(["dos","trapezes","lombaires","fessiers","ischios","mollets","triceps"]); // muscles à montrer de dos
export function createViewer(box,{onPhase,onProgress}={}){
  let renderer;
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"low-power"})}catch(e){return null}
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const cv=renderer.domElement;box.appendChild(cv);cv.style.cssText="display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab";
  const scene=new T.Scene(), cam=new T.PerspectiveCamera(26,1,.1,30);
  const hemi=new T.HemisphereLight(0xffffff,0x8a99a3,1.7), sun=new T.DirectionalLight(0xffffff,2.6), rim=new T.DirectionalLight(0xf2f8ff,2);
  sun.position.set(1.6,3.4,2.2);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.radius=6;sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;
  Object.assign(sun.shadow.camera,{left:-1.6,right:1.6,top:1.9,bottom:-1.4,near:.5,far:8});
  rim.position.set(-2,2,-2.5);scene.add(hemi,sun,rim);
  const floor=new T.Mesh(new T.CircleGeometry(3,48),new T.ShadowMaterial({opacity:.2}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);

  const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.62});
  const geo=GEO(), body={};
  for(const k in geo){const m=new T.Mesh(geo[k],skin);m.castShadow=m.receiveShadow=true;body[k]=m;scene.add(m)}
  const steel=new T.MeshStandardMaterial({color:0xaab4ba,roughness:.35,metalness:.6}), iron=new T.MeshStandardMaterial({color:0x2b353b,roughness:.6}), pad=new T.MeshStandardMaterial({color:0x3a474f,roughness:.8});
  const shoe=new T.MeshStandardMaterial({color:0x36444c,roughness:.7});
  const mk=(g,m,p)=>{const x=new T.Mesh(g,m);x.castShadow=true;x.receiveShadow=true;p&&p.add(x);return x};
  const cyl=(r,h,m,p,x=0)=>{const c=mk(new T.CylinderGeometry(r,r,h,36),m,p);c.rotation.z=Math.PI/2;c.position.x=x;return c};
  const feet=[-1,1].map(()=>{const g=new T.Group(),a=mk(new T.SphereGeometry(1,24,16),shoe,g);a.scale.set(.046,.045,.135);a.position.set(0,-.036,.06);scene.add(g);return g});
  const bar=new T.Group();cyl(.014,1.75,steel,bar);for(const k of [-1,1]){cyl(.2,.045,iron,bar,k*.70);cyl(.15,.035,iron,bar,k*.745);cyl(.03,.03,steel,bar,k*.785)}scene.add(bar);
  const bells=[0,1].map(()=>{const g=new T.Group();cyl(.015,.26,steel,g);for(const k of [-1,1]){cyl(.06,.055,iron,g,k*.092);cyl(.048,.02,iron,g,k*.128)}scene.add(g);return g});
  const bench=new T.Group(), back=new T.Group(), seat=mk(new T.BoxGeometry(.28,.07,.36),pad,bench);bench.add(back);scene.add(bench);
  mk(new T.BoxGeometry(.28,.07,.80),pad,back).position.z=-.40;
  const posts=[.08,-.62].map(z=>{const m=mk(new T.BoxGeometry(.06,1,.06),iron,bench);m.position.z=z;return m});
  for(const z of [.08,-.62])mk(new T.BoxGeometry(.42,.035,.06),iron,bench).position.set(0,.018,z);

  let ex=null, t=0, speed=1, playing=true, yaw=.8, pitch=.13, yawTo=null, raf=0, last=0, seen=true, dead=false, fit=null;
  const col={base:new T.Color(),hot:new T.Color(),warm:new T.Color()};
  function paint(){
    const main=new Set(ex?ex.muscles.main:[]), second=new Set(ex?ex.muscles.second:[]), c=new T.Color();
    for(const k in geo){
      const g=geo[k],a=g.attributes.color;
      g.userData.tags.forEach((m,i)=>{
        c.copy(col.base);let shade=0;
        for(const [id,w] of m)if(second.has(id)&&w>0)c.lerp(col.warm,w);
        for(const [id,w] of m){if(main.has(id)&&w>0)c.lerp(col.hot,w);shade=Math.max(shade,w)}
        c.multiplyScalar(.93+.07*shade); // léger relief entre les muscles, même au repos
        a.setXYZ(i,c.r,c.g,c.b);
      });
      a.needsUpdate=true;
    }
  }
  function colors({base,hot,warm}){col.base.set(base);col.hot.set(hot);col.warm.set(warm);paint();draw()}
  const X=V(1,0,0);
  function apply(){
    const mv=ex&&ex.move, ph=mv?phaseAt(mv,t):{s:0,name:"",cue:""}, p=POSES[mv||"debout"](ph.s,ex||{}), b=p.b;
    orient(body.torso,b.P,b.u,b.f);
    const nk=on(b,L.torso+.045,-.012);
    const la=p.look, hu=b.u.clone().applyAxisAngle(X,la), hf=b.f.clone().applyAxisAngle(X,la);
    orient(body.neck,nk,hu.clone().add(b.u),hf);
    orient(body.head,nk.clone().addScaledVector(hu,.19).addScaledVector(hf,.018),hu,hf);
    [["R",-1],["L",1]].forEach(([k,s],i)=>{
      const hip=on(b,0,0,s*L.hip), ft=p.foot(s), knee=bend(hip,ft.at,L.thigh,L.shin,ft.pole);
      const th=hip.clone().sub(knee), sh=knee.clone().sub(ft.at), fold=ft.pole.clone();
      orient(body["thigh"+k],hip,th,fold);orient(body["shin"+k],knee,sh,fold);
      feet[i].position.copy(ft.at);feet[i].rotation.y=Math.atan2(ft.dir.x,ft.dir.z);
      const S=on(b,L.torso-.035,-.005,s*L.shoulder), h=p.hand(s), el=h.elbow||bend(S,h.grip,L.arm,L.fore,h.pole);
      const up=S.clone().sub(el), fo=el.clone().sub(h.grip);
      // devant du bras = côté vers lequel l'avant-bras se replie
      let front=h.grip.clone().sub(el);front.addScaledVector(up,-front.dot(up)/up.lengthSq());
      if(front.length()<.06)front.lerp(b.f.clone(),1-front.length()/.06);
      orient(body["arm"+k],S,up,front);orient(body["fore"+k],el,fo,h.axis);orient(body["hand"+k],h.grip,fo,h.axis);
    });
    bar.visible=!!p.bar;if(p.bar)bar.position.copy(p.bar);
    bells.forEach((g,i)=>{const d=p.bells&&p.bells[i];g.visible=!!d;if(d){g.position.copy(d.at);g.quaternion.setFromUnitVectors(X,d.axis.clone().normalize())}});
    bench.visible=p.bench!=null;
    if(p.bench!=null){back.position.set(0,.41,-.03);back.rotation.x=p.bench;seat.position.set(0,.41,.06);
      posts.forEach((m,i)=>{const h=.38+(i?.59*Math.tan(p.bench):0);m.scale.y=h;m.position.y=h/2+.01})}
    onPhase&&onPhase(ph);onProgress&&mv&&onProgress(((t%duration(mv))+duration(mv))%duration(mv)/duration(mv));
  }
  // cadrage fixe par exercice : [centre y, centre z, demi-hauteur, demi-largeur]
  const FITS={squat:[.88,0,1.0,.86],couche:[.66,-.2,.78,.98],curl:[.92,0,.98,.62],debout:[.9,0,.98,.55]};
  function camera(){
    const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return false;
    if(!fit||fit[0]!==w||fit[1]!==h){fit=[w,h];renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
    const [cy,cz,hh,hw0]=FITS[ex&&ex.move||"debout"], hw=ex&&ex.load==="barre"?Math.max(hw0,.92):ex&&ex.move==="couche"?.9:Math.min(hw0,.62), tan=Math.tan(cam.fov*Math.PI/360);
    const d=Math.max(hh/tan,hw/tan/cam.aspect)+.35;
    cam.position.set(Math.sin(yaw)*Math.cos(pitch)*d,cy+Math.sin(pitch)*d,cz+Math.cos(yaw)*Math.cos(pitch)*d);cam.lookAt(0,cy,cz);
    return true;
  }
  function draw(){if(dead||!camera())return;apply();renderer.render(scene,cam)}
  function loop(now){
    raf=0;if(dead||!seen||document.hidden)return;
    const dt=Math.min(.05,(now-(last||now))/1000);last=now;
    if(playing&&ex&&ex.move)t+=dt*speed;
    if(yawTo!=null){const d=yawTo-yaw;yaw+=d*Math.min(1,dt*9);if(Math.abs(d)<.004){yaw=yawTo;yawTo=null}}
    draw();
    if((playing&&ex&&ex.move)||yawTo!=null)wake();else last=0;
  }
  function wake(){if(!raf&&!dead)raf=requestAnimationFrame(loop)}
  const ro=new ResizeObserver(()=>{draw()});ro.observe(box);
  const io=new IntersectionObserver(e=>{seen=e[e.length-1].isIntersecting;last=0;wake()});io.observe(box); // rien ne tourne hors de l'écran
  const vis=()=>{last=0;wake()};document.addEventListener("visibilitychange",vis);
  // tourner au doigt : horizontal seulement (le vertical continue de faire défiler la page)
  let drag=null;
  cv.addEventListener("pointerdown",e=>{drag=[e.clientX,e.clientY,yaw,pitch];yawTo=null;cv.setPointerCapture(e.pointerId);cv.style.cursor="grabbing"});
  cv.addEventListener("pointermove",e=>{if(!drag)return;yaw=drag[2]-(e.clientX-drag[0])*.011;if(e.pointerType==="mouse")pitch=clamp(drag[3]+(e.clientY-drag[1])*.006,-.02,1.1);draw()});
  const end=()=>{drag=null;cv.style.cursor="grab"};cv.addEventListener("pointerup",end);cv.addEventListener("pointercancel",end);

  return {
    // e : {move, load, …options, muscles:{main,second}} ; move absent = mannequin fixe
    show(e){ex=e;t=0;last=0;yawTo=null;yaw=e.move?MOVES[e.move].view:BEHIND.has(e.muscles.main[0])?2.6:.5;pitch=e.move==="couche"?.3:.13;paint();draw();wake()},
    turn(a){yaw=((yaw+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;let d=a-yaw;if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;yawTo=yaw+d;last=0;wake()},
    look(a,p){yawTo=null;yaw=a;if(p!=null)pitch=p;draw()},
    play(v){playing=v;last=0;wake()}, speed(v){speed=v},
    seek(f){if(ex&&ex.move){t=f*duration(ex.move)*.9999;draw()}},
    colors, draw,
    destroy(){dead=true;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();document.removeEventListener("visibilitychange",vis);renderer.dispose();cv.remove()}
  };
}
