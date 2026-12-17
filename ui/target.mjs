/* Decides whether a point suggested from a frame may be placed automatically. Pure logic, no device access. */
import {tr,phrase} from './i18n.mjs';
export const MAX_AGE=120000;
export const POINTER='pointer';
export const reasons={
  twins:phrase('Hay más de un monitor que coincide con el fotograma. AirPilot no puede saber cuál compartiste.'),
  shape:phrase('Ningún monitor coincide con el fotograma. Pudo cambiar la resolución o la escala.'),
  aim:phrase('El cursor no está en el monitor que coincide con el fotograma.'),
  layout:phrase('Cambiaron los monitores mientras confirmabas.'),
  stale:phrase('La captura tiene más de dos minutos y la pantalla pudo cambiar.'),
  screens:phrase('Windows no informó la disposición de los monitores.'),
  claim:phrase('La pantalla que indicaste no coincide con el fotograma. Indica otra o marca a mano.'),
  source:phrase('La pantalla compartida terminó o cambió después de la captura.'),
  window:phrase('La captura es de una ventana o pestaña. AirPilot no sabe dónde está ahora en el monitor.'),
  geometry:phrase('Cambió el tamaño de la pantalla compartida después de la captura.')
};
const refuse=code=>Object.assign(new Error(tr(reasons[code])),{code,manual:true});
const whole=n=>Number.isInteger(n)&&n>=16&&n<=32768;

/* Application boundary. `shot` is the only state kept per capture: the sharing session, the kind of surface,
   the frame size and the time. `seen` describes what is shared now. Nothing here outlives the page.
   A browser label, a resolution or a proportion is never treated as the identity of a monitor. */
export function pointFor(shot,seen,x,y,now){
  if(!shot||!seen||seen.share!==shot.share||seen.surface!==shot.surface)return {reason:'source'};
  if(shot.surface!=='monitor')return {reason:'window'};
  if(!whole(shot.width)||!whole(shot.height)||seen.width!==shot.width||seen.height!==shot.height)return {reason:'geometry'};
  const age=Math.round(now-shot.at);
  if(!(age>=0&&age<=MAX_AGE))return {reason:'stale'};
  return {point:{x,y,width:shot.width,height:shot.height,age}};
}

/* Simulator mirror of aim() in desktop/layer.py. tests/targets.json keeps both in step.
   A monitor is [left, top, right, bottom, dpi] in physical pixels. */
const even=v=>{const r=Math.round(v);return r-v===.5&&r%2?r-1:r};
const key=list=>list.map(m=>m.join()).sort().join(';');
const valid=list=>Array.isArray(list)&&list.length>0&&list.length<=16&&list.every(m=>Array.isArray(m)&&m.length===5
  &&m.every(Number.isInteger)&&m[2]>m[0]&&m[3]>m[1]&&m[4]>=48&&m[4]<=960);
/* What the person said about the shared screen: nothing, POINTER, or {number, layout}. Anything else is an error. */
function said(claim){
  if(claim===null||claim===POINTER)return claim;
  if(!claim||typeof claim!=='object'||Array.isArray(claim)||Object.keys(claim).sort().join()!=='layout,number'||!valid(claim.layout)
    ||!Number.isInteger(claim.number)||claim.number<1||claim.number>claim.layout.length)throw new Error(tr('Pantalla no válida.'));
  return claim;
}
/* Screens in reading order: top row first, left to right. A screen joins a row when its middle is above the bottom
   of the row's first screen. The numbers are AirPilot's own and can differ from Windows Settings. */
export function order(monitors){
  let rest=[...monitors].sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
  const out=[];
  while(rest.length){
    const floor=rest[0][3],row=rest.filter(m=>(m[1]+m[3])/2<floor);
    out.push(...row.sort((a,b)=>a[0]-b[0]));
    rest=rest.filter(m=>!row.includes(m));
  }
  return out;
}
export const number=(monitors,bounds)=>order(monitors).findIndex(m=>m.slice(0,4).join()===bounds.join())+1;
/* Every attached monitor that can be the source of a frame of this size, in physical or DPI-scaled pixels. */
export function fitting(monitors,size){
  return monitors.filter(([l,t,r,b,dpi])=>[1,96/dpi].some(k=>
    Math.abs((r-l)*k-size.width)<=2&&Math.abs((b-t)*k-size.height)<=2));
}
export function aim(monitors,cursor,point,armed=null,claim=null){
  claim=said(claim);
  if(armed&&key(armed)!==key(monitors))throw refuse('layout');
  if(point.age>MAX_AGE)throw refuse('stale');
  const match=fitting(monitors,point),[x,y]=cursor;
  if(!match.length)throw refuse('shape');
  const inside=([l,t,r,b])=>l<=x&&x<r&&t<=y&&y<b;
  let found;
  if(claim===POINTER)found=match.find(inside);
  else if(claim){
    if(key(claim.layout)!==key(monitors))throw refuse('layout');
    found=order(monitors)[claim.number-1];
    if(!match.includes(found))throw refuse('claim');
  }else{
    if(match.length!==1)throw refuse('twins');
    found=match[0];
  }
  if(!found||!inside(found))throw refuse('aim');
  const [l,t,r,b]=found;
  return {bounds:[l,t,r,b],at:[even((r-l-1)*point.x/100),even((b-t-1)*point.y/100)]};
}

/* Application side of a declared screen. The page keeps {share, width, height, number, layout} and nothing else.
   It stands only while the same full screen stays shared, and Windows checks it again before drawing. */
export function keep(claim,seen){
  return claim&&seen&&seen.surface==='monitor'&&seen.share===claim.share&&seen.width===claim.width
    &&seen.height===claim.height?claim:null;
}
/* What to send with a point: nothing when one screen fits, the screen the person named while its layout stands,
   and otherwise POINTER, which asks the person to point at the shared screen when confirming. */
export function choose(monitors,point,claim){
  const match=fitting(monitors,point);
  if(match.length<2)return null;
  return claim&&key(claim.layout)===key(monitors)&&match.includes(order(monitors)[claim.number-1])?
    {number:claim.number,layout:claim.layout}:POINTER;
}
/* «pantalla 3» or «pantalla principal», said while `seen` is shared. */
export function declare(monitors,value,seen){
  if(!seen||seen.surface!=='monitor')throw new Error(tr('Comparte primero una pantalla completa.'));
  if(monitors.length===1)throw new Error(tr('Solo hay una pantalla conectada. No hace falta indicarla.'));
  const list=order(monitors),n=value==='main'?list.findIndex(m=>m[0]===0&&m[1]===0)+1:Number(value);
  if(!Number.isInteger(n)||n<1||n>list.length)
    throw new Error(tr('Hay {0} pantallas. Indica un número del 1 al {0}.',list.length));
  if(!fitting(monitors,seen).includes(list[n-1]))throw refuse('claim');
  return {share:seen.share,width:seen.width,height:seen.height,number:n,layout:monitors.map(m=>[...m])};
}

/* Simulator only. Fictitious desktops that all show the same synthetic frame. */
export const scenes=[['solo',phrase('Un monitor · escala 100 %')],['solo125',phrase('Un monitor · escala 125 %')],
  ['solo150',phrase('Un monitor · escala 150 %')],['a',phrase('Monitor A · igual que el B')],['b',phrase('Monitor B · igual que el A')],
  ['quad',phrase('Cuatro pantallas iguales · F8 en la 3')],['moved',phrase('Ventana movida tras la captura')],['busy',phrase('F8 ocupado')]];
export function desktop(scene,size){
  const scale={solo:1,solo125:1.25,solo150:1.5,moved:1,busy:1}[scene];
  const one=(k,left=0,top=0)=>[left,top,left+Math.round(size.width*k),top+Math.round(size.height*k),96*k];
  if(scale)return {monitors:[one(scale)],cursor:[9,9]};
  if(scene==='a'||scene==='b')return {monitors:[one(1,-size.width),one(1)],cursor:[scene==='a'?-9:9,9]};
  if(scene==='quad')return {monitors:[one(1),one(1,size.width),one(1,0,size.height),one(1,size.width,size.height)],
    cursor:[9,size.height+9]};
  throw new Error(tr('Ensayo desconocido.'));
}
export function rehearse(scene,point,claim=null){
  if(scene==='busy')throw new Error(tr('F8 está ocupado. Libera ese atajo e intenta de nuevo.'));
  const {monitors,cursor}=desktop(scene,point),spot=aim(monitors,cursor,point,monitors,claim);
  return claim?{...spot,screen:{number:number(monitors,spot.bounds),layout:monitors}}:spot;
}
