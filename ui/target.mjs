/* Decides whether a point suggested from a frame may be placed automatically. Pure logic, no device access. */
export const MAX_AGE=120000;
export const reasons={
  twins:'Hay más de un monitor que coincide con el fotograma. AirPilot no puede saber cuál compartiste.',
  shape:'Ningún monitor coincide con el fotograma. Pudo cambiar la resolución o la escala.',
  aim:'El cursor no está en el monitor que coincide con el fotograma.',
  layout:'Cambiaron los monitores mientras confirmabas.',
  stale:'La captura tiene más de dos minutos y la pantalla pudo cambiar.',
  screens:'Windows no informó la disposición de los monitores.',
  source:'La pantalla compartida terminó o cambió después de la captura.',
  window:'La captura es de una ventana o pestaña. AirPilot no sabe dónde está ahora en el monitor.',
  geometry:'Cambió el tamaño de la pantalla compartida después de la captura.'
};
const refuse=code=>Object.assign(new Error(reasons[code]),{code,manual:true});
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
export function aim(monitors,cursor,point,armed=null){
  if(armed&&key(armed)!==key(monitors))throw refuse('layout');
  if(point.age>MAX_AGE)throw refuse('stale');
  const match=monitors.filter(([l,t,r,b,dpi])=>[1,96/dpi].some(k=>
    Math.abs((r-l)*k-point.width)<=2&&Math.abs((b-t)*k-point.height)<=2));
  if(match.length!==1)throw refuse(match.length?'twins':'shape');
  const [l,t,r,b]=match[0],[x,y]=cursor;
  if(!(l<=x&&x<r&&t<=y&&y<b))throw refuse('aim');
  return {bounds:[l,t,r,b],at:[even((r-l-1)*point.x/100),even((b-t-1)*point.y/100)]};
}

/* Simulator only. Fictitious desktops that all show the same synthetic frame. */
export const scenes=[['solo','Un monitor · escala 100 %'],['solo125','Un monitor · escala 125 %'],
  ['solo150','Un monitor · escala 150 %'],['a','Monitor A · igual que el B'],['b','Monitor B · igual que el A'],
  ['moved','Ventana movida tras la captura'],['busy','F8 ocupado']];
export function rehearse(scene,point){
  if(scene==='busy')throw new Error('F8 está ocupado. Libera ese atajo e intenta de nuevo.');
  const scale={solo:1,solo125:1.25,solo150:1.5}[scene];
  if(!scale&&scene!=='a'&&scene!=='b')throw new Error('Ensayo desconocido.');
  const one=(k,left=0)=>[left,0,left+Math.round(point.width*k),Math.round(point.height*k),96*k];
  const desk=scale?[one(scale)]:[one(1,-point.width),one(1)];
  return aim(desk,[scene==='a'?-9:9,9],point,desk);
}
