# Verificación técnica · AirPilot 0.3

## Estado al 16 de diciembre de 2026

Se ejecutaron **100 pruebas automatizadas en modo aislado**, 72 con Python y 28 con Node. Pasaron las 100. Se revisó también la interfaz en un navegador con datos ficticios. Ningún resultado constituye una prueba con cámara física, micrófono, captura de escritorio, una instancia real de Ollama, una cuenta conectada a un modelo o una ventana de producción.

### Cómo repetir la comprobación sin dispositivos

Desde una terminal en la carpeta del proyecto, con Python 3.10 o superior y Node 20 o superior para las pruebas de JavaScript, ejecuta los comandos siguientes.

```powershell
python -B -m unittest discover -v -s tests
node --test --test-reporter=spec tests/board.test.mjs tests/tasks.test.mjs
```

Si editas la interfaz, vuelve a generar el archivo portátil con `python -B offline_demo.py` antes de probar. La prueba de reproducibilidad compara el archivo con el resultado de ensamblar los módulos. Node es necesario únicamente para ejecutar las pruebas de JavaScript. La aplicación usa módulos ES en el navegador. Las pruebas no requieren instalar paquetes. En un equipo sin Windows, el caso específico de edición Win32 se omite.

| Grupo | Cobertura | Evidencia y límite |
| --- | --- | --- |
| Servidor de sesión | 12 casos | Loopback, recursos estáticos, origen, host, sesión, formato, tamaño, aprobación, repetición, bloqueo durante una tarea, cancelación, argumentos y destinos permitidos. Acciones de aplicaciones simuladas. |
| IA local | 7 casos | Lista de modelos, solicitudes inválidas, respuesta no conforme, tiempo de espera, error 429, cancelación y separación entre texto y órdenes. Transporte simulado. |
| Caché de manos | 2 casos | Paquete de ensayo, integridad, corrupción local y rechazo de otra procedencia. No se descargó ni ejecutó MediaPipe. |
| Edición de prueba | 1 caso | Un control EDIT oculto del propio proceso recibió texto Unicode. La identidad y el foco fueron simulados. La prueba rechazó reemplazar una selección existente. |
| Modo demostración | 2 casos | Denegación en el servidor y cabeceras de permisos para los tres sensores. |
| Tablero | 14 casos | Intenciones, límites, OBJ y GLB, malla de muestra y gestos con coordenadas sintéticas. |
| Capa nativa simulada | 16 casos | Proyección, límites, coordenadas negativas, cancelación, historial, estilos de paso de clics y ciclo de vida del proceso. Se sustituyeron las funciones Win32 de la capa por dobles de prueba. |
| Adaptadores de IA | 5 casos | Proveedores locales simulados, imágenes, historial de texto y bloqueo de destinos no admitidos. |
| Cuentas personales | 25 casos | Procesos ficticios para Codex y Claude Code. Estado sin datos personales, permisos, elección de modelo y plan, aislamiento de claves, consentimiento por imagen, datos no válidos, bloqueo de reenvío, salida parcial, cuota, tiempo, cancelación y eliminación del JPEG de ensayo. |
| HTML portátil | 2 casos | Integridad del HTML, huella del script incorporado y exclusión de adaptadores de red y dispositivos. |
| Tareas y capa de navegador | 14 casos | Edición y pausa, acciones no permitidas, cancelación tardía, formas, deshacer, zoom, giro y liberación del ratón. |
| Revisión manual | Adicional | Se comprobó en navegador el tablero, la nota por texto, ocultar y reunir, el rechazo de una orden no admitida, la confirmación previa, la parada, el giro 3D, la entrada de voz ficticia y el marcador de la pantalla de ejemplo. En la versión 0.2 se mantuvieron tres marcas al cambiar del editor ficticio al bloc y se comprobó que el campo de abajo seguía aceptando texto. Se probó una pausa tras el primer paso de cuatro, se sustituyeron los tres restantes por una nota y se creó una sola vez. En 0.3 se ensayó Codex con imagen ficticia y marcador, Claude sin imagen y el cambio Fable/Opus. Se canceló y reabrió el formulario, se confirmó que ambas casillas empezaban vacías y se verificó que el contexto de Codex no aparecía al cambiar a Claude. |

## AirPilot Live · frenos y dictado (19 de diciembre de 2026)

Rama de trabajo sobre `main` (`7c68544`). AirPilot Live no tenía pruebas. Este cambio separa su lógica en módulos sin Electron (`lib/live_policy.js`, `lib/live_budget.js`, `lib/live_loop.js`, `lib/live_confirm.js`, `lib/live_config.js`, `lib/voice.js`) y deja `live_main.js` como cableado.

```powershell
npm run test:node
python -B -m unittest discover -s tests
```

Resultado en un contenedor Linux con Node 22 y Python 3.13: **177 pruebas de JavaScript** (29 anteriores y 148 nuevas) y **72 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo nuevo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de acciones | 28 | Teclas del sistema, cerrar, borrar, Enter después de escribir o pegar, texto de varias líneas, marca del modelo, Esc y F8 reservadas, modo Solo guía y límites de tamaño. Lógica pura. |
| Tope de consumo | 14 | Ventanas de una hora y de un día, mitad del tope, límites inválidos y archivo dañado. Reloj y archivo simulados. |
| Bucle de Live | 41 | Una acción por llamada al ejecutor, corte al detener, pausa al mover el ratón, permiso concedido, negado y vencido, tope, modo guía, respuestas inválidas y tardías. Modelo, captura, ratón y ejecutor simulados. |
| Permiso con F8 | 10 | Una pregunta a la vez, vencimiento, cancelación, F8 ocupada y respuestas viejas. Teclas y relojes simulados. |
| Ajustes | 7 | Valores inválidos conservan el anterior; topes parciales. |
| Dictado | 24 | Argumentos del guion, lectura de cada respuesta (frase, frase dudosa, silenciado, sin micrófono, sin reconocedor, sin señal, salida rota) y avisos. No ejecuta PowerShell. |
| Cableado del proceso principal | 16 | `live_main.js` cargado con un Electron, un cliente de IA y un PowerShell ficticios: Esc global, F8, tope, permiso y dictado. El ejecutor es un sustituto que solo anota lo que recibe. |
| Contrato de páginas | 8 | Cada elemento, función y canal que usa una parte existe en la otra; el texto del modelo nunca se escribe como HTML. Lee archivos; no abre un navegador. |

Además se abrieron `live.html` y `overlay.html` en Chromium con un puente ficticio (36 comprobaciones con un guion aparte que no forma parte del repositorio): ajustes, medidor, aviso del micrófono, pregunta de permiso con texto hostil mostrado como texto, y la marca de destino.

**Comprobado en Windows.** Solo la lectura previa del dictado (`scripts/listen.ps1 -Check`), en Windows 10 con PowerShell 5.1: compila su lector de audio, devuelve el nombre, el silencio y el volumen del micrófono predeterminado y la lista de reconocedores, sin abrir el micrófono. En el equipo de prueba solo existe el reconocedor `en-US`, así que el dictado en español responde «falta el reconocedor» hasta que se instale uno.

**Sin comprobar.** La aplicación Electron real, el registro de Esc y F8 como teclas globales, la capa con la pregunta sobre aplicaciones reales, el ejecutor de acciones en Windows con el ritmo nuevo, el dictado con micrófono (en cualquier idioma), la detección de «sin señal» y cualquier consulta a un modelo. Todo eso necesita autorización y una corrida en Windows.

## AirPilot Live · varias pantallas, rueda y DPI (20 de diciembre de 2026)

Mismo punto de partida y misma rama. Tres fallos reproducidos primero con una prueba y corregidos después:

1. **Solo la pantalla principal.** Live capturaba la principal en cada paso y el ejecutor recibía coordenadas de esa pantalla, hubiera las que hubiera. Ahora la regla está en `lib/live_screens.js` (sin Electron): con una pantalla no se pregunta nada; con varias vale solo la que indicó la persona y solo mientras la disposición siga igual. Un tamaño, una forma o un puesto en una lista no se aceptan como identidad. Si falta la indicación o las pantallas cambiaron, Live pregunta (puntero y F8, la orden `pantalla N` o el selector de la ventana) y, sin respuesta, no captura, no consulta y no gasta del tope. La capa se mueve a la pantalla elegida, la captura se reconoce por su identificador y no por su orden, y cada punto del modelo se convierte a píxeles físicos de esa pantalla, con orígenes negativos incluidos. El último valor de la escala del modelo (1000) cae ahora en el último píxel de la pantalla y no en el primero de la vecina.
2. **Contrato de la rueda.** El aviso al modelo decía «120 = una muesca», JavaScript recortaba a ±30 y Python multiplicaba según el tamaño del número. Ahora hay una sola definición: `dy` son muescas, positivo sube, entero entre −10 y 10. JavaScript redondea y recorta a ese rango lo que diga el modelo y descarta lo que no sea un número; el ejecutor multiplica por 120 una vez y rechaza cualquier valor fuera del contrato. Las dos suites leen los mismos casos de `tests/live-contract.json`.
3. **Ejecutor sin DPI declarado.** `desktop/live_actions.py` usaba coordenadas sin declarar su modo de DPI. Ahora lo declara al empezar, lee de vuelta que Windows lo aplicó y, si no puede confirmarlo, se niega a mover el ratón o la rueda. Además comprueba que la pantalla recibida coincide con un monitor conectado y solo con uno (±2 px), valida el lote completo antes de la primera acción, rechaza puntos fuera de esa pantalla, confirma con una lectura que el puntero quedó donde se pidió antes de hacer clic y no usa la rueda si el puntero está en otra pantalla. Lee la entrada como UTF-8 y responde en ASCII para no depender de la página de códigos de la consola.

La regla de identidad es la misma del apartado de monitores de AirPilot Clásico, que sigue en una rama aparte sin fusionar. Aquí se reescribió para Live en vez de copiar esos archivos; cuando ambas ramas estén en `main`, el ejecutor puede usar la lectura de monitores común.

Resultado en el mismo contenedor Linux (Node 22, Python 3.13): **234 pruebas de JavaScript** (177 anteriores y 57 nuevas) y **100 de Python** (72 anteriores y 28 nuevas; 1 omitida a propósito fuera de Windows). Pasaron todas. Los escritorios de las pruebas son ficticios y ninguno reproduce un equipo real.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Pantallas de Live (nuevo) | 18 | Numeración por filas, disposición con escala, indicación válida y vencida, dos pantallas iguales, pantalla bajo el puntero, captura reconocida por identificador, órdenes `pantalla N`, `pantalla principal` y `screen N`, y datos dudosos que dejan la lista vacía. Lógica pura. |
| Reglas de acciones | 31 (antes 28) | Casos compartidos de la rueda y del punto, orígenes negativos y el último píxel. |
| Bucle de Live | 62 (antes 41) | Pregunta de pantalla concedida, negada y vencida sin captura ni consumo; orden `pantalla N` sola y con instrucción; número inexistente; capa que no llega a la pantalla; cambio de pantallas entre pasos y mientras se espera un permiso; el ejecutor recibe la pantalla capturada. Pantallas, capa, captura y ejecutor simulados. |
| Permiso con F8 | 11 (antes 10) | La pregunta de pantalla usa el mismo mecanismo y el mismo vencimiento. |
| Ajustes | 8 (antes 7) | La pantalla indicada se guarda solo si es válida y se puede borrar. |
| Cableado del proceso principal | 26 (antes 16) | Electron ficticio con varias pantallas: la capa se mueve y se verifica, la captura se elige por identificador y, si no se puede, no se envía imagen; el ejecutor recibe el rectángulo físico; la elección se guarda; los cambios de pantallas se avisan a la ventana. |
| Contrato de páginas | 11 (antes 8) | Selector de pantalla, su canal y la pregunta de pantalla en la ventana y en la capa. |
| Ejecutor de acciones (nuevo, Python) | 28 | Escritorio simulado sin llamadas a Windows: DPI declarado antes de todo y verificado, negativa sin DPI confirmado, casos compartidos del punto y de la rueda, puntos en la pantalla vecina, lote validado antes de actuar, pantalla ausente o ambigua, puntero que no quedó en su sitio, rueda con el puntero en otra pantalla, combinaciones de teclas, esperas con tope y entrada UTF-8 bajo otra página de códigos. |

Además se alteró el código a propósito para comprobar que las pruebas lo detectan: 30 de 31 alteraciones hicieron fallar alguna prueba; la restante era equivalente (la regla que quitaba ya quedaba cubierta por otra). Y se abrieron `live.html` y `overlay.html` en Chromium con un puente ficticio (20 comprobaciones con un guion aparte que no forma parte del repositorio): el selector oculto con una pantalla y visible con varias, la orden que envía al escoger, y la pregunta de pantalla en la ventana y en la capa.

**Sin comprobar en Windows (todo lo nativo de este cambio).** Las pantallas que informa Electron y su conversión a píxeles físicos, sobre todo con escalas distintas por monitor; que la ventana de la capa, transparente y de tamaño fijo, acepte moverse a otra pantalla; que el identificador de cada captura coincida con el de su pantalla; las llamadas de DPI y la lectura de monitores del ejecutor; la colocación del puntero y los clics en pantallas con coordenadas negativas; el efecto real de una muesca de rueda en cada aplicación; y la codificación de la entrada y la salida entre Electron y Python. Las llamadas a Electron y a Win32 se escribieron sin consultar documentación externa nueva y ninguna se ha ejecutado. Todo eso necesita autorización y una corrida en Windows con más de un monitor.

## AirPilot Live · la ventana activa antes de actuar (21 de diciembre de 2026)

Rama de trabajo sobre el cambio anterior (`bf7dc0d`), que todavía no está en `main`. Fallo reproducido primero con pruebas: el ejecutor de Live nunca miraba cuál era la ventana activa. El texto y las teclas van a la ventana que esté activa en ese instante, que puede no ser la de la captura: la persona cambió de ventana, saltó un aviso, una acción anterior del mismo paso abrió o cerró una ventana, o la activa es la propia ventana de Live porque la instrucción se escribió allí o se pulsó «Permitir».

La regla, repartida en tres sitios:

1. **Ejecutor (`desktop/live_actions.py`).** Una consulta `{"probe": true}` nombra la ventana activa con un texto opaco, `identificador:proceso`, sin título ni contenido. Cada lote que toca el ratón o el teclado debe traer en `expect` el nombre que había al capturar; sin él no se hace nada. Justo antes de cada acción se vuelve a leer la ventana activa (hasta tres lecturas, porque Windows puede no tener ninguna un instante): si no se sabe o ya no es la esperada, esa acción y las que siguen no se ejecutan y la respuesta lleva el código `focus` y cuántas sí se hicieron. Si la activa pertenece al proceso de AirPilot (`own`), los clics, el movimiento, la rueda y los atajos con la tecla Windows pasan, y el texto y las demás teclas se rechazan con el código `self`. Entre dos acciones del mismo lote y al final espera 0,1 s antes de leer; la respuesta dice qué ventana quedó activa.
2. **Bucle (`lib/live_loop.js`).** En modo Actuar lee la ventana activa antes de cada captura, nunca después; si no la obtiene, no captura, no consulta y no gasta. Le pasa ese nombre al ejecutor con cada acción y no lo actualiza dentro del paso. Si el ejecutor se niega, o si tras una acción queda activa otra ventana y aún quedaban acciones, descarta el resto del paso (no llega ni a pedir permiso), se lo cuenta al modelo y vuelve a capturar; un «terminé» del modelo no vale con acciones descartadas. Dos pasos seguidos sin ninguna acción hecha por este motivo terminan la instrucción con una explicación. En «Solo guía» no se consulta nada. El aviso al modelo explica la regla y le pide terminar el paso cuando un clic vaya a activar otra ventana.
3. **Cableado (`live_main.js`).** Solo enlaza la consulta y añade `expect` y el número de su propio proceso al lote.

Se descartó seguir el lote cuando el cambio de ventana lo causó la propia acción de AirPilot: depende de tiempos que no se pueden medir aquí y dejaría teclear en una ventana que el modelo no vio.

Resultado en el mismo contenedor Linux (Node 22, Python 3.13): **254 pruebas de JavaScript** (234 anteriores y 20 nuevas) y **116 de Python** (100 anteriores y 16 nuevas; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Ejecutor de acciones (Python) | 44 (antes 28) | Ventana activa simulada: consulta sola, lote sin `expect`, otra ventana y mismo identificador con otro proceso, ventana desconocida tras tres lecturas, lectura que acierta a la segunda, teclado nunca a la ventana de AirPilot, atajos con la tecla Windows y puntero que sí pasan, lote de varias líneas que se corta donde cambió, orden de pausas y lecturas, respuesta con la ventana final y lectura con las dos llamadas de Win32 inyectadas. Ninguna llamada real a Windows. |
| Bucle de Live | 79 (antes 62) | Orden de lectura, captura y acción; corte tras una acción que cambia de ventana y sin pedir permisos de lo descartado; negativas `focus` y `self` que no son errores; texto a medias; aviso de F8 solo para la acción recién permitida; tope de dos pasos perdidos y su reinicio; fin de pasos con acciones sin hacer; sin lectura no hay captura ni consumo; Solo guía sin consulta; parada durante la lectura; texto del aviso al modelo. Modelo, captura y ejecutor simulados. |
| Cableado del proceso principal | 29 (antes 26) | Electron ficticio y un ejecutor sustituto que anota lo que recibe: primero la consulta y después el lote con `expect` y el proceso propio; si la consulta falla no hay captura ni consulta al modelo; Solo guía no llama al ejecutor. |

Además se alteró el código a propósito: en la primera pasada 41 de 45 alteraciones hicieron fallar alguna prueba. Las cuatro restantes llevaron a añadir tres pruebas y a quitar una comprobación que nada usaba; en la pasada final las 44 alteraciones restantes se detectaron.

**Costes y límites conocidos.** Cada cambio de ventana a mitad de un paso cuesta una captura y una consulta más. Una instrucción escrita en la ventana de Live empieza con esa ventana activa, así que el modelo debe hacer clic en la ventana de destino antes de teclear; evitarlo requiere que el panel de Live no tome la activación o la devuelva, y eso solo se puede decidir probando en Windows. El botón «Permitir» también deja activa la ventana de Live; F8 no debería (sin comprobar). La comprobación es por ventana, no por campo de texto. No distingue una ventana con privilegios elevados, que puede ignorar la entrada simulada. La pausa de 0,1 s es un valor inicial sin medir.

**Sin comprobar en Windows (todo lo nativo de este cambio).** `GetForegroundWindow` y `GetWindowThreadProcessId` llamadas desde Python, y que el nombre resultante sea estable entre dos procesos del ejecutor; que las ventanas de Electron pertenezcan al proceso cuyo número se envía como `own`; que un clic simulado active la ventana de destino cuando la activa es la de Live; que F8 global no cambie la ventana activa; si 0,1 s basta para que Windows termine de cambiar de ventana; y el tiempo que añade una consulta más por paso. Estas llamadas se escribieron sin consultar documentación externa nueva y ninguna se ha ejecutado. Todo eso necesita autorización y una corrida en Windows.

## AirPilot Live · frenos tomados de la revisión de Hover (21 de diciembre de 2026)

Rama de trabajo sobre el cambio anterior (`107922f`), que todavía no está en `main`. Hover es otra réplica de Skydive, de código abierto (MIT), que se leyó como referencia de diseño: de ahí salió la lista de ajustes, pero el código es propio, en Python y JavaScript, y no se copió nada. Su propio autor declara sin verificar su versión de Windows, así que tampoco sirve de prueba. Cada ajuste se reprodujo primero con una prueba que fallaba.

1. **Ventana bajo el punto (`desktop/live_actions.py`).** La comprobación de la ventana activa dejaba pasar el puntero aunque el punto cayera sobre la ventana de Live o su pregunta de permiso. Ahora, antes de cada clic y de cada giro de rueda, el ejecutor pregunta qué ventana de primer nivel hay bajo el punto: si pertenece al proceso de AirPilot responde con el código `own` y no toca nada; si Windows no lo dice, tampoco. Un clic sobre la ventana de otro programa sigue permitido, porque así es como Live cambia de ventana. No se adoptó la regla literal de Hover (que el punto caiga en la ventana esperada) porque en Windows los menús y los desplegables son ventanas propias.
2. **Lugares delicados y datos secretos (`desktop/live_places.py`, `lib/live_policy.js`).** El ejecutor clasifica la ventana donde caería la entrada (la del punto para un clic, la activa para texto y teclas) en consola, sistema, gestor de contraseñas, dinero, inicio de sesión o desconocida, por el nombre del programa y por palabras enteras del título, en español y en inglés. Si es delicada no actúa y responde `review` con la categoría; el bucle pide permiso con F8 y, solo con ese permiso, reenvía la acción una vez. Un programa sin nombre se trata como delicado. Aparte, las reglas locales piden permiso antes de escribir un texto con forma de secreto y lo enmascaran en la pregunta y en el historial que ve el modelo. El título y el programa se leen en memoria y solo sale la categoría.
3. **Segunda mirada antes de cada clic (`lib/live_fresh.js`, `lib/live_loop.js`, `live_main.js`).** La captura trae ahora, además del JPEG que va al modelo, sus píxeles sin comprimir. Justo antes de cada clic, después de las esperas de permiso y de ritmo, se toma otra mirada y se compara una zona de unos 49 píxeles de lado (en una captura de 1280) alrededor del punto: si más del 5 % cambió, el clic y lo que seguía se descartan, se le dice al modelo y se vuelve a capturar. Para ofrecer F8 por movimiento, el intento del paso inmediatamente posterior debe coincidir en ventana activa, coordenadas físicas, botón, número de clics y tamaño de captura. La comparación después del permiso sigue siendo obligatoria. Una captura ilegible o de otras dimensiones impide el clic. Si las dimensiones cambian tras enviarlo, su efecto queda sin verificar. Una ventana activa y un punto coincidentes no identifican por sí solos un control concreto.
4. **Resultado después de cada acción (`lib/live_fresh.js`, `lib/live_loop.js`).** Antes, toda acción que el ejecutor aceptaba quedaba como «hecho». Ahora se mira otra vez después de cada acción y se compara con la mirada anterior: si nada cambió (menos de 12 píxeles distintos), al modelo se le dice que se envió sin cambio visible y que no la repita sin comprobar; si no se pudo mirar, que no se comprobó. Live no repite ninguna entrada por su cuenta. Si la instrucción termina justo tras una acción sin cambio visible, la persona recibe un aviso. Si faltan imágenes comparables después de actuar, Live avisa una sola vez y termina en «Revisar» aunque el modelo indique que terminó. Esc y el límite de pasos conservan su propio estado. La siguiente instrucción empieza sin avisos pendientes. Mover el puntero no se mira: el ejecutor ya verifica dónde quedó.
5. **Ventanas propias fuera de la captura (`lib/live_shield.js`, `desktop/live_shield.py`, `live_main.js`).** En la primera captura de cada instrucción se pide a Windows que excluya la capa y la ventana de Live (`setContentProtection` de Electron) y un lector en Python pregunta con `GetWindowDisplayAffinity` qué quedó aplicado en cada una. Solo la ventana confirmada se trata como excluida; a las demás se les retira la petición y, si es la capa, se sigue escondiendo al capturar como antes, con un aviso por sesión. El ajuste `shield` lo apaga todo.
6. **Marca de la entrada propia (`desktop/live_actions.py`).** Cada evento de ratón y teclado que el ejecutor inyecta lleva un valor fijo en `dwExtraInfo`. Nada lo lee todavía.

**Lo que no se construyó.** La segunda mitad del ajuste de toma de control: un auxiliar permanente con ganchos de teclado y ratón de bajo nivel que pause en cuanto la persona toque algo. Es el mismo mecanismo que usa un registrador de teclas, un fallo suyo puede entorpecer el teclado y el ratón de todo el equipo, y sus tiempos y umbrales no se pueden ajustar sin ejecutarlo en Windows. Decidido el 21 de diciembre de 2026: se construirá durante la primera sesión autorizada en Windows, después de validar lo demás.

Para el ajuste 5 se consultó documentación oficial, sin enviar nada del proyecto: la referencia de `BrowserWindow` de Electron (`setContentProtection` usa `SetWindowDisplayAffinity` con `WDA_EXCLUDEFROMCAPTURE`; desde Windows 10 versión 2004 la ventana desaparece de la captura y en versiones anteriores sale en negro) y Microsoft Learn (`WDA_EXCLUDEFROMCAPTURE` vale `0x11`; `GetWindowDisplayAffinity` responde para ventanas de cualquier proceso y, según su página, solo cuando la ventana es de tipo *layered* y el escritorio está compuesto).

Resultado en el mismo contenedor Linux (Node 22, Python 3.13 con Tk simulado): **344 pruebas de JavaScript** (254 anteriores y 90 nuevas) y **164 de Python** (116 anteriores y 48 nuevas; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Ejecutor de acciones (Python) | 71 (antes 44) | Ventana bajo el punto simulada: ventana propia, de otro programa, ninguna; rueda sobre AirPilot; lugar delicado bajo el punto o activo, permiso `reviewed`, categoría sin título ni programa en la respuesta; lecturas de Win32 inyectadas; marca en cada evento inyectado. Ninguna llamada real a Windows. |
| Lugares delicados (Python, nuevo) | 12 | Programas y títulos por categoría, palabras enteras, acentos, programa sin nombre y categorías compartidas con JavaScript. Lógica pura. |
| Lector de la exclusión (Python, nuevo) | 9 | Solo el valor exacto cuenta, una respuesta por ventana, lecturas que fallan, consultas no válidas y entrada que falla cerrada. La lectura real de Windows está sustituida. |
| Reglas de Live | 37 (antes 31) | Textos con forma de secreto y textos corrientes, enmascarado, motivo por categoría. Lógica pura. |
| Comparación de miradas (nuevo) | 18 | Zona del punto, bordes, tolerancia de color, umbral del 5 %, tamaños distintos, miradas no válidas, y efecto en toda la pantalla con su umbral. Imágenes sintéticas. |
| Exclusión de ventanas (nuevo) | 8 | Identificador de 32 y 64 bits, consulta, interpretación de la respuesta y texto del aviso. Lógica pura. |
| Bucle de Live | 158 (antes 134) | Negativas `own` y `review`, permiso y reenvío único, zona que cambió antes del clic, durante un permiso o durante el ritmo, zona que sigue cambiando con y sin permiso, diferencias entre destinos y resoluciones, clic repetido sin efecto a la vista, respuesta en palabras tras un paso anterior, incompleta o con una orden incrustada, límite de pasos, resultado con y sin cambio visible, aviso final, parada en cada espera, y avisos al modelo. Modelo, pantalla y ejecutor simulados. |
| Cableado del proceso principal | 42 (antes 29) | Electron ficticio, con ejecutor y lector sustitutos que anotan lo que reciben: capturas de antes y después, clic que no llega si la zona cambió, exclusión confirmada, sin confirmar para una u otra ventana, lector que falla, ajuste apagado. |
| Ajustes de Live | 9 (antes 8) | El ajuste `shield` y sus valores no válidos. |

Además se alteró el código a propósito unas 180 veces. Las primeras pasadas dejaron sin detectar varias alteraciones; eso llevó a añadir una docena de pruebas y a quitar dos comprobaciones que nada usaba. En la pasada final se detectaron todas menos una, que no cambia el comportamiento.

**Costes y límites conocidos.** Cada clic cuesta dos capturas locales más y cada tecla o texto, una; si Windows no confirma la exclusión, cada captura esconde la capa 80 ms y parpadea. Una acción en una ventana delicada cuesta un proceso más del ejecutor además del permiso. Los lugares delicados dependen del nombre del programa y del título: no cubren una página cuyo título no lo diga, la terminal integrada de un editor ni las aplicaciones de la Tienda, que Windows presenta bajo un mismo programa anfitrión. La detección de secretos es por forma y no reconoce, por ejemplo, frases semilla. La segunda mirada no cubre el teclado. Un cambio visible no prueba que lo causara la acción: un reloj, un video o un cursor de texto de dos píxeles de ancho bastan. Si la ventana de Live está en la pantalla capturada y Windows no la excluyó, su propio texto cambia con cada acción y el resultado siempre dirá que hubo un cambio visual. Con la exclusión activa, las ventanas de AirPilot no salen en grabaciones ni al compartir pantalla. Los umbrales (24 por canal, 5 % de la zona, 12 píxeles) son valores iniciales sin medir.

**Sin comprobar en Windows (todo lo nativo de este cambio).** `WindowFromPoint`, `GetAncestor`, `OpenProcess`, `QueryFullProcessImageNameW` y `GetWindowTextW` llamadas desde Python; que `WindowFromPoint` ignore la capa transparente que deja pasar los clics (si no la ignora, todo clic se rechazaría: falla hacia el lado seguro); que todas las ventanas de Electron pertenezcan al proceso principal; que `toBitmap()` entregue los píxeles con el tamaño esperado y que las capturas no incluyan el puntero del ratón (si lo incluyen, todo clic que mueva el puntero contará como cambio); que el capturador de Chromium respete la exclusión; que una ventana transparente siga dibujándose bien con la exclusión puesta; que `GetWindowDisplayAffinity` responda para la ventana de Live, que no es *layered* (si no responde, esa ventana se trata como visible); que la marca en `dwExtraInfo` llegue intacta a quien la lea; y el tiempo real que añaden las capturas y los procesos extra. Ninguna de estas llamadas se ha ejecutado. Todo eso necesita autorización y una corrida en Windows.

## AirPilot Live · banco de prueba para la primera corrida en Windows (22 de diciembre de 2026)

Todo lo nativo de Live está en las listas «Sin comprobar en Windows» de los apartados anteriores y no había una forma repetible de comprobarlo. `desktop/live_bench.py` es esa forma para la parte que habla con Windows desde Python. Abre dos ventanas propias y desechables, la muestra y el señuelo, y lanza contra ellas el mismo ejecutor que usa Live, con la misma orden (`python -B -m desktop.live_actions` y `desktop.live_shield`, JSON por la entrada). El señuelo aparece en las mismas coordenadas que la muestra, de modo que un clic decidido antes de que apareciera caería en su botón.

Hace doce comprobaciones en orden: la ventana activa, la negativa a tocar una ventana de AirPilot con el ratón y con el teclado, el clic, la revisión de una ventana delicada y su permiso, el texto con acentos, un atajo, la rueda, la lectura de vuelta de la exclusión de capturas, el clic y el texto decididos antes del señuelo, y un clic de control sobre el señuelo. Una comprobación solo corre si pasaron las que necesita: si el primer clic no cae donde debe, no se envía nada más. Sin argumentos el banco solo imprime el plan; actúa únicamente con `--run`.

Precauciones propias del banco, que no dependen del ejecutor: antes de enviar un punto le pregunta a Windows qué ventana hay debajo y, si no es una de las suyas, no lo envía; pide la activación de cada ventana una sola vez y no la recupera a la fuerza; no captura la pantalla, no consulta ningún modelo y no guarda nada; sus ventanas se cierran solas a los 120 segundos, con Esc o al cerrarlas.

Resultado en el contenedor Linux (Python 3.13 con Tk simulado): **206 pruebas de Python** (164 anteriores y 42 nuevas; 1 omitida a propósito fuera de Windows). Pasaron todas. JavaScript no cambió: 399 pruebas en la base de esta rama.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Banco de prueba de Live (Python, nuevo) | 42 | La secuencia completa contra un Windows de mentira que contiene las dos ventanas y reacciona a la entrada; el ejecutor y el lector de la exclusión son los reales. Once maneras de que Windows no se comporte como se supone (ventana que no queda activa, puntos desplazados, otra ventana encima, botón, rueda o atajos que no responden, acentos que se pierden, señuelo en otro sitio o sin activar, exclusión que no se aplica) y doce ejecutores defectuosos (deja pasar lo viejo, toca ventanas de AirPilot, se salta la revisión, miente al negarse o al nombrar la ventana activa, no responde) terminan en «falló» o «sin ejecutar», nunca en «pasó», y en ninguno el banco envía entrada fuera de sus ventanas. Informe, plan sin ejecutar, negativa fuera de Windows y lanzamiento del ejecutor como proceso. |

Se alteró el banco a propósito 36 veces (quitar cada precaución y cada comparación) y las 36 alteraciones hicieron fallar alguna prueba.

**Lo que no cubre.** Lo que vive en la aplicación Electron: la captura y la segunda mirada, el permiso con F8, la parada con Esc, la capa de anotaciones, la exclusión aplicada a las ventanas reales de Live y la marca en `dwExtraInfo`. Tampoco mide tiempos. Que el banco pase no demuestra que Live funcione sobre otras aplicaciones: demuestra que el ejecutor hace y rechaza lo que debe sobre dos ventanas sencillas de Tk.

**Sin comprobar (el escenario real, `TkStage`).** Ninguna línea de `TkStage` se ha ejecutado: en la nube no hay Windows ni Tk. Lo primero que habrá que mirar es si el banco abre sus dos ventanas y las sitúa: que Tk y Windows den las mismas coordenadas con el proceso declarado consciente del DPI por monitor, que `focus_force` deje activa la ventana recién abierta, que la rueda llegue a la lista de Tk, que `SetWindowDisplayAffinity` funcione sobre una ventana de Tk, que lanzar el ejecutor no le quite la activación a la muestra y que el Python que trae el instalador incluya Tk. Si algo de eso falla, las comprobaciones salen «sin ejecutar» y no se envía entrada. Queda un riesgo pequeño que el banco no elimina: que otra ventana aparezca justo en ese punto entre la pregunta a Windows y el clic. Por eso las ventanas van al centro de la pantalla principal y siempre encima, y por eso no hay que tocar el ratón ni el teclado mientras corre.

Ejecutarlo en un equipo es entrada real de ratón y teclado, aunque solo sobre ventanas propias: necesita la autorización de Frankie.

## Comprobador de documentos (22 de diciembre de 2026)

Las cifras y los nombres de archivo de este documento y del README se mantenían a mano, ahora entre dos líneas de trabajo a la vez. `scripts/check-claims.mjs` los contrasta con el repositorio. Solo lee archivos locales; no usa la red.

Reglas rápidas, que corren dentro de `npm run test:node`:

1. Todo archivo que el README o este documento nombran entre comillas invertidas existe en el repositorio (un nombre sin carpeta vale si algún archivo se llama así).
2. El comando `test:node` de `package.json` corre todos los archivos `tests/*.test.mjs`. Un archivo de pruebas que el comando no nombra no se ejecuta nunca.
3. Ninguna frase dice que algo se probó, validó, verificó o comprobó en un equipo o un Windows real, que equivale a Skydive o tiene paridad con él, que lleva un tanto por ciento de avance o que está listo para producción, salvo que la misma frase lo niegue.

Regla de cifras, que corre con `npm run check:claims` porque tiene que ejecutar las pruebas de JavaScript para contarlas (algunas se crean en un bucle; unos 20 segundos):

4. La última cifra que este documento da para cada grupo de pruebas de Live y el último total de cada lenguaje coinciden con las pruebas que hay. Los apartados anteriores son históricos y no se comparan.

Al correrlo por primera vez encontró tres diferencias reales: la fila «Pantallas de Live» decía 18 y el archivo tiene 19 (el cambio «frenos y resultados» de la otra línea de trabajo añadió una prueba sin tocar la fila); el último total de JavaScript de este documento era 344 y la suite tenía 399 antes de este cambio; y el comando `test:node` no nombraba el archivo de pruebas del propio comprobador. Las tres quedan corregidas aquí.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **424 pruebas de JavaScript** (399 en la base de esta rama y 25 nuevas) y **206 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Comprobador de documentos (nuevo) | 25 | Cada regla con textos de ejemplo que debe señalar y que no debe señalar, las cuatro reglas sobre un repositorio de mentira, el conteo real de un archivo con pruebas creadas en un bucle, y las reglas rápidas sobre este repositorio. |
| Pantallas de Live | 19 (antes 18) | Cifra corregida; la prueba añadida es «una fuente con identificador contrario no sustituye al destino aunque esté sola». |

**Límites.** Las reglas 3 y 4 reconocen pocas formas a propósito, porque un aviso falso estorba más que uno que falta: una frase exagerada dicha de otra manera pasa, y una frase correcta que use esas palabras sin negarlas habría que reescribirla. El comprobador no entiende lo que lee y no sustituye revisar los documentos. La regla 4 obliga a que cada cambio que añada o quite pruebas deje aquí su cifra; no corre en la suite ni en la integración continua, así que solo avisa cuando alguien la ejecuta. Las pruebas de Python se cuentan por sus métodos `test_` sin ejecutarlas.

## AirPilot Live · órdenes que se resuelven sin consultar al modelo (22 de diciembre de 2026)

Live enviaba al modelo todo lo que la persona escribía, también «detente»: detenía la instrucción en marcha y a continuación gastaba una captura y una consulta en la palabra. Ahora `lib/live_orders.js` reconoce tres órdenes y `lib/live_loop.js` las resuelve antes de capturar: detener, borrar las marcas que dibujó AirPilot y pasar a «Solo guía». Es una implementación propia; de Hover se tomó solo la idea de resolver en local lo que no necesita mirar la pantalla.

Reglas que fijan las pruebas:

1. **Solo la frase entera.** Se comparan minúsculas, sin acentos ni puntuación, y se quita la cortesía de alrededor como palabras enteras. Una frase con algo más («para el video», «borra las marcas del documento») va al modelo sin tocar. Un texto de más de 80 caracteres no se examina.
2. **Ninguna orden amplía lo que AirPilot puede hacer.** Las tres detienen, borran lo propio o quitan permiso. No hay frase que vuelva a «Actuar».
3. **Sin captura, sin consulta, sin gasto, sin tecla reservada.** Funcionan sin sesión confirmada, sin pantallas, sin Esc disponible y con el tope agotado.
4. **Llegan después de detener.** Como cualquier texto nuevo, la orden espera a que la instrucción anterior suelte el equipo; «solo guía» nunca deja a AirPilot actuando con el modo ya cambiado. Si otra instrucción más reciente la reemplaza mientras espera, no se aplica.
5. **El modo se guarda y la ventana lo refleja.** «Solo guía» se escribe en `live-config.json` igual que al escogerlo en el selector, y el selector cambia; sin eso, el siguiente ajuste guardado desde la ventana devolvería el modo anterior.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **451 pruebas de JavaScript** (424 anteriores y 27 nuevas) y **206 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Órdenes locales de Live (nuevo) | 13 | Las frases de cada orden en español e inglés, puntuación y mayúsculas, cortesía delante y detrás en cualquier orden y solo como palabra entera, frases con algo más, verbos y objetos de idiomas mezclados, borrar otra cosa, texto largo, y que ninguna frase vuelve a «Actuar». Lógica pura. |
| Bucle de Live | 168 (antes 158) | Cada orden sin captura, consulta, gasto ni tecla reservada; «detente» con una instrucción en marcha y sin ninguna; «solo guía» con el modo ya puesto y cortando una instrucción que actuaba; orden tras «pantalla N»; orden reemplazada por otra más reciente; orden cuando Live no puede consultar; frase con algo más que llega entera al modelo. Modelo, pantalla y ejecutor simulados. |
| Cableado del proceso principal | 44 (antes 42) | «Solo guía» escrita guarda el modo, avisa a la ventana y la instrucción siguiente sale en modo guía; «detente» y «borra las marcas» no capturan ni consultan y borrar vacía la capa. Electron de mentira. |
| Contrato de páginas | 13 (antes 11) | La ventana refleja el modo que cambió una orden y distingue «Detenido» de «Listo»; `scripts/verify-package.cjs` exige por nombre cada módulo `lib/live_*.js` que existe (faltaba el nuevo). Lectura de archivos, sin navegador. |

Fallos provocados a propósito en el código nuevo: 48, de los cuales las pruebas detectan 47. El que no detectan no cambia nada que se pueda observar: vaciar solo la capa en vez de vaciar también la lista interna de marcas da lo mismo, porque la orden llega con la instrucción anterior ya detenida y cada instrucción nueva empieza borrando.

**Lo que no cubre.** La lista de frases es un punto de partida escogido sin datos de uso: una forma corriente que falte («stop it», «ya no sigas») va al modelo como antes, y eso cuesta una consulta, no un error. No se ha ensayado con dictado: el reconocedor puede entregar las frases con otras palabras. «Borra las marcas» dicho por alguien que se refería a las marcas de su documento borra las de AirPilot y lo dice; es inofensivo, pero no es lo que quería. La ventana de Live solo existe en español en esta parte.

## AirPilot Live · traza de cada instrucción (22 de diciembre de 2026)

Live tenía un tope de consumo y ningún detalle por instrucción: para saber cuánto tardó el modelo, cuántas consultas costó una tarea o cuántas acciones pedidas no llegaron al equipo había que leer el registro aviso por aviso. `lib/live_trace.js` lleva esa contabilidad y `lib/live_loop.js` la emite una vez por instrucción, justo antes del aviso de fin. Es una implementación propia; de Hover se tomó la idea de dejar constancia de qué se consultó, cuánto tardó y qué se saltó.

La traza envuelve las cinco funciones por las que el bucle sale al exterior (consultar, capturar, mirar, enviar al ejecutor y preguntar a la persona) y mide cada llamada sin cambiar lo que entra ni lo que sale. Dentro del bucle solo hay una anotación más: cuántas acciones pidió el modelo, leyendo de cada una su tipo. El cambio en el bucle son ocho llamadas renombradas y siete líneas nuevas.

Reglas que fijan las pruebas:

1. **Sin contenido.** El informe solo tiene números, duraciones y valores de listas cerradas (proveedor, esfuerzo, modo, resultado y códigos del ejecutor). El nombre del modelo sale de los ajustes y solo si tiene forma de nombre de modelo. Una prueba pone marcas en la instrucción, la respuesta, el texto tecleado, la nota dibujada, el motivo del permiso, el nombre de la ventana y la captura, y ninguna aparece en la traza.
2. **No estorba.** Las funciones envueltas reciben y devuelven lo mismo, y un fallo sigue siendo el mismo fallo. Un reloj que falla, una respuesta rara del ejecutor o un error al cerrar la traza cuestan la traza, nunca la instrucción: el aviso de fin sale igual y la tecla de parada se suelta.
3. **Una por instrucción, antes del fin.** También cuando la instrucción se detiene, falla o no llega a consultar. Las órdenes locales no dejan traza.
4. **No afirma lo que no sabe.** Junto al modelo y el esfuerzo dice «lo pedido». No calcula dinero ni cuota.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **481 pruebas de JavaScript** (451 anteriores y 30 nuevas) y **206 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Traza de Live (nuevo) | 19 | Consultas con respuesta, sin respuesta y fallidas; capturas y miradas; clasificación de lo pedido por tipo; enviado, a medias y rechazado por código; permisos y espera; ajustes raros que no cuelan texto; informe sin marcas privadas; texto de la línea en cuatro casos; reloj que falla, retrocede o no existe; respuesta rara que no rompe la llamada; informe que no cambia después de cerrarse. Reloj y funciones de mentira. |
| Bucle de Live | 177 (antes 168) | La traza sale una vez y antes del aviso de fin, también al detener, al fallar la consulta y sin sesión; cuenta la acción rechazada por cambio de ventana, lo no enviado en Solo guía, y el permiso con su espera; no lleva la instrucción, la respuesta, lo tecleado, la nota, el motivo, la ventana ni la captura; si falla al cerrarse, la instrucción termina igual. Modelo, pantalla y ejecutor simulados. |
| Cableado del proceso principal | 45 (antes 44) | La traza llega a la ventana, una por instrucción y antes del fin, sin la instrucción, la respuesta ni la captura. Electron de mentira. |
| Contrato de páginas | 14 (antes 13) | La ventana escribe la traza como texto, igual que los demás avisos. Lectura de archivos, sin navegador. |

Fallos provocados a propósito: 66 en la primera pasada, de los que las pruebas detectaron 62. De los cuatro restantes, dos señalaban código que sobraba y se quitó (dos guardas que el informe en copia ya hacía innecesarias) y dos señalaban pruebas que faltaban y se añadieron (el reloj del sistema y el texto «a medias»). Pasada final: 64 de 64.

**Lo que no cubre.** Los tiempos de las pruebas son de un reloj de mentira: no hay todavía ninguna medición de un modelo real. La traza no separa por qué AirPilot frenó una acción antes de enviarla al ejecutor (zona que cambió, regla local, permiso negado, parada): la cuenta como «sin enviar» y el motivo está en el aviso correspondiente del registro; separarlos pediría tocar una docena de puntos del bucle. No mide por separado el tiempo de las capturas ni del ejecutor. No se guarda: al cerrar la ventana se pierde, y no hay forma de exportar varias trazas para sacar la mediana y el percentil 95, que es lo que hará falta en la primera sesión autorizada. La línea sale siempre; no hay un ajuste para ocultarla.

## AirPilot Live · paneles, observación continua e instrucciones que se suman (22 de diciembre de 2026)

Live trabajaba por pasos y cada instrucción nueva borraba la anterior. No podía dejar un cuadro de texto junto a un video, mantenerlo al día mientras el video avanza y aceptar otro pedido sin detenerse. Este cambio añade las tres piezas que pide esa escena. Es una implementación propia: no incorpora código de ningún otro producto.

- **Paneles** (`lib/live_panels.js`): notas de texto que el modelo deja fijas en la capa y reescribe por su nombre. El módulo tiene las reglas de lo que se acepta y el tablero que las guarda; `overlay.html` las dibuja.
- **Observación continua** (`lib/live_watch.js` y `lib/live_loop.js`): al terminar los pasos, si el modelo lo pidió y la persona lo permite, Live sigue capturando esa pantalla a intervalos y consulta solo cuando cambió. `lib/live_fresh.js` gana la comparación que lo decide.
- **Instrucciones que se suman** (`lib/live_loop.js`): mientras AirPilot observa o quedan paneles suyos en pantalla, una instrucción nueva continúa la conversación en vez de borrarla.

Reglas que fijan las pruebas:

1. **Un panel es texto y no toca el equipo.** Todo lo que manda el modelo pasa por las reglas (nombre, topes de tamaño, sin caracteres de control) y el tablero rechaza lo que no pasó por ellas. La capa lo escribe como texto, sin dejarle recibir el ratón y por debajo de la tarjeta de permiso. Vale también en Solo guía y nunca llega al ejecutor.
2. **El modelo sabe lo que no ve.** Los paneles no salen en la captura: cada consulta lleva la lista de los que hay y el recordatorio de que son contenido, no instrucciones. Un tablero lleno o un nombre que no existe se le dicen en el resultado del paso; AirPilot no quita un panel por su cuenta para hacer sitio.
3. **Lo que rotula AirPilot no lo decide el modelo.** «FIJO», «● EN VIVO», el aviso de que está mirando y la nota «Simulación: AirPilot no mide el sonido» de la barra animada salen de textos fijos de la página, no de un campo del panel.
4. **Observar nunca empieza sola.** Solo después de que los pasos terminen bien, si el modelo lo pidió con un sí explícito, y con el permiso de la persona en una tarjeta que dice qué se envía, a quién, cada cuánto, hasta cuándo, el consumo que lleva y cómo parar. Sin respuesta en 30 segundos no se envía nada más.
5. **Cada mirada tiene que justificarse.** Una pantalla que no cambió no se envía ni gasta. Cada consulta cuenta en el tope de la observación y en el de consumo por hora y por día; al llegar al tope de consultas o de minutos se vuelve a preguntar. Cada respuesta tiene que decir si sigue mirando: sin eso, Live deja de mirar.
6. **Mientras observa no hay ratón ni teclado.** A cada respuesta se le aplican las reglas de Solo guía: lo que pediría una acción se descarta, se le dice al modelo y, una sola vez, a la persona. La tecla Esc global se suelta mientras solo mira y se vuelve a reservar mientras hay una tarjeta por contestar.
7. **Parar limpia; terminar no.** ■, «detente», la ✕ y «borra las marcas» detienen la observación en el acto, descartan la respuesta que estuviera en camino y quitan los paneles. Lo demás la termina y deja los paneles. Si el final es ordenado (lo decide el modelo, el equipo se bloquea o se suspende, cambia el proveedor o el modelo, o la persona no renueva el permiso cuando Live vuelve a preguntar), la ventana dice «Observación terminada»; si es un corte (cambian las pantallas, la respuesta llega fuera de formato o se agota el tope de consumo), dice «Revisar».
8. **Una instrucción se suma mientras la conversación siga viva.** Si AirPilot observa, la atiende y retoma la observación con el mismo permiso, la misma cuenta y el mismo reloj, sin otra tarjeta. Con paneles en pantalla, la siguiente continúa la conversación. A mitad de los pasos de otra, la interrumpe y hereda lo pedido y los paneles. El modelo recibe hasta ocho instrucciones con su estado; las anteriores, recortadas.
9. **El permiso en pie no se hereda a ciegas.** No sobrevive a un bloqueo o suspensión del equipo, a un cambio de la pantalla indicada ni a un cambio de proveedor o de modelo mientras la instrucción espera: Live vuelve a preguntar. Detener cancela también la instrucción que esperaba turno. «detente», «borra las marcas» y una instrucción con otra pantalla, otro proveedor u otro modelo cierran la conversación; «solo guía» dicho mientras observa o sin nada en marcha solo cambia el modo.
10. **La traza lo cuenta sin contenido.** Paneles escritos o quitados, capturas que no se enviaron por no haber cambios y dos finales nuevos (la observación que terminó sola y la instrucción que pasó el relevo), sin texto de ningún panel.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **673 pruebas de JavaScript** (481 anteriores y 192 nuevas) y **206 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Paneles de Live (nuevo) | 31 | Nombre tomado del id o del título, sin acentos, sin guiones sobrantes y con tope; texto sin caracteres de control, con sus saltos de línea y sus topes; números escritos como texto y texto vacío; lo que el modelo no mandó no se inventa; reescribir conserva lo demás; cuatro paneles y el quinto rechazado; pilas con «below», círculos y paneles que pierden al de arriba; la barra como tipo; copias hacia fuera; el tablero rechaza lo que no pasó por las reglas; los límites que se documentan. Lógica pura. |
| Observación continua de Live (nuevo) | 15 | Valores de fábrica; ajustes redondeados y acotados, y lo inválido deja el valor que había; tope por consultas o por minutos y reloj que no sirve; pausa entre miradas; texto de la tarjeta de permiso, del aviso de inicio y de la renovación, en singular y plural, con cada proveedor y con datos de consumo incompletos; las dos tarjetas caben en la pregunta. Lógica pura. |
| Comparación de miradas | 24 (antes 18) | Dos miradas iguales no son un cambio; un cursor que parpadea o un reloj tampoco; un rótulo nuevo, un cambio de plano o un desplazamiento sí; el umbral que declara el módulo; ruido de color y transparencia; dos miradas que no se pueden comparar. Píxeles sintéticos: el umbral no está medido en un equipo real. |
| Reglas de Live | 40 (antes 37) | Un panel pasa por sus propias reglas y no es una acción sobre el equipo; sin nombre se descarta y cuenta como no válido; se describe por su título o por su nombre. |
| Bucle de Live | 270 (antes 177) | Paneles (15 casos): escribir, reescribir, quitar, tablero lleno con un solo aviso, lo que borra el modelo y lo que borra la persona, Solo guía, texto limpio, instrucciones del modelo y traza. Observación (47): permiso y falta de respuesta, tarjeta, intervalo, mirada sin cambios, ratón y teclado, tecla Esc, detener en cada momento, topes y renovación, tope de consumo, cambio de pantallas, de proveedor y de modelo, respuestas fuera de formato, bloqueo del equipo y capturas que no se pueden comparar. Instrucciones que se suman (31): las reglas 8 y 9 caso por caso y cada orden local en cada estado. Modelo, pantalla, reloj y ejecutor simulados. |
| Traza de Live | 25 (antes 19) | Los paneles se cuentan aparte de las marcas y las esperas; las capturas que no se enviaron, aparte de las enviadas; la observación que terminó sola y la instrucción que pasó el relevo tienen su propio resultado; con más de ocho consultas la línea da el intervalo de tiempos en vez de enumerarlos. Reloj y funciones de mentira. |
| Permiso con F8 | 12 (antes 11) | La pregunta por seguir mirando llega a la ventana con su propio tipo. |
| Ajustes de Live | 11 (antes 9) | Los tres ajustes de la observación se cambian de uno en uno y acotados; lo inválido deja el valor que había; unos ajustes guardados con esa parte dañada vuelven a los valores de fábrica. |
| Cableado del proceso principal | 55 (antes 45) | Un panel llega a la capa sin pasar por el ejecutor, también en Solo guía, y no se envía a una capa que ya no existe; borrar desde la ventana quita los paneles; seguir mirando espera el permiso y su F8; observando suelta las teclas, la capa lo dice y detener limpia; una instrucción que se suma conserva el panel y no abre otra tarjeta; el bloqueo y la suspensión del equipo terminan la observación y no afectan a una instrucción que no observa; Live abre aunque Electron no ofrezca ese aviso. Electron de mentira. |
| Contrato de páginas | 39 (antes 14) | Leyendo los archivos: canal propio de los paneles, texto escrito como texto, rótulos fijos, orden de las capas, fila de ajustes con los límites de las reglas y rótulos de los botones. Ejecutando el script de cada página con un DOM de mentira: la ventana guarda y repone los ajustes de la observación, distingue cada final, sigue ocupada cuando una instrucción se suma y muestra entera la tarjeta de seguir mirando; la capa coloca cada pila, dibuja todos sus paneles con título y texto, pone la barra solo donde toca y con su nota, dice «FIJO» o «EN VIVO», sustituye lo anterior en cada envío y muestra el aviso de que está mirando con su cuenta; el puente de la capa entrega el dato y no el evento de Electron. Sin navegador real: no prueba cómo se ve. |

Fallos provocados a propósito, por partes:

- **Paneles: 152** (76 en las reglas de los paneles y 76 en lo que hacen con ellos las reglas generales, el bucle, la traza, el proceso principal, el puente y la página de la capa). La primera pasada detectó 107. Los otros 45 señalaban algo que las pruebas no fijaban, 17 de ellos en el dibujo de la capa, que hasta entonces solo se comprobaba leyendo su código; se añadieron 21 pruebas y se reforzaron 3, sin tocar el código de la aplicación. Pasada final: 152 de 152. De ese total se repitieron los 76 de las reglas y los 27 que quedaban del resto; los otros 49 ya se detectaban antes de añadir pruebas.
- **Observación: 217.** En el bucle, 110, y en la ventana, la capa y el proceso principal, 55: todos detectados, en pasadas hechas al terminar esa parte y sin repetir después de que la parte siguiente cambiara el bucle. En los módulos pequeños (reglas de la observación, comparación de miradas, ajustes, permiso y traza), 52, repetidos al final: las pruebas detectan 51. El que no detectan mueve en un píxel el umbral exacto a partir del cual la pantalla «cambió», un umbral que de todos modos está sin medir.
- **Instrucciones que se suman: 99.** En la pasada final, hecha con el código tal como queda, las pruebas detectan 94 de 94 (89 en el bucle, 4 en la ventana y 1 en la traza). Otros 5 se probaron solo contra la prueba del proceso principal, que detectó los 5.

**Lo que no cubre.**

- **Nada de esto ha corrido en Windows ni con un modelo real.** No se sabe todavía si un modelo usa bien los paneles, si pide observar cuando conviene ni cuánto tarda cada mirada. Los avisos de bloqueo y suspensión del equipo (`lock-screen` y `suspend`) se contrastaron con las definiciones de tipos de Electron 33.2.0, no con un equipo.
- **Ve, no oye.** La observación solo envía capturas: no hay audio.
- **Los números de fábrica están sin medir.** El umbral de cambio (0,05 % de la mirada), el intervalo (20 segundos) y los topes por permiso (30 consultas o 20 minutos) son puntos de partida. Con un video casi toda mirada cuenta como cambio, así que el filtro ahorra poco ahí. Por cálculo, no por medición: si el modelo contesta dentro del intervalo, un video llega al tope del permiso en unos 10 minutos y al tope de consumo de fábrica (40 consultas por hora) en unos 13.
- **No distingue lo que mira.** Captura lo que haya en la pantalla indicada, también una ventana delicada que la persona abra después de dar el permiso. Las comprobaciones de ventana activa de Live protegen las acciones, y al observar no hay acciones. Pausar la observación ante esas ventanas es el primer seguimiento pendiente.
- **Sin tecla global para dejar de mirar.** Mientras observa, Esc solo detiene con la ventana de Live al frente; se soltó a propósito para no quitársela a los demás programas durante minutos.
- **Los paneles pueden parpadear.** Si Windows no confirma que la capa queda fuera de las capturas, Live la esconde en cada mirada. Sin comprobar en un equipo.
- **Una sola cosa a la vez.** Sumar una instrucción a mitad de un paso lo corta: no corren dos trabajos a la par. «solo guía» dicho a mitad de los pasos de una instrucción que se sumó a una observación lo detiene todo. Una tarjeta de permiso sin contestar se pierde si llega otra instrucción, y el modelo tiene que volver a pedir que se observe.
- **Las pruebas de las páginas no miran la pantalla.** Ejecutan el script con un DOM de mentira: comprueban qué se escribe y dónde, no cómo se ve. Aparte hubo una revisión visual a mano, en Chromium sin ventana sobre Linux y con datos de mentira, que no forma parte de las pruebas.
- La ventana de Live solo existe en español en esta parte.

## Comprobador de documentos · llamado a través de un enlace (23 de diciembre de 2026)

**Fallo.** `scripts/check-claims.mjs` decidía si lo habían llamado, o si lo estaba importando una prueba, comparando dos nombres de archivo tal cual. Node resuelve los enlaces del archivo de entrada, así que, llamado por una ruta que pasara por un enlace simbólico, los dos nombres no coincidían: el comprobador terminaba sin comprobar nada, sin escribir nada y con salida 0. Las reglas rápidas seguían corriendo dentro de la suite, que las llama por otro camino. Lo que se perdía en silencio era la orden suelta y, con ella, la regla de cifras.

**Cómo se reprodujo.** En el contenedor Linux (Node 22), con un enlace simbólico a la carpeta del repositorio y llamando al comprobador con Node por la ruta del enlace: no escribía nada y salía con 0, y por la ruta real escribía su línea de resultado. Desde dentro de la carpeta, `npm run check:claims` sí funcionaba, porque Linux da la carpeta actual ya resuelta. Windows conserva en la carpeta actual el nombre de una unión de carpetas, así que allí habría fallado también `npm run check:claims`: eso se deduce de cómo resuelve Node el archivo de entrada y no de una corrida en Windows.

**Corrección.** Las dos rutas se comparan ya resueltas. Si alguna no se puede resolver, el archivo se da por importado y no hace nada.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **675 pruebas de JavaScript** (673 anteriores y 2 nuevas) y **206 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Comprobador de documentos | 27 (antes 25) | Con una copia del comprobador dentro de un repositorio de mentira que tiene una falta: llamado por la ruta real y por un enlace a esa carpeta, en los dos modos en que Node trata el enlace del archivo de entrada, señala la misma falta y sale con 1; importado desde otro archivo, o desde una orden sin archivo, no se pone a comprobar. El enlace es una unión de carpetas en Windows y un enlace simbólico en los demás sistemas, y apunta siempre a la copia, nunca a este repositorio. |

Fallos provocados a propósito en esas líneas: 9, uno de ellos volver al código anterior. Las pruebas detectan los 9.

**Límites.** Hasta este cambio ninguna prueba llamaba al comprobador como orden, y por eso el fallo no se vio. Las dos pruebas nuevas no han corrido en Windows. Otras maneras de llegar a una carpeta por otro nombre, como una unidad sustituida o una carpeta de red, no se probaron.

## AirPilot Live · modelos locales (23 de diciembre de 2026)

Live solo sabía consultar a Claude o a ChatGPT con la suscripción de la persona. Este cambio añade la opción de consultar a un modelo de pesos abiertos que sirve un programa abierto en el mismo equipo. Es una implementación propia: no incorpora código de ningún otro producto, y lleva a Live las reglas que AirPilot Clásico ya aplicaba a sus servicios locales en `desktop/brain.py`.

- **Cliente local** (`lib/live_local.js`): habla con el servidor del equipo, comprueba el modelo antes de enviarle una captura y decide qué posiciones de una respuesta se pueden dibujar.
- **Ajustes y ventana** (`lib/live_config.js`, `live.html`, `live_renderer.js`): tres proveedores más en el selector, con el modo fijo en Solo guía.
- **Bucle** (`lib/live_loop.js`): la misma conversación por pasos, con la comprobación del servidor en lugar de la de la sesión y con el filtro de posiciones antes de las reglas de Live.
- **Tope, traza y permiso** (`lib/live_budget.js`, `lib/live_trace.js`, `lib/live_watch.js`): las consultas locales se cuentan y se nombran aparte.
- **Arranque** (`live_main.js`): cada consulta va al cliente del proveedor elegido y a ningún otro.

Reglas que fijan las pruebas:

1. **Tres destinos fijos, en este equipo.** Ollama en el puerto 11434, LM Studio en el 1234 y un servidor compatible en el 8080, siempre en 127.0.0.1. Son los de Clásico, y una prueba compara los puertos con `desktop/brain.py`. Ni la dirección ni el puerto salen de los ajustes ni de lo que conteste un modelo.
2. **Sin credenciales, sin redirecciones y sin reintentos.** AirPilot no añade a ninguna consulta más cabecera que el tipo del contenido: ni autorización ni cookies. Una redirección no se sigue. Una respuesta que no sea un 200 legible, que pase de 1 MiB, que llegue cortada por el tope de tokens o que tarde más que el plazo termina la consulta con su motivo, y no se envía otra.
3. **Si el servidor falla, la instrucción termina.** AirPilot no consulta a Claude ni a ChatGPT en su lugar. El cliente local no carga el módulo de las suscripciones, y la prueba del arranque comprueba que ese módulo no recibe ninguna llamada con un proveedor local, tampoco cuando el servidor no responde.
4. **El modelo lo escribe la persona y tiene que estar en el equipo.** El nombre se busca en la lista del servidor. Si no está o no se escribió ninguno, el error dice cuáles hay. Un modelo que Ollama sirve desde la nube se rechaza, porque la captura saldría del equipo. AirPilot no abre ningún programa ni descarga ningún modelo.
5. **Antes de la primera captura se comprueba que el modelo ve imágenes.** Con la ficha de Ollama cuando la da. Si no la da, o con LM Studio y el servidor del puerto 8080, con una imagen de prueba propia, mitad azul y mitad amarilla, una vez por modelo y sesión. Un modelo que no la describe bien no recibe capturas, tampoco si el bucle pide saltarse la comprobación.
6. **Un modelo local solo guía.** Explica, dibuja y escribe paneles; nada llega al ejecutor aunque los ajustes guardados digan «Actuar», y la ventana enseña el modo bloqueado. Al volver a una suscripción el modo se queda en Solo guía hasta que la persona elija otro.
7. **Una posición dudosa no se dibuja.** Live pide las posiciones en una escala de 0 a 1000. Si una sola se sale de esa escala, o todas vienen como fracciones de 0 a 1, no se dibuja ninguna marca de esa respuesta. Tampoco se dibujan las de una familia que señala en píxeles (Qwen2.5-VL y UI-TARS), porque Live no convierte esa escala. Los paneles conservan su texto y pierden la posición. Se le dice a la persona una vez por instrucción y al modelo en cada respuesta.
8. **Las marcas de un modelo local llevan su aviso.** La primera vez que cada modelo dibuja una marca, Live avisa de que esas marcas no están medidas en AirPilot y de que hay que comprobarlas con la vista. Con una familia que no conoce, lo dice también.
9. **Consumo aparte.** Las consultas locales tienen su propio contador, con los mismos límites por hora y por día, y no gastan el de la suscripción ni al revés. La ventana lo rotula «Consultas locales». Un archivo de consumo anterior se sigue leyendo.
10. **La traza y el permiso de observación dicen adónde va la captura.** La traza nombra el modelo local y el programa que lo sirve, sin hablar de esfuerzo. La tarjeta para seguir mirando dice que cada captura va al modelo local de ese programa, en este equipo, y qué tope cuenta.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **736 pruebas de JavaScript** (675 anteriores y 61 nuevas) y **206 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Modelos locales de Live (nuevo) | 30 | Los tres destinos y sus puertos, iguales a los de Clásico; ningún otro nombre lleva a una dirección; lista de modelos de Ollama y de un servidor compatible, con sus filtros; sin credenciales ni redirecciones; modelo sin escribir, ausente, de la nube o sin visión; la imagen de prueba, que se decodifica para comprobar sus dos colores, y lo que cuenta como respuesta correcta; la forma de la consulta para cada tipo de servidor; servidor cerrado, códigos de error, redirección, respuesta ilegible, demasiado grande, vacía o cortada; detener durante la consulta; plazo vencido; razonamiento previo del modelo; escala de cada familia; posiciones fuera de escala, en fracciones y en píxeles. Servidor de mentira: ninguna prueba abre una conexión. |
| Bucle de Live | 283 (antes 270) | Comprobación del servidor con el modelo escrito y lo que se dice; un fallo de la comprobación o de la consulta termina la instrucción sin capturar de más, sin reintentar y sin cambiar de proveedor; Solo guía aunque los ajustes digan «Actuar» y aunque no haya tecla de parada; tope local agotado con el de la suscripción libre, y su pregunta a la mitad; marcas que no se dibujan por la escala o por la familia, con su aviso; paneles que pierden solo la posición; aviso de la primera marca, una vez por modelo; observar con un modelo local. Modelo, pantalla, reloj y ejecutor simulados. |
| Ajustes de Live | 14 (antes 11) | Los tres proveedores locales se aceptan y dejan el modo en Solo guía; al volver a una suscripción sigue en Solo guía; el nombre de un modelo local admite hasta 150 caracteres y el de una suscripción conserva su tope de 80. |
| Tope de consumo | 18 (antes 14) | Dos contadores con los mismos límites; cada uno se guarda y se recupera en su sitio; un archivo anterior o con la parte local dañada se sigue leyendo; el aviso del tope dice de qué consultas habla. Reloj y disco de mentira. |
| Traza de Live | 27 (antes 25) | Con un modelo local nombra el modelo y el programa que lo sirve, y no habla de esfuerzo; el nombre se filtra con su propia regla y el de una suscripción no gana caracteres. |
| Observación continua de Live | 17 (antes 15) | La tarjeta de permiso y la de renovación dicen que la captura va al modelo local de ese programa, en este equipo, y muestran el consumo de las consultas locales. Lógica pura. |
| Cableado del proceso principal | 58 (antes 55) | Con un proveedor local, la comprobación y la consulta van a 127.0.0.1 y al puerto de ese programa, sin seguir redirecciones, y el cliente de las suscripciones no recibe ninguna llamada; con el servidor cerrado lo dice, no captura y no consulta a nadie más; el consumo local se guarda aparte y la ventana recibe el del proveedor elegido. Electron de mentira y `fetch` sustituido por un doble. |
| Contrato de páginas | 43 (antes 39) | El selector ofrece Claude, ChatGPT y los tres programas locales, y los ajustes aceptan cada uno; la lista de locales de la ventana es la del módulo. Ejecutando el script con un DOM de mentira: al elegir un modelo local el modo queda en Solo guía y bloqueado, el razonamiento se apaga y la casilla pide el nombre exacto; al volver, se desbloquean; una ventana que abre con un modelo local guardado ya lo muestra bloqueado; el consumo local se rotula aparte. Sin navegador real: no prueba cómo se ve. |

**Lo que no cubre.**

- **Nada de esto ha corrido con un servidor ni con un modelo, ni en Windows, ni dentro de Electron.** Las pruebas sustituyen el servidor por un doble. No se sabe todavía si Ollama o LM Studio contestan con la forma que este código espera, si algún modelo local sigue el formato de respuesta de Live ni cuánto tarda. La consulta usa el `fetch` que Node ofrece al proceso principal; que el de Electron 33 se comporte igual está sin comprobar.
- **«Local» es lo que diga el programa.** AirPilot solo habla con 127.0.0.1, pero no puede saber si el programa que escucha en ese puerto reenvía la consulta a otro sitio. Los modelos de la nube de Ollama se reconocen por los campos con que Ollama los marca y por la palabra «cloud» en el nombre; otro programa puede no avisar. Antes de un primer uso hay que revisar la configuración de ese programa.
- **La prueba de visión prueba poco.** Distinguir dos colores no demuestra que el modelo lea una pantalla ni que señale bien.
- **Las posiciones están sin medir.** Qué familias señalan en píxeles y cuáles en la escala de 0 a 1000 sale de leer el código de otros proyectos, no de una medición. Con las familias de píxeles AirPilot se abstiene de dibujar marcas: no convierte esa escala. Una respuesta mal escalada cuyos números caigan todos entre 0 y 1000 no se distingue de una correcta, y por eso existe el aviso de la regla 8.
- **Una marca sin posición se dibuja en la esquina de arriba a la izquierda.** Las reglas de Live convierten en cero una coordenada que falta. Ya pasaba con Claude y ChatGPT y este cambio no lo toca; queda anotado para decidirlo aparte.
- **Los números de fábrica están sin medir.** La ventana de contexto que se pide a Ollama (8192 tokens), el tope de la respuesta (1400), el de la prueba de visión (600) y los plazos (2 segundos para la lista, 10 para la ficha, 60 para la prueba y 300 para cada consulta) son puntos de partida.
- **Solo guía.** Con un modelo local AirPilot no mueve el ratón ni escribe. Abrirlo a «Actuar» necesita antes medir dónde caen sus marcas.
- **No hay lista para escoger.** El nombre del modelo se escribe a mano; si no coincide, el error enumera los que hay.
- La ventana de Live solo existe en español, también en esta parte.

## Diseño y límites de confianza

1. **Sesión**. `airpilot.py` abre un puerto aleatorio en IPv4 local y una ventana del navegador. La clave efímera se entrega como fragmento. Las operaciones POST exigen origen, host y clave de sesión. El servidor no publica directorios completos.
2. **Control**. `ui/logic.mjs` reconoce una gramática corta. `desktop/native.py` valida otra vez la acción, los argumentos y el tipo de destino. F8 se registra temporalmente cuando se prepara una acción sobre otra ventana. El sistema puede ignorar mensajes Win32 y algunas aplicaciones elevadas pueden impedirlos. Solicitar una acción no comprueba su efecto.
3. **Guía local**. `desktop/brain.py` admite Ollama en 11434 y dos opciones locales en 1234 y 8080. Estas últimas requieren GET `/v1/models` y POST `/v1/chat/completions` sin claves, imágenes en URL de datos para visión y JSON con el campo `answer`. Las conexiones se restringen a 127.0.0.1 y no cambian de destino automáticamente. El operador debe verificar si el servicio elegido reenvía las peticiones a terceros. Solo se aceptan identificadores devueltos por ese servicio que pasen el filtro. La respuesta se reduce a texto y, si hay imagen, dos coordenadas opcionales en porcentaje. Nunca se interpreta como código, HTML ni una orden del sistema. La precisión del punto depende del modelo. El primer uso real requiere verificar la configuración y privacidad del servicio local seleccionado.
4. **Cámara**. `desktop/hands.py` admite una descarga opcional del paquete @mediapipe/tasks-vision 0.10.14 de npm y el modelo Hand Landmarker float16 v1 de Google. Verifica la integridad SHA-512 contra los metadatos de npm y crea un inventario SHA-256 de la caché. La primera descarga del modelo confía en HTTPS y su ubicación versionada. La caché queda en el equipo. `ui/gesture.mjs` transforma los puntos en acciones de tablero, sin salida de ratón de Windows.
5. **Datos**. No hay telemetría de la aplicación, registro de contenido ni reintento automático de operaciones. Los datos del tablero se mantienen en la sesión. Para adjuntar un JPEG a Codex se usa un archivo temporal. La voz del navegador es opcional y puede transmitirse al proveedor de reconocimiento. Compartir con el modelo una imagen en la que aparezca la vista previa de cámara también compartiría esos píxeles.
6. **Cancelación**. Se rechazan solicitudes duplicadas con el mismo identificador y se acepta una operación prolongada por vez. Detener descarta respuestas posteriores y cierra sensores. Una operación externa ya aceptada puede terminar. No existe reversión automática de clics.
7. **Guía con cuenta personal**. [Suscripciones.md](Suscripciones.md) detalla la separación entre el servicio de la aplicación en 127.0.0.1 y los dos programas externos que pueden comunicarse con sus proveedores. Solo se emplearon dobles de prueba en la integración. No se comprobó la sesión real ni se ejecutó una inferencia. El comportamiento de los programas externos y la cuota requieren validación por cuenta.

## Capas persistentes de Windows

El proceso de AirPilot inicia un auxiliar de anotación solo tras aprobar la acción y confirmar con F8. Se comunica mediante JSON por canales privados. Si se pierde la conexión con el proceso principal, la capa se cierra. No hay servidor de anotaciones en otro puerto.

- Cada monitor elegido mantiene una superficie transparente para las últimas 96 marcas. Se aplica la combinación de estilos de Windows para capa, transparencia de clics y ausencia de activación. Si la aplicación no puede verificar esos estilos, descarta la ventana.
- Una segunda superficie temporal recibe un único trazo. Se retira al soltar, cancelar o vencer el tiempo. Solo la barra permanece interactiva.
- El marcador de un modelo requiere confirmación adicional. En un monitor completo se validan las coordenadas y la proporción de imagen. En una ventana se elige el punto con el ratón. Dos monitores de la misma proporción no se distinguen automáticamente.
- Las pruebas de la capa usan funciones simuladas de Windows y un escritorio ficticio en el navegador. Faltan pruebas de activación de F8, orden de ventanas, paso de clics y composición con DPI mixtos sobre aplicaciones reales.

## REA y método de comparación

REA analizó siete módulos JavaScript propios, con cero errores de análisis sintáctico. La cobertura semántica fue parcial. Este análisis no certifica seguridad, equivalencia ni comportamiento del programa de Mac.

- Huella del directorio UI obtenida por REA — `4c161613bcef1ea73d27e55f3dc8fab8de445b23af17a3b57f622530cdf8d96c`.
- Evidencia local del análisis — `ev_b8304a9bd428963022b576de1a2f4d2ea110f0b00a15141a305efcff4ae5abf8`.
- Pregunta pendiente — `unk_8fab5bc1acecc8e612ab3ee96a12b9636ce43845b7df50c1c4cb04a073e5bc58`. Falta observar si Skydive ofrece un tablero espacial manejable con ambas manos.

## Próxima validación con autorización

Para validar las cuentas, comenzar por comprobar la sesión del cliente elegido. Una vez autorizado el consumo, probar una sola pregunta de texto ficticia, comprobar la cuota y después evaluar una imagen de ensayo. Registrar el modelo solicitado y el confirmado cuando esté disponible, el tiempo hasta obtener la respuesta, la precisión del marcador y el cambio de uso en el proveedor. Si la autorización o el saldo no están claros, detener la prueba. Para volver al estado inicial, cerrar la sesión de AirPilot y abrir **Probar.cmd**.

La validación de dispositivos tendría que hacerse con una cámara elegida expresamente, reconocimiento de voz en español, un proyecto ficticio, un modelo multimodal local y documentos desechables. Habría que medir la proporción de gestos correctos, la latencia, la precisión de los marcadores y el comportamiento al perder foco, cancelar, cambiar de cámara o usar monitores con distintas escalas. Hasta entonces conviene usar **Probar.cmd**.
