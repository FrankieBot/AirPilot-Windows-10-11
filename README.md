# AirPilot para Windows

**Versión 2.1.0 · 19 de diciembre de 2026 · 3AiS Co.**

AirPilot es el asistente de escritorio original para **Windows 10/11**: capa para anotar y dibujar sobre las aplicaciones, tareas por pasos, guía visual con IA, tablero con gestos y voz. Esta entrega lo empaqueta como aplicación de Windows con instalador (`AirPilot-Setup-2.1.0.exe`) y sin modo demo: la interfaz y el servidor local son los originales (`airpilot.py`, `desktop/`, `ui/`) y el entorno Python con Tk viaja incluido en el instalador.


## Instalar y actualizar

Descarga **[AirPilot-Setup-2.1.0.exe](https://github.com/FrankieBot/AirPilot-Windows-10-11/releases/download/v2.1.0/AirPilot-Setup-2.1.0.exe)** desde [GitHub Releases](https://github.com/FrankieBot/AirPilot-Windows-10-11/releases). Si tienes una versión anterior, cierra AirPilot e instala esta versión una vez con la misma cuenta y en la misma ubicación. Las copias anteriores carecen de actualizador.

A partir de 2.1.0, la aplicación instalada para Windows x64 consulta GitHub al iniciar y cada seis horas mientras permanece abierta. Descarga la versión estable más reciente si es superior, comprueba que la publicación sea inmutable y valida el tamaño y el SHA-256 antes de instalar al salir normalmente. El selector de modo muestra el estado y permite desactivar las actualizaciones o buscar una nueva. Si se corta la red puedes seguir usando tu versión.

El instalador de esta versión carece de firma Authenticode. Puedes contrastar la salida de `Get-FileHash -Algorithm SHA256 .\AirPilot-Setup-2.1.0.exe` con `SHA256SUMS.txt` de la misma publicación. No desactives las protecciones de Windows. Consulta [actualizaciones, privacidad y recuperación](docs/Actualizaciones.md).

## AirPilot Live

> Los controles adicionales de esta sección corresponden a la propuesta en revisión. La descarga 2.1.0 sigue siendo la versión publicada. El candidato conserva esa numeración durante las pruebas.

Al abrir AirPilot puedes elegir entre dos modos: **AirPilot Live** y **AirPilot Clásico** (la app original descrita más abajo).

AirPilot Live trabaja por pasos con la pantalla que elijas y, si se lo permites, se queda mirándola para mantener al día lo que dejó escrito.

- **Visión continua de la pantalla**: en cada paso captura una pantalla completa y la envía al modelo como imagen, en bucle hasta terminar (máx. 8 pasos). Con varias pantallas captura solo la que le indiques (ver **Varias pantallas**). Al terminar, si el modelo lo pide y tú lo permites, sigue mirándola a intervalos, con tope de consumo y sin tocar nada (ver **Paneles, observación continua e instrucciones que se suman**).
- **Acciones en tiempo real**: clic, doble clic, clic derecho, movimiento, desplazamiento con la rueda (en muescas, hasta 10 por acción), teclado (`ctrl+s`, teclas especiales) y texto Unicode por SendInput. Se ejecutan de una en una, con una marca ámbar que avisa dónde va a actuar, y lo delicado espera tu permiso (ver **Frenos de Live**).
- **Anotaciones gráficas interactivas**: el modelo dibuja cajas, círculos, líneas, flechas y textos sobre una capa transparente siempre encima, sin robar el ratón; la capa se oculta al capturar para no ensuciar la imagen. También deja **paneles** de texto fijos, hasta 4, que reescribe por su nombre.
- **Voz y acciones simultáneas**: el botón 🎤 dicta una frase con Windows Speech en el idioma que elijas (español o inglés) y lanza la instrucción; puedes escribir o dictar otra mientras trabaja. Si el micrófono predeterminado de Windows está silenciado, no hay micrófono o falta el reconocedor de ese idioma, AirPilot dice la causa en vez de «silencio». Una frase poco clara se queda en la caja para que la revises antes de enviarla; si en la caja ya hay texto tuyo, AirPilot te enseña en la conversación lo que oyó y no lo toca. Si detienes (■, Esc o `detente`) después de pedir un dictado, su frase ya no arranca nada: díctala otra vez. Si el equipo se bloquea o se suspende mientras AirPilot escucha, deja de escuchar y lo dice en la conversación.
- **Interrupción y redirección instantánea**: **Esc** detiene desde cualquier ventana mientras AirPilot trabaja, igual que ■ (se mata la consulta en curso y no se ejecuta ninguna acción más); una instrucción nueva redirige al instante y, si la conversación sigue viva, se suma a lo que pediste antes en vez de borrarlo. Mientras AirPilot observa, la tecla Esc global queda libre para tus programas: ahí se detiene con ■, con `detente` o con Esc en la ventana de Live.
- **Proveedor**: Claude Code (`claude-opus-5-5`, o `claude-fable-5-2` con plan Max/Ultra) o ChatGPT Codex (modelo predeterminado del cliente), usando la suscripción local sin API key. La sesión se comprueba una vez al inicio de cada instrucción (no en cada paso) para bajar la latencia. También puede consultar a un modelo de pesos abiertos que ya tengas abierto en tu equipo, solo para guiar (ver **Modelos locales**).

Ejemplo: `abre el Bloc de notas y escribe hola` · `busca en Google "clima San Juan"` · `dibuja un círculo alrededor del botón Guardar`.

Cada paso consulta al cliente de IA con una imagen de la pantalla. La latencia depende del proveedor y del equipo. El dictado usa los reconocedores de voz de escritorio que Windows tenga instalados: si falta el de español, AirPilot lo avisa y puedes dictar en inglés o escribir. Con varias pantallas, Live trabaja en una sola a la vez: la capa, la captura y las acciones van a la pantalla indicada y no cruzan a las demás.

### Varias pantallas

Con una sola pantalla no cambia nada y no se pregunta nada. Con más de una, Live nunca adivina: un tamaño o un puesto en una lista no identifican una pantalla, y dos monitores iguales no se distinguen así.

- **Cómo se la indicas**: la primera vez Live pregunta «¿En cuál pantalla trabajo?». Pon el puntero en la pantalla que quieres y pulsa **F8**; la instrucción continúa sola. También puedes escribir o dictar `pantalla 2` (o `pantalla principal`, `screen 2`), sola o delante de la instrucción (`pantalla 2, abre el Bloc de notas`), o escogerla en el selector de la ventana de Live, que solo aparece si hay más de una. Los números van por filas, de arriba abajo y de izquierda a derecha; pueden no coincidir con los de Configuración de Windows.
- **Se recuerda mientras nada cambie**: la elección se guarda junto con la disposición de las pantallas. Si conectas, quitas, mueves o cambias la resolución o la escala de una, la elección deja de valer y Live vuelve a preguntar.
- **Si no contestas, no pasa nada**: sin elección no se captura, no se consulta al modelo y no se gasta del tope.
- **Todo cae en la pantalla capturada**: la capa se mueve a esa pantalla, la captura se toma solo de ella (si AirPilot no puede identificar su captura con certeza, no envía ninguna imagen) y las coordenadas del modelo se convierten a píxeles de esa pantalla, también cuando queda a la izquierda o encima de la principal (coordenadas negativas).
- **El ejecutor lo verifica otra vez**: antes de mover el ratón declara su modo de DPI y comprueba que Windows lo aplicó, comprueba que la pantalla recibida coincide con un monitor conectado y solo con uno, revisa el lote completo antes de la primera acción, rechaza cualquier punto fuera de esa pantalla, confirma que el puntero quedó donde se pidió antes de hacer clic y no usa la rueda si el puntero está en otra pantalla. Si algo no cuadra, no actúa y dice por qué.
- **Si las pantallas cambian a mitad de una instrucción**, Live se detiene sin tocar nada más.

La rueda se mide en muescas: positivo sube, negativo baja, entero entre −10 y 10. El ejecutor multiplica por 120 una sola vez y rechaza cualquier otro valor.

Nada de esto se ha probado todavía en Windows con monitores reales (ver `docs/Verificacion.md`).

### Paneles, observación continua e instrucciones que se suman

Tres piezas para una misma escena: pedirle a AirPilot que deje un cuadro de texto junto a un video, que lo mantenga al día mientras el video avanza y, sin detenerlo, pedirle otro cuadro más. Solo se han ejercitado con pantallas, modelo y Electron simulados: todavía no se han usado en Windows ni con un modelo real (ver `docs/Verificacion.md`).

**Paneles.** Un panel es una nota de texto que el modelo deja fija sobre la pantalla, encima de las aplicaciones, y que vuelve a escribir por su nombre sin crear otra.

- Caben 4 a la vez. Cada uno lleva un título de una línea (60 caracteres) y hasta 600 caracteres en 12 líneas. Si no cabe otro, AirPilot no quita ninguno por su cuenta: te lo avisa una vez y se lo dice al modelo, que decide cuál reescribe o cuál retira.
- Es solo texto. Lo que manda el modelo se limpia de caracteres de control, se recorta y la capa lo escribe como texto, nunca como HTML. Los paneles no reciben el ratón.
- El modelo dice dónde va cada uno y qué ancho tiene, o lo cuelga justo debajo de otro, al que sigue. Sin posición, el primero va arriba a la derecha y los demás debajo del último.
- Cada panel muestra «FIJO» o, mientras AirPilot observa, «● EN VIVO». Ese rótulo lo pone AirPilot, no el modelo.
- Hay un panel de adorno, una barra animada. La capa la rotula siempre «Simulación: AirPilot no mide el sonido», porque AirPilot ve la pantalla y no oye nada.
- El modelo no ve sus paneles en la captura, así que en cada consulta AirPilot le dice cuáles hay y le recuerda que son contenido suyo, no instrucciones.
- También se dibujan en **Solo guía**: un panel no toca el equipo.
- Se quedan en pantalla cuando la instrucción termina. Los quitan el botón ✕ de la ventana, `borra las marcas`, detener una observación o el propio modelo. Cuando el modelo borra sus marcas, los paneles se quedan.

**Observación continua.** Al terminar sus pasos, el modelo puede pedir seguir mirando la pantalla para mantener al día lo que dejó escrito. AirPilot nunca empieza por su cuenta:

- **Pregunta primero.** Una tarjeta dice qué se envía, a quién, cada cuánto, hasta cuándo, cuánto llevas gastado y cómo parar. F8 o «Seguir mirando» lo permiten; sin respuesta en 30 segundos, no mira.
- **Tiene tope.** De fábrica mira cada 20 segundos, hasta 30 consultas o 20 minutos, lo que llegue primero, y entonces vuelve a preguntar. Los tres valores se cambian en la ventana (5 a 300 segundos, 1 a 200 consultas, 1 a 120 minutos). Cada consulta cuenta además en el tope por hora y por día de siempre; si se agota, AirPilot deja de mirar y lo dice.
- **No gasta si no hay nada nuevo.** Cada mirada es una captura que se compara en el propio equipo con la última que vio el modelo: solo se envía, y solo cuenta, si la pantalla cambió. Si no puede compararlas, lo dice y consulta en cada mirada.
- **No toca nada.** Mientras observa no usa el ratón ni el teclado: lo que el modelo pida en ese sentido se descarta y te lo dice. Solo escribe paneles y marcas.
- **Se nota.** La capa muestra un aviso fijo con la cuenta de consultas y cómo parar, y cada panel dice «● EN VIVO».
- **Se para al momento.** ■, `detente` o Esc con la ventana de Live al frente la detienen y quitan los paneles, porque ya nadie los mantiene al día. El botón ✕ y `borra las marcas` también la detienen.
- **Termina sola** si el equipo se bloquea o se suspende, si cambias de proveedor o de modelo, si cambian las pantallas conectadas, si el modelo la da por terminada o contesta fuera del formato acordado, o si no renuevas el permiso. En esos casos los paneles se quedan como estaban.

Límites que conviene saber antes de usarla:

- AirPilot ve la pantalla; no oye el sonido.
- No distingue qué hay en la pantalla que mira. Si abres ahí algo privado, sale en la captura siguiente: detén la observación antes.
- Un video cambia en cada mirada, así que con él el filtro de «nada nuevo» ahorra poco. El ritmo real lo ponen el intervalo y lo que tarde el modelo en contestar, y una observación larga puede agotar el tope por hora.
- Si Windows no confirma que la capa queda fuera de las capturas, AirPilot la esconde un instante en cada mirada y los paneles parpadean.
- Mientras observa no hay una tecla global para detenerla: Esc solo vale con la ventana de Live al frente.
- El umbral de cambio y los valores de fábrica son un punto de partida sin medir en un equipo real.

**Instrucciones que se suman.** Una instrucción nueva ya no borra lo anterior mientras la conversación siga viva:

- **Mientras AirPilot observa**, la instrucción se atiende y la observación continúa con el mismo permiso, la misma cuenta y el mismo reloj, sin otra tarjeta. Los paneles se quedan.
- **Con paneles de la instrucción anterior en pantalla**, la siguiente continúa la conversación: los paneles se quedan y el modelo recibe lo que pediste antes.
- **A mitad de los pasos de otra**, la nueva la interrumpe, como siempre, pero hereda lo que pediste y los paneles.
- La conversación guarda hasta 8 instrucciones, contando la de ahora. De las anteriores el modelo recibe los primeros 600 caracteres y su estado (atendida, interrumpida o sin completar); si se contradicen, manda la más reciente.
- **Empieza de cero** la instrucción que llega sin paneles en pantalla, la que sigue a ■ o a `detente`, la que cambia de pantalla (`pantalla 2, …`) y la primera tras cambiar de proveedor o de modelo. Empezar de cero quita los paneles que hubiera.
- **El permiso para observar no se hereda a ciegas.** Si entretanto el equipo se bloqueó o se suspendió, cambió la pantalla indicada o cambiaste de proveedor o de modelo, AirPilot vuelve a preguntar antes de seguir mirando. Lo mismo si el equipo se bloquea con la pregunta todavía en pantalla: esa respuesta no cuenta y pregunta otra vez.

AirPilot atiende una sola cosa a la vez: una instrucción que llega a mitad de un paso lo corta, no corre a la par. `solo guía` dicho a mitad de los pasos de una instrucción que se había sumado a una observación lo detiene todo, también la observación.

### Órdenes que Live resuelve sin consultar al modelo

Tres órdenes cortas, escritas o dictadas, se resuelven en el propio equipo: Live no captura la pantalla, no consulta al modelo y no gasta del tope de consumo. Contesta en su registro qué hizo.

| Dices | Qué hace |
| --- | --- |
| `detente`, `detén`, `para`, `alto`, `basta`, `cancela`, `no sigas`, `stop`, `cancel`, `halt` | Detiene la instrucción en marcha. Si no había ninguna, lo dice. Si AirPilot estaba observando, deja de mirar y quita sus paneles. Si había un dictado escuchando, lo corta, y la frase de un dictado pedido antes de detener ya no se envía. |
| `borra las marcas`, `limpia las anotaciones`, `quita los dibujos`, `clear the marks` | Borra lo que AirPilot dibujó sobre la pantalla: marcas y paneles. No toca ningún documento. |
| `solo guía`, `modo guía`, `guide only` | Pasa a **Solo guía**: desde ahí AirPilot indica y no toca nada. Si estaba ejecutando pasos, los detiene; si estaba observando, sigue observando, porque ahí ya no toca nada. |

- **Solo cuenta la frase entera.** `para el video` o `borra las marcas del documento` son instrucciones corrientes y van al modelo. Se admite cortesía alrededor (`por favor`, `oye`, `ya`, `gracias`, `please`).
- **Ninguna le da más alcance a AirPilot.** Las tres detienen, borran lo suyo o le quitan permiso para actuar. No existe una frase para volver a **Actuar**: eso se escoge a mano en el selector, para que un dictado mal entendido no le devuelva el ratón y el teclado.
- **`detente` y `borra las marcas` detienen la instrucción en marcha y cierran la conversación.** Escribir `borra las marcas` a mitad de una tarea también la corta; el botón ✕ de la ventana no, salvo que AirPilot esté observando: ahí también deja de mirar, porque seguir mirando volvería a escribir los paneles. `solo guía` solo corta una instrucción que esté ejecutando pasos.
- `pantalla N` (apartado anterior) también se resuelve sin consultar y se puede combinar: `pantalla 2, detente`.

La lista es corta a propósito y es un punto de partida. Con dictado real no se ha ensayado todavía (ver `docs/Verificacion.md`).

### Traza de cada instrucción

Al terminar cada instrucción, Live añade una línea a su registro con lo que pasó. Este ejemplo sale de una prueba simulada; los tiempos no son una medición:

> Traza: 2 consultas a claude-opus-5-5 (esfuerzo max, lo pedido), 2,4 s en el modelo (1,2 s y 1,2 s). 2 capturas y 2 miradas. El modelo pidió 3 acciones sobre el equipo: 1 enviada y 2 sin enviar; el ejecutor rechazó 1 (ventana activa: 1). 1 marca o espera. 1 permiso pedido, 1 concedido, 5,0 s de espera. Duración total: 7,8 s.

- **Qué cuenta**: las consultas y cuánto tardó cada una, las capturas y las miradas locales, las acciones que pidió el modelo y cuántas llegaron al equipo, las que rechazó el ejecutor y por cuál motivo, los permisos pedidos y cuánto se te esperó.
- **Qué no lleva**: nada de lo que escribiste, de lo que contestó el modelo, de lo que se tecleó ni de la pantalla. Son cuentas, duraciones y valores de listas cerradas. No se guarda en ningún archivo: queda en el registro de la ventana hasta que la cierras.
- **Cómo leerla**: el modelo y el esfuerzo son los que AirPilot pidió según tus ajustes, no una confirmación de lo que sirvió el proveedor. Las consultas son la cuenta propia de AirPilot, la misma del tope de consumo, no el gasto real de tu plan: AirPilot no conoce ese costo. «Sin enviar» incluye lo que AirPilot frenó antes de llegar al ejecutor (una zona que cambió, un permiso no concedido, una parada); el motivo de cada caso sale en su propio aviso del registro.
- Las órdenes que Live resuelve sin consultar no dejan traza: su aviso ya dice que no hubo consulta.

### Modelos locales

En el selector de proveedor, debajo de Claude y ChatGPT, hay tres programas que sirven un modelo de pesos abiertos en tu propio equipo: **Ollama** (puerto 11434), **LM Studio** (puerto 1234) y un **servidor compatible** en el puerto 8080. Solo se ha ejercitado con dobles y con un servidor de prueba: todavía no se ha usado con un programa ni con un modelo reales, ni en Windows (ver `docs/Verificacion.md`).

- **Tú abres el programa y escribes el modelo.** AirPilot no instala, no abre y no descarga nada. Elige primero el programa y escribe después, en la casilla «modelo», el nombre exacto tal como lo muestra ese programa; si no coincide, el aviso enumera los que hay.
- **Se queda en tu equipo, hasta donde AirPilot puede saberlo.** Las consultas van a `127.0.0.1` y a ese puerto, sin credenciales y sin seguir redirecciones. Un modelo que Ollama marca como servido desde la nube se rechaza, y AirPilot vuelve a mirarlo antes de cada captura. Por precaución, tampoco se usa ninguno que lleve «cloud» en el nombre; si es un modelo de tu equipo, basta con darle otro nombre en ese programa. Lo que AirPilot no puede comprobar es si el programa reenvía la consulta a otro sitio: eso depende de cómo lo tengas configurado.
- **Si el programa no responde, AirPilot se detiene y lo dice.** No reintenta y no consulta a Claude ni a ChatGPT en su lugar.
- **Antes de la primera captura comprueba que el modelo ve imágenes.** Si el programa no lo informa, le envía una imagen de prueba propia, de dos colores, que no sale de tu pantalla y no cuenta en el tope. Un modelo que no la describe con pocas palabras, en español o en inglés, no recibe capturas, y la prueba se repite en la instrucción siguiente. Es estricta a propósito: puede rechazar a un modelo que sí ve. Y es una prueba de mínimos: no demuestra que el modelo lea bien una pantalla, ni lo distingue de uno que acierte los dos colores sin ver.
- **Solo guía.** Con un modelo local AirPilot explica, dibuja marcas y escribe paneles, pero no mueve el ratón ni escribe en tus programas, aunque el modo guardado sea «Actuar». La ventana muestra el modo bloqueado.
- **Las marcas pueden caer lejos de lo que señalan.** Dónde apunta cada modelo local no está medido en AirPilot, y la primera marca de cada modelo lo avisa. Si las posiciones de una respuesta no llegan en la escala que AirPilot pide, o el nombre del modelo es de una familia que señala en píxeles (Qwen2.5-VL, UI-TARS), no se dibuja ninguna marca de esa respuesta, AirPilot te lo dice y queda el texto. Una marca que llega sin posición tampoco se dibuja. En la traza, esas marcas siguen contando como pedidas por el modelo.
- **Su propio tope.** Las consultas locales se cuentan aparte de las de tu suscripción, con los mismos límites por hora y por día.
- **Si cambias de proveedor o de modelo a mitad, la instrucción termina.** No envía más capturas al de antes ni envía tu pantalla al nuevo: repite la instrucción para hacerla con el que elegiste. Lo que todavía esperaba turno tampoco pasa a otro: AirPilot no lo envía y te lo dice. Si una respuesta ya estaba pedida cuando cambiaste, AirPilot te enseña su texto y lo que dibuja antes de la primera acción que pida (con un modelo local, que solo guía, enseña todo lo que dibuja), pero no hace ninguna, no te pide permiso por ellas y no envía otra captura. Vale entre dos proveedores o modelos cualesquiera, también entre Claude y ChatGPT. Cada instrucción va a lo que la ventana mostraba al enviarla o, si la dictaste, al empezar a dictar. Si eso no es lo que está en uso, no se envía: queda en la casilla para que la revises.

### Frenos de Live

- **Parada desde cualquier ventana**: mientras AirPilot trabaja, **Esc** lo detiene aunque el foco esté en otra aplicación. La acción que ya empezó termina (para no dejar una tecla o un botón del ratón a medias) y no se ejecuta ninguna más. Si Windows no le entrega la tecla Esc a AirPilot, Live se niega a actuar y lo dice; en ese caso solo queda disponible **Solo guía**.
- **Permiso antes de lo delicado**: AirPilot pregunta en su ventana y sobre la pantalla antes de pulsar atajos del sistema (cualquiera con la tecla Windows, `ctrl+esc`, `ctrl+shift+esc`, `alt+space`), cerrar (`alt+f4`, `ctrl+w`, `ctrl+f4`, `ctrl+shift+w`, `ctrl+q`), borrar (`delete`), pulsar Enter después de escribir o de pegar, escribir un texto de varias líneas, o ejecutar cualquier acción que el modelo marque como delicada. **F8** permite; si no contestas en 16 segundos, no se hace. Esc y F8 solas quedan reservadas para ti: el modelo no puede pulsarlas.
- **Tú tienes prioridad**: si mueves el ratón mientras AirPilot actúa, se detiene y pregunta antes de seguir.
- **La misma ventana que vio**: antes de cada captura AirPilot anota cuál es la ventana activa y, justo antes de cada clic, tecla o texto, comprueba que siga siendo esa. Si cambió (abriste otra, saltó un aviso, o la acción anterior abrió o cerró una ventana), no hace esa acción ni las que quedaban del paso: vuelve a capturar y decide de nuevo con lo que hay delante. Mientras la ventana activa sea la de AirPilot no envía texto ni teclas, porque caerían en su propia caja; los clics y los atajos con la tecla Windows sí pasan. Si Windows no dice cuál es la ventana activa, no actúa. Si pasa dos pasos seguidos sin poder hacer nada por esto, se detiene y lo explica. De cada ventana solo usa un identificador interno y su número de proceso, en memoria: no lee el título ni el contenido, no guarda nada y no se lo envía al modelo.
- **Nunca toca sus propias ventanas**: antes de cada clic o giro de rueda AirPilot pregunta a Windows qué ventana hay bajo ese punto. Si es la ventana de AirPilot Live o su pregunta de permiso, no lo hace: el modelo no puede pulsar los controles de AirPilot ni concederse un permiso. Si Windows no dice qué hay bajo el punto, tampoco lo toca.
- **Lugares delicados y datos secretos**: si un clic caería en una consola, una herramienta de administración de Windows, un gestor de contraseñas, una aplicación o página de banco, pagos o inversiones, una pantalla de inicio de sesión o un programa que Windows no supo nombrar, o si el texto o las teclas irían a una de esas ventanas, AirPilot pregunta primero y cada acción pide su propio permiso. También pregunta antes de escribir algo que parece un dato secreto (una clave de API, un token, una contraseña con su etiqueta, un número de tarjeta); en la pregunta solo se ven los cuatro primeros caracteres. El modelo no puede rebajar esta revisión. Para decidirlo AirPilot lee el nombre del programa y el título de la ventana solo en memoria: no los guarda y al resto de AirPilot solo llega la categoría.
- **Mira otra vez antes de cada clic**: el modelo decide con una captura que puede tener varios segundos. Justo antes de hacer clic, y después de cualquier espera por permiso o por ritmo, AirPilot vuelve a mirar esa pantalla y compara la zona del punto con lo que vio el modelo. Si cambió, no hace ese clic ni lo que seguía: vuelve a capturar y decide de nuevo. Si el mismo clic sobre la misma ventana activa vuelve a encontrar movimiento en el paso siguiente, como en un video, puedes autorizarlo con F8. Cambiar de punto, botón o número de clics inicia una evaluación nueva. Si la imagen cambia de tamaño mientras espera el permiso o deja de ser comparable, se detiene sin hacer clic.
- **Dice lo que vio después de cada acción**: tras cada acción AirPilot mira la pantalla una vez más. Un cambio visual se comunica como resultado sin confirmar. Si la zona quedó igual o no se pudo observar el efecto del clic, Live pregunta antes de repetirlo en un paso posterior de la misma instrucción sobre la misma ventana activa, punto y botón. Si después de enviar una acción faltan imágenes o estas no se pueden comparar, te avisa y evita marcar la tarea como «Listo». Revisa el resultado antes de repetirla. Si el modelo contesta en palabras en vez de seguir el formato acordado, te muestra lo que dijo y deja la tarea en «Revisar». Esa respuesta no ejecuta acciones. Conviene revisar los pasos anteriores antes de repetir la instrucción. Un texto con un objeto de acción incrustado se descarta.
- **Fuera de sus propias capturas**: AirPilot le pide a Windows que no incluya la capa ni la ventana de Live en las capturas de pantalla y comprueba si Windows lo aplicó. Si lo confirma, el modelo no ve la ventana de AirPilot y la capa ya no parpadea al capturar. Si no lo confirma (por ejemplo, en un Windows 10 anterior a la versión 2004), AirPilot retira la petición, esconde la capa en cada captura como antes y te lo dice una vez. Mientras esté activo, las ventanas de AirPilot tampoco salen en grabaciones, capturas ni al compartir pantalla; se apaga poniendo `"shield": false` en `live-config.json` (todavía no tiene interruptor en la ventana).
- **Ventanas cerradas a lo ajeno**: la ventana de Live y la capa muestran solo su propia página. No abren otras ventanas, no navegan a otra dirección y no reciben permisos web; su política de contenido solo admite el guion y los estilos de AirPilot y, en la ventana, además la captura que le llega como datos. Las órdenes de Live solo se atienden cuando las envía la ventana de Live. El corrector ortográfico queda apagado en las dos, y la aplicación instalada no lleva el menú por defecto de Electron ni sus atajos (recargar, herramientas de desarrollo, pantalla completa, zoom). El dictado no cambia: lo hace Windows desde un programa aparte, no la página. Estas guardas todavía no han corrido dentro de Electron ni en Windows.
- **Ritmo visible**: una acción a la vez, con una pausa de 150, 400 o 1000 ms y una marca ámbar en el punto donde va a actuar.
- **Solo guía**: en este modo AirPilot no toca el ratón ni el teclado; solo explica y dibuja sobre la pantalla. Si lo eliges en el selector mientras una instrucción está actuando, la siguiente acción que pida el modelo no se hace: AirPilot lo dice y termina la instrucción ahí, sin pedirte permiso por ella. Manda lo que diga el selector en el momento de cada acción: si vuelves a «Actuar» antes de que el modelo pida tocar algo, la instrucción sigue actuando. La acción que ya había empezado no se deshace.
- **Tope de consumo**: AirPilot cuenta las consultas que envía (40 por hora y 200 por día de fábrica, ajustables). Al llegar a la mitad del tope diario pregunta una vez; al llegar al tope se detiene. Es el conteo propio de AirPilot, no la cuota real de tu plan.

Da los permisos con **F8** siempre que puedas: el botón «Permitir» deja activa la ventana de AirPilot y, si lo permitido era texto o teclas, AirPilot no las envía y vuelve a mirar la pantalla.

Las miradas que AirPilot toma para comparar se quedan en la memoria del equipo: no se guardan ni se envían al modelo. Cada clic cuesta ahora dos capturas locales más (antes y después) y cada tecla o texto, una.

Lo que estos frenos no cubren todavía: de un clic se sabe en qué ventana cae, pero no qué hace el botón (eso sigue dependiendo de que el modelo lo marque como delicado); los lugares delicados se reconocen por el nombre del programa y por palabras del título de la ventana, así que una página de banco con un título que no lo diga, o la terminal integrada de un editor, no se detectan; la segunda mirada no cubre el teclado, y sus umbrales son un punto de partida sin medir; la prioridad del usuario se detecta por el ratón y entre una acción y la siguiente, no por el teclado (AirPilot ya marca como propia la entrada que inyecta, pero el vigilante que la distinguiría de la tuya no está construido); la comprobación de la ventana activa es por ventana y no por campo (dentro de la misma ventana el cursor de texto puede estar en otro cuadro) y cada cambio de ventana cuesta una captura y una consulta más; cuando escribes la instrucción en la ventana de Live, esa es la ventana activa al empezar, así que el modelo tiene que hacer clic en la ventana de destino antes de teclear; y nada de esto se ha probado todavía con la aplicación corriendo en Windows (ver `docs/Verificacion.md`).

## Qué hace

- **Anotar pantalla**: capa transparente sobre las aplicaciones; texto, flecha, marco, lápiz y barra flotante; se confirma con **F8** en el monitor elegido.
- **Tareas**: 1 a 8 pasos por orden, con pausa, edición de pendientes y omisión.
- **Control**: abre Bloc de notas, Calculadora o Paint; escribe texto, clic y desplazamiento sobre destinos admitidos, siempre con confirmación.
- **Guía IA**: preguntas y fotogramas aprobados con **ChatGPT (Codex)** o **Claude (Claude Code)** usando tu suscripción (sin API key), o con un servicio local (Ollama 11434, compatible 1234/8080).
- **Tablero**: notas, imágenes, archivos MD/TXT/PNG/JPG/WebP/OBJ/GLB y gestos de ratón/manos.
- **Voz**: dictado con Windows + H o micrófono tras aviso.
- **Detener** o doble Esc cierra sensores, capas y órdenes pendientes.

La guía se apoya en las sesiones locales de Codex y Claude Code (`codex login status`, `claude auth status --json`); AirPilot no lee credenciales ni guarda tokens. En Codex se usa el modelo predeterminado del cliente (el catálogo depende de tu cuenta). Consulta [docs/Suscripciones.md](docs/Suscripciones.md).

## Instalar y usar

1. Ejecuta **AirPilot-Setup-2.1.0.exe** y sigue el asistente (instalación por usuario, sin administrador).
2. Abre **AirPilot** y elige Live o Clásico. Los siguientes pasos describen el tablero de Clásico.
3. Pulsa **Cuentas IA** para elegir ChatGPT (Codex) o Claude (Claude Code); revisa la sesión y guarda.
4. Para salir pulsa el botón de encendido de la barra (o cierra la ventana; el servidor se apaga tras unos minutos sin actividad).

El ejecutable `AirPilot.exe` inicia el backend incluido (`resources\backend`, Python embebido con Tk) y abre la interfaz; incluye `resources\AirPilotRTC.dll` (componente AirPilotRTC 1.0.0).

### Banco de prueba de Live

Para comprobar en un equipo que las piezas de Live que hablan con Windows hacen y rechazan lo que deben, sin tocar ninguna aplicación tuya, hay un banco de prueba. Abre dos ventanas pequeñas y propias en el centro de la pantalla principal y, durante medio minuto, hace clic y escribe solo dentro de ellas: comprueba la ventana activa, el clic, el texto con acentos, un atajo, la rueda, la revisión de una ventana delicada, la exclusión de capturas y, sobre todo, que un clic o un texto decididos antes de que apareciera otra ventana en el mismo sitio no se envían.

```powershell
python -B -m desktop.live_bench          # solo enseña el plan; no abre ni toca nada
python -B -m desktop.live_bench --run    # lo ejecuta y escribe el informe
```

Mientras corre no toques el ratón ni el teclado; Esc sobre una de sus ventanas lo corta. No captura la pantalla ni consulta ningún modelo. Todavía no se ha ejecutado en ningún equipo y no cubre lo que vive en la aplicación (captura, F8, Esc, capa); el detalle está en `docs/Verificacion.md`.

## Estructura del repositorio

| Archivo | Función |
| --- | --- |
| `airpilot.py` | Servidor local original (127.0.0.1, puerto aleatorio, token por sesión) y apertura de la ventana de app. |
| `desktop/` | Módulos originales: `native.py` (Win32), `layer.py`, `layer_host.py`, `overlay.py` (capa Tk), `brain.py`, `subscriptions.py`, `hands.py`. |
| `ui/` | Interfaz original (`index.html`, `app.mjs`, `board.mjs`, `tasks.mjs`, `layer.mjs`, `gesture.mjs`, `mesh.mjs`, `logic.mjs`, `desk.css`). |
| `main.js`, `lib/updates.js` | Actualización por usuario y envoltorio Electron: inicia `airpilot.py` con el Python embebido, registra AirPilotRTC y cierra el backend al salir. |
| `lib/rtc.js`, `native/airpilotrtc/`, `scripts/build-rtc.cmd` | Componente nativo AirPilotRTC 1.0.0. |
| `scripts/build-backend.py` | Prepara `build/runtime/python` (Python embebido + Tk) para el instalador. |
| `tests/` | 72 pruebas Python originales + pruebas JS de tablero, tareas y RTC. |
| `lib/live_panels.js` | Paneles de Live: las reglas de lo que el modelo puede dejar escrito sobre la pantalla (nombre, texto limpio y recortado, hasta 4, posición propia o debajo de otro) y el tablero que los guarda mientras dura la conversación. |
| `lib/live_watch.js` | Observación continua de Live: cada cuánto mira, cuándo vuelve a pedir permiso y qué dice la tarjeta que lo pide. Quien mira y consulta es el bucle (`lib/live_loop.js`). |
| `lib/live_local.js` | Modelos locales de Live: las tres direcciones fijas de `127.0.0.1`, la comprobación del modelo antes de enviarle una captura y qué posiciones de su respuesta se pueden dibujar. No abre programas ni descarga modelos. |
| `lib/live_orders.js` | Órdenes que Live resuelve sin consultar al modelo: `detente`, `borra las marcas` y `solo guía`. Solo decide si un texto es una de ellas. |
| `lib/live_trace.js` | Traza de cada instrucción de Live: consultas, segundos, acciones enviadas y sin enviar, permisos. Solo cuentas y duraciones; nada de contenido y nada en disco. |
| `lib/live_guard.js` | Guardas de las ventanas de Live: sellan una ventana para que no abra otras ni navegue, niegan los permisos web y dejan pasar una orden solo si la envía la ventana de Live. No importa Electron: recibe las ventanas ya creadas. |
| `overlay_renderer.js` | Guion de la capa de Live (`overlay.html`): dibuja las marcas, los paneles y la pregunta de permiso. Está en su propio archivo para que la política de contenido de la capa no tenga que admitir guiones escritos dentro de la página. |
| `scripts/check-claims.mjs` | Contrasta este README y `docs/Verificacion.md` con el repositorio: archivos nombrados, comando de pruebas, afirmaciones sin respaldo y, con `npm run check:claims`, cifras de pruebas. |

### Compilar el instalador

```powershell
npm ci
node scripts/build-rtc.mjs      # compila build/AirPilotRTC.dll (Visual Studio Build Tools)
python scripts/build-backend.py # prepara build/runtime/python (Python embebido + Tk)
npm run dist -- --publish never # release/AirPilot-Setup-2.1.0.exe
npm start                       # desarrollo (usa el Python del sistema)
python -B -m unittest discover -s tests
npm run test:node
npm run check:claims             # contrasta las cifras de los documentos con las pruebas que hay
```

## Prototipo y archivos de referencia

`AirPilot-Demo.html`, `Probar.cmd`, `offline_demo.py`, `Iniciar.cmd` y `CLAUDE.md` pertenecen al prototipo 0.3 y se conservan como referencia y para las pruebas; la app instalada no los usa ni abre ningún modo demo.
