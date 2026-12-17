import {phrase} from './i18n.mjs';
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const commands = {
  'abre calculadora':'calculator','abre la calculadora':'calculator','calculadora':'calculator',
  'abre bloc de notas':'notepad','abre el bloc de notas':'notepad','bloc de notas':'notepad',
  'abre paint':'paint','paint':'paint','dibuja':'draw','dibujar':'draw','clic':'click',
  'haz clic':'click','baja':'down','sube':'up','desplaza hacia abajo':'down',
  'desplaza hacia arriba':'up','organiza':'reset','ordena':'reset','reune':'reset',
  'detente':'stop','para':'stop','detener':'stop','cancela':'stop','stop':'stop',
  'nueva nota':'note','abre camara':'camera','comparte pantalla':'screen','ayuda':'help',
  'escribe en pantalla':'layer','texto en pantalla':'layer','anotar pantalla':'layer','abre la capa':'layer','anota en pantalla':'layer','abrir capa':'layer',
  'flecha':'arrow','dibuja una flecha':'arrow','marco':'box','dibuja un marco':'box',
  'gira el modelo':'spin','gira a la derecha':'spin','gira a la izquierda':'left',
  'amplia el modelo':'zoom','reduce el modelo':'shrink','tareas':'tasks','pausa':'pause','continua':'resume',
  'open calculator':'calculator','open the calculator':'calculator','calculator':'calculator',
  'open notepad':'notepad','open the notepad':'notepad','notepad':'notepad','open paint':'paint',
  'draw':'draw','click':'click','scroll down':'down','scroll up':'up',
  'organize':'reset','organise':'reset','tidy up':'reset','gather':'reset','reset':'reset','cancel':'stop',
  'new note':'note','open camera':'camera','open the camera':'camera',
  'share screen':'screen','share my screen':'screen','share the screen':'screen','help':'help',
  'write on screen':'layer','text on screen':'layer','annotate screen':'layer','annotate the screen':'layer',
  'open the layer':'layer','open layer':'layer',
  'arrow':'arrow','draw an arrow':'arrow','box':'box','frame':'box','draw a box':'box','draw a frame':'box',
  'spin the model':'spin','rotate the model':'spin','rotate right':'spin','rotate left':'left',
  'enlarge the model':'zoom','shrink the model':'shrink','tasks':'tasks','pause':'pause','resume':'resume','continue':'resume'
};
const counts = {uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,
  one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9};
export function parse(text) {
  text = text.trim();
  let key = text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[.!?]+$/, '').replace(/\s+/g,' ').replace(/\u2019/g,"'");
  if (Object.hasOwn(commands,key)) return {kind:commands[key],value:''};
  // «pantalla 3» or “screen 3” says which screen is shared. It never opens, captures or changes anything.
  const shared = key.match(/^(?:es |comparti |comparto |estoy compartiendo )?(?:la |el )?(?:pantalla|monitor) (?:numero )?(principal|[1-9]|1[0-6]|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)$/)
    || key.match(/^(?:it's |it is |i shared |i share |i'm sharing |i am sharing )?(?:the |my )?(?:screen|monitor|display) (?:number )?(main|primary|[1-9]|1[0-6]|one|two|three|four|five|six|seven|eight|nine)$/)
    || key.match(/^(?:it's |it is |i shared |i share |i'm sharing |i am sharing )?(?:the |my )?(main|primary) (?:screen|monitor|display)$/);
  if (shared) return {kind:'pick',value:['principal','main','primary'].includes(shared[1])?'main':String(counts[shared[1]]||shared[1])};
  const pair = text.match(/^(escribe en pantalla|texto en pantalla|write on screen|text on screen|point to|point at|escribe|señala|senala|marca|nota|anota|note|write|type|mark|label|pregunta|ask)(?:\s*:\s*|\s+)(.+)$/iu);
  if (pair) return {kind:({'escribe en pantalla':'mark','texto en pantalla':'mark','write on screen':'mark','text on screen':'mark',
    'point to':'mark','point at':'mark',escribe:'write',write:'write',type:'write','señala':'mark',senala:'mark',
    marca:'mark',mark:'mark',label:'mark',nota:'note',note:'note',anota:'note',pregunta:'ask',ask:'ask'})[pair[1].toLowerCase()], value:pair[2]};
  return {kind:'ask', value:text};
}
export const actions = {
  notepad:[phrase('Abrir Bloc de notas'),phrase('Se abrirá el editor de Windows.')],
  paint:[phrase('Abrir Paint'),phrase('Se abrirá Paint.')], calculator:[phrase('Abrir Calculadora'),phrase('Se abrirá la Calculadora de Windows.')],
  write:[phrase('Insertar en Bloc de notas'),phrase('Activa el editor y coloca el cursor sin seleccionar texto. Pulsa F8 allí para insertar la línea.')],
  layer:[phrase('Anotar pantalla'),phrase('Apunta al monitor donde quieres escribir y pulsa F8. Aparecerá la barra de anotaciones de AirPilot.')],
  mark:[phrase('Señalar en pantalla'),phrase('Apunta al lugar y pulsa F8. La etiqueta sigue visible hasta que la quites o cierres la capa.')],
  arrow:[phrase('Dibujar una flecha'),phrase('Elige el monitor con el puntero y pulsa F8. Arrastra hasta el punto que deseas señalar.')],
  box:[phrase('Dibujar un marco'),phrase('Elige el monitor y pulsa F8. Arrastra para enmarcar un área.')],
  draw:[phrase('Dibujar en pantalla'),phrase('Apunta al monitor y pulsa F8. Arrastra para dibujar. Esc cancela el trazo. Luego puedes usar la aplicación de abajo.')],
  click:[phrase('Un clic en Windows'),phrase('Activa Bloc de notas, Calculadora o Paint. Apunta al control y pulsa F8. Evita acciones irreversibles.')],
  up:[phrase('Desplazar hacia arriba'),phrase('Activa el documento o navegador, apunta a su contenido y pulsa F8.')],
  down:[phrase('Desplazar hacia abajo'),phrase('Activa el documento o navegador, apunta a su contenido y pulsa F8.')]
};
export const canFlick = (vx,vy) => Math.hypot(vx,vy)>1.45;
export function fitBox(box, w, h) {
  box.x = clamp(box.x, 20, Math.max(20, w-20));
  box.y = clamp(box.y, 25, Math.max(25, h-25));
  box.z = clamp(box.z, .45, 2.6);
  box.rx = clamp(box.rx,-65,65);
  box.ry = clamp(box.ry,-78,78);
  return box;
}
