export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const commands = {
  'abre calculadora':'calculator','abre la calculadora':'calculator','calculadora':'calculator',
  'abre bloc de notas':'notepad','abre el bloc de notas':'notepad','bloc de notas':'notepad',
  'abre paint':'paint','paint':'paint','dibuja':'draw','dibujar':'draw','clic':'click',
  'haz clic':'click','baja':'down','sube':'up','desplaza hacia abajo':'down',
  'desplaza hacia arriba':'up','organiza':'reset','ordena':'reset','reune':'reset',
  'detente':'stop','para':'stop','detener':'stop','cancela':'stop','stop':'stop',
  'nueva nota':'note','abre camara':'camera','comparte pantalla':'screen','ayuda':'help',
  'open calculator':'calculator','open notepad':'notepad','draw':'draw','reset':'reset',
  'scroll up':'up','scroll down':'down','click':'click','help':'help'
};
export function parse(text) {
  text = text.trim();
  let key = text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[.!?]+$/, '').replace(/\s+/g,' ');
  if (Object.hasOwn(commands,key)) return {kind:commands[key],value:''};
  const pair = text.match(/^(escribe|señala|senala|marca|nota|anota|note|type|mark|pregunta|ask)(?:\s*:\s*|\s+)(.+)$/iu);
  if (pair) return {kind:({escribe:'write',type:'write','señala':'mark',senala:'mark',
    marca:'mark',mark:'mark',nota:'note',note:'note',anota:'note',pregunta:'ask',ask:'ask'})[pair[1].toLowerCase()], value:pair[2]};
  return {kind:'ask', value:text};
}
export const actions = {
  notepad:['Abrir Bloc de notas','Se abrirá el editor de Windows.'],
  paint:['Abrir Paint','Se abrirá Paint.'], calculator:['Abrir Calculadora','Se abrirá la Calculadora de Windows.'],
  write:['Insertar en Bloc de notas','Activa el editor y coloca el cursor sin seleccionar texto. Pulsa F8 allí para insertar la línea.'],
  mark:['Señalar en pantalla','Mueve el puntero al lugar que quieres marcar. Pulsa F8 para mostrar la etiqueta durante 5 segundos.'],
  draw:['Dibujar en pantalla','Apunta al monitor y pulsa F8. Arrastra para dibujar. Clic derecho limpia y Esc cierra.'],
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
