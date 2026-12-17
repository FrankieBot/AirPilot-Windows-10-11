import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {tr,phrase,en,detect,setLanguage,language,languages,locale,localize,put,attr,opening} from '../ui/i18n.mjs';
import {parse,actions} from '../ui/logic.mjs';
import {lines,examples,chained} from '../ui/tasks.mjs';
import {reasons,scenes,declare,aim} from '../ui/target.mjs';
import {Hands} from '../ui/gesture.mjs';
import {InkPad} from '../ui/layer.mjs';
import {obj} from '../ui/mesh.mjs';

const ui=new URL('../ui/',import.meta.url);
const fixture=JSON.parse(readFileSync(new URL('./targets.json',import.meta.url),'utf8'));
const modules=readdirSync(ui).filter(name=>name.endsWith('.mjs')).sort();
const source=name=>readFileSync(new URL(name,ui),'utf8');
/* Runs `fn` in English and always goes back to Spanish, the language every other test expects. */
const english=fn=>{setLanguage('en');try{return fn()}finally{setLanguage('es')}};
const message=fn=>{try{fn()}catch(e){return e.message}assert.fail('Se esperaba un error.')};

/* Every string literal of a module, with whether it is a text of the catalog: the first argument of tr() or phrase(),
   the text of put(node,'…') or the text of attr(node,'name','…').
   Comments and regular expressions are skipped. The interface modules use no template literals. */
const one='(?:[^(),]|\\([^()]*\\))+';
const catalogued=[/(?<![\w$.])(?:tr|phrase)\(\s*$/,new RegExp('(?<![\\w$.])put\\('+one+',\\s*$'),
  new RegExp('(?<![\\w$.])attr\\('+one+",\\s*'[\\w-]+'\\s*,\\s*$")];
function literals(code){
  const out=[];
  let i=0,last='';
  while(i<code.length){
    const ch=code[i],two=code.slice(i,i+2);
    if(two==='//'){const end=code.indexOf('\n',i);i=end<0?code.length:end;continue}
    if(two==='/*'){i=code.indexOf('*/',i)+2;continue}
    if(ch==='`')assert.fail('Template literal: teach this scanner about it first.');
    if(ch==="'"||ch==='"'){
      let j=i+1;
      while(code[j]!==ch){if(code[j]==='\\')j++;j++}
      const before=code.slice(Math.max(0,i-90),i);
      out.push({text:Function('"use strict";return '+code.slice(i,j+1))(),wrapped:catalogued.some(rule=>rule.test(before))});
      i=j+1;last=ch;continue;
    }
    if(ch==='/'&&(!last||'(,=:[!&|?{};'.includes(last)||/\breturn\s*$/.test(code.slice(Math.max(0,i-8),i)))){
      let j=i+1,set=false;
      while(set||code[j]!=='/'){if(code[j]==='\\')j++;else if(code[j]==='[')set=true;else if(code[j]===']')set=false;j++}
      i=j+1;last='/';continue;
    }
    if(!/\s/.test(ch))last=ch;
    i++;
  }
  return out;
}
/* Text a person can read in the page markup: text nodes and the attributes a browser shows or speaks. */
function markup(html){
  const decode=s=>s.replace(/&nbsp;/g,'\u00a0').replace(/&amp;/g,'&');
  const found=new Set();
  for(const [,text] of html.replace(/<script[^]*?<\/script>/g,'').matchAll(/>([^<>]+)</g))found.add(decode(text).trim());
  for(const [,,text] of html.matchAll(/\s(title|aria-label|placeholder|alt)="([^"]*)"/g))found.add(decode(text));
  return [...found].filter(text=>/\p{Letter}/u.test(text));
}
/* Reviewed: the same in both languages, or never shown to a person. */
const asIs=new Set(['AirPilot','WINDOWS','Control','Editor','San Juan','English','Español','Change language · Cambiar idioma',
  'Failed to fetch','Escape','Enter','Codex','Claude','Claude Code','ChatGPT','GPT-6.3 Astra','Fable 5.2','Opus 5.5','Ollama · 11434',
  ' · Max','CapCut','Export','Media','Transcript','Audio','Preview','Clip 0','Español · Puerto Rico','Español · EE. UU.','English · US']);
/* Not for a person: drawing paths, style values and selectors. */
const technical=text=>/^M\d[\d\sA-Za-z.,-]*$/.test(text)||/(?:px|deg)\)/.test(text)||/^\d+ \d+px /.test(text)
  ||['bar row','.heading h1','0 0 24 24'].includes(text);
/* Prose has letters and a space, a Spanish letter or sign, or is one capitalised word. An identifier has none of them. */
const prose=text=>/\p{Letter}/u.test(text)&&!technical(text)
  &&(/\s/.test(text)||/[áéíóúñÁÉÍÓÚÑ¿¡«»…]/.test(text)||/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{3,}$/.test(text));

test('el idioma de partida es español y solo se admiten español e inglés',()=>{
  assert.equal(language(),'es');assert.equal(locale(),'es-PR');
  assert.deepEqual(languages,[['es','Español'],['en','English']]);
  assert.equal(english(()=>language()),'en');assert.equal(english(()=>locale()),'en-US');
  assert.equal(language(),'es');
  for(const bad of ['fr','EN','es-PR','',null,undefined,'constructor'])assert.throws(()=>setLanguage(bad),undefined,String(bad));
  assert.equal(language(),'es');
});
test('el idioma inicial sale de la lista del navegador y cualquier otro idioma recibe inglés',()=>{
  for(const [list,code] of [[['es-PR','en-US'],'es'],[['en-US','es'],'en'],[['es'],'es'],[['EN-gb'],'en'],
    [['fr-FR','es-MX','en'],'es'],[['fr-FR','de'],'en'],[[],'en'],[undefined,'en'],[[null,7,'es-419'],'es'],[['esperanto'],'en']])
    assert.equal(detect(list),code,JSON.stringify(list));
});
/* A tab's storage as the browser gives it, and one the browser forbids. */
const tab=()=>{const kept=new Map();return {getItem:name=>kept.has(name)?kept.get(name):null,setItem:(name,value)=>{kept.set(name,String(value))}}};
const forbidden=()=>{throw new Error('SecurityError')};
test('el idioma pedido en la dirección se queda en la pestaña, porque la dirección se limpia después',()=>{
  const store=tab(),mine=()=>store;
  assert.deepEqual(opening('en',mine,['es-PR']),{code:'en',held:true});
  assert.deepEqual(opening(null,mine,['es-PR']),{code:'en',held:false},'a reload without the address keeps it');
  store.setItem('lang','es');
  assert.deepEqual(opening(null,mine,['en-US']),{code:'es',held:false},'the choice of the header button is the one a reload finds');
  assert.deepEqual(opening('en',mine,['es-PR']),{code:'en',held:true},'a new address wins over the earlier choice');
  assert.equal(store.getItem('lang'),'en');
});
test('una dirección con otro idioma no decide ni se guarda',()=>{
  for(const bad of ['fr','EN','es-PR','',undefined,'constructor']){
    const store=tab();
    assert.deepEqual(opening(bad,()=>store,['es-MX']),{code:'es',held:false},String(bad));
    assert.equal(store.getItem('lang'),null,String(bad));
  }
  const store=tab();store.setItem('lang','fr');
  assert.deepEqual(opening(null,()=>store,['de-DE']),{code:'en',held:false});
});
test('si el navegador no deja guardar, la dirección decide y no se limpia',()=>{
  assert.deepEqual(opening('en',forbidden,['es-PR']),{code:'en',held:false});
  assert.deepEqual(opening(null,forbidden,['es-PR']),{code:'es',held:false});
  assert.deepEqual(opening('es',()=>({getItem:forbidden,setItem:forbidden}),['en-US']),{code:'es',held:false});
});
test('tr devuelve el texto en el idioma elegido y rellena sus valores',()=>{
  assert.equal(tr('Cancelar'),'Cancelar');
  assert.equal(english(()=>tr('Cancelar')),'Cancel');
  assert.equal(tr('Hay {0} pantallas. Indica un número del 1 al {0}.',4),'Hay 4 pantallas. Indica un número del 1 al 4.');
  assert.equal(english(()=>tr('Hay {0} pantallas. Indica un número del 1 al {0}.',4)),'There are 4 screens. Say a number from 1 to 4.');
  assert.equal(phrase('Cancelar'),'Cancelar');assert.equal(english(()=>phrase('Cancelar')),'Cancelar');
});
test('un texto sin traducción o un valor con llaves no rompen la frase',()=>{
  assert.equal(english(()=>tr('Texto que nadie tradujo')),'Texto que nadie tradujo');
  assert.equal(english(()=>tr('constructor')),'constructor');
  assert.equal(english(()=>tr('Se retirará «{0}» de la sesión. El archivo original se conserva. Si hiciste cambios, guarda una copia antes de quitar la tarjeta.','{1} {0}')).includes('“{1} {0}”'),true);
  assert.equal(tr('Paso {0} de {1}','uno'),'Paso uno de {1}');
});
test('todo texto de la interfaz tiene versión en inglés y el catálogo no guarda textos sin uso',()=>{
  const used=new Set(markup(source('index.html')));
  for(const name of modules)if(name!=='i18n.mjs')for(const {text,wrapped} of literals(source(name)))if(wrapped)used.add(text);
  const missing=[...used].filter(text=>!Object.hasOwn(en,text)&&!asIs.has(text));
  assert.deepEqual(missing,[],'Sin versión en inglés');
  assert.deepEqual(Object.keys(en).filter(text=>!used.has(text)),[],'Sin uso en la interfaz');
  for(const [text,english] of Object.entries(en)){
    assert.equal(typeof english,'string',text);assert.ok(english.trim(),text);
    const holes=s=>[...new Set(s.match(/\{\d\}/g)||[])].sort().join();
    assert.equal(holes(english),holes(text),text);
    assert.equal(/^\s/.test(english),/^\s/.test(text),text);assert.equal(/\s$/.test(english),/\s$/.test(text),text);
  }
});
test('ningún texto para la persona queda fuera de tr() o phrase()',()=>{
  const loose=[];
  for(const name of modules){
    if(name==='i18n.mjs')continue;
    // The command grammar is Spanish and English by design. It is checked by its own tests.
    const code=name==='logic.mjs'?source(name).replace(/const commands = \{[^]*?\n\};/,'').replace(/const pair = [^]*?return \{kind:'ask'/,''):source(name);
    for(const {text,wrapped} of literals(code))if(!wrapped&&prose(text)&&!asIs.has(text))loose.push(name+': '+text);
  }
  assert.deepEqual(loose,[]);
});
test('las mismas órdenes se entienden en inglés',()=>{
  for(const [spanish,english] of [['abre calculadora','open calculator'],['abre la calculadora','Open the calculator.'],
    ['abre el bloc de notas','open notepad'],['abre paint','open paint'],['dibuja','draw'],['haz clic','click'],
    ['baja','scroll down'],['sube','scroll up'],['ordena','tidy up'],['organiza','organize'],['reune','gather'],
    ['detente','stop'],['cancela','cancel'],['nueva nota','new note'],['abre camara','open camera'],
    ['comparte pantalla','share screen'],['comparte pantalla','Share my screen'],['ayuda','help'],
    ['anotar pantalla','annotate screen'],['abre la capa','open the layer'],['escribe en pantalla','write on screen'],
    ['dibuja una flecha','draw an arrow'],['dibuja un marco','draw a box'],['marco','frame'],
    ['gira el modelo','spin the model'],['gira a la derecha','rotate right'],['gira a la izquierda','rotate left'],
    ['amplia el modelo','enlarge the model'],['reduce el modelo','shrink the model'],
    ['tareas','tasks'],['pausa','pause'],['continua','resume']]){
    assert.notEqual(parse(spanish).kind,'ask',spanish);
    assert.deepEqual(parse(english),parse(spanish),english);
  }
  for(const [text,kind,value] of [['Write on screen Review this','mark','Review this'],['text on screen: Export','mark','Export'],
    ['Type Good morning','write','Good morning'],['write José & Ana','write','José & Ana'],
    ['point to Choose language','mark','Choose language'],['Point at Export','mark','Export'],['label Export','mark','Export'],
    ['note call the client','note','call the client'],['ask where is the transcript?','ask','where is the transcript?']])
    assert.deepEqual(parse(text),{kind,value},text);
});
test('«screen N» indica en inglés cuál pantalla se comparte',()=>{
  for(const [text,value] of [['screen 3','3'],['The screen 3.','3'],["it's screen 4",'4'],['It is the screen 4','4'],
    ['I shared screen 1','1'],["I'm sharing monitor 2",'2'],['display 2','2'],['screen three','3'],['screen number 2','2'],
    ['screen 16','16'],['main screen','main'],['the primary monitor','main'],["It's my main display",'main'],['screen main','main']])
    assert.deepEqual(parse(text),{kind:'pick',value},text);
  for(const text of ['screen 0','screen 17','screen 03','screen -1','screen 3 and delete everything','screen 3; open paint','open screen 3','main'])
    assert.equal(parse(text).kind,'ask',text);
  assert.equal(parse('share screen').kind,'screen');
  assert.equal(parse('write on screen 3').kind,'mark');
});
test('una instrucción incrustada o concatenada en inglés tampoco se ejecuta',()=>{
  for(const cmd of ['open cmd','open paint and delete','click and type','please run this','open powershell','stop everything and click'])
    assert.equal(parse(cmd).kind,'ask',cmd);
  assert.equal(parse('note open calculator').kind,'note');
});
test('una secuencia admite los conectores en inglés',()=>{
  assert.deepEqual(lines('Open Notepad and type José and Ana').map(p=>p.kind),['notepad','write']);
  assert.equal(lines('Open Notepad and type José and Ana')[1].value,'José and Ana');
  assert.deepEqual(lines('note quote and then tidy up').map(p=>p.kind),['note','reset']);
  assert.throws(()=>lines('screen 3; note Review'));
  for(const text of ['note a; tidy up','nota cotizar y luego ordena','note quote and then tidy up','abre el bloc de notas y escribe hola',
    'open the notepad and write hello'])assert.equal(chained(text),true,text);
  for(const text of ['note call John and Ana','nota llamar a José y Ana','open notepad','type hello'])assert.equal(chained(text),false,text);
});
test('una orden citada en un texto se cita en inglés con la orden equivalente',()=>{
  const kinds=text=>chained(text)?lines(text).map(p=>p.kind):[parse(text).kind];
  let orders=0;
  for(const [text,english] of Object.entries(en)){
    const said=[...text.matchAll(/«([^»]*)»/g)].map(m=>m[1]),told=[...english.matchAll(/“([^”]*)”/g)].map(m=>m[1]);
    assert.equal(told.length,said.length,text);
    said.forEach((order,i)=>{
      if(kinds(order).includes('ask'))return;
      orders++;
      assert.deepEqual(kinds(told[i]),kinds(order),told[i]);
    });
  }
  assert.ok(orders>=14,'Órdenes citadas: '+orders);
});
test('las plantillas de tareas en inglés hacen lo mismo que en español',()=>{
  for(const [key,text] of Object.entries(examples)){
    const translated=english(()=>tr(text));
    assert.notEqual(translated,text,key);
    assert.deepEqual(lines(translated).map(p=>p.kind),lines(text).map(p=>p.kind),key);
  }
});
test('los errores de las órdenes salen en el idioma elegido',()=>{
  assert.equal(message(()=>lines('')),'Prepara entre 1 y 8 pasos.');
  english(()=>{
    assert.equal(message(()=>lines('')),'Prepare between 1 and 8 steps.');
    assert.equal(message(()=>lines('note a; click')),'Check step 2. Try one of the templates.');
    assert.equal(message(()=>new InkPad().arm('mark','')),'Write a label of 1 to 160 characters.');
    assert.equal(message(()=>obj('v 0 0 0\nf 1 2 3')),'Use an OBJ or GLB 2.0 file with triangles, no compression and up to 50,000 faces.');
  });
});
test('los títulos de las acciones y los ensayos tienen versión en inglés',()=>{
  english(()=>{
    for(const [kind,pair] of Object.entries(actions))for(const text of pair)assert.notEqual(tr(text),text,kind);
    for(const [key,text] of scenes)assert.notEqual(tr(text),text,key);
  });
});
test('las negativas del destino dicen lo mismo en inglés en la página y en Windows',()=>{
  assert.deepEqual(Object.fromEntries(Object.entries(reasons).map(([code,text])=>[code,en[text]])),{...fixture.native_en,...fixture.app_en});
  const twins=[[-1920,0,0,1080,96],[0,0,1920,1080,96]],point={x:25,y:50,width:1920,height:1080,age:0};
  const seen={share:1,surface:'monitor',width:1920,height:1080};
  assert.equal(message(()=>aim(twins,[9,9],point)),fixture.native.twins);
  english(()=>{
    assert.equal(message(()=>aim(twins,[9,9],point)),fixture.native_en.twins);
    assert.equal(message(()=>declare([twins[1]],'1',seen)),'Only one screen is connected. There is no need to name it.');
    assert.equal(message(()=>declare(twins,'5',seen)),'There are 2 screens. Say a number from 1 to 2.');
  });
});
test('los avisos de los gestos salen en el idioma elegido',()=>{
  const hands=new Hands({});
  assert.equal(hands.update([],0),'Muestra una mano');
  assert.equal(english(()=>hands.update([],0)),'Show a hand');
});

/* A stand-in for the few parts of the DOM that localize() reads. */
const words=value=>({nodeType:3,nodeValue:value});
function node(tagName,attributes={},...childNodes){
  return {nodeType:1,tagName,childNodes,getAttribute:name=>attributes[name]??null,
    setAttribute:(name,value)=>{attributes[name]=value},attributes};
}
test('la página fija cambia de idioma y vuelve al español sin perder texto',()=>{
  const label=words('\n  Detener '),own=words('Cancelar'),code=words('Cancelar');
  const button=node('BUTTON',{title:'Cerrar cámara, voz, pantalla y órdenes pendientes','aria-label':'Ajustes',id:'stop'},label);
  const page=node('BODY',{},button,node('P',{},own),node('SCRIPT',{},code));
  localize(page);
  assert.equal(label.nodeValue,'\n  Detener ');
  english(()=>{
    localize(page);
    assert.equal(label.nodeValue,'\n  Stop ');assert.equal(own.nodeValue,'Cancel');assert.equal(code.nodeValue,'Cancelar');
    assert.equal(button.attributes.title,'Turn off camera, voice, screen and pending commands');
    assert.equal(button.attributes['aria-label'],'Settings');assert.equal(button.attributes.id,'stop');
  });
  localize(page);
  assert.equal(label.nodeValue,'\n  Detener ');assert.equal(own.nodeValue,'Cancelar');
  assert.equal(button.attributes.title,'Cerrar cámara, voz, pantalla y órdenes pendientes');
});
test('lo que la persona escribe después no se traduce al cambiar de idioma',()=>{
  const page=node('BODY',{},node('P',{},words('Cancelar')));
  localize(page);
  const note=words('Cancelar'),card=node('ARTICLE',{title:'Ajustes'},note);
  page.childNodes.push(card);
  english(()=>{
    localize(page);
    assert.equal(note.nodeValue,'Cancelar');assert.equal(card.attributes.title,'Ajustes');
  });
});
test('los rótulos creados con put y attr siguen el idioma',()=>{
  const text=words(''),button=node('BUTTON',{},text),page=node('BODY',{},button);
  localize(page);
  put(text,'Pantalla {0}',3);attr(button,'title','Ocultar tarjeta');
  assert.equal(text.nodeValue,'Pantalla 3');assert.equal(button.attributes.title,'Ocultar tarjeta');
  english(()=>{
    localize(page);
    assert.equal(text.nodeValue,'Screen 3');assert.equal(button.attributes.title,'Hide card');
    put(text,'Cancelar');assert.equal(text.nodeValue,'Cancel');
  });
  localize(page);
  assert.equal(text.nodeValue,'Cancelar');assert.equal(button.attributes.title,'Ocultar tarjeta');
});
