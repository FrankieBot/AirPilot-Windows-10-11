import {makeLayer,layerTools} from './layer.mjs';
import {taskUI,transform} from './tasks.mjs';
import {Board,$,icon,el} from './board.mjs';
import {parse,actions} from './logic.mjs';
import {Hands,describe,makeTracker} from './gesture.mjs';
import {POINTER,pointFor,rehearse,scenes,reasons,order,fitting,keep,choose,declare,desktop} from './target.mjs';

const offline=location.protocol==='file:'||document.documentElement.hasAttribute('data-offline');
const token=offline?null:location.hash.slice(1)||sessionStorage.getItem('pilot');
const demo=offline||location.pathname==='/demo'||!token;
if(!offline&&location.hash){history.replaceState({},'',location.pathname);sessionStorage.setItem('pilot',token)}
let timed=null,epoch=0,busy=false,guide=false,model='',prefs='',language='es-PR',voice=null;
let feed=null,screenCard=null,cam=null,tracker=null,camId='',camEpoch=0,sharing=0,scene='solo',claim=null;
const camera=$('webcam'),input=$('input'),modal=$('modal'),body=$('body');
let demoTimer=0;
let provider=demo?'demo':'ollama',remember=false,conversation=[];
const backends=[['ollama','Ollama · 11434'],['studio','Compatible local · 1234'],['local','Compatible local · 8080']];
const clients={
  codex:{name:'ChatGPT',app:'Codex',models:[['gpt-6.3-astra','GPT-6.3 Astra']]},
  claude:{name:'Claude',app:'Claude Code',models:[['claude-fable-5-2','Fable 5.2'],['claude-opus-5-5','Opus 5.5']]}
};
function displayModel(service,id){
  const name=clients[service]?.models.find(([key])=>key===id)?.[1];
  return name?name+' · Max':id;
}
function usageWarning(id){
  if(id==='claude-fable-5-2')return 'Para Fable 5.2, AirPilot exige un plan Claude Max o Ultra. Puede gastar créditos de pago sin otro aviso al agotar la cuota. Revisa el uso en Claude.';
  if(id==='claude-opus-5-5')return 'Opus 5.5 usa tu cuota de Claude y puede consumir créditos de pago si tienes habilitado el uso adicional.';
  return 'Astra con razonamiento Max depende de tu plan. Revisa tu cuota de Codex y cualquier consumo adicional de créditos.';
}
function clearContext(){
  conversation=[];remember=false;
  mode(guide);
}
if(demo){
  model='Simulación';
  document.title='AirPilot · Simulación';
  document.querySelector('.build').textContent='SIMULACIÓN · 0.3';
  document.querySelector('.heading h1').textContent='Tablero de prueba';
}
const cursors=[...document.querySelectorAll('.hand')];
document.querySelectorAll('[data-icon]').forEach(btn=>btn.prepend(icon(btn.dataset.icon)));
function say(text,duration=4600){
  clearTimeout(timed);$('notice').textContent=text;$('notice').hidden=false;
  if(duration)timed=setTimeout(()=>$('notice').hidden=true,duration);
}
function label(id,text){const b=$(id);b.replaceChildren(icon(b.dataset.icon),document.createTextNode(text))}
async function post(path,data={}){
  if(demo&&path==='check-client')return {simulated:true};
  if(demo&&path==='models')return {models:['Simulación']};
  if(demo&&path==='action')return {message:'Simulación · '+actions[data.kind][0]+'. No se envió nada a Windows.'};
  if(demo&&path==='ask')return demoAnswer(data);
  if(!token)throw new Error('Vista de prueba sin acceso al equipo. Usa Iniciar.cmd para conectar.');
  const res=await fetch('/'+path,{method:'POST',headers:{'X-AirPilot':token,'Content-Type':'application/json'},
    body:JSON.stringify({id:crypto.randomUUID(),...data}),keepalive:path==='stop'||path==='exit'});
  const value=await res.json();
  if(!res.ok)throw Object.assign(new Error(value.error||'No se pudo procesar la orden.'),{manual:value.manual===true,code:value.code});
  return value;
}
const errorText=e=>e.name==='NotAllowedError'?'Permiso denegado o selección cancelada.':
  e.name==='NotReadableError'?'El dispositivo está ocupado. Cierra la otra aplicación o elige otra cámara.':
  e.name==='NotFoundError'?'No se detectó el dispositivo.':e.message==='Failed to fetch'?'No hay conexión local. Vuelve a abrir AirPilot.':e.message;
async function job(message,fn){
  if(busy){say('Hay una tarea en curso. Puedes detenerla antes de empezar otra.');return}
  const task=++epoch;busy=true;say(message,0);$('send').disabled=true;
  try{return await fn(()=>task===epoch)}
  catch(e){if(task===epoch)say(errorText(e),7400)}
  finally{if(task===epoch){busy=false;$('send').disabled=false}}
}
function show(title,ok,setup){
  if(modal.open)modal.close('no');
  $('title').textContent=title; $('ok').textContent=ok||'Entendido';$('cancel').hidden=!ok;
  modal.returnValue='';$('ok').disabled=false;body.replaceChildren();
  const line=(text)=>{const p=el('p','',text);body.append(p);return p};
  setup(line);
  return new Promise(resolve=>{
    modal.onclose=()=>{modal.onclose=null;resolve(modal.returnValue==='yes')};
    modal.showModal();$('close').focus();modal.scrollTop=0;
  });
}
$('close').onclick=$('cancel').onclick=()=>modal.close('no');
$('ok').onclick=()=>modal.close('yes');
function entry(title,type,value,max){
  const lab=el('label','',title),field=el(type);
  field.value=value;field.maxLength=max;if(type==='textarea')field.rows=5;
  lab.append(field);body.append(lab);return field;
}
function select(title,items,value){
  const lab=el('label','',title),field=el('select');
  for(const [key,text] of items)field.add(new Option(text,key,false,key===value));
  lab.append(field);body.append(lab);return field;
}
async function edit(c){
  let title,content;
  const ok=await show(c?'Editar nota':'Nueva nota','Listo',p=>{
    title=entry('Título','input',c?.title||'Mi nota',100);
    content=entry('Texto','textarea',c?.content.textContent||'',150000);
    p('La nota vive en esta sesión. Usa la flecha de descarga para guardar una copia en Markdown.');
  });
  if(!ok)return;
  const name=title.value.trim()||'Mi nota';
  if(c){c.title=c.name.textContent=name;c.node.setAttribute('aria-label',name);c.content.textContent=content.value;}
  else {try{board.add('note',name,content.value);board.reset(false)}catch(e){say(e.message)}}
}
const board=new Board(edit,say),hands=new Hands(board);
const layer=makeLayer({$,say});
const tasks=taskUI({$,demo,execute:runStep,notify:say,stop});
let pad=null;
function mockAction(kind,value,target){
  if(layerTools.includes(kind)||kind==='layer'){
    layer.open(kind,value,target);
    return;
  }
  if(kind==='notepad'){
    pad=board.add('note','Bloc de notas · Simulación','');
    board.reset(false);
  } else if(kind==='write'){
    if(!pad||!board.items.includes(pad))pad=board.add('note','Bloc de notas · Simulación','');
    pad.node.hidden=false;pad.content.textContent+=(pad.content.textContent?'\n':'')+value;
    board.choose(pad);board.reset(false);
  }
}
async function runStep({kind,value},live=()=>true){
  if(busy)throw new Error('Hay una operación pendiente.');
  if(!live())return;
  if(kind==='note'){board.add('note','Nota rápida',value);board.reset(false);return 'Nota creada'}
  if(kind==='reset'){board.reset();return 'Tarjetas reunidas'}
  if(['spin','left','zoom','shrink'].includes(kind)){
    const c=board.current()?.mesh?board.current():[...board.items].reverse().find(c=>c.mesh&&!c.node.hidden);
    transform(c,kind);board.choose(c);board.paint(c);return 'Modelo actualizado';
  }
  if(Object.hasOwn(actions,kind))return action(kind,value);
  throw new Error('Paso no admitido.');
}
$('inkToggle').onclick=()=>{
  if(demo&&layer.visible()){layer.close();return}
  if(demo){tasks.pause();layer.open();return}
  action('layer');
};
board.discard=async c=>{
  if(await show('Quitar tarjeta','Quitar',p=>{
    p('Se retirará «'+c.title+'» de la sesión. El archivo original se conserva. Si hiciste cambios, guarda una copia antes de quitar la tarjeta.');
  })){board.remove(c);board.reset(false)}
};
$('new').onclick=()=>edit();$('reset').onclick=()=>board.reset();
$('upload').onclick=()=>$('files').click();
async function importFiles(files){
  let errors=[];
  for(const f of files){try{await board.importFile(f)}catch(e){errors.push(errorText(e))}}
  board.reset(false);if(errors.length)say(errors[0]);
}
$('files').onchange=e=>{importFiles([...e.target.files]);e.target.value=''};
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();if(!modal.open)importFiles([...e.dataTransfer.files])};
function help(){
  return show('Guía rápida',null,p=>{
    p('Anotar pantalla mantiene las marcas al cambiar de ventana. Elige Texto y pulsa sobre el lugar deseado. Usa flechas, recuadros o lápiz. Al soltar puedes volver a trabajar debajo de las marcas.');
    p('Tareas permite preparar hasta ocho pasos. Puedes pausar y editar los pendientes. Prueba «abre el Bloc de notas y escribe Hola».');
    p('Control reconoce órdenes como «nota revisar propuesta», «abre calculadora», «escribe hola», «sube», «clic», «señala Prueba» y «dibuja». Antes de actuar en otra ventana te pide confirmación.');
    p('Si tienes varias pantallas iguales, di o escribe «pantalla 2» o «pantalla principal» para indicar cuál compartes. También puedes elegirla en el mapa o señalarla con el cursor al confirmar con F8. AirPilot la recuerda mientras sigas compartiéndola.');
    p('En Cuentas IA, elige un servicio local, ChatGPT con Codex o Claude con Claude Code. Cada consulta externa requiere tu aprobación. La simulación funciona sin conexión.');
    p('Arrastra archivos MD, TXT, PNG, JPG, WebP, OBJ o GLB. Con el ratón puedes arrastrar, ampliar con la rueda y girar con Mayús. Con el teclado usa Tab, flechas, +, − y R.');
    p('Gestos experimentales. Junta índice y pulgar sobre una tarjeta para moverla. Mantén la pinza quieta un segundo y gira la muñeca. Usa dos pinzas para ampliar. Suelta con velocidad para ocultar.');
    p('Para atraer una tarjeta, apunta con pulgar e índice abiertos medio segundo y cierra el puño. Separa y junta rápidamente las palmas abiertas para reunir todo. También puedes escribir «ordena».');
    p('Detener cierra los sensores y cancela órdenes pendientes. Esc dos veces en el tablero hace lo mismo. Lo que ya se ejecutó no se revierte.');
  });
}
$('help').onclick=help;
function mode(isGuide) {
  guide=isGuide;
  $('control').classList.toggle('on',!guide);$('advise').classList.toggle('on',guide);
  $('modeInfo').textContent=guide?((displayModel(provider,model)||'Elegir modelo')+(remember?' · '+conversation.length+'/3':'')):'Órdenes directas';
  $('configModel').hidden=!guide;
  $('tip').textContent=guide?(clients[provider]?(demo?'Simulación sin conexión · No se usará tu cuenta.':'Revisa el envío a '+clients[provider].app+' antes de confirmar.'):feed?'Verás una captura antes de consultar.':(remember?'La guía puede usar los últimos tres turnos de texto.':'La guía recibe una pregunta por turno.')):'Arrastra para mover   ·   Rueda para ampliar   ·   Mayús + arrastre para girar';
  const told=keep(claim,seen());
  if(told)$('tip').textContent+='   ·   Compartes la pantalla '+told.number;
  input.placeholder=guide?(feed?'¿Dónde está el control que necesito?':'Escribe una pregunta para '+(clients[provider]?.app||'tu IA local')):'Prueba «nota llamar al cliente» o «abre calculadora»';
  input.focus();
}
function checkbox(text,checked=false){
  const label=el('label','consent'),field=el('input');
  field.type='checkbox';field.checked=checked;
  label.append(field,document.createTextNode(text));body.append(label);
  return field;
}
async function settings(enterGuide=false){
  if(busy){say('Espera a que termine la tarea o pulsa Detener.');return false}
  let languageBox,which,instructions,backend,check,requestId=0;
  const originalModel=model,originalProvider=provider;
  let choice=clients[provider]?provider:'localPC';
  const ok=await show('Cuentas IA','Guardar',p=>{
    const choices=el('div','clientChoices'),radios=[];
    body.append(choices);
    for(const [key,name,detail] of [['localPC',demo?'Simulación':'Local',demo?'Sin conexión':'En este PC'],
        ...Object.entries(clients).map(([key,c])=>[key,c.name,c.app])]){
      const label=el('label','clientChoice'),radio=el('input');
      radio.type='radio';radio.name='client';radio.value=key;radio.checked=key===choice;
      label.append(radio,el('strong','',name),el('small','',detail));
      choices.append(label);radios.push(radio);
    }
    const localList=demo?[['demo','Simulación sin conexión']]:backends;
    backend=select('Servicio local',localList,provider);
    which=select('Modelo',[],'');
    const hint=p('');hint.className='clientHint';
    const row=el('div','clientCheck'),detect=el('button'),status=el('span');
    status.setAttribute('role','status');row.append(detect,status);body.append(row);
    const warning=p('');warning.className='cost';
    const refresh=()=>{
      ++requestId;detect.disabled=false;status.textContent='';
      const client=clients[choice];
      backend.parentElement.hidden=!!client;
      which.parentElement.firstChild.textContent=client?'Modelo y nivel de razonamiento':'Modelo';
      which.replaceChildren();which.parentElement.hidden=!client&&demo;
      row.hidden=!client&&demo;warning.hidden=!client;
      if(client){
        for(const [id] of client.models)which.add(new Option(displayModel(choice,id),id,false,originalProvider===choice&&originalModel===id));
        hint.textContent=demo?'Simulación sin conexión. Los resultados son ficticios. Ninguna cuenta se consultará.':
          'Inicia sesión en '+client.app+' con tu cuenta de '+client.name+'. AirPilot no te pedirá contraseñas ni claves de API.';
        detect.textContent=demo?'Simular comprobación':'Comprobar sesión';
        warning.textContent=usageWarning(which.value);
      }else{
        const saved=backend.value===originalProvider&&originalModel;
        which.add(new Option(demo?'Simulación':saved||'Sin modelo',demo?'Simulación':saved||''));
        hint.textContent=demo?'Las respuestas de prueba son plantillas. No se consulta ningún modelo.':
          'Abre el servidor en tu PC y pulsa Detectar modelos. Verifica si reenvía tus consultas a internet.';
        detect.textContent='Detectar modelos';
      }
    };
    for(const r of radios)r.onchange=()=>{choice=r.value;refresh()};
    backend.onchange=refresh;
    which.onchange=()=>{if(clients[choice])warning.textContent=usageWarning(which.value)};
    refresh();
    detect.onclick=async()=>{
      const id=++requestId,client=clients[choice];
      status.textContent=client?'Comprobando…':'Buscando…';detect.disabled=true;
      try{
        if(client){
          const state=await post('check-client',{provider:choice,approve:true});
          if(id!==requestId)return;
          status.textContent=state.simulated?'Sesión ficticia · Sin conexión':
            'Sesión de '+state.session+(state.plan?' · '+state.plan.toUpperCase():'')+'. Cuota y acceso al modelo sin verificar.';
        }else{
          const list=(await post('models',{provider:backend.value})).models;
          if(id!==requestId)return;
          which.replaceChildren(new Option('Sin modelo',''));
          for(const id of list)which.add(new Option(id,id,false,backend.value===originalProvider&&id===originalModel));
          status.textContent=list.length?'Elige un modelo con visión para las imágenes.':'No se encontraron modelos utilizables.';
        }
      }catch(e){if(id===requestId)status.textContent=errorText(e)}
      finally{if(id===requestId)detect.disabled=false}
    };
    const more=el('details','more');
    more.append(el('summary','','Idioma, preferencias y memoria'));body.append(more);
    languageBox=select('Idioma de dictado',[['es-PR','Español · Puerto Rico'],['es-US','Español · EE. UU.'],['en-US','English · US']],language);
    instructions=entry('Preferencias para las respuestas','textarea',prefs,500);instructions.rows=2;
    check=checkbox('Usar los últimos tres turnos de texto.',remember);
    const privacy=p('Las imágenes anteriores se descartan. Cambiar de modelo, desactivar el contexto o pulsar Detener borra el historial de la guía. Las tarjetas siguen visibles.');
    const erase=el('button','','Olvidar conversación');erase.onclick=()=>{check.checked=false;clearContext();erase.textContent='Contexto borrado';erase.disabled=true};
    more.append(languageBox.parentElement,instructions.parentElement,check.parentElement,privacy,erase);
  });
  requestId++;
  if(ok){
    const selected=clients[choice]?choice:backend.value;
    if(selected!==provider||which.value!==model||!check.checked)conversation=[];
    model=which.value;provider=selected;language=languageBox.value;prefs=instructions.value;
    remember=check.checked;mode(guide||enterGuide);
  }
  return ok;
}
$('accounts').onclick=()=>settings(true);
$('control').onclick=()=>mode(false);$('advise').onclick=()=>{mode(true);if(!model)settings()};
$('settings').onclick=$('configModel').onclick=()=>settings();
/* `aim` decides, each time it is called, whether a point taken from a capture may still be placed.
   A refusal draws nothing and comes back as {refused} so the caller can offer manual placement. */
async function action(kind,value='',aim=null,target=null) {
  if(busy){say('Termina o detén la orden anterior.');return}
  if(kind==='mark'&&(value.length>90||!value.trim()||/[\u0000-\u001f]/.test(value)))throw new Error('Usa una etiqueta de 1 a 90 caracteres.');
  const found=aim?aim():null;
  if(found&&!found.point)return {refused:reasons[found.reason]};
  // Between equal screens the person's word decides: the screen they named, or the one they point at with F8.
  const revision=epoch,was=found?seen():null,monitors=found?await desk(found.point):null;
  if(revision!==epoch)return;
  const said=monitors?choose(monitors,found.point,keep(claim,was)):null;
  const settle=screen=>{
    if(!screen||!was)return;
    claim=keep({share:was.share,width:was.width,height:was.height,number:screen.number,layout:screen.layout},seen());
    mode(guide);
  };
  const forget=code=>{if(code==='layout'||code==='claim'){claim=null;mode(guide)}};
  if(demo&&(layerTools.includes(kind)||kind==='layer')){
    if(found){
      let spot;
      try{spot=rehearse(scene,found.point,said)}
      catch(e){if(e.manual){forget(e.code);return {refused:e.message}}throw e}
      settle(spot.screen);
      say('Ensayo · '+scenes.find(([key])=>key===scene)[1]+(spot.screen?' · pantalla '+spot.screen.number+' recordada':'')+' · punto '+spot.at.join(', ')+
        ' de '+(spot.bounds[2]-spot.bounds[0])+' × '+(spot.bounds[3]-spot.bounds[1])+' px.',7400);
    }
    mockAction(kind,value,target);
    return 'Capa de prueba';
  }
  const [title,detail]=actions[kind], targeted=!['notepad','calculator','paint'].includes(kind);
  if(!await show(title,demo?'Simular':targeted?'Preparar F8':'Abrir',p=>{
    p(demo?'Es un ensayo. La orden no saldrá del tablero.':!aim?detail:
      said===POINTER?'Hay más de una pantalla igual a la que compartiste. Lleva el cursor a la que compartiste y pulsa F8. AirPilot la recordará mientras sigas compartiéndola. La posición es aproximada.':
      said?'Lleva el cursor a la pantalla '+said.number+', la que indicaste, y pulsa F8. La posición es aproximada.':
      'Apunta al monitor que compartiste y pulsa F8. AirPilot dibuja solo si ese es el único monitor que coincide con el fotograma. La posición es aproximada.');
    if(value)body.append(el('pre','',value));
    if(targeted&&!demo)p('Tienes 16 segundos para confirmar en la ventana de destino. Esc cancela.');
  })||revision!==epoch)return;
  let refused;
  const done=await job(targeted?'Activa el destino y pulsa F8. Esc cancela.':'Abriendo…',async live=>{
    // The capture can end or change while the confirmation is open, so the point is decided again here.
    const now=aim?aim():null;
    let result;
    if(now&&!now.point)refused=reasons[now.reason];
    else try{result=await post('action',{kind,value,approve:true,...(now?{point:now.point}:{}),...(now&&said?{screen:said}:{})})}
    catch(e){if(!e.manual||!live())throw e;forget(e.code);refused=e.message}
    if(refused){say('No se dibujó nada.',3000);return}
    if(!live())return;
    if(demo)mockAction(kind,value,target);
    settle(result.screen);
    say(result.message+(said===POINTER&&result.screen?' Recordaré que compartes la pantalla '+result.screen.number+'.':''));
    if(result.cancelled)return;
    return demo?'Simulado':'Enviado · comprueba el resultado';
  });
  return refused?{refused}:done;
}
/* Nothing was drawn. The person places the label by hand or asks again with a new capture. */
async function fallback(why,tag,question){
  let again=false;
  const manual=await show('No se dibujó nada','Marcar a mano',p=>{
    p(why);
    const told=keep(claim,seen());
    if(told)p('Recordé que compartes la pantalla '+told.number+'. Si es otra, dímelo, por ejemplo «pantalla 2», o elígela al mostrar la marca.');
    p('Puedes colocar la etiqueta con el ratón o repetir la consulta con una captura nueva.');
    const retry=el('button','','Repetir la consulta');
    retry.onclick=()=>{again=true;modal.close('no')};
    body.append(retry);
  });
  if(again){
    mode(true);input.value=question;
    say(feed?'Revisa la pregunta y pulsa Enviar. Verás la captura nueva antes de consultar.':'Comparte la pantalla otra vez y pulsa Enviar para repetir la consulta.',6500);
    return;
  }
  if(manual)await action('mark',tag);
}
$('draw').onclick=()=>action('draw');$('mark').onclick=()=>{mode(false);input.value='señala ';input.focus()};
$('actions').onclick=async()=>{
  let chosen;
  await show('Control de Windows',null,p=>{
    p('Elige una acción. Ningún gesto de cámara envía clics a otras aplicaciones.');
    const grid=el('div','grid');
    Object.entries(actions).forEach(([k,[title]])=>{
      const b=el('button','',title);b.onclick=()=>{chosen=k;modal.close('yes')};grid.append(b);
    });
    body.append(grid);
  });
  if(!chosen)return;
  if(['mark','write'].includes(chosen)){mode(false);input.value=chosen==='mark'?'señala ':'escribe ';input.focus()}
  else action(chosen);
};
function endScreen(){
  sharing++;claim=null;
  feed?.srcObject?.getTracks().forEach(t=>t.stop());
  if(screenCard)board.remove(screenCard);
  screenCard=null;feed=null;
  label('screen',demo?'Pantalla de ejemplo':'Compartir pantalla');$('screen').classList.remove('live');mode(guide);
}
/* The attached screens as [left, top, right, bottom, dpi]: bounds and scale, never pixels. Null when unknown. */
async function desk(size){
  try{return demo?desktop(scene,size).monitors:(await post('screens')).screens}
  catch{return null}
}
/* «pantalla 3». The person says which screen is shared. It stands while that same screen stays shared. */
async function pick(value){
  const now=seen();
  if(now?.surface!=='monitor'){say('Comparte primero una pantalla completa. Después dime cuál es, por ejemplo «pantalla 2».',6500);return}
  const monitors=await desk(now);
  if(!monitors){say(reasons.screens);return}
  claim=keep(declare(monitors,value,now),seen());
  mode(guide);
  say(claim?'Entendido. Compartes la pantalla '+claim.number+'. La recordaré mientras sigas compartiéndola.':'La pantalla compartida cambió. Indícala otra vez.',6500);
}
/* A small map of the attached screens, numbered in reading order. Only those that fit the frame can be picked. */
function screenMap(size){
  const node=el('div','screens'),note=el('p'),map=el('div','map');
  let monitors=null,picked=0;
  node.append(note,map);
  const tell=()=>{
    note.textContent=picked?'Pantalla '+picked+'. Lleva el cursor a ella al confirmar con F8. Pulsa otra si no es esa.':
      'Hay varias pantallas iguales. Pulsa la que compartiste, o continúa y señálala con el cursor al confirmar con F8.';
    [...map.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(picked===i+1)));
  };
  const draw=list=>{
    const state=list?choose(list,size,keep(claim,seen())):null;
    monitors=list;picked=state&&state!==POINTER?state.number:0;node.hidden=!state;map.replaceChildren();
    if(!state)return;
    const left=Math.min(...list.map(m=>m[0])),top=Math.min(...list.map(m=>m[1]));
    const wide=Math.max(...list.map(m=>m[2]))-left,high=Math.max(...list.map(m=>m[3]))-top,fit=fitting(list,size);
    map.style.width='min(100%,'+Math.round(Math.min(300,150*wide/high))+'px)';map.style.aspectRatio=wide+' / '+high;
    order(list).forEach((m,i)=>{
      const b=el('button','',String(i+1));
      Object.assign(b.style,{left:(m[0]-left)/wide*100+'%',top:(m[1]-top)/high*100+'%',width:(m[2]-m[0])/wide*100+'%',height:(m[3]-m[1])/high*100+'%'});
      b.disabled=!fit.includes(m);
      b.title=b.disabled?'No coincide con el fotograma':'Pantalla '+(i+1)+(m[0]===0&&m[1]===0?' · principal':'');
      b.onclick=()=>{picked=picked===i+1?0:i+1;tell()};
      map.append(b);
    });
    tell();
  };
  return {node,draw,picked:()=>picked,monitors:()=>monitors};
}
/* What is shared right now. A point from an earlier capture is placed only while this still matches it. */
function seen(){
  if(!feed)return null;
  if(demo)return {share:sharing,surface:scene==='moved'?'window':'monitor',width:feed.width,height:feed.height};
  const track=feed.srcObject?.getVideoTracks()[0];
  if(track?.readyState!=='live')return null;
  return {share:sharing,surface:track.getSettings().displaySurface||'unknown',width:feed.videoWidth,height:feed.videoHeight};
}
async function screen() {
  if(feed){endScreen();return}
  if(demo){demoScreen();return}
  let stream;
  const id=++sharing;
  try{
    stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:8,max:15}},audio:false});
    if(id!==sharing){stream.getTracks().forEach(t=>t.stop());return}
    feed=el('video');feed.muted=true;feed.playsInline=true;feed.srcObject=stream;
    stream.getVideoTracks()[0].onended=()=>{if(id===sharing)endScreen()};
    await feed.play();if(id!==sharing)return;
    const panel=el('div');panel.append(feed);
    const menu=el('div','quick');
    const prompts=[['Señalar','Señala con un punto el control para '],['Traducir','Traduce al español el texto visible, sin adivinar lo que no puedas leer.'],
      ['Revisar','Revisa esta interfaz. Dame tres hallazgos visibles y señala el más importante.'],
      ['CapCut','En esta ventana de edición, ayúdame a localizar la transcripción para revisar las pausas. Marca el control si es visible.']];
    for(const [name,text] of prompts){const b=el('button','',name);b.onclick=()=>{mode(true);input.value=text;input.focus()};menu.append(b)}
    panel.append(menu);screenCard=board.add('capture','Vista en directo',panel);
    screenCard.close=endScreen;board.reset(false);mode(true);
    label('screen','Dejar de compartir');$('screen').classList.add('live');
    say('Solo verás la vista previa. Cada fotograma que recibe el modelo requiere tu aprobación.');
  }catch(e){stream?.getTracks().forEach(t=>t.stop());if(id===sharing)endScreen();say(errorText(e))}
}
$('screen').onclick=screen;
function capture(){
  if(demo)return feed.toDataURL('image/jpeg',.87);
  const cv=el('canvas'),scale=Math.min(1,1280/feed.videoWidth,960/feed.videoHeight);
  cv.width=Math.floor(feed.videoWidth*scale);cv.height=Math.floor(feed.videoHeight*scale);
  if(!cv.width||!cv.height)throw new Error('Espera a que la ventana esté visible.');
  cv.getContext('2d').drawImage(feed,0,0,cv.width,cv.height);
  return cv.toDataURL('image/jpeg',.81);
}
async function approveClient(request,snapshot){
  const client=clients[request.provider];
  let usage,image;
  const ok=await show(demo?'Ensayar consulta':'Revisar envío',demo?'Simular consulta':'Enviar a '+client.app,p=>{
    body.append(el('div','destination',client.name+'  /  '+client.app+'  ·  '+displayModel(request.provider,request.model)));
    p(demo?'Prueba sin conexión. No se usarán tu cuenta ni tus créditos.':
      'Esta consulta se procesa en la nube. Verifica el contenido antes de enviarlo.');
    body.append(el('pre','outgoing',request.text));
    if(request.prefs||request.history.length){
      const details=el('details','more');
      details.append(el('summary','','También se enviará el contexto de texto'));
      if(request.prefs)details.append(el('pre','','Preferencias\n'+request.prefs));
      for(const turn of request.history)details.append(el('pre','','Tú\n'+turn.question+'\n\nGuía\n'+turn.answer));
      details.open=true;body.append(details);
    }
    if(snapshot){
      const img=el('img','preview');img.src=snapshot;img.alt='Fotograma opcional de esta consulta';body.append(img);
      image=checkbox('Incluir solo esta imagen. Sin marcar, se envía únicamente el texto.');
    }
    const warning=p(usageWarning(request.model));warning.className='cost';
    usage=checkbox(demo?'Simular la aprobación de esta consulta.':'Revisé mi cuota y autorizo esta consulta, incluido el posible consumo de créditos de pago.');
    $('ok').disabled=true;usage.onchange=()=>{$('ok').disabled=!usage.checked};
  });
  if(!ok||!usage.checked)return false;
  request.approve=true;request.acceptUsage=true;request.approveImage=!!image?.checked;
  return true;
}
async function ask(text){
  if(!model){input.value=text;if(!await settings()||!model)return}
  if(board.items.length+(feed?2:1)>24){say('Libera espacio en el tablero antes de consultar.');return}
  let snapshot=feed?capture():null;
  const surface=feed;
  const shot=snapshot?{...seen(),at:performance.now()}:null;
  const queryEpoch=epoch;
  const request={text,model,provider,prefs,remember,history:remember?conversation:[]};
  if(clients[provider]){
    if(!await approveClient(request,snapshot))return;
    if(!request.approveImage)snapshot=null;
  }else if(snapshot&&!await show('Revisar fotograma','Consultar en local',p=>{
    const img=el('img');img.src=snapshot;img.alt='Imagen exacta que verá el modelo';body.append(img);
    p(demo?'Ejemplo ficticio. La respuesta se genera con una plantilla local.':'Se enviará esta imagen con tu pregunta a '+model+' en este PC. Revisa que no contenga datos sensibles.');
  }))return;
  if(queryEpoch!==epoch||surface!==feed||provider!==request.provider||model!==request.model){say('Cambió la pantalla compartida. Vuelve a revisar la consulta.');return}
  input.value='';
  const name=displayModel(provider,model);
  job(demo?'Consultando el ejemplo…':'Consultando a '+name+'…',async live=>{
    let result;
    try{result=await post('ask',{...request,frame:snapshot?.split(',')[1]})}
    catch(e){if(live()&&!input.value)input.value=text;throw e}
    if(!live()||!result.answer)return;
    if(remember){
      conversation=[...conversation,{question:text.slice(0,1200),answer:result.answer.slice(0,1200)}].slice(-3);
      mode(guide);
    }
    if(snapshot&&Number.isFinite(result.x)){
      const frame=el('div','frame'),img=el('img'),pin=el('div','pin');
      img.src=snapshot;img.alt='Fotograma consultado';pin.style.left=result.x+'%';pin.style.top=result.y+'%';
      frame.append(img,pin);
      // Simulator: the same synthetic frame is replayed as the kind of capture the rehearsal picks.
      const verdict=()=>{
        const now=seen();
        return pointFor(demo&&now?{...shot,surface:now.surface}:shot,now,result.x,result.y,performance.now());
      };
      const standing=demo?null:verdict().reason;
      const holder=el('div'),quick=el('div','quick'),place=el('button','',standing?'Marcar a mano':'Mostrar en la capa');
      place.onclick=async()=>{
        try{
          let field,where;
          const map=standing?null:screenMap(shot),first=map&&await desk(shot);
          if(!await show('Texto sobre la pantalla','Continuar',p=>{
            field=entry('Etiqueta','input',result.answer.slice(0,90).replace(/\s+/g,' '),90);
            if(demo)where=select('Destino de ensayo',scenes,scene);
            p(demo?'Ensayo con el mismo fotograma ficticio. Si el destino es dudoso no se dibuja nada y puedes marcar a mano.':
              standing?reasons[standing]+' Elige el punto con el ratón y confirma con F8.':
              'AirPilot coloca la marca si un único monitor coincide con el fotograma, o en la pantalla que indiques cuando hay varias iguales, y solo mientras la captura siga vigente. Las coordenadas son aproximadas.');
            if(map){
              body.append(map.node);map.draw(first);
              if(where)where.onchange=()=>map.draw(desktop(where.value,shot).monitors);
            }
          }))return;
          const tag=field.value.trim();
          if(!tag)return;
          if(where)scene=where.value;
          // The map, when shown, is the person's word: the screen they pressed, or none to point at it with F8.
          // If the share ended or changed meanwhile, nothing is remembered and the point is refused just below.
          if(map&&!map.node.hidden){
            try{claim=map.picked()?declare(map.monitors(),String(map.picked()),seen()):null}catch{claim=null}
            mode(guide);
          }
          const done=standing?await action('mark',tag):await action('mark',tag,verdict,pin);
          if(done?.refused)await fallback(done.refused,tag,text);
        }catch(e){say(errorText(e))}
      };
      quick.append(place);holder.append(frame,quick);
      const still=board.add('capture','Ubicación estimada',holder);
      still.close=()=>board.remove(still);
    }
    board.add('note',(demo?'Simulación · ':'Respuesta · ')+name,result.answer);board.reset(false);say('Respuesta lista. Confirma las indicaciones antes de usarlas.');
  });
}
async function submit(){
  const raw=input.value.trim();if(!raw)return;
  const {kind,value}=parse(raw);
  if(kind==='stop'){stop();return}
  if(!guide&&kind==='pause'){tasks.pause();return}
  if(!guide&&kind==='resume'){tasks.resume();return}
  if(!guide&&kind==='tasks'){tasks.show();return}
  if(tasks.active()){tasks.pause();say('Tarea pausada. Revisa la nueva orden antes de enviarla.');return}
  if(busy){say('Hay una tarea pendiente. Puedes detenerla.');return}
  if(kind==='pick'){input.value='';await pick(value);return}
  if(guide){await ask(raw);return}
  if(/;|\s+y luego\s+|^abre (?:el )?bloc de notas\s+y\s+escribe\s+/iu.test(raw)){
    tasks.prepare(raw);input.value='';return;
  }
  if(kind==='ask'&&value===raw){say('Orden no reconocida. Abre Guía IA para hacer una pregunta o Guía para ver las órdenes.',6500);return}
  if(kind==='ask'){mode(true);await ask(value);return}
  input.value='';
  if(kind==='note'){if(!value)await edit();else {board.add('note','Nota rápida',value);board.reset(false)}}
  else if(kind==='help')await help();
  else if(kind==='reset')board.reset();
  else if(kind==='camera')await startCamera();
  else if(kind==='screen')await screen();
  else await runStep({kind,value});
}
$('form').onsubmit=e=>{e.preventDefault();submit().catch(e=>say(errorText(e)))};

function endCamera(){
  clearInterval(demoTimer);demoTimer=0;
  camEpoch++;
  cam?.getTracks().forEach(t=>t.stop());cam=null;
  camera.srcObject=null;tracker?.close();tracker=null;hands.clear();
  for(const ring of cursors)ring.hidden=true;
  $('sensor').hidden=true;label('camera',demo?'Simular gestos':'Activar gestos');$('camera').classList.remove('live');
}
async function startCamera(){
  if(demo){demoHands();return}
  if(cam){endCamera();return}
  if(!token||busy){say(token?'Termina primero la tarea actual.':'Usa Iniciar.cmd para habilitar los gestos.');return}
  const id=++camEpoch;
  let ready;
  try{
    ready=(await post('ready')).hands;
    if(id!==camEpoch)return;
    let picker;
    const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
    if(!await show('Gestos con cámara',ready?'Usar cámara':'Preparar y usar',p=>{
      if(!ready)p('Antes de pedir acceso se descargarán MediaPipe 0.10.14 de npm y el modelo de manos de Google. Se guardan en vendor para los próximos usos.');
      p('La cámara controla las tarjetas de este tablero. Se procesa en tu navegador y se apaga con Detener. Pulsa C fuera del cuadro de texto para cambiar de cámara.');
      picker=select('Cámara',[['','Predeterminada de Windows'],...devices.filter(d=>d.deviceId).map((d,i)=>[d.deviceId,d.label||'Cámara '+(i+1)])],camId);
    }))return;
    if(id!==camEpoch)return;
    camId=picker.value;
    if(!ready){
      await job('Preparando los archivos de gestos…',async live=>{
        const r=await post('setup-hands',{approve:true});if(live())ready=r.hands;
      });
    }
    if(!ready||id!==camEpoch)return;
    say('Cargando el detector de manos…',0);
    const local=await makeTracker();
    if(id!==camEpoch){local.close();return}
    tracker=local;await connectCamera(id);
  }catch(e){if(id===camEpoch){endCamera();say(errorText(e),7400)}}
}
async function connectCamera(id) {
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
    width:{ideal:640},height:{ideal:480},frameRate:{ideal:24},...(camId?{deviceId:{exact:camId}}:{})}});
  if(id!==camEpoch){stream.getTracks().forEach(t=>t.stop());return}
  cam=stream;camera.srcObject=stream;
  stream.getVideoTracks()[0].onended=()=>{if(id===camEpoch)endCamera()};
  await camera.play();
  if(id!==camEpoch)return;
  $('sensor').hidden=false;$('camera').classList.add('live');label('camera','Apagar cámara');
  say('Haz una pinza sobre una tarjeta. Pulsa C para cambiar de cámara.');
  let last=-100,frameTime=-1;
  function loop(t){
    if(id!==camEpoch||!cam||!tracker)return;
    try{
      if(!modal.open&&!document.hidden&&t-last>42&&camera.readyState>=2&&frameTime!==camera.currentTime){
        frameTime=camera.currentTime;last=t;
        const points=tracker.detectForVideo(camera,t).landmarks;
        const list=points.map(p=>describe(p,board.box.clientWidth,board.box.clientHeight));
        cursors.forEach((ring,i)=>{
          ring.hidden=!list[i];if(!list[i])return;
          ring.classList.toggle('pinch',list[i].gap<.45);
          ring.style.left=list[i].x+'px';ring.style.top=list[i].y+'px';
        });
        $('gesture').textContent=hands.update(list,t);
      }
      requestAnimationFrame(loop);
    }catch(e){endCamera();say('Se detuvo la cámara. '+errorText(e));}
  }
  requestAnimationFrame(loop);
}
async function switchCamera(){
  const original=cam;
  const list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
  if(!cam||original!==cam)return;
  if(list.length<2){say('Hay una sola cámara disponible.');return}
  const active=cam.getVideoTracks()[0].getSettings().deviceId;
  camId=list[(list.findIndex(d=>d.deviceId===active)+1)%list.length].deviceId;
  const id=++camEpoch;
  cam.getTracks().forEach(t=>t.stop());cam=null;hands.clear();
  try{await connectCamera(id)}catch(e){endCamera();say(errorText(e))}
}
$('camera').onclick=startCamera;
function endVoice(){
  if(voice){const current=voice;voice=null;current.abort()}
  $('mic').classList.remove('live');
}
let voiceConsent=false;
$('mic').onclick=async()=>{
  if(demo){mode(false);input.value='nota Revisar la propuesta del viernes';say('Dictado simulado. Pulsa Enviar para crear la nota.');return}
  if(voice){endVoice();say('Dictado detenido.');return}
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Speech){input.focus();say('Dictado del navegador no disponible. Prueba Windows + H en el cuadro de texto.');return}
  if(!voiceConsent)voiceConsent=await show('Dictado por voz','Activar dictado',p=>{
    p('El reconocimiento del navegador puede enviar el audio a su proveedor. Puedes usar texto si deseas evitarlo.');
    p('Se escucha una frase por turno. Las órdenes de Windows siempre piden confirmación. Cambia el idioma en Ajustes.');
  });
  if(!voiceConsent)return;
  const rec=voice=new Speech();rec.lang=language;rec.interimResults=true;rec.continuous=false;
  $('mic').classList.add('live');say('Escuchando una frase…',0);
  rec.onresult=e=>{
    if(voice!==rec)return;
    const result=e.results[e.results.length-1];
    input.value=result[0].transcript;
    if(result.isFinal){
      endVoice();$('notice').hidden=true;
      const kind=parse(input.value).kind;
      if(kind==='stop'){stop();return}
      if(kind!=='pick'&&(guide||kind==='ask')){say('Revisa el dictado y pulsa Enviar.');return}
      submit().catch(e=>say(errorText(e)));
    }
  };
  rec.onerror=e=>{if(voice===rec){say('No pude dictar ('+e.error+'). Usa Windows + H o el teclado.');input.focus()}};
  rec.onend=()=>{if(voice===rec){voice=null;$('mic').classList.remove('live');if($('notice').textContent.startsWith('Escuchando'))say('Dictado finalizado.')}};
  try{rec.start()}catch(e){endVoice();say(errorText(e))}
};
function stop(){
  epoch++;busy=false;$('send').disabled=false;if(modal.open)modal.close('no');
  tasks.cancel();layer.close();endVoice();endCamera();endScreen();clearContext();
  if(token)post('stop').catch(()=>say('Servicio desconectado. Revisa la consola de AirPilot.'));
  say('Sensores apagados. Se cancelaron las órdenes pendientes.');
}
$('stop').onclick=stop;
let lastEsc=-2000;
document.addEventListener('keydown',e=>{
  if(e.repeat)return;
  if(e.key==='Escape'){
    if(performance.now()-lastEsc<1000){e.preventDefault();stop()}
    else if(!modal.open)say('Pulsa Esc de nuevo para detener todo.',1000);
    lastEsc=performance.now();
  }
  if(modal.open||e.target.matches('input,select,textarea')||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key.toLowerCase()==='c'&&cam)switchCamera().catch(e=>say(errorText(e)));
  if(e.key==='/'){e.preventDefault();input.focus()}
});
$('exit').onclick=async()=>{
  if(!await show('Salir de AirPilot','Salir',p=>p('Se cerrará esta sesión. Guarda las notas que quieras conservar antes de salir.')))return;
  stop();if(!offline)sessionStorage.removeItem('pilot');
  if(token)await post('exit').catch(()=>{});
  document.body.replaceChildren(el('p','bye','Sesión cerrada. Ya puedes cerrar esta ventana.'));
  window.close();
};
window.addEventListener('pagehide',()=>{tasks.cancel();layer.close();endVoice();endCamera();endScreen();if(token)post('stop').catch(()=>{})});
if(token)setInterval(()=>post('ping').catch(()=>say('Servicio local desconectado. Vuelve a abrir AirPilot.')),30000);


function demoAnswer(data){
  if(data.history?.length&&/anterior|pregunt[eé]|recuerda/i.test(data.text))return {answer:'Simulación · Tu pregunta anterior fue «'+data.history.at(-1).question+'».'};
  if(!data.frame&&clients[data.provider])return {answer:'Ensayo de texto con '+clients[data.provider].app+'. No se adjuntó ninguna imagen ni se usó una cuenta. Para practicar con un marcador, incluye la imagen del editor de ejemplo.'};
  if(!data.frame)return {answer:'Esta respuesta es simulada. Prueba «Pantalla de ejemplo» y elige «Señalar». No se ha ejecutado ningún modelo.'};
  if(/tradu/i.test(data.text))return {answer:'Ejemplo de traducción · Transcript → Transcripción. Export → Exportar. Preview → Vista previa.',x:17,y:39};
  return {answer:'Ejemplo de orientación · La pestaña de transcripción está en el panel izquierdo. Antes de aplicar cambios, revisa las pausas en la línea de tiempo.',x:17,y:39};
}
function demoScreen(){
  if(board.items.length>=23){say('No hay espacio para otra vista de prueba.');return}
  const cv=el('canvas');cv.width=840;cv.height=410;feed=cv;
  const ctx=cv.getContext('2d');
  const box=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)};
  const title=(text,x,y,color='#ecf5ff')=>{ctx.fillStyle=color;ctx.font='500 22px Segoe UI';ctx.fillText(text,x,y)};
  box(0,0,840,410,'#0a1220');box(0,0,840,58,'#1e3049');title('Editor de ejemplo',26,38);
  title('Export',730,38,'#94fadd');box(22,130,220,56,'#2d4a65');
  title('Media',44,111);title('Transcript',44,166);title('Audio',44,222);
  box(272,76,548,182,'#19253f');title('Preview',500,173,'#8ea5c4');
  for(let j=0;j<3;j++){box(24+j*268,285,257,50,['#354b83','#453d83','#275b6b'][j]);title('Clip 0'+(j+1),37+j*268,318)}
  for(let i=0;i<130;i++){const h=6+15*Math.abs(Math.sin(i*.34));box(24+i*6,370-h,3,h*2,'#58dcba')}
  const panel=el('div'),menu=el('div','quick');panel.append(cv,menu);
  for(const [name,q] of [['Señalar','¿Dónde está la transcripción?'],['Traducir','Traduce los controles de la pantalla.']]){
    const b=el('button','',name);b.onclick=()=>{mode(true);input.value=q;input.focus()};menu.append(b);
  }
  screenCard=board.add('capture','Editor ficticio',panel);screenCard.close=endScreen;board.reset(false);
  mode(true);label('screen','Cerrar ejemplo');$('screen').classList.add('live');
  input.value='¿Dónde está la transcripción?';say('Pulsa Enviar para ensayar la guía visual sin compartir tu pantalla.');
}
function demoHands(){
  if(demoTimer){endCamera();return}
  board.reset();
  const c=board.items.find(o=>o.mesh);
  if(!c)return;
  const ring=cursors[0];ring.hidden=false;ring.classList.add('pinch');
  let frame=0;const start={x:c.x,y:c.y};
  $('camera').classList.add('live');label('camera','Parar ensayo');
  say('Simulando una pinza, un giro de muñeca y una ampliación con dos manos.',5000);
  const point=(x,y,angle=0)=>({x,y,palm:{x,y},gap:.2,size:58,angle,fist:false,open:false,aim:false});
  demoTimer=setInterval(()=>{
    if(modal.open)return;
    const t=frame++*50,x=start.x-Math.min(t/1000,1)*Math.min(64,board.box.clientWidth*.05),y=start.y-14*Math.sin(Math.min(t/1000,1)*Math.PI);
    const a=point(x,y,Math.min(1.5,Math.max(0,t-2100)/650));
    const r=42+(t-3300)*.009;
    const list=t<3300?[a]:[point(x-r,y),point(x+r,y)];
    for(const [idx,p] of list.entries()){
      const cursor=cursors[idx];cursor.hidden=false;cursor.classList.add('pinch');
      cursor.style.left=p.x+'px';cursor.style.top=p.y+'px';
    }
    hands.update(list,t+1);
    if(t>=4000){endCamera();say('Ensayo completado. Pulsa Reunir para volver al inicio.');}
  },50);
}
if(demo){
  label('camera','Simular gestos');label('screen','Pantalla de ejemplo');
  $('mic').title='Ensayar dictado sin micrófono';
  $('tip').textContent='Simulación · Prueba Anotar pantalla y cambia del editor a las notas';
}
