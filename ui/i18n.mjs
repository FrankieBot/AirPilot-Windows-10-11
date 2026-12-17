/* Spanish and English. The interface is written in Spanish, and that text is also the key of its English version.
   tr() gives a text in the chosen language. phrase() only marks a text that is kept in a table and shown later with tr().
   A text without an English version is a defect: tests/i18n.test.mjs compares this catalog with every module and the page. */
export const languages=[['es','Español'],['en','English']];
let code='es';
export const language=()=>code;
export const locale=()=>code==='en'?'en-US':'es-PR';
export function setLanguage(value){
  if(value!=='es'&&value!=='en')throw new Error('Unknown language');
  code=value;
}
/* The first Spanish or English entry of the browser's list decides. Any other language gets English. */
export function detect(list){
  for(const item of Array.isArray(list)?list:[]){
    const found=typeof item==='string'&&/^(es|en)(?:-|$)/i.exec(item);
    if(found)return found[1].toLowerCase();
  }
  return 'en';
}
/* The language a page opens in: the one asked in its address, else the one this tab kept, else the browser's.
   One asked in the address is kept for the tab and `held` says so, because the address is cleaned afterwards and
   the header button changes the kept one. `tab` gives the tab's storage and may throw where the browser forbids it. */
export function opening(asked,tab,list){
  const one=value=>value==='es'||value==='en';
  let kept=null,held=false;
  try{
    const store=tab();
    if(one(asked)){store.setItem('lang',asked);held=true}
    else kept=store.getItem('lang');
  }catch{}
  return {code:one(asked)?asked:one(kept)?kept:detect(list),held};
}
export const phrase=text=>text;
/* Values fill {0}, {1}… in one pass, so a value that contains braces stays as the person wrote it. */
export function tr(text,...values){
  const found=code==='en'&&Object.hasOwn(en,text)?en[text]:text;
  return values.length?String(found).replace(/\{(\d)\}/g,(hole,n)=>n<values.length?values[n]:hole):found;
}

/* Text that follows the language while the page is open. Only nodes recorded here are ever rewritten:
   the page as it was served, and labels set with put() or attr(). What the person writes is never translated. */
const known=new WeakMap(),refs=new Set(),scanned=new WeakSet();
function record(node){
  let entry=known.get(node);
  if(!entry){entry={};known.set(node,entry);refs.add(new WeakRef(node))}
  return entry;
}
function show(node,entry){
  if(entry.text!==undefined){
    const text=entry.lead+tr(entry.text,...entry.values)+entry.tail;
    if(node.nodeType===3)node.nodeValue=text;else node.textContent=text;
  }
  for(const name of Object.keys(entry.attrs||{}))node.setAttribute(name,tr(entry.attrs[name][0],...entry.attrs[name][1]));
}
function walk(node){
  if(node.nodeType===3){
    const [,lead,text,tail]=/^(\s*)([^]*?)(\s*)$/.exec(node.nodeValue);
    if(Object.hasOwn(en,text))Object.assign(record(node),{text,values:[],lead,tail});
    return;
  }
  if(node.nodeType!==1||node.tagName==='SCRIPT'||node.tagName==='STYLE')return;
  for(const name of ['title','aria-label','placeholder','alt']){
    const value=node.getAttribute(name);
    if(value!==null&&Object.hasOwn(en,value))(record(node).attrs??={})[name]=[value,[]];
  }
  for(const child of node.childNodes)walk(child);
}
/* The first call for a root records its served text. Every call shows the recorded text in the current language. */
export function localize(root){
  if(!scanned.has(root)){scanned.add(root);walk(root)}
  for(const ref of refs){
    const node=ref.deref();
    if(node)show(node,known.get(node));else refs.delete(ref);
  }
}
export function put(node,text,...values){
  const entry=Object.assign(record(node),{text,values,lead:'',tail:''});
  show(node,entry);
}
export function attr(node,name,text,...values){
  const entry=record(node);
  (entry.attrs??={})[name]=[text,values];
  show(node,entry);
}

/* The English version of every text, by its Spanish text. Commands quoted in a text are the English commands. */
export const en={
  // The page
  'AirPilot · Mi tablero':'AirPilot · My board',
  'AirPilot · Simulación':'AirPilot · Simulation',
  'Cuentas IA':'AI accounts',
  'Cuentas de IA':'AI accounts',
  'Elegir Codex, Claude Code o un servicio local':'Choose Codex, Claude Code or a local service',
  'Anotar pantalla':'Annotate screen',
  'Guía':'Guide',
  'Aprender a usar AirPilot':'Learn how to use AirPilot',
  'Ajustes':'Settings',
  'Detener':'Stop',
  'Cerrar cámara, voz, pantalla y órdenes pendientes':'Turn off camera, voice, screen and pending commands',
  'Salir de AirPilot':'Exit AirPilot',
  'Mi tablero':'My board',
  'Tablero de prueba':'Test board',
  'SIMULACIÓN':'SIMULATION',
  'SIMULACIÓN · 0.3':'SIMULATION · 0.3',
  'Compartir pantalla':'Share screen',
  'Activar gestos':'Turn on gestures',
  'Tablero de tarjetas':'Card board',
  'Crear una nota':'Create a note',
  'Importar notas, imágenes o modelos 3D':'Import notes, images or 3D models',
  'Importar archivos':'Import files',
  'Reunir y ordenar todas las tarjetas':'Gather and tidy all the cards',
  'Reunir tarjetas':'Gather cards',
  'Dibujar en Windows':'Draw on Windows',
  'Señalar en pantalla':'Point on screen',
  'Control de Windows':'Windows control',
  'Tareas':'Tasks',
  'Guía IA':'AI guide',
  'Órdenes directas':'Direct commands',
  'Configurar modelo':'Set up model',
  'Dictar por voz':'Dictate by voice',
  'Dictar una orden':'Dictate a command',
  'Ensayar dictado sin micrófono':'Rehearse dictation without a microphone',
  'Orden o pregunta':'Command or question',
  'Prueba «nota llamar al cliente» o «abre calculadora»':'Try “note call the client” or “open calculator”',
  'Enviar':'Send',
  'Arrastra para mover':'Drag to move',
  'Rueda para ampliar':'Wheel to zoom',
  'Mayús + arrastre para girar':'Shift + drag to rotate',
  'Arrastra para mover   ·   Rueda para ampliar   ·   Mayús + arrastre para girar':'Drag to move   ·   Wheel to zoom   ·   Shift + drag to rotate',
  '   ·   Compartes la pantalla {0}':'   ·   You are sharing screen {0}',
  'Simulación · Prueba Anotar pantalla y cambia del editor a las notas':'Simulation · Try Annotate screen and switch from the editor to the notes',
  'Cancelar':'Cancel',
  'Continuar':'Continue',
  'Cerrar':'Close',
  'Entendido':'Got it',

  // Tasks
  'Tareas por pasos':'Step-by-step tasks',
  'Ocultar tareas':'Hide tasks',
  'Elige una plantilla o escribe una orden por línea.':'Pick a template or write one command per line.',
  'Girar modelo':'Rotate model',
  'Seguimiento':'Follow-up',
  'Bloc de notas':'Notepad',
  'Pasos de la tarea':'Task steps',
  'Hasta 8 pasos. Revisa el plan antes de empezar.':'Up to 8 steps. Review the plan before you start.',
  'Revisar pasos':'Review steps',
  'Volver al plan':'Back to the plan',
  'Iniciar':'Start',
  'Editar pendientes':'Edit pending steps',
  'Actualizar pendientes':'Update pending steps',
  'Omitir paso':'Skip step',
  'Cancelar tarea':'Cancel task',
  'Nueva tarea':'New task',
  'Pausar':'Pause',
  'gira a la derecha\namplía el modelo\ngira a la izquierda\nreduce el modelo':'rotate right\nenlarge the model\nrotate left\nshrink the model',
  'nota Confirmar qué solicitudes se quedan sin contestar\nnota Medir cuánto tarda la primera respuesta\nnota Acordar una demo con tres consultas ficticias\nordena':
    'note Confirm which requests go unanswered\nnote Measure how long the first reply takes\nnote Agree on a demo with three fictitious queries\ntidy up',
  'abre el Bloc de notas\nescribe Revisar el seguimiento de las cotizaciones el viernes.\nnota Confirmar la fecha de la reunión':
    'open Notepad\ntype Review the quote follow-ups on Friday.\nnote Confirm the meeting date',
  'El máximo es de 3200 caracteres.':'The maximum is 3200 characters.',
  'Prepara entre 1 y 8 pasos.':'Prepare between 1 and 8 steps.',
  'Revisa el paso {0}. Prueba con una de las plantillas.':'Check step {0}. Try one of the templates.',
  'Texto inválido en el paso {0}. Máximo de {1} caracteres.':'Invalid text in step {0}. Maximum of {1} characters.',
  'Muestra un modelo 3D para continuar.':'Show a 3D model to continue.',
  'Transformación desconocida.':'Unknown transformation.',
  'Pausa antes de cambiar los pasos.':'Pause before changing the steps.',
  'El plan completo admite hasta 8 pasos.':'The whole plan takes up to 8 steps.',
  'Termina o cancela la tarea anterior.':'Finish or cancel the previous task.',
  'Paso sin confirmar. Puedes editarlo, repetirlo u omitirlo.':'Step not confirmed. You can edit it, repeat it or skip it.',
  'Omitido':'Skipped',
  'Sin ejecutar':'Not run',
  'En curso':'In progress',
  'Pendiente':'Pending',
  'Listo para revisar':'Ready to review',
  'En pausa':'Paused',
  'Tarea terminada':'Task finished',
  'Tarea cancelada':'Task cancelled',
  '{0} · {1} de {2} pasos':'{0} · {1} of {2} steps',
  ' · Simulación':' · Simulation',

  // Actions on Windows, each with what the person has to do
  'Abrir Bloc de notas':'Open Notepad',
  'Se abrirá el editor de Windows.':'The Windows editor will open.',
  'Abrir Paint':'Open Paint',
  'Se abrirá Paint.':'Paint will open.',
  'Abrir Calculadora':'Open Calculator',
  'Se abrirá la Calculadora de Windows.':'The Windows Calculator will open.',
  'Insertar en Bloc de notas':'Insert into Notepad',
  'Activa el editor y coloca el cursor sin seleccionar texto. Pulsa F8 allí para insertar la línea.':
    'Bring the editor to the front and place the cursor without selecting text. Press F8 there to insert the line.',
  'Apunta al monitor donde quieres escribir y pulsa F8. Aparecerá la barra de anotaciones de AirPilot.':
    'Point at the monitor where you want to write and press F8. The AirPilot annotation bar will appear.',
  'Texto sobre la pantalla':'Text on the screen',
  'Apunta al lugar y pulsa F8. La etiqueta sigue visible hasta que la quites o cierres la capa.':
    'Point at the spot and press F8. The label stays visible until you remove it or close the layer.',
  'Dibujar una flecha':'Draw an arrow',
  'Elige el monitor con el puntero y pulsa F8. Arrastra hasta el punto que deseas señalar.':
    'Choose the monitor with the pointer and press F8. Drag to the point you want to mark.',
  'Dibujar un marco':'Draw a box',
  'Elige el monitor y pulsa F8. Arrastra para enmarcar un área.':'Choose the monitor and press F8. Drag to box an area.',
  'Dibujar en pantalla':'Draw on screen',
  'Apunta al monitor y pulsa F8. Arrastra para dibujar. Esc cancela el trazo. Luego puedes usar la aplicación de abajo.':
    'Point at the monitor and press F8. Drag to draw. Esc cancels the stroke. Then you can use the app underneath.',
  'Un clic en Windows':'One click in Windows',
  'Activa Bloc de notas, Calculadora o Paint. Apunta al control y pulsa F8. Evita acciones irreversibles.':
    'Bring Notepad, Calculator or Paint to the front. Point at the control and press F8. Avoid actions that cannot be undone.',
  'Desplazar hacia arriba':'Scroll up',
  'Desplazar hacia abajo':'Scroll down',
  'Activa el documento o navegador, apunta a su contenido y pulsa F8.':
    'Bring the document or browser to the front, point at its content and press F8.',
  'Simulación · {0}. No se envió nada a Windows.':'Simulation · {0}. Nothing was sent to Windows.',
  'Capa de prueba':'Test layer',
  'Simular':'Simulate',
  'Preparar F8':'Arm F8',
  'Abrir':'Open',
  'Es un ensayo. La orden no saldrá del tablero.':'This is a rehearsal. The command will not leave the board.',
  'Tienes 16 segundos para confirmar en la ventana de destino. Esc cancela.':'You have 16 seconds to confirm in the target window. Esc cancels.',
  'Activa el destino y pulsa F8. Esc cancela.':'Bring the target to the front and press F8. Esc cancels.',
  'Abriendo…':'Opening…',
  'Simulado':'Simulated',
  'Enviado · comprueba el resultado':'Sent · check the result',
  'Elige una acción. Ningún gesto de cámara envía clics a otras aplicaciones.':'Choose an action. No camera gesture sends clicks to other apps.',
  'señala ':'point to ',
  'escribe ':'type ',
  'Usa una etiqueta de 1 a 90 caracteres.':'Use a label of 1 to 90 characters.',
  'Termina o detén la orden anterior.':'Finish or stop the previous command.',

  // Where a mark from a model may go
  'Hay más de un monitor que coincide con el fotograma. AirPilot no puede saber cuál compartiste.':
    'More than one monitor matches the frame. AirPilot cannot tell which one you shared.',
  'Ningún monitor coincide con el fotograma. Pudo cambiar la resolución o la escala.':
    'No monitor matches the frame. The resolution or the scale may have changed.',
  'El cursor no está en el monitor que coincide con el fotograma.':'The pointer is not on the monitor that matches the frame.',
  'Cambiaron los monitores mientras confirmabas.':'The monitors changed while you were confirming.',
  'La captura tiene más de dos minutos y la pantalla pudo cambiar.':'The capture is more than two minutes old and the screen may have changed.',
  'Windows no informó la disposición de los monitores.':'Windows did not report the monitor layout.',
  'La pantalla que indicaste no coincide con el fotograma. Indica otra o marca a mano.':
    'The screen you named does not match the frame. Name another one or place the mark by hand.',
  'La pantalla compartida terminó o cambió después de la captura.':'The shared screen ended or changed after the capture.',
  'La captura es de una ventana o pestaña. AirPilot no sabe dónde está ahora en el monitor.':
    'The capture is of a window or a tab. AirPilot does not know where it is on the monitor now.',
  'Cambió el tamaño de la pantalla compartida después de la captura.':'The size of the shared screen changed after the capture.',
  'Pantalla no válida.':'Invalid screen.',
  'Comparte primero una pantalla completa.':'Share an entire screen first.',
  'Solo hay una pantalla conectada. No hace falta indicarla.':'Only one screen is connected. There is no need to name it.',
  'Hay {0} pantallas. Indica un número del 1 al {0}.':'There are {0} screens. Say a number from 1 to {0}.',
  'Comparte primero una pantalla completa. Después dime cuál es, por ejemplo «pantalla 2».':
    'Share an entire screen first. Then tell me which one it is, for example “screen 2”.',
  'Entendido. Compartes la pantalla {0}. La recordaré mientras sigas compartiéndola.':
    'Got it. You are sharing screen {0}. I will remember it while you keep sharing it.',
  'La pantalla compartida cambió. Indícala otra vez.':'The shared screen changed. Name it again.',
  'Pantalla {0}. Lleva el cursor a ella al confirmar con F8. Pulsa otra si no es esa.':
    'Screen {0}. Move the cursor to it when you confirm with F8. Press another one if that is not it.',
  'Hay varias pantallas iguales. Pulsa la que compartiste, o continúa y señálala con el cursor al confirmar con F8.':
    'There are several identical screens. Press the one you shared, or continue and point at it with the cursor when you confirm with F8.',
  'No coincide con el fotograma':'Does not match the frame',
  'Pantalla {0} · principal':'Screen {0} · main',
  'Pantalla {0}':'Screen {0}',
  'Hay más de una pantalla igual a la que compartiste. Lleva el cursor a la que compartiste y pulsa F8. AirPilot la recordará mientras sigas compartiéndola. La posición es aproximada.':
    'More than one screen is the same as the one you shared. Move the cursor to the one you shared and press F8. AirPilot will remember it while you keep sharing it. The position is approximate.',
  'Lleva el cursor a la pantalla {0}, la que indicaste, y pulsa F8. La posición es aproximada.':
    'Move the cursor to screen {0}, the one you named, and press F8. The position is approximate.',
  'Apunta al monitor que compartiste y pulsa F8. AirPilot dibuja solo si ese es el único monitor que coincide con el fotograma. La posición es aproximada.':
    'Point at the monitor you shared and press F8. AirPilot draws only if that is the single monitor that matches the frame. The position is approximate.',
  'No se dibujó nada.':'Nothing was drawn.',
  'No se dibujó nada':'Nothing was drawn',
  ' Recordaré que compartes la pantalla {0}.':' I will remember that you are sharing screen {0}.',
  'Recordé que compartes la pantalla {0}. Si es otra, dímelo, por ejemplo «pantalla 2», o elígela al mostrar la marca.':
    'I remembered that you are sharing screen {0}. If it is another one, tell me, for example “screen 2”, or choose it when you show the mark.',
  'Marcar a mano':'Mark by hand',
  'Mostrar en la capa':'Show on the layer',
  'Puedes colocar la etiqueta con el ratón o repetir la consulta con una captura nueva.':
    'You can place the label with the mouse or repeat the query with a new capture.',
  'Repetir la consulta':'Repeat the query',
  'Revisa la pregunta y pulsa Enviar. Verás la captura nueva antes de consultar.':
    'Review the question and press Send. You will see the new capture before the query.',
  'Comparte la pantalla otra vez y pulsa Enviar para repetir la consulta.':'Share the screen again and press Send to repeat the query.',
  'Etiqueta':'Label',
  'Destino de ensayo':'Rehearsal target',
  'Ensayo con el mismo fotograma ficticio. Si el destino es dudoso no se dibuja nada y puedes marcar a mano.':
    'Rehearsal with the same fictitious frame. If the target is doubtful nothing is drawn and you can mark by hand.',
  ' Elige el punto con el ratón y confirma con F8.':' Choose the point with the mouse and confirm with F8.',
  'AirPilot coloca la marca si un único monitor coincide con el fotograma, o en la pantalla que indiques cuando hay varias iguales, y solo mientras la captura siga vigente. Las coordenadas son aproximadas.':
    'AirPilot places the mark if a single monitor matches the frame, or on the screen you name when several are identical, and only while the capture is still fresh. The coordinates are approximate.',
  'Un monitor · escala 100 %':'One monitor · 100% scale',
  'Un monitor · escala 125 %':'One monitor · 125% scale',
  'Un monitor · escala 150 %':'One monitor · 150% scale',
  'Monitor A · igual que el B':'Monitor A · same as B',
  'Monitor B · igual que el A':'Monitor B · same as A',
  'Cuatro pantallas iguales · F8 en la 3':'Four identical screens · F8 on screen 3',
  'Ventana movida tras la captura':'Window moved after the capture',
  'F8 ocupado':'F8 in use',
  'Ensayo desconocido.':'Unknown rehearsal.',
  'F8 está ocupado. Libera ese atajo e intenta de nuevo.':'F8 is in use. Free that shortcut and try again.',
  'Ensayo · {0}':'Rehearsal · {0}',
  ' · pantalla {0} recordada':' · screen {0} remembered',
  ' · punto {0} de {1} × {2} px.':' · point {0} of {1} × {2} px.',

  // The annotation layer and the fictitious apps of the demo
  'Capa de anotaciones':'Annotation layer',
  'Herramientas de anotación':'Annotation tools',
  'Arrastrar barra':'Drag bar',
  '⠿ \u00a0 Capa':'⠿ \u00a0 Layer',
  'Notas':'Notes',
  'Tablero':'Board',
  'Cerrar capa':'Close layer',
  'Escribe una etiqueta':'Write a label',
  'Texto de la etiqueta':'Label text',
  'Texto':'Text',
  'Flecha':'Arrow',
  'Marco':'Box',
  'Lápiz':'Pencil',
  'Cambiar color':'Change color',
  'Deshacer':'Undo',
  'Deshacer la última marca':'Undo the last mark',
  'Limpiar':'Clear',
  'Usar apps':'Use apps',
  'Herramienta desconocida.':'Unknown tool.',
  'Escribe una etiqueta de 1 a 160 caracteres.':'Write a label of 1 to 160 characters.',
  '{0} marca':'{0} mark',
  '{0} marcas':'{0} marks',
  'Haz clic donde quieras poner el texto. Esc cancela.':'Click where you want to put the text. Esc cancels.',
  'Arrastra sobre la pantalla. Esc cancela.':'Drag over the screen. Esc cancels.',
  'Puedes usar las ventanas de abajo. Las marcas quedan en su sitio.':'You can use the windows underneath. The marks stay in place.',
  'Aplicaciones ficticias':'Fictitious apps',
  'Editor de video':'Video editor',
  'Proyecto 01':'Project 01',
  'Transcripción':'Transcript',
  'Avanzar':'Advance',
  'Avanzar · {0} %':'Advance · {0}%',
  'Un paseo por el Viejo San Juan.':'A walk through Old San Juan.',
  '01 \u00a0 Introducción':'01 \u00a0 Intro',
  '02 \u00a0 Recorrido':'02 \u00a0 Tour',
  '03 \u00a0 Cierre':'03 \u00a0 Closing',
  'Insertar ejemplo':'Insert example',
  'Texto de prueba':'Test text',
  'Puedes escribir aquí incluso con las marcas visibles.':'You can type here even with the marks showing.',
  'Revisar la transcripción antes de exportar.':'Review the transcript before exporting.',

  // The board and its cards
  'Primeros pasos':'First steps',
  'Prueba tu tablero':'Try your board',
  'Arrastra el modelo 3D.':'Drag the 3D model.',
  'Gíralo con Mayús y el ratón.':'Rotate it with Shift and the mouse.',
  'Crea tu primera nota con +.':'Create your first note with +.',
  'Nudo orbital':'Orbital knot',
  '{0} tarjeta':'{0} card',
  '{0} tarjetas':'{0} cards',
  '  ·  {0} oculta':'  ·  {0} hidden',
  '  ·  {0} ocultas':'  ·  {0} hidden',
  '  ·  Sesión temporal':'  ·  Temporary session',
  'Tarjeta oculta. Pulsa Reunir o escribe «ordena» para recuperarla.':'Card hidden. Press Gather or type “tidy up” to bring it back.',
  'El tablero admite 24 tarjetas por sesión.':'The board takes 24 cards per session.',
  'Editar nota':'Edit note',
  'Guardar como Markdown':'Save as Markdown',
  'Quitar del tablero':'Remove from the board',
  'Cerrar vista':'Close view',
  'Ocultar tarjeta':'Hide card',
  '{0} triángulos  /  Vista 3D':'{0} triangles  /  3D view',
  'El máximo por archivo es de 8 MB.':'The maximum per file is 8 MB.',
  'La nota supera los 150 kB.':'The note is over 150 kB.',
  'Imagen demasiado grande.':'Image too large.',
  'Usa MD, TXT, JPG, PNG, WebP, OBJ o GLB.':'Use MD, TXT, JPG, PNG, WebP, OBJ or GLB.',
  'Usa un OBJ o GLB 2.0 con triángulos, sin compresión y de hasta 50 000 caras.':
    'Use an OBJ or GLB 2.0 file with triangles, no compression and up to 50,000 faces.',
  'Nueva nota':'New note',
  'Listo':'Done',
  'Título':'Title',
  'Mi nota':'My note',
  'La nota vive en esta sesión. Usa la flecha de descarga para guardar una copia en Markdown.':
    'The note lives in this session. Use the download arrow to save a copy in Markdown.',
  'Bloc de notas · Simulación':'Notepad · Simulation',
  'Nota rápida':'Quick note',
  'Nota creada':'Note created',
  'Tarjetas reunidas':'Cards gathered',
  'Modelo actualizado':'Model updated',
  'Paso no admitido.':'Step not supported.',
  'Quitar tarjeta':'Remove card',
  'Quitar':'Remove',
  'Se retirará «{0}» de la sesión. El archivo original se conserva. Si hiciste cambios, guarda una copia antes de quitar la tarjeta.':
    '“{0}” will be removed from the session. The original file is kept. If you made changes, save a copy before removing the card.',

  // Gestures
  'Muestra una mano':'Show a hand',
  'Tablero reunido':'Board gathered',
  'Dos manos · escala':'Two hands · scale',
  'Escala fijada':'Scale set',
  'Tarjeta apartada':'Card flicked away',
  'Suelta':'Let go',
  'Gira la muñeca':'Turn your wrist',
  'Pinza · mueve':'Pinch · move',
  'Tarjeta atraída':'Card pulled in',
  'Cierra el puño':'Close your fist',
  'Apunta para atraer':'Point to pull',
  'Junta índice y pulgar':'Join index finger and thumb',
  'Simular gestos':'Simulate gestures',
  'Parar ensayo':'Stop rehearsal',
  'Simulando una pinza, un giro de muñeca y una ampliación con dos manos.':'Simulating a pinch, a wrist turn and a two-hand zoom.',
  'Ensayo completado. Pulsa Reunir para volver al inicio.':'Rehearsal complete. Press Gather to go back to the start.',
  'Termina primero la tarea actual.':'Finish the current task first.',
  'Usa Iniciar.cmd para habilitar los gestos.':'Use Iniciar.cmd to enable gestures.',
  'Gestos con cámara':'Camera gestures',
  'Usar cámara':'Use camera',
  'Preparar y usar':'Prepare and use',
  'Antes de pedir acceso se descargarán MediaPipe 0.10.14 de npm y el modelo de manos de Google. Se guardan en vendor para los próximos usos.':
    "Before asking for access, MediaPipe 0.10.14 from npm and Google's hand model will be downloaded. They are kept in vendor for later use.",
  'La cámara controla las tarjetas de este tablero. Se procesa en tu navegador y se apaga con Detener. Pulsa C fuera del cuadro de texto para cambiar de cámara.':
    'The camera controls the cards on this board. It is processed in your browser and turns off with Stop. Press C outside the text box to switch cameras.',
  'Cámara':'Camera',
  'Predeterminada de Windows':'Windows default',
  'Cámara {0}':'Camera {0}',
  'Preparando los archivos de gestos…':'Preparing the gesture files…',
  'Cargando el detector de manos…':'Loading the hand detector…',
  'Apagar cámara':'Turn off camera',
  'Haz una pinza sobre una tarjeta. Pulsa C para cambiar de cámara.':'Pinch over a card. Press C to switch cameras.',
  'Se detuvo la cámara. {0}':'The camera stopped. {0}',
  'Hay una sola cámara disponible.':'Only one camera is available.',

  // Voice
  'nota Revisar la propuesta del viernes':"note Review Friday's proposal",
  'Dictado simulado. Pulsa Enviar para crear la nota.':'Simulated dictation. Press Send to create the note.',
  'Dictado detenido.':'Dictation stopped.',
  'Dictado del navegador no disponible. Prueba Windows + H en el cuadro de texto.':'Browser dictation is not available. Try Windows + H in the text box.',
  'Dictado por voz':'Voice dictation',
  'Activar dictado':'Turn on dictation',
  'El reconocimiento del navegador puede enviar el audio a su proveedor. Puedes usar texto si deseas evitarlo.':
    "The browser's recognition may send the audio to its provider. You can use text if you want to avoid that.",
  'Se escucha una frase por turno. Las órdenes de Windows siempre piden confirmación. Cambia el idioma en Ajustes.':
    'One phrase is heard per turn. Windows commands always ask for confirmation. Change the language in Settings.',
  'Escuchando una frase…':'Listening for one phrase…',
  'Revisa el dictado y pulsa Enviar.':'Review the dictation and press Send.',
  'No pude dictar ({0}). Usa Windows + H o el teclado.':'I could not dictate ({0}). Use Windows + H or the keyboard.',
  'Dictado finalizado.':'Dictation finished.',

  // Sharing the screen and asking the guide
  'Pantalla de ejemplo':'Example screen',
  'Vista en directo':'Live view',
  'Dejar de compartir':'Stop sharing',
  'Solo verás la vista previa. Cada fotograma que recibe el modelo requiere tu aprobación.':
    'You will only see the preview. Every frame the model receives needs your approval.',
  'Espera a que la ventana esté visible.':'Wait until the window is visible.',
  'Señalar':'Point',
  'Señala con un punto el control para ':'Mark with a dot the control for ',
  'Traducir':'Translate',
  'Traduce al español el texto visible, sin adivinar lo que no puedas leer.':'Translate the visible text into English, without guessing what you cannot read.',
  'Revisar':'Review',
  'Revisa esta interfaz. Dame tres hallazgos visibles y señala el más importante.':
    'Review this interface. Give me three visible findings and point out the most important one.',
  'En esta ventana de edición, ayúdame a localizar la transcripción para revisar las pausas. Marca el control si es visible.':
    'In this editing window, help me find the transcript to review the pauses. Mark the control if it is visible.',
  'Ensayar consulta':'Rehearse query',
  'Revisar envío':'Review what is sent',
  'Simular consulta':'Simulate query',
  'Enviar a {0}':'Send to {0}',
  'Prueba sin conexión. No se usarán tu cuenta ni tus créditos.':'Offline test. Neither your account nor your credits will be used.',
  'Esta consulta se procesa en la nube. Verifica el contenido antes de enviarlo.':'This query is processed in the cloud. Check the content before you send it.',
  'También se enviará el contexto de texto':'The text context will be sent too',
  'Preferencias':'Preferences',
  'Tú':'You',
  'Fotograma opcional de esta consulta':'Optional frame for this query',
  'Incluir solo esta imagen. Sin marcar, se envía únicamente el texto.':'Include only this image. If unchecked, only the text is sent.',
  'Simular la aprobación de esta consulta.':'Simulate the approval of this query.',
  'Revisé mi cuota y autorizo esta consulta, incluido el posible consumo de créditos de pago.':
    'I checked my quota and I authorize this query, including possible consumption of paid credits.',
  'Libera espacio en el tablero antes de consultar.':'Free up space on the board before the query.',
  'Revisar fotograma':'Review frame',
  'Consultar en local':'Query locally',
  'Imagen exacta que verá el modelo':'Exact image the model will see',
  'Ejemplo ficticio. La respuesta se genera con una plantilla local.':'Fictitious example. The answer comes from a local template.',
  'Se enviará esta imagen con tu pregunta a {0} en este PC. Revisa que no contenga datos sensibles.':
    'This image will be sent with your question to {0} on this PC. Check that it holds no sensitive data.',
  'Cambió la pantalla compartida. Vuelve a revisar la consulta.':'The shared screen changed. Review the query again.',
  'Consultando el ejemplo…':'Querying the example…',
  'Consultando a {0}…':'Querying {0}…',
  'Fotograma consultado':'Frame queried',
  'Ubicación estimada':'Estimated location',
  'Simulación · {0}':'Simulation · {0}',
  'Respuesta · {0}':'Answer · {0}',
  'Respuesta lista. Confirma las indicaciones antes de usarlas.':'Answer ready. Confirm the directions before you use them.',
  'Simulación · Tu pregunta anterior fue «{0}».':'Simulation · Your previous question was “{0}”.',
  'Ensayo de texto con {0}. No se adjuntó ninguna imagen ni se usó una cuenta. Para practicar con un marcador, incluye la imagen del editor de ejemplo.':
    'Text rehearsal with {0}. No image was attached and no account was used. To practise with a marker, include the image of the example editor.',
  'Esta respuesta es simulada. Prueba «Pantalla de ejemplo» y elige «Señalar». No se ha ejecutado ningún modelo.':
    'This answer is simulated. Try “Example screen” and choose “Point”. No model has been run.',
  'Ejemplo de traducción · Transcript → Transcripción. Export → Exportar. Preview → Vista previa.':
    'Translation example, into Spanish · Transcript → Transcripción. Export → Exportar. Preview → Vista previa.',
  'Ejemplo de orientación · La pestaña de transcripción está en el panel izquierdo. Antes de aplicar cambios, revisa las pausas en la línea de tiempo.':
    'Guidance example · The transcript tab is in the left panel. Before applying changes, review the pauses on the timeline.',
  'No hay espacio para otra vista de prueba.':'There is no room for another test view.',
  'Editor de ejemplo':'Example editor',
  'Editor ficticio':'Fictitious editor',
  'Cerrar ejemplo':'Close example',
  '¿Dónde está la transcripción?':'Where is the transcript?',
  'Traduce los controles de la pantalla.':'Translate the controls on the screen.',
  'Pulsa Enviar para ensayar la guía visual sin compartir tu pantalla.':'Press Send to rehearse the visual guide without sharing your screen.',

  // The dock: Control and AI guide
  'Elegir modelo':'Choose model',
  'Simulación sin conexión · No se usará tu cuenta.':'Offline simulation · Your account will not be used.',
  'Revisa el envío a {0} antes de confirmar.':'Review what is sent to {0} before you confirm.',
  'Verás una captura antes de consultar.':'You will see a capture before the query.',
  'La guía puede usar los últimos tres turnos de texto.':'The guide can use the last three text turns.',
  'La guía recibe una pregunta por turno.':'The guide gets one question per turn.',
  '¿Dónde está el control que necesito?':'Where is the control I need?',
  'Escribe una pregunta para {0}':'Write a question for {0}',
  'Escribe una pregunta para tu IA local':'Write a question for your local AI',
  'Espera a que termine la tarea o pulsa Detener.':'Wait for the task to finish or press Stop.',
  'Tarea pausada. Revisa la nueva orden antes de enviarla.':'Task paused. Review the new command before you send it.',
  'Hay una tarea pendiente. Puedes detenerla.':'A task is pending. You can stop it.',
  'Hay una tarea en curso. Puedes detenerla antes de empezar otra.':'A task is in progress. You can stop it before starting another.',
  'Hay una operación pendiente.':'An operation is pending.',
  'Orden no reconocida. Abre Guía IA para hacer una pregunta o Guía para ver las órdenes.':
    'Command not recognized. Open AI guide to ask a question or Guide to see the commands.',
  'No se pudo procesar la orden.':'The command could not be processed.',
  'Permiso denegado o selección cancelada.':'Permission denied or selection cancelled.',
  'El dispositivo está ocupado. Cierra la otra aplicación o elige otra cámara.':'The device is busy. Close the other app or choose another camera.',
  'No se detectó el dispositivo.':'The device was not detected.',
  'No hay conexión local. Vuelve a abrir AirPilot.':'There is no local connection. Open AirPilot again.',
  'Vista de prueba sin acceso al equipo. Usa Iniciar.cmd para conectar.':'Test view without access to the computer. Use Iniciar.cmd to connect.',

  // AI accounts and settings
  'Simulación':'Simulation',
  'Compatible local · 1234':'Local compatible · 1234',
  'Compatible local · 8080':'Local compatible · 8080',
  'Para Fable 5.2, AirPilot exige un plan Claude Max o Ultra. Puede gastar créditos de pago sin otro aviso al agotar la cuota. Revisa el uso en Claude.':
    'For Fable 5.2, AirPilot requires a Claude Max or Ultra plan. It can spend paid credits without another warning once the quota runs out. Check your usage in Claude.',
  'Opus 5.5 usa tu cuota de Claude y puede consumir créditos de pago si tienes habilitado el uso adicional.':
    'Opus 5.5 uses your Claude quota and can consume paid credits if you have extra usage turned on.',
  'Astra con razonamiento Max depende de tu plan. Revisa tu cuota de Codex y cualquier consumo adicional de créditos.':
    'Astra with Max reasoning depends on your plan. Check your Codex quota and any extra credit consumption.',
  'Guardar':'Save',
  'Local':'Local',
  'Sin conexión':'Offline',
  'En este PC':'On this PC',
  'Simulación sin conexión':'Offline simulation',
  'Servicio local':'Local service',
  'Modelo':'Model',
  'Modelo y nivel de razonamiento':'Model and reasoning level',
  'Sin modelo':'No model',
  'Simulación sin conexión. Los resultados son ficticios. Ninguna cuenta se consultará.':
    'Offline simulation. The results are fictitious. No account will be queried.',
  'Inicia sesión en {0} con tu cuenta de {1}. AirPilot no te pedirá contraseñas ni claves de API.':
    'Sign in to {0} with your {1} account. AirPilot will not ask you for passwords or API keys.',
  'Simular comprobación':'Simulate check',
  'Comprobar sesión':'Check session',
  'Las respuestas de prueba son plantillas. No se consulta ningún modelo.':'The test answers are templates. No model is queried.',
  'Abre el servidor en tu PC y pulsa Detectar modelos. Verifica si reenvía tus consultas a internet.':
    'Start the server on your PC and press Detect models. Check whether it forwards your queries to the internet.',
  'Detectar modelos':'Detect models',
  'Comprobando…':'Checking…',
  'Buscando…':'Searching…',
  'Sesión ficticia · Sin conexión':'Fictitious session · Offline',
  'Sesión de {0} · {1}. Cuota y acceso al modelo sin verificar.':'{0} session · {1}. Quota and model access not verified.',
  'Sesión de {0}. Cuota y acceso al modelo sin verificar.':'{0} session. Quota and model access not verified.',
  'Elige un modelo con visión para las imágenes.':'Choose a model with vision for images.',
  'No se encontraron modelos utilizables.':'No usable models were found.',
  'Idioma, preferencias y memoria':'Language, preferences and memory',
  'Idioma de dictado':'Dictation language',
  'Preferencias para las respuestas':'Preferences for the answers',
  'Usar los últimos tres turnos de texto.':'Use the last three text turns.',
  'Las imágenes anteriores se descartan. Cambiar de modelo, desactivar el contexto o pulsar Detener borra el historial de la guía. Las tarjetas siguen visibles.':
    "Earlier images are discarded. Changing the model, turning off the context or pressing Stop erases the guide's history. The cards stay visible.",
  'Olvidar conversación':'Forget conversation',
  'Contexto borrado':'Context erased',

  // The quick guide
  'Guía rápida':'Quick guide',
  'Anotar pantalla mantiene las marcas al cambiar de ventana. Elige Texto y pulsa sobre el lugar deseado. Usa flechas, recuadros o lápiz. Al soltar puedes volver a trabajar debajo de las marcas.':
    'Annotate screen keeps the marks when you switch windows. Choose Text and click on the spot you want. Use arrows, boxes or the pencil. When you let go you can work underneath the marks again.',
  'Tareas permite preparar hasta ocho pasos. Puedes pausar y editar los pendientes. Prueba «abre el Bloc de notas y escribe Hola».':
    'Tasks lets you prepare up to eight steps. You can pause and edit the pending ones. Try “open Notepad and type Hello”.',
  'Control reconoce órdenes como «nota revisar propuesta», «abre calculadora», «escribe hola», «sube», «clic», «señala Prueba» y «dibuja». Antes de actuar en otra ventana te pide confirmación.':
    'Control understands commands such as “note review proposal”, “open calculator”, “type hello”, “scroll up”, “click”, “point to Test” and “draw”. Before acting on another window it asks you to confirm.',
  'Si tienes varias pantallas iguales, di o escribe «pantalla 2» o «pantalla principal» para indicar cuál compartes. También puedes elegirla en el mapa o señalarla con el cursor al confirmar con F8. AirPilot la recuerda mientras sigas compartiéndola.':
    'If you have several identical screens, say or type “screen 2” or “main screen” to tell AirPilot which one you are sharing. You can also choose it on the map or point at it with the cursor when you confirm with F8. AirPilot remembers it while you keep sharing it.',
  'En Cuentas IA, elige un servicio local, ChatGPT con Codex o Claude con Claude Code. Cada consulta externa requiere tu aprobación. La simulación funciona sin conexión.':
    'In AI accounts, choose a local service, ChatGPT with Codex or Claude with Claude Code. Every external query needs your approval. The simulation works offline.',
  'Arrastra archivos MD, TXT, PNG, JPG, WebP, OBJ o GLB. Con el ratón puedes arrastrar, ampliar con la rueda y girar con Mayús. Con el teclado usa Tab, flechas, +, − y R.':
    'Drag in MD, TXT, PNG, JPG, WebP, OBJ or GLB files. With the mouse you can drag, zoom with the wheel and rotate with Shift. With the keyboard use Tab, the arrow keys, +, − and R.',
  'Gestos experimentales. Junta índice y pulgar sobre una tarjeta para moverla. Mantén la pinza quieta un segundo y gira la muñeca. Usa dos pinzas para ampliar. Suelta con velocidad para ocultar.':
    'Experimental gestures. Join index finger and thumb over a card to move it. Hold the pinch still for a second and turn your wrist. Use two pinches to zoom. Let go at speed to hide.',
  'Para atraer una tarjeta, apunta con pulgar e índice abiertos medio segundo y cierra el puño. Separa y junta rápidamente las palmas abiertas para reunir todo. También puedes escribir «ordena».':
    'To pull a card in, point with thumb and index finger open for half a second and close your fist. Quickly move your open palms apart and together to gather everything. You can also type “tidy up”.',
  'Detener cierra los sensores y cancela órdenes pendientes. Esc dos veces en el tablero hace lo mismo. Lo que ya se ejecutó no se revierte.':
    'Stop turns off the sensors and cancels pending commands. Esc twice on the board does the same. What has already run is not undone.',

  // Stopping and leaving
  'Servicio desconectado. Revisa la consola de AirPilot.':'Service disconnected. Check the AirPilot console.',
  'Sensores apagados. Se cancelaron las órdenes pendientes.':'Sensors off. Pending commands were cancelled.',
  'Pulsa Esc de nuevo para detener todo.':'Press Esc again to stop everything.',
  'Salir':'Exit',
  'Se cerrará esta sesión. Guarda las notas que quieras conservar antes de salir.':'This session will close. Save the notes you want to keep before you exit.',
  'Sesión cerrada. Ya puedes cerrar esta ventana.':'Session closed. You can close this window now.',
  'Servicio local desconectado. Vuelve a abrir AirPilot.':'Local service disconnected. Open AirPilot again.',
};
