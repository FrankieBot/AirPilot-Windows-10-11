
import {tr,phrase,put} from './i18n.mjs';
/* Simulated desktop. Only user gestures inside this page can be drawn or edited. */
export const inks=['#70f4d0','#ffd575','#ff91b7'];
export const layerTools=['mark','arrow','box','draw'];
const clip=(v,max)=>Math.max(0,Math.min(max,v));
export class InkPad {
  constructor(){this.history=[];this.color=inks[0];this.cancel()}
  cancel(){this.tool=null;this.path=[];this.text=''}
  arm(tool,text=''){
    this.cancel();
    if(!layerTools.includes(tool))throw new Error(tr('Herramienta desconocida.'));
    if(tool==='mark'&&(!text.trim()||text.length>160||/[\u0000-\u001f]/.test(text)))throw new Error(tr('Escribe una etiqueta de 1 a 160 caracteres.'));
    this.tool=tool;this.text=text.trim();
  }
  start(x,y){if(this.tool)this.path=[[x,y]]}
  move(x,y){
    if(!this.path.length||this.tool==='mark')return;
    if(this.tool==='draw'){
      const [px,py]=this.path.at(-1);
      if(this.path.length<2500&&Math.hypot(x-px,y-py)>=2)this.path.push([x,y]);
    }else this.path[1]=[x,y];
  }
  draft(){
    if(!this.path.length||this.tool!=='mark'&&this.path.length<2)return;
    const [[x,y],[a,b]=[x,y]]=this.path;
    if(['arrow','box'].includes(this.tool)&&Math.hypot(x-a,y-b)<5)return;
    return {tool:this.tool,points:this.path,color:this.color,text:this.text};
  }
  end(x,y){
    this.move(x,y);const shape=this.draft();
    if(shape){this.history.push(shape);if(this.history.length>96)this.history.shift()}
    this.cancel();return shape;
  }
  undo(){this.cancel();this.history.pop()}
  clear(){this.cancel();this.history.length=0}
}

function paint(ctx,s,w,h){
  const {tool,points,text,color}=s,[[x,y],[a,b]=[x,y]]=points;
  ctx.save();
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=4;
  ctx.shadowColor='#030915cc';ctx.shadowBlur=5;ctx.beginPath();
  if(tool==='mark'){
    ctx.arc(x,y,11,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
    ctx.font='600 16px "Segoe UI", sans-serif';ctx.textBaseline='top';
    const lines=[''],measure=t=>ctx.measureText(t).width;
    for(const word of text.split(/\s+/u)){
      if(measure(lines.at(-1)+' '+word)>Math.min(325,w-62)&&lines.at(-1))lines.push('');
      if(lines.at(-1))lines[lines.length-1]+=' ';
      for(const letter of word){
        if(measure(lines.at(-1)+letter)>Math.min(325,w-62))lines.push('');
        lines[lines.length-1]+=letter;
      }
    }
    const width=Math.max(...lines.map(measure))+28,height=lines.length*22+16;
    const left=Math.max(7,Math.min(w-width-7,x+width+33<w?x+23:x-23-width));
    const top=Math.max(7,Math.min(h-height-7,y-height/2));
    ctx.fillStyle='#0e1c2f';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(left,top,width,height,10);ctx.fill();ctx.stroke();
    ctx.fillStyle='white';lines.forEach((line,i)=>ctx.fillText(line,left+14,top+9+i*22));
  } else if(tool==='box')ctx.strokeRect(x,y,a-x,b-y);
  else{
    ctx.moveTo(x,y);for(const p of points.slice(1))ctx.lineTo(...p);ctx.stroke();
    if(tool==='arrow'){
      const t=Math.atan2(b-y,a-x);ctx.beginPath();
      ctx.moveTo(a,b);
      for(const angle of [t-.47,t+.47])ctx.lineTo(a-20*Math.cos(angle),b-20*Math.sin(angle));
      ctx.closePath();ctx.fill();
    }
  }
  ctx.restore();
}

export function makeLayer({$,say}){
  const panel=$('inkPanel'),canvas=$('inkCanvas'),app=$('fakeApp'),msg=$('inkStatus');
  const ink=new InkPad(),ctx=canvas.getContext('2d');
  let timer,pointer=null,offset=null,raf=null,screen='edit';
  const buttons=[...panel.querySelectorAll('[data-tool]')];
  function render(){
    const w=innerWidth,h=innerHeight,d=Math.min(2,devicePixelRatio||1);
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    }
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
    for(const s of ink.history)paint(ctx,s,w,h);
    if(ink.draft())paint(ctx,ink.draft(),w,h);
    $('undoInk').disabled=$('wipeInk').disabled=!ink.history.length;
    put($('inkCount'),ink.history.length===1?phrase('{0} marca'):phrase('{0} marcas'),ink.history.length);
  }
  function update(){
    clearTimeout(timer);
    canvas.classList.toggle('editing',!!ink.tool);
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===ink.tool)));
    put(msg,ink.tool==='mark'?phrase('Haz clic donde quieras poner el texto. Esc cancela.'):ink.tool?phrase('Arrastra sobre la pantalla. Esc cancela.'):
      phrase('Puedes usar las ventanas de abajo. Las marcas quedan en su sitio.'));
    if(ink.tool)timer=setTimeout(release,25000);
    render();
  }
  function release(){pointer=null;ink.cancel();update()}
  function arm(tool){
    try{ink.arm(tool,$('inkText').value);update()}
    catch(e){release();put(msg,e.message);$('inkText').focus()}
  }
  function close(){
    ink.clear();clearTimeout(timer);cancelAnimationFrame(raf);raf=null;pointer=null;offset=null;
    app.hidden=panel.hidden=canvas.hidden=true;canvas.classList.remove('editing');
    $('inkText').value='';$('inkToggle').classList.remove('live');
    ctx.clearRect(0,0,innerWidth,innerHeight);
  }
  function showApp(id){
    screen=id;app.hidden=id==='board'||panel.hidden;
    $('fakeEdit').hidden=id!=='edit';$('fakeNotes').hidden=id!=='notes';
    for(const b of panel.querySelectorAll('[data-app]'))b.setAttribute('aria-pressed',String(b.dataset.app===id));
  }
  function open(kind='layer',text='',target=null){
    const fresh=panel.hidden;
    canvas.hidden=panel.hidden=false;
    $('inkToggle').classList.add('live');release();
    if(fresh){panel.style.left='';panel.style.top='';showApp(target?'board':'edit')}
    if(kind==='mark'&&text){
      $('inkText').value=text;
      if(target){
        showApp('board');
        const r=target.getBoundingClientRect();
        ink.arm('mark',text);ink.start(r.left+r.width/2,r.top+r.height/2);ink.end(r.left+r.width/2,r.top+r.height/2);update();
      }else arm(kind);
    } else if(layerTools.includes(kind))arm(kind);
    else if(fresh&&screen==='edit'&&kind==='layer'){
      const r=$('fakeTranscript').getBoundingClientRect();
      ink.arm('mark',tr('Transcripción'));ink.start(r.right+8,r.top+r.height/2);ink.end(r.right+8,r.top+r.height/2);update();
    }
  }
  for(const b of buttons)b.onclick=()=>arm(b.dataset.tool);
  $('inkText').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();arm('mark')}};
  $('inkColor').onclick=()=>{
    ink.color=inks[(inks.indexOf(ink.color)+1)%inks.length];$('inkColor').style.color=ink.color;
  };
  $('releaseInk').onclick=release;
  $('closeInk').onclick=close;
  $('wipeInk').onclick=()=>{ink.clear();release()};
  $('undoInk').onclick=()=>{ink.undo();release()};
  panel.querySelectorAll('[data-app]').forEach(b=>b.onclick=()=>{release();showApp(b.dataset.app)});
  $('fakeTranscript').onclick=()=>{
    $('fakeWords').hidden=!$('fakeWords').hidden;
    $('fakeTranscript').setAttribute('aria-pressed',String(!$('fakeWords').hidden));
  };
  $('fakePreview').onclick=()=>{
    const el=$('fakePlayhead');el.value=(Number(el.value)+22)%100;
    put($('fakePreview'),'Avanzar · {0} %',el.value);
  };
  $('fakeMemo').onclick=()=>{
    $('fakeMemoText').value=tr('Revisar la transcripción antes de exportar.');
    $('fakeMemoText').focus();
  };
  canvas.onpointerdown=e=>{
    if(!ink.tool||pointer!==null||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);pointer=e.pointerId;
    ink.start(e.clientX,e.clientY);render();
  };
  canvas.onpointermove=e=>{
    if(pointer!==e.pointerId)return;
    ink.move(e.clientX,e.clientY);if(!raf)raf=requestAnimationFrame(()=>{raf=null;render()});
  };
  canvas.onpointerup=e=>{
    if(pointer!==e.pointerId)return;
    ink.end(e.clientX,e.clientY);release();
  };
  canvas.oncontextmenu=e=>{e.preventDefault();release()};
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{if(pointer===e.pointerId)release()};
  const grip=$('inkGrip');
  function move(x,y){
    panel.style.left=clip(x,innerWidth-panel.offsetWidth)+'px';
    panel.style.top=clip(y,innerHeight-panel.offsetHeight)+'px';
  }
  grip.onpointerdown=e=>{
    const rect=panel.getBoundingClientRect();
    offset=[e.clientX-rect.left,e.clientY-rect.top];grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove=e=>{if(offset)move(e.clientX-offset[0],e.clientY-offset[1])};
  grip.onlostpointercapture=grip.onpointerup=()=>offset=null;
  window.addEventListener('resize',()=>{if(!panel.hidden){move(panel.offsetLeft,panel.offsetTop);release()}});
  window.addEventListener('blur',()=>{if(!panel.hidden&&ink.tool)release()});
  document.addEventListener('keydown',e=>{
    if(panel.hidden||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'&&ink.tool){e.preventDefault();e.stopImmediatePropagation();release()}
    if(e.ctrlKey&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea')){
      e.preventDefault();ink.undo();release();
    }
  },true);
  return {open,close,visible:()=>!panel.hidden};
}
