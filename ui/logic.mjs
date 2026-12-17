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
  'open calculator':'calculator','open notepad':'notepad','draw':'draw','reset':'reset',
  'scroll up':'up','scroll down':'down','click':'click','help':'help'
};
const counts = {uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9};
export function parse(text) {
  text = text.trim();
  let key = text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[.!?]+$/, '').replace(/\s+/g,' ');
  if (Object.hasOwn(commands,key)) return {kind:commands[key],value:''};
  // «pantalla 3» says which screen is shared. It never opens, captures or changes anything.
  const shared = key.match(/^(?:es |comparti |comparto |estoy compartiendo )?(?:la |el )?(?:pantalla|monitor) (?:numero )?(principal|[1-9]|1[0-6]|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)$/);
  if (shared) return {kind:'pick',value:shared[1]==='principal'?'main':String(counts[shared[1]]||shared[1])};
  const pair = text.match(/^(escribe en pantalla|texto en pantalla|escribe|señala|senala|marca|nota|anota|note|type|mark|pregunta|ask)(?:\s*:\s*|\s+)(.+)$/iu);
  if (pair) return {kind:({'escribe en pantalla':'mark','texto en pantalla':'mark',escribe:'write',type:'write','señala':'mark',senala:'mark',
    marca:'mark',mark:'mark',nota:'note',note:'note',anota:'note',pregunta:'ask',ask:'ask'})[pair[1].toLowerCase()], value:pair[2]};
  return {kind:'ask', value:text};
}
export const actions = {
  notepad:['Abrir Bloc de notas','Se abrirá el editor de Windows.'],
  paint:['Abrir Paint','Se abrirá Paint.'], calculator:['Abrir Calculadora','Se abrirá la Calculadora de Windows.'],
  write:['Insertar en Bloc de notas','Activa el editor y coloca el cursor sin seleccionar texto. Pulsa F8 allí para insertar la línea.'],
  layer:['Anotar pantalla','Apunta al monitor donde quieres escribir y pulsa F8. Aparecerá la barra de anotaciones de AirPilot.'],
  mark:['Señalar en pantalla','Apunta al lugar y pulsa F8. La etiqueta sigue visible hasta que la quites o cierres la capa.'],
  arrow:['Dibujar una flecha','Elige el monitor con el puntero y pulsa F8. Arrastra hasta el punto que deseas señalar.'],
  box:['Dibujar un marco','Elige el monitor y pulsa F8. Arrastra para enmarcar un área.'],
  draw:['Dibujar en pantalla','Apunta al monitor y pulsa F8. Arrastra para dibujar. Esc cancela el trazo. Luego puedes usar la aplicación de abajo.'],
  click:['Un clic en Windows','Activa Bloc de notas, Calculadora o Paint. Apunta al control y pulsa F8. Evita acciones irreversibles.'],
  up:['Desplazar hacia arriba','Activa el documento o navegador, apunta a su contenido y pulsa F8.'],
  down:['Desplazar hacia abajo','Activa el documento o navegador, apunta a su contenido y pulsa F8.']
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
