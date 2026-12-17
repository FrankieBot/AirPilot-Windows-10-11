import {clamp,fitBox,canFlick} from './logic.mjs';
import {knot,draw,obj,glb} from './mesh.mjs';
import {tr,phrase,put,attr} from './i18n.mjs';

const paths={
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 0-1 1-1 2M12 17h.01',
 settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 power:'M12 2v9M6 5a9 9 0 1 0 12 0',stop:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Z',
 screen:'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6q0-2 2-2M8 21h8m-4-4v4M9 10l3-3 3 3m-3-3v6',
 hand:'M7 12V5a1.6 1.6 0 0 1 3.2 0v6V3a1.65 1.65 0 0 1 3.3 0v8-6a1.6 1.6 0 0 1 3.2 0v7-4a1.6 1.6 0 0 1 3.2 0v7a7 7 0 0 1-7 7h-1q-3.2 0-5.3-3L2 12a1.8 1.8 0 0 1 2.6-2L7 13z',
 new:'M12 5v14M5 12h14', upload:'M12 15V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5',
 layout:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 pen:'M4 16 17 3a2.8 2.8 0 0 1 4 4L8 20l-6 2 2-6M14 6l4 4M4 16l4 4',
 point:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 12h.01',
 apps:'M3 5l8-1v7H3ZM14 4l7-1v8h-7ZM3 14h8v7l-8-1ZM14 14h7v8l-7-1Z',
 arrow:'M3 3l7 18 2-8 8-3zM13 13l7 7',
 spark:'M10 4c1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8M19 2v6M16 5h6M19 16v5m-2.5-2.5h5',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
 send:'M12 20V4M5 11l7-7 7 7',x:'M6 6l12 12M18 6 6 18',note:'M5 3h14v13l-5 5H5ZM14 21v-5h5M9 8h6m-6 4h4',
 mesh:'M12 2 2 7v10l10 5 10-5V7zM2 7l10 5 10-5m-10 5v10M7 5l10 5',
 photo:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M14 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
 save:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4'
};
export const $=id=>document.getElementById(id);
/* `name` is a text of the catalog: the label follows the language. */
export function icon(type) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const p=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',paths[type]);
  svg.append(p);return svg;
}
export function el(name,cls='',text='') {
  const node=document.createElement(name);node.className=cls;node.textContent=text;return node;
}
export function button(type,name,fn) {
  const btn=el('button');attr(btn,'aria-label',name);attr(btn,'title',name);
  btn.append(icon(type));btn.onclick=fn;return btn;
}
export function download(text,name) {
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const a=el('a');a.href=url;a.download=name.replace(/[^\p{Letter}\d _-]/gu,'-').slice(0,80)+'.md';
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export class Board {
  constructor(edit,notify) {
    this.edit=edit;this.notify=notify;this.items=[];this.layer=1;
    this.box=$('space');this.container=$('cards');
    this.sample();
    new ResizeObserver(()=>{ if(this.box.clientWidth>0)this.reset(false); }).observe(this.box);
  }
  sample(){
    const welcome=this.fixed(this.add('note',''),phrase('Primeros pasos')),head=el('h3');
    put(head,'Prueba tu tablero');welcome.content.append(head);
    [phrase('Arrastra el modelo 3D.'),phrase('Gíralo con Mayús y el ratón.'),phrase('Crea tu primera nota con +.')].forEach((s,i)=>{
      const step=el('div','step'),text=document.createTextNode('');
      put(text,s);step.append(el('span','',String(i+1)),text);welcome.content.append(step);
    });
    this.fixed(this.add('mesh','',knot()),phrase('Nudo orbital'));
    this.reset();
  }
  /* A card of AirPilot's own, not the person's: its title is a text of the catalog and follows the language. */
  fixed(c,key){
    c.key=key;put(c.name,key);attr(c.node,'aria-label',key);
    return c;
  }
  title(c){return c.key?tr(c.key):c.title}
  current(){return this.selected}
  choose(c) {
    this.selected?.node.classList.remove('active');this.selected=c;
    if(c){c.node.classList.add('active');c.node.style.zIndex=++this.layer;}
  }
  count(){
    const count=this.items.filter(c=>!c.node.hidden).length,rest=this.items.length-count;
    $('counter').textContent=(count===1?tr('{0} tarjeta',count):tr('{0} tarjetas',count))
      +(rest===1?tr('  ·  {0} oculta',rest):rest?tr('  ·  {0} ocultas',rest):tr('  ·  Sesión temporal'));
  }
  hide(c){
    if(c.close){c.close();return}
    c.node.hidden=true;
    if(c===this.selected)this.choose(this.items.find(o=>!o.node.hidden));
    this.count();this.notify(tr('Tarjeta oculta. Pulsa Reunir o escribe «ordena» para recuperarla.'));
  }
  remove(c){
    c.node.remove();this.items=this.items.filter(o=>o!==c);if(c===this.selected)this.choose(null);this.count();
  }
  hit(p){
    const box=this.box.getBoundingClientRect();
    const target=document.elementFromPoint(box.left+p.x,box.top+p.y)?.closest('article');
    return this.items.find(c=>c.node===target);
  }
  paint(c){
    fitBox(c,this.box.clientWidth,this.box.clientHeight);
    c.node.style.transform='translate('+c.x+'px,'+c.y+'px) translate(-50%,-50%) perspective(960px) rotateX('+c.rx+'deg) rotateY('+c.ry+'deg) scale('+c.z+')';
    if(c.mesh&&(c.s!==c.spin||c.t!==c.tilt)){draw(c.content,c.mesh,c.spin,c.tilt);c.s=c.spin;c.t=c.tilt;}
  }
  reset(reveal=true){
    if(reveal)$('notice').hidden=true;
    if(reveal)this.items.forEach(c=>c.node.hidden=false);
    const w=this.box.clientWidth,h=this.box.clientHeight,list=this.items.filter(c=>!c.node.hidden);
    const n=list.length;
    if(!n)return;
    const cols=Math.min(n,Math.max(1,Math.round(Math.sqrt(n*w/Math.max(1,h)*.8))));
    const rows=Math.ceil(n/cols),cw=Math.min(w/cols,422),ch=Math.min(h/rows,355);
    list.forEach((c,i)=>{
      const row=Math.floor(i/cols),num=Math.min(cols,n-row*cols);
      Object.assign(c,{x:w/2+(i%cols-(num-1)/2)*cw,y:h/2+(row-(rows-1)/2)*ch,
        z:Math.min(1,(cw-16)/c.node.offsetWidth,(ch-12)/c.node.offsetHeight),rx:0,ry:0,spin:.18,tilt:.44});
      this.paint(c);
    });
    this.count();
  }
  add(type,title,payload){
    if(this.items.length>=24)throw new Error(tr('El tablero admite 24 tarjetas por sesión.'));
    const node=el('article',type),bar=el('div','bar row'),tag=el('span','tag'),name=el('span','name',title);
    node.tabIndex=0;node.setAttribute('aria-label',title);
    const c={node,type,title,name,x:this.box.clientWidth/2,y:this.box.clientHeight/2,rx:0,ry:0,z:1,spin:.18,tilt:.44};
    tag.append(icon(type==='capture'?'screen':type));bar.append(tag,name);
    if(type==='note'&&payload!==undefined) {
      bar.append(button('pen',phrase('Editar nota'),()=>this.edit(c)),button('save',phrase('Guardar como Markdown'),()=>download(c.content.textContent,c.title)));
    }
    if(type!=='capture'&&this.discard)bar.append(button('trash',phrase('Quitar del tablero'),()=>this.discard(c)));
    bar.append(button('x',type==='capture'?phrase('Cerrar vista'):phrase('Ocultar tarjeta'),()=>this.hide(c)));
    node.append(bar);
    if(type==='mesh'){
      c.content=el('canvas');c.content.width=696;c.content.height=480;c.mesh=payload;
      const meta=el('div','meta');put(meta,'{0} triángulos  /  Vista 3D',payload.f.length.toLocaleString('es-PR'));node.append(c.content,meta);
    } else if (type==='note'){
      c.content=el('div','note',payload??'');node.append(c.content);
    } else { c.content=payload;node.append(payload); }
    this.container.append(node);this.items.push(c);this.choose(c);this.bind(c);this.paint(c);this.count();
    return c;
  }
  bind(c){
    const n=c.node;let drag=null;
    n.onpointerdown=e=>{
      this.choose(c);
      if(e.target.closest('button')||e.button!==0)return;
      drag={x:e.clientX,y:e.clientY,t:e.timeStamp,vx:0,vy:0,rotate:e.shiftKey};
      n.setPointerCapture(e.pointerId);
    };
    n.onpointermove=e=>{
      if(!drag||!n.hasPointerCapture(e.pointerId))return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(8,e.timeStamp-drag.t);
      if(drag.rotate){
        if(c.mesh){ c.spin+=dx*.018;c.tilt+=dy*.018; }
        else { c.ry+=dx*.36;c.rx-=dy*.36; }
      }else { c.x+=dx;c.y+=dy; }
      Object.assign(drag,{x:e.clientX,y:e.clientY,vx:dx/dt,vy:dy/dt,t:e.timeStamp});this.paint(c);
    };
    n.onpointerup=e=>{
      if(drag&&!drag.rotate&&e.timeStamp-drag.t<80&&canFlick(drag.vx,drag.vy)
        &&(c.x<45||c.y<45||c.x>this.box.clientWidth-45||c.y>this.box.clientHeight-45)) this.hide(c);
      drag=null;
    };
    n.onlostpointercapture=n.onpointercancel=()=>drag=null;
    n.onwheel=e=>{
      if(e.target.closest('.note')&&c.content.scrollHeight>c.content.clientHeight&&!e.shiftKey)return;
      e.preventDefault();this.choose(c);c.z=clamp(c.z*Math.exp(-e.deltaY*.0013),.45,2.6);this.paint(c);
    };
    n.onfocus=()=>this.choose(c);
    n.onkeydown=e=>{
      if(e.target!==n)return;
      if(e.key==='ArrowUp')c.y-=14;else if(e.key==='ArrowDown')c.y+=14;
      else if(e.key==='ArrowLeft')c.x-=14;else if(e.key==='ArrowRight')c.x+=14;
      else if(e.key==='+')c.z+=.1;else if(e.key==='-')c.z-=.1;
      else if(e.key.toLowerCase()==='r'){if(c.mesh)c.spin+=.26;else c.ry+=10;}
      else return;
      e.preventDefault();this.paint(c);
    };
  }
  async importFile(file){
    if(file.size>8000000)throw new Error(tr('El máximo por archivo es de 8 MB.'));
    const ext=file.name.split('.').pop().toLowerCase();
    if(ext==='md'||ext==='txt'){
      if(file.size>150000)throw new Error(tr('La nota supera los 150 kB.'));
      this.add('note',file.name,await file.text());
    }else if(['png','jpeg','jpg','webp'].includes(ext)){
      const img=el('img');img.src=URL.createObjectURL(file);img.alt=file.name;
      try{await img.decode();if(img.naturalWidth*img.naturalHeight>32000000)throw new Error(tr('Imagen demasiado grande.'));this.add('photo',file.name,img);}
      finally{URL.revokeObjectURL(img.src);}
    }else if(ext==='obj'||ext==='glb'){
      this.add('mesh',file.name,ext==='obj'?obj(await file.text()):glb(await file.arrayBuffer()));
    }else throw new Error(tr('Usa MD, TXT, JPG, PNG, WebP, OBJ o GLB.'));
  }
}
