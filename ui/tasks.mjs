
import {parse} from './logic.mjs';
export const examples = {
  orbit:'gira a la derecha\namplía el modelo\ngira a la izquierda\nreduce el modelo',
  agency:'nota Confirmar qué solicitudes se quedan sin contestar\nnota Medir cuánto tarda la primera respuesta\nnota Acordar una demo con tres consultas ficticias\nordena',
  pad:'abre el Bloc de notas\nescribe Revisar el seguimiento de las cotizaciones el viernes.\nnota Confirmar la fecha de la reunión'
};
const permitted=new Set(['note','reset','spin','left','zoom','shrink','write','notepad','calculator','paint','mark','arrow','box','draw','layer','up','down']);
export function lines(text){
  if(typeof text!=='string'||text.length>3200)throw new Error('El máximo es de 3200 caracteres.');
  const parts=text.trim()
    .replace(/^(abre (?:el )?bloc de notas)\s+y\s+(?=escribe\s)/iu,'$1\n')
    .split(/\r?\n|;|\s+y luego\s+/iu).map(x=>x.trim()).filter(Boolean);
  if(!parts.length||parts.length>8)throw new Error('Prepara entre 1 y 8 pasos.');
  return parts.map((raw,index)=>{
    const {kind,value}=parse(raw);
    if(!permitted.has(kind)||kind==='note'&&!value.trim())throw new Error('Revisa el paso '+(index+1)+'. Prueba con una de las plantillas.');
    const max=kind==='mark'?90:kind==='write'?500:1200;
    if(value.length>max||/[\u0000-\u001f]/.test(value))throw new Error('Texto inválido en el paso '+(index+1)+'. Máximo de '+max+' caracteres.');
    return {raw,kind,value};
  });
}
export function transform(c,kind){
  if(!c||!c.mesh)throw new Error('Muestra un modelo 3D para continuar.');
  if(kind==='spin'||kind==='left')c.spin+=(kind==='spin'?1:-1)*Math.PI/4;
  else if(kind==='zoom'||kind==='shrink')c.z=Math.max(.45,Math.min(2.6,c.z*(kind==='zoom'?1.22:1/1.22)));
  else throw new Error('Transformación desconocida.');
}
export class Sequence {
  constructor(execute,notify,delay=1700){
    this.execute=execute;this.notify=notify;this.delay=delay;
    this.id=0;this.state='idle';this.entries=[];this.at=0;this.waiting=false;this.error='';
  }
  load(text,edit=false){
    if(this.waiting||this.state==='running')throw new Error('Pausa antes de cambiar los pasos.');
    const pending=lines(text),past=edit?this.entries.slice(0,this.at):[];
    if(past.length+pending.length>8)throw new Error('El plan completo admite hasta 8 pasos.');
    this.id++;this.entries=past.concat(pending);this.at=past.length;this.state='ready';this.error='';this.notify();
  }
  start(){
    if(!['ready','paused'].includes(this.state)||this.waiting)return;
    this.state='running';this.error='';this.notify();this.tick(this.id);
  }
  pause(){
    if(this.state==='running'){clearTimeout(this.timer);this.state='paused';this.notify()}
  }
  skip(){
    if(!['ready','paused'].includes(this.state)||this.waiting)return;
    this.entries[this.at++].result='Omitido';this.error='';
    if(this.at===this.entries.length)this.state='done';this.notify();
  }
  cancel(){
    clearTimeout(this.timer);this.id++;this.waiting=false;this.state='cancelled';this.error='';this.notify();
  }
  async tick(id){
    if(this.state!=='running'||this.id!==id||this.waiting)return;
    this.waiting=true;this.notify();
    try{
      const outcome=await this.execute(this.entries[this.at],()=>this.id===id);
      if(this.id!==id)return;
      if(!outcome)throw new Error('Paso sin confirmar. Puedes editarlo, repetirlo u omitirlo.');
      this.entries[this.at++].result=outcome;
      if(this.at>=this.entries.length)this.state='done';
      else if(this.state==='running')this.timer=setTimeout(()=>this.tick(id),this.delay);
    }catch(e){
      if(this.id===id){this.error=e.message;this.state='paused'}
    }finally{
      if(this.id===id){this.waiting=false;this.notify()}
    }
  }
}
export function taskUI({$,execute,demo,stop,notify}){
  const panel=$('taskPanel'),field=$('steps'),err=$('taskError');
  let editing=false;
  const q=new Sequence(execute,render);
  const running=()=>['ready','running','paused'].includes(q.state);
  function render(){
    const finished=['done','cancelled'].includes(q.state);
    const draft=q.state==='idle'||editing;
    $('draftTasks').hidden=!draft;$('runTasks').hidden=draft;
    $('taskPanel').classList.toggle('editingSteps',editing);
    $('reviewSteps').textContent=editing?'Actualizar pendientes':'Revisar pasos';
    err.textContent=q.error;
    $('runList').replaceChildren();
    q.entries.forEach((s,i)=>{
      const li=document.createElement('li'),tag=document.createElement('small');
      li.textContent=s.raw;
      tag.textContent=s.result||(finished?'Sin ejecutar':i===q.at&&q.waiting?'En curso':'Pendiente');
      li.className=s.result?'played':i===q.at&&!finished?'current':'';
      li.append(tag);$('runList').append(li);
    });
    const state={idle:'',ready:'Listo para revisar',paused:'En pausa',running:'En curso',done:'Tarea terminada',cancelled:'Tarea cancelada'}[q.state];
    $('runStatus').textContent=state+' · '+q.at+' de '+q.entries.length+' pasos'+(demo?' · Simulación':'');
    $('goSteps').textContent=finished?'Nueva tarea':q.state==='running'?'Pausar':q.state==='paused'?'Continuar':'Iniciar';
    $('goSteps').disabled=q.waiting&&q.state!=='running';
    $('skipStep').disabled=$('editSteps').disabled=q.waiting||q.state==='running';
    $('skipStep').hidden=$('editSteps').hidden=$('cancelSteps').hidden=finished;
    $('tasksToggle').classList.toggle('working',q.state==='running');
    $('tasksToggle').setAttribute('aria-expanded',String(!panel.hidden));
  }
  function show(open=true){
    panel.hidden=!open;document.body.classList.toggle('showTasks',open);render();
  }
  function prepare(text){
    if(running()||editing){show();notify('Termina o cancela la tarea anterior.');return}
    field.value=text;show();
    try{q.load(text)}catch(e){q.state='idle';render();err.textContent=e.message}
  }
  function cancel(){if(running()||editing){editing=false;q.cancel()}}
  $('tasksToggle').onclick=()=>{if(!panel.hidden)q.pause();show(panel.hidden)};
  $('closeTasks').onclick=()=>{q.pause();show(false)};
  field.value=examples.orbit;
  for(const b of panel.querySelectorAll('[data-preset]'))b.onclick=()=>{field.value=examples[b.dataset.preset];err.textContent='';field.focus()};
  $('reviewSteps').onclick=()=>{
    try{q.load(field.value,editing);editing=false;render()}catch(e){err.textContent=e.message}
  };
  $('goSteps').onclick=()=>{
    if(['done','cancelled'].includes(q.state)){q.state='idle';q.entries=[];q.at=0;render();return}
    if(q.state==='running')q.pause();else q.start();
  };
  $('editSteps').onclick=()=>{editing=true;field.value=q.entries.slice(q.at).map(s=>s.raw).join('\n');render();field.focus()};
  $('skipStep').onclick=()=>q.skip();
  $('cancelSteps').onclick=stop;
  $('abandonEdit').onclick=()=>{editing=false;render()};
  return {show,prepare,cancel,pause:()=>q.pause(),resume:()=>{if(q.state==='paused'&&!editing){show();q.start()}},
    active:()=>q.state==='running',running};
}
