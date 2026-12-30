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

## AirPilot Live · guardas de las ventanas (23 de diciembre de 2026)

Las páginas de Live solo cargan archivos del propio instalador y escriben como texto lo que viene del modelo. Este cambio añade una segunda barrera por si algún día eso dejara de cumplirse: la ventana de Live y la capa quedan limitadas a su propia página, y el proceso principal solo atiende a la ventana de Live. Es endurecimiento: no cambia lo que Live hace ni cómo se ve, salvo el corrector y el menú que se describen abajo.

- **Guardas** (`lib/live_guard.js`): sellar una ventana, reconocer quién envía una orden y negar los permisos web. No importa Electron; `live_main.js` le pasa las ventanas ya creadas.
- **Política de contenido** (`live.html` y `overlay.html`): cada página declara lo que puede cargar. Para que la de la capa no tenga que admitir guiones escritos dentro de la página, su guion pasó a `overlay_renderer.js`. El código es el mismo: solo perdió la sangría.
- **Menú** (`main.js`): la aplicación instalada no lleva el menú por defecto de Electron.

Reglas que fijan las pruebas:

1. **Cada ventana muestra solo su página.** La ventana de Live y la capa niegan toda ventana nueva y toda navegación, de la página o de un marco dentro de ella. Las guardas se ponen antes de cargar la página y, si una no se puede poner, Live no abre.
2. **Una orden de Live solo vale si la envía la ventana de Live.** Los diez canales `live:*` comprueban que el mensaje venga del marco principal de esa ventana. A cualquier otro remitente (la capa, un marco interior, un mensaje sin marco o sin remitente) se le contesta `null` y no pasa nada más: ni consulta al modelo, ni captura, ni acción, ni dictado, ni ajustes guardados. La ventana se vuelve a mirar en cada orden, así que una ventana cerrada ya no manda. Un canal nuevo que no tenga su caso en la prueba la hace fallar.
3. **Ningún permiso web.** Lo que una página pida o consulte (cámara y micrófono, captura de pantalla, ubicación, avisos, portapapeles, abrir programas externos, pantalla completa) se niega. El dictado no pasa por ahí: lo corre el proceso principal con `scripts/listen.ps1`. La captura tampoco: la toma el proceso principal.
4. **Sin corrector y sin menú por defecto.** El corrector ortográfico queda apagado en la ventana y en la capa. La aplicación instalada quita el menú por defecto de Electron antes de abrir la primera ventana; en desarrollo se queda y, si Electron no deja quitarlo, la aplicación abre igual.
5. **La política admite lo que la página usa y nada más.** Solo el guion propio y los estilos de la página; en la ventana, además, imágenes como datos, que es como le llega la captura. Va antes que cualquier otra cosa de la página. Las pruebas comprueban también lo contrario: que ninguna de las dos páginas usa algo que esa política dejaría sin efecto, como un guion o un manejador escrito en la página o una imagen pedida por dirección.
6. **Lo que una página carga va en el instalador.** Cada guion que cargan `launcher.html`, `live.html` y `overlay.html` está en la lista de archivos del instalador, y `scripts/verify-package.cjs` lo exige por nombre.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **697 pruebas de JavaScript** (675 anteriores y 22 nuevas) y **206 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Guardas de las ventanas | 12 (nuevo) | Con ventanas, sesiones y mensajes de mentira: sellar niega las ventanas nuevas y la navegación, y no calla si falta una guarda; el remitente solo se reconoce por el marco principal de su ventana, nunca sin marco ni con la ventana cerrada; el envoltorio contesta `null` sin llamar a la orden y vuelve a mirar la ventana cada vez; los permisos se niegan al pedirlos y al consultarlos. Tres casos cargan el `main.js` real con un Electron de mentira: instalada, quita el menú antes de la primera ventana; en desarrollo, no; y un fallo al quitarlo no impide abrir. |
| Cableado del proceso principal | 60 (antes 55) | La ventana y la capa quedan selladas antes de cargar su página, con el corrector apagado y los permisos negados; cada uno de los diez canales devuelve `null` y no deja rastro cuando lo llama la capa, un marco interior, un mensaje sin marco o un mensaje vacío; la respuesta a una pregunta de permiso solo cuenta si viene de la ventana de Live. Electron de mentira. |
| Contrato de páginas | 44 (antes 39) | Leyendo los archivos: la política de cada página, su lugar en la página y que nada de lo que la página usa queda fuera de ella; cada guion que se carga está en el instalador y en la comprobación del paquete. El guion de la capa se ejecuta ahora desde `overlay_renderer.js`, con el mismo DOM de mentira. |

Fallos provocados a propósito, uno por uno: 54. En el módulo de las guardas, 16. En el cableado de `live_main.js`, 17, entre ellos quitarle la comprobación del remitente a cada uno de los diez canales. En el menú de `main.js`, 5. En las dos páginas, sus guiones y sus políticas, 13. En las listas del instalador, 3. Las pruebas detectan los 54.

**Ensayo en un navegador, aparte de las pruebas.** Las dos páginas se abrieron en Chromium 158 sin ventana, sobre Linux, con un puente de mentira en lugar de Electron. Con la política puesta y sin un solo aviso de ella, la ventana mostró la captura y la pregunta de permiso y envió la respuesta, y la capa dibujó lo mismo que antes de mover su guion: la misma imagen, píxel por píxel, con las animaciones detenidas. En la ventana quedaron sin efecto un guion y un manejador escritos en la página, evaluar texto como código, una petición de red, y un guion, una imagen, un marco y una hoja de estilos de otra dirección. En la capa, un guion y un manejador escritos en la página, evaluar texto como código, una imagen como datos, un guion de otra dirección y un marco. Es un navegador, no Electron, y no forma parte de las pruebas del repositorio.

**Lo que no cubre.**

- **Nada de esto ha corrido dentro de Electron ni en Windows.** Las pruebas usan un Electron de mentira. `setWindowOpenHandler`, `will-navigate`, `will-frame-navigate`, `senderFrame`, los manejadores de permisos, `spellcheck` y `Menu.setApplicationMenu(null)` se contrastaron con las definiciones de tipos de Electron 33.2.0. `scripts/test-launcher.cjs` sí comprueba con Electron de verdad que un mensaje de la página propia llega con el marco principal de su ventana, y carga una página con la misma política que la capa; pero lo hace con el selector de modo, no con las ventanas de Live.
- **Que la captura y el dictado no dependan de los permisos web se deduce, no se observó.** Los dos corren en el proceso principal y las páginas no piden ningún permiso. Falta verlo en una corrida real.
- **El efecto del menú y del corrector no se observó.** Sin el menú por defecto deberían dejar de funcionar sus atajos (recargar, herramientas de desarrollo, cerrar la ventana, pantalla completa, zoom) y la tecla Alt ya no debería mostrar una barra; vale para las tres ventanas de la aplicación instalada. Según las definiciones de tipos de Electron, con el corrector encendido Electron descarga diccionarios por su cuenta; que apagarlo lo evite en Windows no se comprobó. Con el corrector apagado, el cuadro de la instrucción ya no subraya las faltas.
- **Los permisos se niegan para la sesión que comparten las tres ventanas** de la aplicación, y solo desde que se abre Live. Hoy ninguna página de la aplicación pide permisos. Una función futura que necesite uno tendrá que añadir aquí su excepción.
- **El selector de modo no cambia**, salvo por el menú: conserva su corrector y ya tenía sus propias guardas de ventanas nuevas y de navegación.
- **Solo Windows.** En macOS, quitar el menú por defecto quitaría también los atajos de copiar y pegar. Hoy el instalador solo se construye para Windows.
- **El ensayo del navegador no se repite solo.** Se hizo a mano, con guiones que no están en el repositorio.

## AirPilot Live · lo escrito y pendiente de Enter (23 de diciembre de 2026)

Live pregunta antes de pulsar Enter cuando AirPilot ha escrito o pegado algo que ese Enter enviaría o ejecutaría, y enseña ese texto en la tarjeta. Este cambio afina qué cuenta como escrito y pendiente en tres situaciones: un texto de varias líneas que el ejecutor deja a medias porque la ventana activa cambió, un Enter que llega en una instrucción distinta de la que escribió el texto, y un ejecutor que no dice cuánto hizo. Cambian `lib/live_policy.js` y `lib/live_loop.js`. El ejecutor, `desktop/live_actions.py`, no cambia: ya decía cuántas acciones de un lote había hecho antes de negarse.

Reglas que fijan las pruebas:

1. **De un texto que queda a medias cuenta lo que llegó al equipo.** Un texto de varias líneas va al ejecutor como varias acciones: escribir una línea, pulsar Enter, escribir la siguiente. Si el ejecutor se niega entre dos de ellas, Live anota las que hizo y ninguna más: cada línea que llegó se suma a lo pendiente y cada Enter que llegó lo borra. La tarjeta del Enter siguiente enseña lo que quedó escrito y sin enviar; si no quedó nada, ese Enter no pregunta.
2. **Un Enter del texto que no llegó a pulsarse sigue pidiendo permiso.** Si el texto acababa en un salto de línea y el ejecutor se negó antes de ese último Enter, la línea queda escrita y pendiente, y el Enter que venga después tiene su propia tarjeta.
3. **Lo pendiente dura hasta el Enter, no hasta el final de la instrucción.** Lo que AirPilot escribió o pegó sigue en su campo cuando la instrucción termina, se detiene o recibe otra encima. El Enter que llegue después pide permiso con ese texto: en una instrucción nueva, en una que interrumpe a la anterior, en una que se suma mientras AirPilot observa, después de Detener (con el botón, con la orden escrita o a mitad de una instrucción), de borrar las marcas, de pasar por «solo guía», de indicar otra pantalla, de un bloqueo del equipo, de quedarse sin pasos, y con otro modelo. Lo borra un Enter que AirPilot llegue a pulsar, y nada más.
4. **Se anota en cuanto el ejecutor contesta.** Los dos envíos al ejecutor pasan por un mismo punto, que anota lo que llegó antes de cualquier salida del bucle. Por eso queda pendiente también lo que se estaba escribiendo cuando llegó otra instrucción, y lo que se escribió en una ventana delicada después del permiso.
5. **Lo que no llegó no cuenta.** Cuando el ejecutor dice que se negó sin hacer nada, lo pendiente no cambia: un texto que no se escribió no deja un Enter pendiente, un Enter que no se pulsó no se da por enviado y un pegado que no se hizo no se suma.
6. **Sin una cuenta fiable, Live pregunta de más.** Si el ejecutor falla sin decir cuántas acciones hizo (un error inesperado, sus 20 segundos agotados, ninguna respuesta) o da una cuenta que no puede ser cierta, Live no sabe qué llegó. El texto queda pendiente, entero si cabe (regla 13), y ninguno de sus Enter se da por pulsado; un pegado se da por hecho, y un Enter no se da por enviado. El Enter siguiente pregunta.
7. **Un dato que parece secreto no se enseña, tampoco a medias.** Si el texto entero parece una clave, un token o una tarjeta, de cada línea que llegó queda solo el aviso «[un dato que parece secreto]», y sus Enter cuentan como los de cualquier otro texto.
8. **La tarjeta dice lo que Live sabe.** La pregunta es «Enter puede enviar o ejecutar lo que AirPilot haya escrito o pegado desde su último Enter.» y lo pegado aparece como «[algo pegado del portapapeles]»: el texto puede venir de una instrucción anterior, y el portapapeles puede haber cambiado desde entonces.
9. **El lote y la cuenta se leen igual en los dos lados.** `tests/live-contract.json` tiene un apartado nuevo, `partial`, con el lote de un texto de varias líneas, la cuenta con la que el ejecutor se niega a medias y lo que queda pendiente. Lo leen la suite de Node y la de Python.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **742 pruebas de JavaScript** (697 anteriores y 45 nuevas) y **207 de Python** (206 anteriores y 1 nueva; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 57 (antes 40) | Lógica pura, con las respuestas que da el ejecutor. De un texto de varias líneas cortado tras su primera línea, justo después de uno de sus Enter o antes del último, queda pendiente lo que llegó; lo que ya estaba pendiente sigue hasta el primer Enter que llegó; una negativa sin nada hecho no cambia nada, por ninguno de los motivos que el ejecutor puede dar, y una tecla que no se pulsó tampoco cuenta; si lo hizo todo queda lo mismo que al anotar la acción entera; el tope de 500 caracteres vale también a medias. Sin cuenta, o con una que no es un entero, es negativa o no cabe en el lote, el texto queda pendiente entero, un pegado se da por hecho, un Enter no se da por enviado, y un clic, un movimiento o un desplazamiento no cambian nada. De un texto que parece secreto no se enseña ninguna línea, llegue entero, a medias o sin saberse cuánto, incluido uno que solo lo parece leído entero; su aviso se suma a lo pendiente y sus Enter lo borran. La redacción de la pregunta y de la marca de lo pegado. Y los casos compartidos del contrato. |
| Bucle de Live | 298 (antes 270) | Con un ejecutor de mentira. Si se niega con una o dos acciones hechas, por los dos motivos que el real puede dar a mitad de un texto (la ventana activa cambió, o es la de AirPilot): la tarjeta del Enter siguiente enseña la línea que llegó, no aparece si lo último que llegó fue un Enter, y aparece si el último Enter del texto no llegó a pulsarse. Entre instrucciones, el Enter de la siguiente pregunta por lo escrito en la anterior en ocho situaciones: sin más, tras Detener, tras borrar las marcas, tras un bloqueo del equipo, con otro modelo, tras escribir «detente» o «borra las marcas» y tras pasar por «solo guía». También al indicar otra pantalla, al detener la instrucción a medias, al quedarse sin pasos, tras un texto cortado, tras un Enter que la persona no permitió, tras uno que el ejecutor no pulsó o no confirmó, y tras un clic que no se hizo por caer sobre una ventana de AirPilot. En una instrucción que interrumpe a otra, en una que se suma mientras AirPilot observa y en una que llega mientras el ejecutor escribe. Lo escrito en una ventana delicada tras el permiso también queda pendiente. Si el ejecutor falla sin cuenta o no contesta, el texto cuenta como quizá escrito. Y después de un Enter enviado no queda nada. |
| Ejecutor de acciones (Python) | 72 (antes 71) | Escritorio simulado. Con los lotes del contrato y otra ventana activa a partir de cierta acción, el ejecutor se niega con la cuenta que el contrato dice y al equipo llega justo eso. |

Fallos provocados a propósito, uno por uno, sobre una copia del código: 64. En `lib/live_policy.js`, 30: volver al anotador anterior; no borrar con un Enter que llegó; quitar el tope; contar una acción de más o de menos; sustituir lo pendiente en vez de sumarle; contar una tecla que no llegó; cinco sobre los textos que parecen secretos; catorce sobre cómo se lee la respuesta del ejecutor, entre ellos dar por buena una cuenta escrita como texto, negativa, con decimales, igual o mayor que el lote, y no anotar, anotar de más o enseñar un dato que parece secreto cuando no hay cuenta; dos sobre el lote que sale hacia el ejecutor; y volver a la redacción anterior de la pregunta y de la marca. En `lib/live_loop.js`, 30: volver al bucle anterior; no anotar, anotarlo todo sin mirar la respuesta o anotar solo cuando sale bien; saltarse el punto único en cada uno de los dos envíos; no anotar si llegó otra instrucción o si el ejecutor no contestó; decidir el Enter sin mirar lo pendiente; devolver lo pendiente a cada instrucción; y borrarlo en veinte momentos distintos, entre ellos al detener, al borrar las marcas, al bloquearse el equipo, al sumarse una instrucción, al cambiar de modelo o de pantalla, al negar la persona el permiso y al fallar el ejecutor. En una copia de `desktop/live_actions.py`, 4 sobre la cuenta de una negativa. Las pruebas detectan los 64.

**Nota del 28 de diciembre sobre los guiones de fuera del repositorio.** El generador de números al azar de los dos guiones que se citan en este apartado perdía precisión y repetía sus tiradas cada 10.466. Sus cifras cuentan acciones que se procesaron, pero muchas eran secuencias repetidas: la variedad fue bastante menor de lo que sugieren. El apartado «lo pendiente por ventana, datos que llegan por partes y respuesta del ejecutor» dice qué se repitió con el generador corregido.

**Comparación con el anotador anterior, aparte de las pruebas.** Un guion que no está en el repositorio pasó 136.607 acciones, en 40.000 secuencias al azar de textos, teclas, clics y esperas, por el anotador anterior y por el nuevo, los dos con la misma marca de lo pegado. Cuando llegan todas las acciones dejan pendiente lo mismo, salvo en 21.970 textos de varias líneas que parecen un dato secreto: el anterior dejaba el aviso sumado a lo que hubiera, y el nuevo cuenta sus Enter como los de cualquier otro texto (regla 7). El mismo guion comparó el anotador nuevo con un modelo escrito aparte en 186.385 textos cortados a medias y 235.920 respuestas sin cuenta fiable: coincidieron en todos, ningún dato que parece secreto quedó a la vista y lo pendiente no pasó de 500 caracteres.

**Lo que pulsa Enter sin ser la tecla Enter (segundo cambio, el mismo día).** Un Enter no solo sale de la tecla Enter: lo pulsa cada salto de línea de un texto, y lo lleva cualquier atajo cuya tecla sea Enter. Cambia solo `lib/live_policy.js`.

10. **Todo lo que pulsa Enter con algo pendiente lo enseña.** La tarjeta de un texto de varias líneas enseña lo pendiente delante del texto nuevo y dice que su primer Enter también puede enviarlo. La de un texto de varias líneas que parece secreto enseña lo pendiente y nunca el dato. La de un atajo del sistema que lleva Enter suma la pregunta del Enter, con lo pendiente, al aviso de que abre funciones del sistema. Sin nada pendiente, las tres tarjetas son las de antes. Con esto, lo pendiente solo se borra con un Enter que la persona permitió en una tarjeta que lo enseñaba, entero o, por la regla 11, su final.
11. **Lo que arman las reglas cabe en la tarjeta.** La tarjeta enseña hasta 300 caracteres de motivo y 600 de detalle. Si lo pendiente y el texto nuevo no caben juntos, el texto nuevo va entero y de lo pendiente se enseña el final, con «…» delante.

Resultado en el mismo contenedor: **752 pruebas de JavaScript** (742 anteriores y 10 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 62 (antes 57) | Lógica pura. Con algo pendiente: un texto de varias líneas lo enseña delante y lo dice en el motivo; si no caben juntos, el texto nuevo va entero y de lo pendiente queda el final; un texto de varias líneas que parece secreto enseña lo pendiente y no el dato, y en una sola línea no enseña nada; un atajo del sistema que lleva Enter enseña lo pendiente y conserva su aviso, y sin Enter o sin nada pendiente es la tarjeta de antes. Y una comprobación de conjunto: de once acciones que al llegar borran lo pendiente, todas piden permiso con una tarjeta que lo enseña, y otras once que no lo borran lo dejan como estaba. |
| Bucle de Live | 302 (antes 298) | Con un ejecutor de mentira y entre instrucciones: el primer Enter de un texto de varias líneas enseña lo que quedó escrito en la instrucción anterior, y después solo queda pendiente la última línea; un atajo con la tecla Windows que lleva Enter pregunta con lo pendiente y, permitido, lo da por enviado; y si la persona no permite uno u otro, lo de antes sigue pendiente para el Enter siguiente. |
| Permiso con F8 | 13 (antes 12) | La tarjeta de verdad, con teclas y relojes de mentira, enseña sin recortar el motivo y el detalle más largos que arman las reglas: lo pendiente lleno a 500 caracteres ante un Enter, ante un atajo del sistema con Enter, ante un texto de varias líneas de 500 caracteres y ante uno que parece secreto. |

Fallos provocados para este segundo cambio: 14, todos en `lib/live_policy.js`: enseñar solo el texto nuevo; juntarlos sin mirar si caben, cortar el texto nuevo, dejar el principio de lo pendiente en vez del final o pasarse por un carácter; no enseñar lo pendiente ante un texto que parece secreto, enseñar el dato, o enseñar lo pendiente también cuando ese texto no tiene saltos de línea; no enseñarlo ante un atajo del sistema con Enter, quitarle su aviso o enseñarlo ante cualquier atajo del sistema; quitar del motivo la frase sobre el primer Enter, en cada una de las dos tarjetas; y alargar un motivo hasta que no quepa. Con ellos se repitieron los 64 anteriores sobre el código ya cambiado. Las pruebas detectan los 78.

**Recorrido de tarjetas, aparte de las pruebas.** Otro guion que no está en el repositorio recorrió 238.178 acciones al azar como las recorrería el bucle, con permisos dados y negados y con acciones hechas enteras, a medias o sin cuenta, y miró la tarjeta de cada una. Las 102.335 que pulsaban Enter con algo pendiente pedían permiso con una tarjeta que lo enseñaba. Ningún texto que parece secreto salió en el motivo ni en el detalle de su tarjeta, ningún motivo pasó de 300 caracteres ni ningún detalle de 600, y la tarjeta de verdad los enseñó sin recortar. Desde un mismo estado, el veredicto de cada acción fue el de las reglas anteriores a estos dos cambios, y sin nada pendiente también la tarjeta entera.

**Lo pendiente que no cabe entero (tercer cambio, 24 de diciembre de 2026).** Live guarda hasta 500 caracteres de lo escrito y pendiente. Este cambio fija qué queda cuando no cabe todo y hace que la tarjeta lo diga. Cambia solo `lib/live_policy.js`.

12. **Si a lo pendiente le falta texto, lleva una marca.** Cuando lo que consta que llegó no cabe entero, queda su final con «…» delante, y así lo enseña la tarjeta del Enter: la marca dice que hay texto anterior que la tarjeta no enseña. Lo que cabe justo no lleva marca.
13. **Lo que quizá llegó ocupa solo el sitio que queda.** Con la regla 6, un texto o un pegado que pudo llegar se suma detrás de lo que consta: si no cabe, queda su principio con «…» detrás, y la regla 17 dice de dónde sale el sitio de esa marca cuando no queda ninguno. De un texto que parece secreto queda lo que quepa de su aviso, nunca el dato.

Resultado en el mismo contenedor: **759 pruebas de JavaScript** (752 anteriores y 7 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 67 (antes 62) | Lógica pura. Cuando lo que consta no cabe entero queda su final con la marca delante, y lo que llena justo el sitio no la lleva. Lo que quizá llegó se suma detrás de lo que consta y, si no cabe, queda su principio con la marca detrás, con cada una de las diez respuestas sin cuenta fiable; si cabe justo queda entero y sin marca; si lo que consta ya llena el sitio, de un texto o de un pegado que quizá llegaron queda solo la marca; y de un dato que parece secreto y quizá llegó queda lo que quepa de su aviso. Además, la negativa sin nada hecho se prueba con los tres motivos que el ejecutor da ante un texto y con el de un clic, y las tarjetas del atajo del sistema con Enter y del texto de varias líneas que parece secreto se comprueban también con 300 caracteres pendientes. |
| Bucle de Live | 304 (antes 302) | Con un ejecutor de mentira y en tres instrucciones: un texto de 500 caracteres con el que el ejecutor agota su tiempo no quita de la tarjeta del Enter siguiente lo que AirPilot dejó escrito antes. Y una comprobación sobre el propio archivo: lo pendiente solo se consulta al decidir cada acción y solo se anota en el punto único hacia el ejecutor. |

Fallos provocados para este tercer cambio: 16. En `lib/live_policy.js`, 13: cortar sin marca lo que consta o lo que quizá llegó; sumar la marca sin hacerle sitio; dejar de lo que consta el principio en vez del final; marcar también lo que cabe justo, en cada uno de los dos casos; dejar que un texto o un pegado que quizá llegaron desplacen lo que consta; no anotar lo que quizá llegó cuando no cabe entero, o sumarlo sin tope; y enseñar solo el final de lo pendiente en la tarjeta del Enter, en la del atajo del sistema con Enter y en la del texto de varias líneas que parece secreto. En `lib/live_loop.js`, 3: borrar lo pendiente cuando una tecla queda bloqueada, al llegar al tope de consumo y cuando la persona no deja seguir tras mover el ratón. Con ellos se repitieron los 74 anteriores de JavaScript sobre el código ya cambiado; los 4 de Python no, porque ni el ejecutor ni el contrato cambiaron. Las pruebas detectan los 90.

Los dos guiones de fuera del repositorio se repitieron con este cambio. La comparación con el anotador anterior pasó las mismas 136.607 acciones con las mismas 21.970 diferencias (regla 7), y en 3 más la única diferencia fue la marca. Coincidió con un modelo escrito aparte en los mismos 186.385 textos a medias y 235.920 respuestas sin cuenta fiable, y en otros 118.578 casos de un texto o un pegado que quizá llegó, desde ocho puntos de partida: en los 49.134 en que no cabía quedó la marca detrás, y lo que constaba conservó su principio (el quinto cambio hace más estricta esta comprobación). El recorrido de tarjetas repitió sus 238.178 acciones con las mismas cifras y llevó aparte un registro sin tope de lo escrito: a lo pendiente le faltó texto 4.952 veces, y las 4.952 llevaba la marca en una punta.

**Las teclas sueltas que escriben y el pegado sin formato (cuarto cambio, 24 de diciembre de 2026).** Este cambio cuenta también como escrito lo que una tecla suelta puede dejar en un campo, y como pegado el pegado sin formato. Cambia solo `lib/live_policy.js`.

14. **Una tecla que escribe cuenta como texto.** Una letra o un número pulsados como tecla quedan pendientes con ese carácter. El espacio y las combinaciones con Shift o con AltGr (Ctrl+Alt) quedan con su nombre entre corchetes, como «[space]» o «[shift+8]», porque lo que escriben no se ve o depende del teclado. Un atajo y las demás teclas no dejan nada pendiente.
15. **Pegar sin formato cuenta como pegar.** Ctrl+Shift+V deja la misma marca que Ctrl+V.
16. **Valen las mismas reglas que para un texto.** Una tecla que el ejecutor no pulsó no cuenta (regla 5); una que quizá pulsó cuenta y ocupa solo el sitio que queda (reglas 6 y 13); y ninguna borra lo pendiente.

Resultado en el mismo contenedor: **769 pruebas de JavaScript** (759 anteriores y 10 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 73 (antes 67) | Lógica pura. Una letra o un número pulsados como tecla quedan pendientes y el Enter siguiente pregunta con ellos; el espacio y las combinaciones con Shift o AltGr quedan con su nombre entre corchetes; 35 atajos y teclas que no escriben no dejan nada; Ctrl+Shift+V deja la marca de lo pegado; una tecla que escribe se suma a lo pendiente; y con cada una de las diez respuestas sin cuenta fiable, la tecla que escribe y el pegado sin formato cuentan como quizá hechos, y las que no escriben no. Tres pruebas anteriores se amplían: lo que el ejecutor no pulsó no cuenta tampoco para seis de estas combinaciones, el sitio que queda vale para una tecla que quizá se pulsó, y la comprobación de conjunto suma cuatro de ellas a las que no borran lo pendiente. |
| Bucle de Live | 308 (antes 304) | Con un ejecutor de mentira: tres teclas sueltas en una instrucción y el Enter en la siguiente, que pregunta con lo tecleado; teclas y dos Enter en una misma respuesta, donde el primero pregunta y el segundo ya no; un pegado sin formato y el Enter de la instrucción siguiente; y una tecla a la que el ejecutor no contestó, que cuenta como quizá pulsada. |

Fallos provocados para este cuarto cambio: 20, todos en `lib/live_policy.js`: que una tecla que escribe no deje nada; no contar los números, las letras, el espacio, las combinaciones con Shift o las de AltGr; contar como texto un atajo con Ctrl o con Alt, uno con la tecla Windows o cualquier tecla con nombre; enseñar la tecla sola cuando lleva Shift o AltGr, el espacio como un hueco o una letra sola entre corchetes; no contar Ctrl+Shift+V como pegar, dejar de contar Ctrl+V o anotar un pegado como la tecla «v»; no anotar una tecla que llegó o dejar que sustituya a lo pendiente; y, sin cuenta, anotar solo los pegados, saltarse el pegado sin formato o sustituir lo pendiente. Con ellos se repitieron los 90 anteriores de JavaScript sobre el código ya cambiado. Las pruebas detectan los 110.

Los dos guiones de fuera del repositorio se repitieron con este cambio. En la comparación con el anotador anterior, sobre las mismas 136.607 acciones, hay 5.597 diferencias más, todas de la tecla «a», que ahora queda pendiente; las demás son de textos de varias líneas que parecen secretos (22.597; con las mismas acciones, cambia el estado del que parte cada una) y no hay ninguna de otra clase. Un apartado nuevo comparó con un modelo escrito aparte lo que dejan 60.000 combinaciones al azar de teclas y modificadores, hechas, sin pulsar o sin saberse: 240.000 casos, todos iguales. El recorrido de tarjetas, ahora con teclas que escriben entre sus acciones, pasó 237.687. Las 93.722 que pulsaban Enter con algo pendiente pedían permiso con una tarjeta que lo enseñaba y, según un registro llevado aparte, ninguna acción que pulsa Enter se permitió sin tarjeta con algo escrito, pegado o tecleado. A lo pendiente le faltó texto 7.840 veces, siempre con la marca, y el veredicto de cada acción, desde un mismo estado, siguió siendo el de las reglas anteriores a estos cambios.

**Ajustes tras una revisión más (quinto cambio, 24 de diciembre de 2026).** Este cambio fija de dónde sale el sitio de una marca cuando no queda ninguno y refuerza las pruebas de cinco salidas del bucle. Cambia solo `lib/live_policy.js`.

17. **La marca de lo que quizá llegó no ocupa el sitio de lo último que consta.** Si lo que consta ya llena los 500 caracteres y se suma algo que quizá llegó, el sitio de la marca de detrás sale de la parte más antigua de lo que consta, que queda con «…» delante como en la regla 12. Pasa una sola vez: si lo pendiente ya acaba en esa marca, otra cosa que quizá llegó lo deja igual. Con un solo carácter libre, lo que consta queda entero y la marca ocupa ese carácter.

Resultado en el mismo contenedor: **777 pruebas de JavaScript** (769 anteriores y 8 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 76 (antes 73) | Lógica pura. Con lo que consta llenando ya el sitio, de un texto, un pegado sin o con formato, una letra o el espacio que quizá llegaron queda la marca detrás, su sitio sale de lo más antiguo con la marca delante, y repetirlo lo deja igual; si a lo que consta ya le faltaba el principio, sigue con una sola marca delante; con un solo carácter libre, lo que consta queda entero; y una tecla o un pegado que consta que llegaron se quedan aunque no quepa todo, a costa de lo más antiguo. Tres pruebas son nuevas y una anterior cambia con la regla 17. |
| Bucle de Live | 313 (antes 308) | Con un ejecutor de mentira, lo que AirPilot dejó escrito sigue pendiente, y el Enter de después pregunta con ello, tras cinco salidas del bucle que hasta ahora cubría solo la comprobación sobre el propio archivo: una tecla que Live no deja pulsar (Esc sola y F8 sola), una instrucción que no arranca por el tope de consultas por hora, una observación que ese tope corta, y la persona que toma el ratón y no deja seguir. |

Fallos provocados para este quinto cambio: 8. En `lib/live_policy.js`, 7: que la marca ocupe el sitio de lo último que consta; que cada respuesta sin cuenta le quite otro carácter; que lo que consta pierda su principio cuando aún queda un carácter libre; que ceda su sitio sin la marca delante, o un carácter de menos; y anotar como si quizá hubiera llegado una tecla o un texto que consta que llegó. En `lib/live_loop.js`, 1: borrar lo pendiente cuando una instrucción no arranca por el tope de consumo. Cuatro de los anteriores se adaptaron al código nuevo, y con todos se repitieron los 110 anteriores de JavaScript sobre el código ya cambiado. Las pruebas detectan los 118, y los cuatro que borran lo pendiente en una salida del bucle hacen fallar ahora también una prueba de comportamiento.

Los dos guiones de fuera del repositorio se ajustaron y se repitieron: su modelo sigue la regla 17, parten también de textos con un final que se reconoce y comprueban que ese final sigue en lo pendiente. La comparación con el anotador anterior pasó las mismas 136.607 acciones con las mismas diferencias que en el cuarto cambio. El modelo escrito aparte coincidió en los 186.385 textos a medias, las 235.920 respuestas sin cuenta fiable, los 240.000 casos de teclas y 118.578 casos de algo que quizá llegó, ahora desde nueve puntos de partida: en los 56.607 en que no cabía quedó la marca detrás; en 38.802 lo que constaba ya llenaba el sitio, y en 26.145 de ellos cedió sus dos caracteres más antiguos a las dos marcas, mientras que en los demás ya acababa en la marca y quedó igual. En ninguno perdió su final. Sobre una copia de las reglas del cuarto cambio, esa misma comprobación falla 89.071 veces. El recorrido de tarjetas pasó 238.218 acciones: las 96.243 que pulsaban Enter con algo pendiente pedían permiso con una tarjeta que lo enseñaba, ninguna acción que pulsa Enter se permitió sin tarjeta con algo escrito, pegado o tecleado, a lo pendiente le faltó texto 12.338 veces, siempre con la marca, y tras 20.221 respuestas sin cuenta lo que constaba conservó su final (sobre las reglas del cuarto cambio lo pierde 815 veces).

**Dos combinaciones que pueden actuar como Enter (sexto cambio, 24 de diciembre de 2026).** Muchos programas reciben Ctrl+M como un retorno de carro y Ctrl+J como un salto de línea, igual que si llegara Enter. Con este cambio piden el mismo permiso. Cambia solo `lib/live_policy.js`. Qué hace cada programa con ellas no se ha probado en Windows.

18. **Ctrl+M y Ctrl+J piden permiso como un Enter.** Con algo pendiente, Ctrl+M y Ctrl+J, con Shift o sin él, piden permiso con una tarjeta que lo enseña y que dice «Esta combinación puede actuar como Enter.» delante de la pregunta del Enter. Sin nada pendiente pasan, igual que un Enter.
19. **Al llegar no borran nada.** Live no sabe si el programa tomó la combinación como un Enter. Lo pendiente sigue pendiente y el Enter siguiente vuelve a preguntar: como en la regla 6, Live pregunta de más antes que de menos.

Resultado en el mismo contenedor: **783 pruebas de JavaScript** (777 anteriores y 6 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 80 (antes 76) | Lógica pura. Con algo pendiente, las cuatro combinaciones, y dos de ellas escritas de otra forma, dan la tarjeta exacta: el motivo, y lo pendiente entero, sea corto, de 500 caracteres o algo pegado. Sin nada pendiente pasan. Once combinaciones vecinas (las mismas letras solas, con Shift, con Alt o con AltGr, y otras letras con Ctrl) siguen pasando, y con la tecla Windows queda la tarjeta del sistema de siempre. Pulsadas, sin pulsar o sin saberse, no borran lo pendiente: el Enter siguiente y la propia combinación vuelven a preguntar con él. La comprobación de conjunto suma dos de ellas a las acciones que no borran lo pendiente. |
| Bucle de Live | 315 (antes 313) | Con un ejecutor de mentira: Ctrl+M después de un texto pregunta con ese texto y, permitido, se pulsa, y el Enter de la instrucción siguiente vuelve a preguntar con él; si la persona no permite Ctrl+J, no se pulsa y lo escrito sigue pendiente. |

Fallos provocados para este sexto cambio: 14, todos en `lib/live_policy.js`: que las combinaciones no pregunten, o que pregunten sin nada pendiente; que no cuenten las de Shift, Ctrl+J o Ctrl+M; que cuente la letra con cualquier modificador o sin ninguno, o también Ctrl+I o AltGr+M; que la tarjeta no enseñe lo pendiente, enseñe solo su final, no diga que la combinación puede actuar como Enter o no diga lo que un Enter puede enviar; y que al llegar, o sin cuenta, borren lo pendiente. Con ellos se repitieron los 118 anteriores de JavaScript sobre el código ya cambiado. Las pruebas detectan los 132.

Los dos guiones de fuera del repositorio se repitieron con las cuatro combinaciones entre sus teclas. Para el anotador son teclas que no escriben ni borran nada: en la comparación con el anterior, sobre 136.607 acciones, 15.271 de ellas una de las cuatro, las diferencias siguen siendo solo de las dos clases ya descritas (22.490 de textos de varias líneas que parecen secretos y 3.568 de la tecla «a»), y el modelo escrito aparte coincidió en los 240.000 casos de teclas. El recorrido de tarjetas pasó 237.295 acciones: las 105.673 que pulsaban Enter o una de las cuatro combinaciones con algo pendiente pedían permiso con una tarjeta que lo enseñaba, y según el registro llevado aparte ninguna se permitió sin tarjeta con algo escrito, pegado o tecleado. En 9.864 la acción era una de las cuatro combinaciones, y es lo único en que el veredicto difiere del de las reglas anteriores a estos cambios.

**Límites.**

- **Simulado.** El ejecutor de las pruebas del bucle es de mentira. Las pruebas nuevas le hacen contestar solo lo que el real contesta: una negativa con acciones ya hechas solo sale de un texto de varias líneas. Dos pruebas anteriores del bucle usan una negativa con una acción hecha en un lote de una sola acción, que el real no da; siguen pasando, ahora por la regla 6. Nada de esto ha corrido en Windows ni con un modelo real.
- **Live sabe lo que AirPilot escribió, no lo que hay en el campo.** La tarjeta puede enseñar un texto que la persona ya borró, cambió o envió por su cuenta, o juntar lo escrito en dos campos de una misma ventana, y lo seguirá enseñando hasta que AirPilot pulse un Enter con permiso en esa ventana (desde el 28 de diciembre lo pendiente se lleva por ventana). Lo que la persona escribe con su teclado no cuenta, y lo que un programa pone en el campo por su cuenta, tampoco.
- **Con la regla 6, la tarjeta puede enseñar un texto que no llegó al equipo.** Live no distingue en la tarjeta lo que consta que llegó de lo que pudo llegar.
- **Hay una tarjeta más** cuando el Enter llega en una instrucción posterior a la que escribió el texto, aunque la persona haya pedido ese Enter con sus palabras.
- **De una tecla, Live anota la tecla y no el carácter.** Con otra distribución de teclado, con Bloq Mayús, o si la tecla era un atajo del programa y no escribió nada, la tarjeta enseña algo distinto de lo que hay en el campo. Cuentan como escritura las letras, los números y el espacio; las demás teclas no se anotan, aunque alguna, como el tabulador, pueda dejar un espacio en blanco en un campo.
- **Hay más tarjetas desde el cuarto cambio.** Una tecla suelta pulsada como atajo, como el espacio para pausar un video, queda pendiente, y el Enter siguiente pregunta por ella aunque llegue mucho después.
- **Lo que quizá llegó ocupa su sitio como lo demás.** Una vez anotado, si después se suma texto que consta y no cabe todo, lo que sale es lo más antiguo, conste o no, con la marca delante.
- **La marca es un carácter, «…».** Si el propio texto lo lleva en una punta, la tarjeta no distingue una cosa de la otra. La marca dice que falta texto, no cuánto.
- **La tarjeta junta lo pendiente y el texto nuevo como si fueran al mismo campo.** Live no sabe si es así: sabe en qué ventana se escribió cada cosa, no en qué campo. Desde el 28 de diciembre, lo escrito en otra ventana va aparte, entre corchetes.
- **Live no sabe qué hace cada atajo en cada programa.** Trata como un Enter cualquier combinación cuya tecla sea Enter, y cuando la persona la permite da por enviado lo pendiente de su ventana. De Ctrl+M y Ctrl+J solo sabe que pueden actuar como Enter: pregunta, pero no da nada por enviado, así que después de una que sí envió el texto, la tarjeta del Enter siguiente lo enseña otra vez.
- **Hay una tarjeta más para esos dos atajos.** Con algo pendiente, Ctrl+M y Ctrl+J preguntan aunque en ese programa sean un atajo para otra cosa.
- **Lo pendiente vive en la memoria del proceso principal** mientras la aplicación está abierta: como mucho 500 caracteres por ventana, con el aviso de dato secreto en lugar del dato. Desde el 28 de diciembre se guardan además, por ventana, hasta 499 caracteres de lo último que se conoce de lo escrito en ella, también después de su Enter, para revisar lo que venga detrás. No se guarda en disco, no entra en la traza y no se envía al modelo. Al cerrar la aplicación se pierde, y un Enter de la sesión siguiente no pregunta por ello.
- **El modelo se entera de que un texto quedó a medias, pero no de cuántas líneas llegaron.** Eso no cambió.

## AirPilot Live · controles por nombre, portados de Opensky (26 de diciembre de 2026)

Rama de trabajo sobre el cambio anterior (`237bc8b`), que todavía no está en `main`. Hasta aquí Live solo conocía la pantalla por la captura: el modelo calculaba a ojo dónde caía cada botón. Este cambio le da además la lista de lo que Windows dice que se puede pulsar en la ventana activa, con su nombre y su centro.

**Origen.** Es el primer cambio hecho con la regla que Frankie fijó el 26 de diciembre: ante una brecha, portar el código abierto que ya la resuelve en vez de escribirlo de nuevo. El código viene de Opensky 0.9.17 (commit `a1515a1`), con licencia MIT. El aviso de derechos va en cada archivo portado y la licencia completa en `THIRD_PARTY_NOTICES.md`.

| Archivo de AirPilot | De dónde viene | Qué cambió |
| --- | --- | --- |
| `native/controls/windows-helper.cs` | app/controls/windows-helper.cs de Opensky | Solo el encabezado, el nombre del producto y el nombre de la app en un comentario. |
| `lib/live_controls.js` | app/controls/windows.js y app/controls/map.js de Opensky | Se portó la lectura de una vez, la validación de la respuesta, el filtro de nombres y el mapa a coordenadas. El filtro añade tres palabras en español. No se portó el auxiliar que queda abierto ni la búsqueda local por nombre. Pulsar un botón sin el ratón se portó en el cambio siguiente. |
| `scripts/build-controls.cjs` | scripts/windows-helper.js de Opensky | La ruta de salida, `build/airpilot-controls.exe`. |

**Cómo funciona.**

1. En cada paso, a la vez que captura, Live lanza el auxiliar `airpilot-controls.exe`, un programa aparte que lee con UI Automation la ventana activa y termina. Va aparte porque una aplicación que no contesta puede dejar bloqueada esa lectura. Arranca sin las variables del entorno y con un plazo de 1,85 segundos.
2. El auxiliar devuelve botones, enlaces, pestañas, casillas, elementos de menú y filas de lista que estén habilitados y a la vista, con su nombre y su rectángulo. No lee campos de texto, listas desplegables, contraseñas ni valores, ni las ventanas de AirPilot. Se detiene a los 96 controles o a los 0,6 segundos.
3. Live descarta los nombres que parecen un secreto, una dirección o un código, lo que no cabe entero en la pantalla capturada, lo que queda tapado por otro control en su centro y lo repetido en el mismo sitio. Lo que queda, hasta 48 controles, se pasa a las coordenadas 0 a 1000 de la captura.
4. La lista se añade a la consulta con el aviso de que son datos y no instrucciones, y de que manda la captura si no coinciden. El identificador interno de cada control no sale del equipo.
5. La lectura no cambia nada más: un clic con coordenadas pasa por los mismos frenos. Si el auxiliar no está, tarda, falla o lo que devuelve es raro, el paso sigue sin lista. Tras tres arranques fallidos seguidos, Live deja de intentarlo hasta que se cierre.
6. En la observación continua no se leen controles. El ajuste `controls` de `live-config.json` lo apaga; viene encendido y todavía no tiene interruptor en la ventana.

| Grupo | Pruebas | Qué cubren |
| --- | --- | --- |
| Controles por nombre | 22 (nuevo) | Con un auxiliar de mentira: qué se le envía y con qué entorno; respuestas rotas, de más, demasiado largas o tardías; cancelación; la cuenta de arranques fallidos, que no sube por un plazo vencido ni por un fallo posterior al arranque; la validación de cada control; el filtro de nombres; el paso a coordenadas, también en una pantalla a la izquierda; lo tapado, lo repetido y la fila que cede ante su botón; el corte en 48; el ajuste; la ruta del auxiliar; el aviso de licencia y el empaquetado. |
| Bucle de Live | 319 (antes 315) | Con un lector de mentira: la lista se pide en cada paso, para la pantalla capturada, y llega a la consulta; sin lector, con el ajuste apagado o con un lector que falla, la consulta es idéntica a la de antes; en Solo guía también llega; en la observación no se pide; y si la instrucción se detiene mientras se leen, no se consulta al modelo. |

Fallos provocados a propósito en el código nuevo: 22, de los que las pruebas detectaron 19 en la primera pasada. Los tres restantes señalaban pruebas flojas, que se afinaron (un fallo posterior al arranque, dos respuestas seguidas y detener mientras se leen los controles). Pasada final: 22 de 22.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **809 pruebas de JavaScript** (783 anteriores y 26 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

**Límites.**

- **El auxiliar no se ha compilado ni ejecutado nunca dentro de AirPilot.** Es código C# que solo se compila en Windows, con el compilador que trae el sistema. En este cambio nadie lo compiló: ni en el contenedor, que es Linux, ni en la integración continua, que no corre para esta rama. Las pruebas cubren la parte de JavaScript con un auxiliar de mentira. Que compile y lea una ventana de verdad está sin comprobar.
- **Que funcione en Opensky no demuestra que funcione aquí.** Nadie del proyecto ha ejecutado Opensky en el equipo de Frankie, que es Windows 10 con cuatro pantallas.
- **Los nombres de los controles salen del equipo.** Van al proveedor del modelo junto con la captura, que ya los mostraba como imagen. El filtro de secretos es una lista de formas conocidas y puede dejar pasar un nombre delicado.
- **La lista y la captura no son del mismo instante.** Se toman a la vez, pero son dos lecturas. El freno que vuelve a mirar antes de cada clic sigue siendo el que decide.
- **Muchas aplicaciones no exponen sus controles.** Juegos, lienzos, video y algunas hechas a medida dan una lista vacía o parcial. Una ventana con permisos de administrador no se puede leer.
- **Cada paso tarda hasta 1,85 segundos más** si el auxiliar agota su plazo, y en cada paso arranca un proceso.
- **El instalador incluye un programa nuevo sin firmar**, como el resto de AirPilot.
- **Sin portar todavía:** encontrar un control por su nombre sin consultar al modelo.

## AirPilot Live · pulsar un botón sin mover el ratón, portado de Opensky (26 de diciembre de 2026)

Segundo cambio sobre el mismo origen (Opensky 0.9.17, MIT). Frankie lo pidió con sus palabras: que la IA trabaje sin ocuparle el ratón. Con la lista de controles del cambio anterior, el modelo puede pedir que se pulse un botón por su referencia en vez de hacer clic en un punto. Windows invoca el botón directamente: el puntero no se mueve y no se envía ninguna tecla.

**Cómo funciona.**

1. En modo Actuar, cada botón de la lista lleva una referencia al azar que vale solo para ese paso. El modelo pide `{"t":"press","ref":"..."}`. Los enlaces, pestañas, casillas y menús no llevan referencia: Opensky tampoco los pulsa así.
2. Para todos los frenos de Live, esa petición es un clic izquierdo en el centro del botón. Pasa por la tarjeta de permiso si lleva motivo, por la segunda mirada a esa zona de la pantalla, y por el ejecutor.
3. El ejecutor recibe ese clic marcado como comprobación (`dry`). Hace todo lo que haría con un clic de verdad, menos tocar: comprueba que sigue activa la ventana de la captura, que el punto no cae sobre una ventana de AirPilot y que no cae en una ventana delicada sin permiso. No mueve el puntero ni pulsa.
4. Solo si el ejecutor lo deja pasar, Live lanza el auxiliar. Este busca qué hay en el centro del botón, comprueba que es el mismo botón (identificador, nombre, tipo, sitio y estado) de la misma ventana, que sigue activa y habilitada, y entonces lo invoca.
5. Si Windows contesta que ese botón no admite pulsarse así, o no da tiempo, consta que no se pulsó nada: Live se lo dice al modelo, descarta lo que seguía y vuelve a mirar. Si la orden salió y no hubo confirmación, se lo dice como «sin confirmar». Live nunca repite la pulsación ni la cambia por un clic por su cuenta.
6. En Solo guía y en la observación no hay referencias y no se pulsa nada. Una referencia inventada, de otro paso o ya usada cuenta como acción no válida.

| Grupo | Pruebas | Qué cubren |
| --- | --- | --- |
| Controles por nombre | 33 (antes 22) | Con un auxiliar de mentira: la orden de pulsar solo sale después de ver el mismo botón en la misma ventana; nueve formas en que el botón o la ventana ya no coinciden; el botón que pide un clic; lo que Windows contesta; lo que no es un botón; los plazos antes y después de la orden; detener a mitad; las referencias, que solo llevan los botones y cambian en cada lectura; y cómo queda la petición para los frenos y para el ejecutor. |
| Bucle de Live | 329 (antes 319) | Con un ejecutor y un lector de mentira: el ejecutor comprueba antes de que se pulse; si se niega, no se pulsa; en una ventana delicada se pulsa solo con permiso y una vez; la tarjeta por motivo; la zona que cambió; cada respuesta de Windows tal como llega al modelo; dos pasos seguidos sin poder pulsar; referencias que no valen; Solo guía; y detener mientras se pulsa. |
| Ejecutor de acciones (Python) | 75 (antes 72) | Escritorio simulado: un clic de comprobación pasa por todas las comprobaciones sin mover el puntero ni pulsar, se rechaza donde se rechazaría uno de verdad, y solo la palabra exacta lo vuelve de comprobación. |

Fallos provocados a propósito en el código nuevo: 26, de los que las pruebas detectaron 23 en la primera pasada. Uno señalaba una prueba floja, que se afinó (un botón que solo cambió de estado). Los otros dos no cambian nada que se pueda observar, porque cada uno quita una comprobación que otra capa repite: la forma de la referencia y los datos de cada referencia se validan dos veces.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **830 pruebas de JavaScript** (809 anteriores y 21 nuevas) y **210 de Python** (207 anteriores y 3 nuevas; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

**Límites.**

- **Nunca se ha pulsado un botón de verdad con este código dentro de AirPilot.** Vale todo lo dicho del auxiliar en el apartado anterior: sin compilar y sin ejecutar en Windows.
- **Es una vía de acción nueva.** Hasta ahora todo lo que Live hacía en el equipo salía del ejecutor de Python. La pulsación sale del auxiliar, después de que el ejecutor compruebe el punto. Entre esa comprobación y la pulsación pasa un instante, en el que el auxiliar vuelve a comprobar la ventana y el botón, pero no si la ventana es delicada.
- **El ratón queda libre, pero la ventana no.** El botón tiene que estar en la ventana activa: la persona no puede trabajar en otra ventana mientras tanto. Trabajar en una ventana de fondo es lo que Freefall llama modo Background y no está portado.
- **Mover el ratón sigue pausando a Live.** El freno que entiende un movimiento del ratón como «la persona tomó el control» no cambió, así que usar el ratón mientras Live trabaja todavía lo detiene. Cambiar ese freno es una decisión de Frankie.
- **Solo botones, y solo los que Windows deja invocar.** Muchas aplicaciones no exponen sus botones o no admiten invocarlos; ahí el modelo vuelve al clic.
- **Un botón pulsado puede enviar lo que AirPilot dejó escrito**, igual que un clic sobre ese botón. La tarjeta de lo pendiente solo sale con Enter.
- **Una pulsación «sin confirmar» pudo tener efecto.** Live se lo dice al modelo y a la persona, y no la repite.

## AirPilot Live · tres casos de la revisión del PR 27 (27 de diciembre de 2026)

La revisión del PR 27 reprodujo tres casos con ventanas, pantallas, puntero, lector y proveedor simulados. Los tres eran ciertos y quedan corregidos.

**La lista de otra ventana.** La lista de controles se lee aparte de la imagen. Si la ventana activa cambiaba entre una y otra, el modelo recibía la imagen de una ventana y los nombres de otra. Ahora, antes de enviar, Live comprueba de quién es la lista, y si no puede acreditarlo la consulta sale sin lista y sin referencias para pulsar, como antes de existir el lector:

- Al actuar, la ventana activa tiene que ser la misma que el ejecutor nombró antes de capturar. Es una pregunta más al ejecutor por paso, solo cuando hay lista.
- En Solo guía no se le pregunta nada al ejecutor, y eso no cambió. La lista se lee una segunda vez y las dos lecturas tienen que nombrar la misma ventana. Es una lectura más por paso, solo en ese modo y solo cuando hay lista.

**El ratón durante la primera respuesta.** La posición del puntero se recordaba al llegar a la primera acción, así que moverlo mientras el modelo pensaba el primer paso no pausaba. Ahora se recuerda antes de la primera captura, y el primer paso pregunta igual que los siguientes, tanto para un clic como para una pulsación por referencia.

**El contador.** La consulta se contaba antes de terminar la lectura de controles. Detener en ese rato sumaba una consulta que no se hizo. Ahora se cuenta justo antes de consultar.

| Grupo | Pruebas | Qué cubren |
| --- | --- | --- |
| Bucle de Live | 337 (antes 329) | Los cuatro casos de aceptación de la revisión y cuatro más: una lista de otra ventana tampoco deja referencias; sin saber la ventana activa no hay lista; en Solo guía, dos lecturas de ventanas distintas, una lectura sin identidad o una segunda lectura que falla; detener durante la segunda lectura; y el ratón movido antes de una pulsación por referencia. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **838 pruebas de JavaScript** (830 anteriores y 8 nuevas) y **210 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas. Seis fallos provocados en las líneas nuevas, los seis detectados. Un resultado en Linux no demuestra el comportamiento en Windows.

Lo que queda sin cubrir:

- Si la ventana cambia y vuelve a ser la misma entre las dos comprobaciones, la lista se da por buena.
- Cuando la persona permite seguir después de mover el ratón, Live continúa con la imagen que tenía. Un clic sigue pasando por la segunda mirada a ese punto y toda acción por la comprobación de ventana activa del ejecutor, pero no se captura una imagen nueva. Cambiarlo afecta a todos los pasos, no solo al primero, y queda por decidir.
- Cuánto tarda la segunda lectura de Solo guía en un Windows real no se ha medido.

## AirPilot Live · el puntero prestado, portado de Opensky (28 de diciembre de 2026)

Windows tiene un solo puntero y le manda el clic a lo que haya debajo. Hasta ahora Live llevaba el puntero al punto, hacía clic y lo dejaba ahí. Ahora lo toma unas centésimas de segundo y lo devuelve a donde la mano lo habría dejado, para que la persona siga usando su ratón. Es la manera de Opensky 0.9.17 (commit a1515a1, licencia MIT; el aviso está en el propio archivo y en `THIRD_PARTY_NOTICES.md`), reescrita en Python dentro del ejecutor.

Cómo queda un clic con el ajuste `lend` encendido, que es como viene:

1. Si la persona tiene un botón del ratón pulsado (un arrastre), espera a que lo suelte, hasta cinco segundos. Si no lo suelta, no hace nada y lo dice.
2. Anota dónde está el puntero, lo lleva al punto y espera 50 milisegundos. Si en ese rato empieza un arrastre, no hace clic. Si la mano lo movió, lo vuelve a colocar.
3. Hace clic, una sola vez, y devuelve el puntero al lugar anotado más lo que la mano lo haya movido entretanto. Un salto de más de 200 píxeles, o un puntero que aparece justo donde empezó, no se toman por movimiento de la mano.

Todas las comprobaciones de antes (ventana activa, ventanas de AirPilot, lugares delicados, pantalla, segunda mirada) siguen igual y ocurren antes de tomar el puntero.

**La rueda.** La rueda gira donde está el puntero, y con el préstamo el puntero ya no se queda donde Live hizo clic. Por eso, con el ajuste encendido, Live le da a la rueda el punto de su último clic de esa instrucción: el ejecutor comprueba ese punto como el de un clic (dentro de la pantalla y fuera de las ventanas de AirPilot), toma el puntero, espera 100 milisegundos, gira y lo devuelve. Sin clic previo, o si la ventana activa cambió después, la rueda gira donde esté el puntero, como antes.

| Grupo | Pruebas | Qué cubren |
| --- | --- | --- |
| Ejecutor de acciones (Python) | 91 (antes 75) | Escritorio simulado con una mano en el ratón: el clic cae en el punto y el puntero vuelve; un doble clic es un solo préstamo; espera a que se suelte el botón; un arrastre que no termina o que empieza durante el préstamo deja sin clic y con el puntero devuelto; la mano que mueve antes y después; el salto que ninguna mano da; el puntero que aparece donde empezó; Windows que no deja devolverlo; el clic de comprobación no toma nada; la rueda en su punto y sus comprobaciones; y sin el ajuste, todo como antes. |
| Bucle de Live | 341 (antes 337) | La rueda lleva el punto del último clic, también en un paso posterior; sin clic previo, con el ajuste apagado, tras un clic que no se hizo o tras cambiar la ventana activa, no lo lleva. |
| Reglas de Live | 81 (antes 80) | La rueda solo recibe un punto de dos enteros, y un clic nunca. |
| Ajustes de Live | 12 (antes 11) | El ajuste viene encendido y solo cambia con un booleano. |
| Cableado del proceso principal | 61 (antes 60) | Con el ajuste apagado el ejecutor no recibe la orden de prestar. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **845 pruebas de JavaScript** (838 anteriores y 7 nuevas) y **226 de Python** (210 anteriores y 16 nuevas; 1 omitida a propósito fuera de Windows). Pasaron todas. 17 fallos provocados en las líneas nuevas: 16 detectados a la primera y el otro tras añadir una prueba. Un resultado en Linux no demuestra el comportamiento en Windows.

Lo que no está hecho o no está comprobado:

- Nada de esto ha corrido en un Windows real. Falta ver que el clic llega antes de que el puntero se vaya, en aplicaciones normales y en las que tardan en notar el puntero, y que la lectura del botón pulsado (GetAsyncKeyState) responde como se espera.
- Opensky además sujeta el puntero en el punto durante el préstamo. Eso no se portó: si la mano mueve el ratón justo en esas centésimas, Live lo recoloca una vez y, si aun así no queda en el punto, no hace clic y termina la instrucción con su aviso.
- Mover el ratón sigue pausando a Live entre acciones. Ese freno no cambió, y con el puntero devuelto es lo que más pesa para que la persona pueda trabajar a la vez. Cambiarlo es decisión del mantenedor.
- La acción de solo mover el puntero (para que aparezca algo al pasar por encima) lo deja en el punto, como antes. Un clic posterior lo devuelve a donde estaba antes de ese clic.
- No hay interruptor en la ventana; el ajuste se cambia en el archivo de ajustes.
- El puntero dibujado de Opensky no se portó. Live ya marca en ámbar el punto donde va a actuar durante la pausa previa.

## AirPilot Live · el motor de la escucha de corrido, portado de Opensky (28 de diciembre de 2026)

Hoy el dictado de Live oye una frase por cada pulsación del botón y depende del reconocedor de voz que Windows tenga instalado. La escucha de corrido es otra cosa: el micrófono queda abierto, el programa decide solo dónde empieza y dónde acaba cada frase, y el texto lo saca un reconocedor que corre en el propio equipo y entiende español e inglés. Este cambio trae el motor de Opensky 0.9.17 (commit a1515a1, licencia MIT; el aviso está en cada archivo y en `THIRD_PARTY_NOTICES.md`). **El motor todavía no está conectado a la ventana de Live: nada cambia para quien use AirPilot hoy.**

Son tres módulos:

1. `lib/live_speech.js` corta el sonido en frases. Recibe bloques de 20 milisegundos, aprende el ruido de la habitación con los tres segundos más recientes, empieza una frase con cuatro bloques seguidos por encima de ese ruido y la termina tras 1,2 segundos de pausa. Guarda un cuarto de segundo de antes para no comerse la primera sílaba, corta una frase que no acaba a los dos minutos y, si hay una tarea en marcha, retiene un sonido hasta saber si eran palabras: un portazo no interrumpe, una palabra sí.
2. `lib/live_whisper.js` maneja el programa de voz (`whisper-server`, de whisper.cpp). Lo arranca la primera vez que hace falta, solo para este equipo: dirección 127.0.0.1, puerto al azar y una ruta secreta distinta en cada arranque. No lo da por bueno hasta que transcribe un segundo de silencio. Si el procesador no puede con la versión rápida pasa a la compatible, reintenta hasta tres veces, lo detiene si no contesta en un minuto y el programa se apaga solo cuando AirPilot cierra. Pide cada frase en español, en inglés o en automático; en automático lee primero en el idioma del equipo y solo repite si era otro.
3. `lib/live_listen.js` une los dos y avisa con texto: lo oído hasta ahora, la frase terminada, que no hubo palabras o que algo falló. No decide qué hace Live con ese texto.

| Grupo | Pruebas | Qué cubren |
| --- | --- | --- |
| Escucha de corrido | 41 (nuevo) | Con sonido fabricado y un programa de mentira: dónde empieza y termina una frase, el bloque de otro tamaño, la frase de dos minutos, el ruido constante que pasa a ser la habitación; el arranque privado y único del programa, la prueba con silencio, el paso a la versión compatible, los tres intentos, el plazo, el cierre y el rearranque; qué se le pide en cada idioma, lo que Whisper inventa cuando no hay palabras, el automático en dos lecturas, la cancelación, los fallos sin reenvío y la ventana corta en equipos lentos; y las piezas juntas: texto una sola vez, lectura adelantada que se reutiliza, ruido y palabras durante una tarea, apagado, y que el repositorio no trae el programa ni el modelo. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **886 pruebas de JavaScript** (845 anteriores y 41 nuevas) y **226 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. 49 fallos provocados en los tres módulos: 43 detectados a la primera, 4 tras reforzar las pruebas y 2 que no cambian el comportamiento. Un resultado en Linux no demuestra el comportamiento en Windows.

Lo que no está hecho o no está comprobado:

- Ninguna prueba abrió un micrófono, lanzó el programa de voz ni usó el modelo. No se sabe todavía cómo de bien entiende el español de Puerto Rico, cuánto tarda en un equipo concreto ni cuánta memoria ocupa.
- El repositorio y el instalador no traen `whisper-server` ni el modelo (unos 60 MB), y nada los descarga. Sin esos archivos la escucha se declara no disponible. Incluirlos pide un guion de compilación con versiones y huellas fijas y la autorización del mantenedor.
- Falta la conexión con la ventana: capturar el micrófono, pasar los bloques al proceso principal, encender y apagar con un control visible, y decidir qué hace Live con cada frase. Las guardas de las ventanas hoy niegan el permiso de micrófono a propósito, y abrirlo es una decisión aparte.
- De Opensky no se portó la versión para Windows en ARM, el uso de un servidor de voz aparte, ni las órdenes de voz que se resuelven sin modelo.
- El dictado de una frase por pulsación sigue igual.
## AirPilot Live · permiso de la observación y dictado al detener (28 de diciembre de 2026)

Después de una revisión independiente del código, este cambio añade cuatro reglas. Las tres primeras precisan las reglas 5, 7, 8 y 9 del apartado «paneles, observación continua e instrucciones que se suman»; la cuarta es del dictado. No añade funciones.

Reglas que fijan las pruebas:

1. **El permiso de observar vale para lo que la persona aprobó.** Al sumar una instrucción, la observación se retoma sin otra tarjeta solo si los ajustes vigentes no piden más que los que se estaban usando: ni más consultas, ni más minutos, ni capturas más seguidas. Si piden más, Live lo dice y vuelve a preguntar con la tarjeta completa, y con ese permiso nuevo la cuenta y el plazo empiezan de cero. Unos ajustes iguales o más estrictos se aplican sin preguntar y la cuenta sigue.
2. **El plazo se comprueba otra vez con la captura ya tomada.** Además de al empezar cada mirada, Live comprueba el plazo del permiso antes de que la captura salga del equipo. Si se cumplió entretanto, esa captura no se envía, no se enseña en la ventana y no gasta del tope: Live pregunta en ese momento y, si la persona renueva, toma una captura nueva enseguida. La mirada siguiente vuelve a esperar su intervalo.
3. **La ✕ retira el permiso que quedaba en pie.** Mientras se atiende una instrucción que se sumó a una observación, la ✕ borra las marcas y los paneles, deja terminar esa instrucción y retira el permiso de mirar: al terminar no se retoma la observación, y Live lo avisa. Si el modelo pide entonces seguir mirando, Live pregunta con la tarjeta completa. Desde la ✕, el modelo deja de recibir el aviso de que seguirá observando.
4. **Detener corta también el dictado.** ■, la tecla Esc con la ventana de Live delante o mientras Live la tiene reservada, enviar con la casilla vacía cuando hay algo en marcha y cerrar la ventana cierran el programa que escucha. La frase que ese dictado alcance a entregar después no se escribe en la casilla ni se envía, y no se anuncia como un fallo. Comprobar el micrófono no se corta, porque no escucha. Un dictado pedido después vale como siempre.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **805 pruebas de JavaScript** (783 anteriores y 22 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Bucle de Live | 325 (antes 315) | Ajustes que piden más consultas, más minutos o capturas más seguidas al sumar una instrucción; cuenta y plazo del permiso nuevo; ajustes iguales o más estrictos; vuelta a unos ajustes anteriores; captura que se termina de tomar con el plazo cumplido, con y sin renovación, y la pausa de la mirada siguiente; la ✕ mientras se atiende una instrucción que se sumó, con el modelo callado y con el modelo pidiendo seguir, y lo que se le dice al modelo. Modelo, pantalla, reloj y ejecutor simulados. |
| Observación continua de Live | 17 (antes 15) | Cuándo unos ajustes caben en otros, dimensión por dimensión y ya acotados; sin saber qué se permitió, ninguno cabe. Lógica pura. |
| Dictado | 25 (antes 24) | La respuesta de un dictado que la persona detuvo: sin frase y con su propio código. Lógica pura. |
| Cableado del proceso principal | 64 (antes 60) | Detener, la tecla Esc reservada y cerrar la ventana cierran el programa que escucha y descartan lo que conteste después; un dictado posterior entrega su frase; un dictado terminado no queda apuntado; la comprobación del micrófono no se corta. Electron y PowerShell de mentira. |
| Contrato de páginas | 49 (antes 44) | Ejecutando el script de la ventana con un DOM de mentira y un dictado que contesta cuando la prueba lo decide: una frase clara se envía y una dudosa espera; tras ■, Esc o enviar con la casilla vacía, la frase que llega no se escribe ni se envía, con frase clara y con frase dudosa; un dictado detenido desde fuera no deja línea de error y uno que falla sí; el dictado siguiente vale. Sin navegador real. |

Fallos provocados a propósito en las líneas de este cambio: 37 (8 en las reglas de la observación, 14 en el bucle, 9 en la ventana, 5 en el proceso principal y 1 en el dictado). La primera pasada detectó 36. El otro señalaba una prueba que faltaba, la de la pausa que sigue a una mirada renovada; se añadió y lo detecta.

**Lo que no cubre.**

- **Nada de esto ha corrido en Windows ni dentro de Electron.** Que cerrar el programa que escucha suelte el micrófono en el acto se deduce de cómo termina un proceso: falta medirlo en un equipo.
- **Lo permitido se compara con los ajustes en uso, no con la primera tarjeta.** Después de pasar por unos ajustes más estrictos, volver a los de antes pide permiso otra vez. Es a propósito: ante la duda, Live pregunta.
- **La captura que no se envió por el plazo no tiene cuenta propia en la traza.** Figura entre las capturas tomadas y no entre las consultas.
- La ✕ durante una instrucción que se sumó no la detiene: para eso están ■ y «detente».

## AirPilot Live · abrir con todas las guardas o no abrir (28 de diciembre de 2026)

Después de la misma revisión independiente, este cambio precisa la regla 1 del apartado «guardas de las ventanas». No añade funciones ni cambia lo que Live hace cuando abre.

Reglas que fijan las pruebas:

1. **Las dos ventanas tienen sus guardas antes de que se cargue la primera página.** Live crea la ventana y la capa, les pone las guardas de ventanas nuevas y de navegación y niega los permisos web, y solo entonces manda cargar `live.html` y `overlay.html`.
2. **Con una guarda sin poner, Live no abre.** Si Electron no deja poner cualquiera de ellas, en la ventana o en la capa, no se carga ninguna página, las ventanas que se hubieran creado se destruyen, Live queda cerrado y sus diez canales contestan `null`. Quien pidió abrir recibe el error de la guarda, y es quien decide qué hace la aplicación.
3. **La aplicación no se queda sin ventana.** Si Live no puede abrir, la aplicación lo avisa con un mensaje de error y termina, tanto si se abrió con `--live` como si Live se escogió en el selector.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **814 pruebas de JavaScript** (805 anteriores y 9 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Cableado del proceso principal | 70 (antes 64) | Las guardas que tiene cada ventana, y los permisos, en el momento en que se manda cargar cada página. Con un Electron de mentira que no deja poner una guarda, una prueba por cada una de las cinco (ventanas nuevas y navegación, en la ventana y en la capa, y permisos web): ninguna página cargada, ninguna ventana viva, Live cerrado, el error de la guarda entregado a quien pidió abrir, cada uno de los diez canales devuelve `null` aunque lo llame la ventana que iba a ser la de Live, y no hay consulta, captura, acción, programa lanzado, ajuste guardado, tecla reservada ni cierre de la aplicación desde Live. La ventana de mentira avisa ahora de que se cerró cuando se la destruye, como en Electron. |
| Guardas de las ventanas | 15 (antes 12) | El arranque de `main.js` con un Live de mentira: con `--live` abre Live sin pasar por el selector; si Live no puede abrir, la aplicación avisa y termina, abierta con `--live` y al escogerlo en el selector. |

Fallos provocados a propósito en las líneas de este cambio: 22 (17 en `live_main.js` y 5 en `main.js`). Las pruebas detectan los 22.

**Lo que no cubre.**

- **Nada de esto ha corrido dentro de Electron ni en Windows.** Que Electron no deje poner una guarda no se ha observado nunca: las pruebas lo fuerzan con un Electron de mentira. Tampoco se ha visto el mensaje de error en pantalla.
- **El mensaje no dice la causa y está solo en español**, como los demás avisos de arranque de `main.js`.
- **Solo cubre la apertura.** Que una página ya guardada no llegue a cargar, por ejemplo porque falte un archivo, no cambia con esto.

## AirPilot Live · lo pendiente por ventana, datos que llegan por partes y respuesta del ejecutor (28 de diciembre de 2026)

Después de la misma revisión independiente, este cambio precisa las reglas 3, 6, 7, 8, 10 y 11 del apartado «lo escrito y pendiente de Enter». Cambian `lib/live_policy.js` y `lib/live_loop.js`. El ejecutor, `desktop/live_actions.py`, no cambia: ya comprobaba la ventana activa antes de cada acción. No añade funciones.

Reglas que fijan las pruebas:

1. **Lo pendiente se lleva por ventana.** Live anota lo que AirPilot escribe junto a la ventana activa que el ejecutor comprueba antes de cada acción. Un Enter que llega da por enviado lo pendiente de su ventana y nada más: lo escrito en otra sigue pendiente para el Enter de esa otra. Si no se sabe cuál es la ventana, todo cuenta como escrito en una misma.
2. **Ningún Enter que antes preguntaba deja de preguntar.** Un Enter pide permiso si su ventana tiene algo pendiente, y también si AirPilot escribió en otra ventana después del último Enter que llegó a alguna. En ese caso la tarjeta enseña ese texto delante, entre «[escrito fuera de esta ventana: » y «]», y detrás lo pendiente de la ventana. Vale lo mismo para un atajo que lleva Enter, para Ctrl+M y Ctrl+J y para el primer Enter de un texto de varias líneas.
3. **Si no cabe todo, manda lo más cercano.** El texto nuevo va entero; de lo pendiente de la ventana se enseña el final; y de lo escrito fuera, el final que quepa en lo que quede. Cada parte lleva «…» delante si le falta el principio.
4. **Lo que se escribe en una ventana se revisa junto a lo que AirPilot ya escribió en ella.** Un texto o una tecla que, con lo anterior, forma o continúa un dato con forma de clave, token o tarjeta, o que llega detrás de una etiqueta como «clave=» o «pin:», pide permiso con el motivo «Junto a lo que AirPilot ya escribió en esta ventana, parece una clave, un token o un número de tarjeta. No lo muestro.».
5. **Ese dato no se enseña.** En la tarjeta, en la actividad y en lo que se le cuenta al modelo, la acción se llama «Escribir parte de un dato que parece secreto (N caracteres)» o «Tecla que forma parte de un dato que parece secreto». En lo pendiente queda «[un dato que parece secreto]» en su lugar, desde la etiqueta si la tiene.
6. **El dato oculto termina en un espacio.** Lo que sigue pegado a un dato oculto lo continúa y tampoco se enseña. Un espacio, la tecla de espacio, un salto de línea, un Enter, o un clic o un tabulador que conste que llegaron lo dan por terminado, igual que a un valor que empezó a llegar con su etiqueta: lo que se escribe después es texto nuevo. Una tecla con Shift o AltGr y un pegado no separan lo que se revisa junto, y justo detrás de una etiqueta o de un valor ya empezado cuentan como parte de él.
7. **Un salto de línea no separa una etiqueta de su valor.** Un texto de varias líneas se revisa entero junto a lo anterior. Lo que un Enter ya envió deja de estar pendiente, pero sigue contando para revisar lo que se escriba después en esa ventana. Lo que queda pendiente de un texto no oculta nada que su tarjeta no ocultara, y lo que su tarjeta ocultó tampoco se enseña después, llegue el texto entero o a medias.
8. **La respuesta del ejecutor se lee al pie de la letra.** Un lote cuenta como hecho solo si el ejecutor contesta `ok` verdadero y la cuenta del lote entero, y como una negativa solo si contesta `ok` falso. Con cualquier otra respuesta la instrucción termina con el aviso «El ejecutor contestó algo que no se entiende.», nada se da por enviado y lo que pudo llegar queda anotado como en la regla 6 de aquel apartado. Vale para los dos envíos al ejecutor, también para el que sigue al permiso de una ventana delicada.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **889 pruebas de JavaScript** (814 anteriores y 75 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 121 (antes 80) | Lógica pura. Lo pendiente de dos y tres ventanas y el Enter de cada una; lo escrito fuera, su marca y lo que se enseña cuando no cabe todo; la etiqueta y su valor en dos o más acciones, como texto y tecla a tecla, con espacios, saltos de línea, un Enter, teclas con Shift o un pegado en medio; lo que continúa un dato oculto y lo que lo termina; textos de varias líneas enteros y a medias, con más de mil combinaciones en las que lo pendiente coincide con lo que la tarjeta enseñó; trozos que quizá llegaron; los topes de lo que se guarda; y las respuestas del ejecutor que cuentan como hechas, como negativa o como ninguna de las dos. El texto corriente que llega en trozos sigue pasando sin tarjeta. |
| Bucle de Live | 359 (antes 325) | Con un ejecutor de mentira: ocho respuestas que no se entienden, a un Enter, a un texto y al segundo envío tras el permiso de una ventana delicada; el Enter permitido o negado en una ventana distinta de la que tiene el texto; y el valor que llega aparte de su etiqueta, tecla a tecla o detrás de un salto de línea, permitido, negado o sin escribir: no aparece en la tarjeta, en la actividad ni en la consulta siguiente. Modelo, pantalla, reloj y ventanas simulados. |
| Permiso con F8 | 13 (sin cambios) | La prueba del motivo más largo suma el de un dato que llega por partes dentro de un texto de varias líneas: la tarjeta lo enseña entero, con el nombre que las reglas le dan a la acción. |

Fallos provocados a propósito en las líneas de este cambio: 92 (85 en `lib/live_policy.js`, 6 en `lib/live_loop.js` y 1 en `lib/live_confirm.js`, que no cambia pero fija cuánto motivo enseña la tarjeta). Se hicieron por tandas, según crecía el cambio. Once quedaron sin detectar la primera vez (6 de los primeros 68, 3 de 74, 1 de 82 y 1 de los 10 últimos), y cada uno señalaba una prueba que faltaba o que no era bastante estricta. Con esas pruebas, la pasada final detecta los 92. Se repitieron además, sobre el código ya cambiado, los 132 fallos provocados del apartado anterior: las pruebas los detectan todos. Cuatro hubo que expresarlos de otra forma: tres porque la línea que alteraban cambió y uno porque, tal como estaba escrito, ya no alteraba nada en el código nuevo.

**Guiones de fuera del repositorio.** Al repetir la comparación con el anotador anterior se vio que el generador de números al azar de los dos guiones del apartado anterior perdía precisión y repetía sus tiradas cada 10.466: sus cifras cuentan acciones procesadas, pero con muchas secuencias repetidas. Con el generador corregido, la comparación pasó 138.773 acciones por el anotador anterior y por el nuevo desde el mismo estado. Las diferencias son de tres clases: 23.077 de textos de varias líneas que parecen secretos, 2.515 de la tecla «a» y 4.079 de acciones que forman o continúan un dato. No hay ninguna de otra clase, y el modelo escrito aparte coincidió en los 240.000 casos de teclas, los 189.975 textos a medias y las 236.598 respuestas sin cuenta fiable. Estas comparaciones señalaron tres casos que las pruebas no tenían (reglas 6 y 7), el último solo con el generador corregido; cada uno tiene ahora su prueba. Un guion nuevo escribió un dato con etiqueta de 200.000 maneras, en 1.757.769 trozos (como texto y tecla a tecla, con espacios, saltos de línea, Enter, clics, teclas con Shift, pegados y otra ventana en medio, y con respuestas del ejecutor enteras, negadas o sin cuenta), cada una dos veces con dos valores distintos, y comparó el veredicto, el motivo, el detalle y el nombre de cada acción y la tarjeta del Enter final. En 196.304 no cambió nada con el valor. En las otras 3.696, lo que seguía a la etiqueta era una tecla con Shift o un pegado, que por la regla 6 cuentan como su valor. El recorrido de tarjetas del apartado anterior no se ha repetido sobre este cambio.

**Lo que no cubre.**

- **Simulado.** Nada de esto ha corrido en Windows, dentro de Electron ni con un modelo real. El ejecutor de las pruebas es de mentira y las ventanas son nombres.
- **La ventana es la de primer nivel que el ejecutor ve activa.** Las pestañas de un navegador y los campos de una ventana la comparten: Live sigue sin saber en qué campo está el cursor ni qué hay escrito en él.
- **La forma de un dato es una heurística, no una lista completa.** Reconoce unas etiquetas y unas formas corrientes. Lo que no las tiene pasa como texto.
- **La revisión actúa desde la acción en la que lo escrito toma forma de dato.** Lo que se enseñó antes como texto corriente no se retira de la actividad ni de lo que ya se le contó al modelo.
- **Hay más tarjetas.** Cada acción que forma o continúa un dato oculto pregunta: un PIN tecla a tecla da una tarjeta por tecla. Una palabra escrita detrás de una etiqueta pregunta sin enseñarse aunque no sea su valor, también si la etiqueta se escribió mucho antes o ya se envió con su Enter.
- **Con una respuesta que no se entiende, la instrucción termina.** No consta que el ejecutor de Windows dé ninguna: las pruebas la fuerzan con un ejecutor de mentira.

## AirPilot Live · la orden de detener con un dictado en curso y la pregunta de observar tras un bloqueo (28 de diciembre de 2026)

Después de una segunda revisión independiente del código, este cambio añade dos reglas. La primera completa la regla 4 del apartado «permiso de la observación y dictado al detener»; la segunda, la regla 9 del apartado «paneles, observación continua e instrucciones que se suman». No añade funciones.

Reglas que fijan las pruebas:

1. **La orden de detener corta también el dictado.** «detente» y las demás frases de detener, escritas o dictadas, solas o detrás de «pantalla N», cierran el programa que escucha en cuanto Live las reconoce, sin esperar a que la instrucción en marcha suelte el equipo. La frase que ese dictado alcance a entregar después no se escribe en la casilla ni se envía. Para eso, la ventana espera la respuesta a todo lo que se envió mientras se escuchaba y solo después usa la frase dictada. «borra las marcas», «solo guía» y «pantalla N» sin más no cortan el dictado, y lo que se escribe sin detener tampoco lo descarta: la frase se envía después, en su orden. (Desde el 30 de diciembre la ventana ya no espera esas respuestas: lo decide el proceso principal con el turno del dictado. Ver el apartado «el turno del dictado y la casilla de quien escribe».)
2. **Un bloqueo con la pregunta de observar delante deja sin efecto esa respuesta.** Si el equipo se bloquea o se suspende mientras la tarjeta que pide permiso para observar está en pantalla, un sí a esa tarjeta no vale: Live lo avisa y pregunta otra vez antes de empezar a mirar, las veces que haga falta. Un no se respeta sin volver a preguntar.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **896 pruebas de JavaScript** (889 anteriores y 7 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Bucle de Live | 361 (antes 359) | La orden de detener avisa en el acto a quien aloja el bucle, con una instrucción en marcha y sin ella, con cortesía y detrás de «pantalla N»; las demás órdenes locales, una instrucción corriente y Detener no lo hacen. Un bloqueo con la pregunta de observar delante: sí y después no, sí dos veces, no desde el principio y sin bloqueo. Modelo, pantalla, reloj y ejecutor simulados. |
| Cableado del proceso principal | 72 (antes 70) | La orden de detener escrita cierra el programa que escucha y descarta la frase que entregue después; «borra las marcas» y «solo guía» no lo cierran; con una instrucción en marcha lo cierra antes de que esta suelte el equipo. Electron y PowerShell de mentira. |
| Contrato de páginas | 52 (antes 49) | Con un dictado y un bucle que contestan cuando la prueba lo decide: la frase que llega después de escribir la orden de detener no se escribe ni se envía, llegue antes o después que la respuesta del bucle, clara o dudosa; espera la respuesta a todo lo enviado mientras se escuchaba; lo escrito sin detener no la descarta. Sin navegador real. |

Fallos provocados a propósito en las líneas de este cambio: 20 (10 en el bucle, 8 en la ventana y 2 en el proceso principal). Las pruebas detectan 19. El otro no cambia lo que hace el programa: repite una parada que el bucle ya hizo. Los 37 del apartado anterior se repitieron sobre este código y se detectan todos.

**Lo que no cubre.**

- **Nada de esto ha corrido en Windows ni dentro de Electron.** Tampoco se ha comprobado en un equipo en qué casos una tarjeta de Live sigue en pantalla después de un bloqueo o una suspensión: la regla 2 vale para cuando ocurra.
- **Un dictado pedido después de enviar la orden de detener y antes de que Live la conteste se descarta con ella.** Se deja así: ante la duda, no se envía. (Ya no aplica desde el 30 de diciembre: ver el apartado «el turno del dictado y la casilla de quien escribe».)
- La frase dictada espera lo mismo que una instrucción escrita: a que lo anterior suelte el equipo y Live conteste lo último que se le envió. (Ya no aplica desde el 30 de diciembre: ver el apartado «el turno del dictado y la casilla de quien escribe».)

## AirPilot Live · Enter con otras teclas y el valor junto a su etiqueta (28 de diciembre de 2026)

Después de la misma segunda revisión independiente, este cambio precisa las reglas 1, 2, 4 y 6 del apartado «lo pendiente por ventana, datos que llegan por partes y respuesta del ejecutor». Cambia `lib/live_policy.js`. El bucle y el ejecutor no cambian: el nombre con el que una acción sale en la tarjeta, en la actividad y en lo que se le cuenta al modelo lo dan estas reglas. No añade funciones.

Reglas que fijan las pruebas:

1. **Solo el Enter sin otra tecla da lo pendiente por enviado.** Enter con Shift, Ctrl, Alt o la tecla Windows pide permiso como un Enter, con lo pendiente en la tarjeta. Cuando llega no borra lo pendiente de su ventana, porque según el programa puede enviar, insertar un salto de línea o hacer otra cosa: el Enter siguiente vuelve a preguntar. Para revisar lo que se escriba después sigue contando como un salto de línea, igual que un Enter: da por terminado un dato oculto, y la etiqueta que quedó delante sigue anunciando su valor. Lo borran, como hasta ahora, el Enter sin más y los Enter de un texto de varias líneas. Ctrl+M y Ctrl+J siguen sin borrarlo.
2. **Un valor junto a su etiqueta cuenta desde su primer carácter.** Detrás de una etiqueta con dos puntos o signo igual, como «pin=» o «clave:», lo primero que se escribe ya es parte del dato, llegue en la misma acción o en otra, en la misma línea o en la siguiente: pide permiso, no se enseña y lo que sigue pegado lo continúa.
3. **Sin dos puntos ni signo igual, cuenta una palabra con alguna cifra.** Una etiqueta seguida de un espacio o de un salto de línea y de una palabra que lleva al menos una cifra forma un dato que se trata igual, desde la etiqueta: pide permiso y no se enseña, llegue con la etiqueta, en otra acción o tecla a tecla. Una etiqueta seguida de palabras sin cifras, como «contraseña incorrecta» o «token de acceso», sigue siendo texto corriente.
4. **Un Tab justo detrás de una etiqueta cuenta como un espacio.** Cuando un Tab llega con una de esas etiquetas como lo último escrito en la ventana, la separa de lo que se escriba después. Así, la etiqueta en una casilla y, en la siguiente, una palabra con alguna cifra forman el mismo dato: esa palabra pide permiso y no se enseña, llegue de una vez o tecla a tecla. Una palabra sin cifras sigue siendo texto corriente. En cualquier otro sitio un Tab no cambia lo que se revisa junto: lo escrito antes y después se sigue revisando seguido, como hasta ahora, y así se reconoce al completarse, por ejemplo, un número de tarjeta repartido en cuatro casillas.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **910 pruebas de JavaScript** (896 anteriores y 14 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Reglas de Live | 130 (antes 121) | Lógica pura. Seis combinaciones de Enter con Shift, Ctrl, Alt y la tecla Windows: piden permiso con lo pendiente y, al llegar, no lo borran; entre una etiqueta y su valor cuentan como un salto de línea, terminan un dato oculto y no cambian el texto corriente. El valor de uno y dos caracteres junto a su etiqueta, en la misma acción, en otra y en la línea siguiente. La etiqueta y, tras un espacio o un salto de línea, una palabra con cifras: de una vez, en trozos y tecla a tecla, también con cifras de ancho completo. Las etiquetas seguidas de palabras sin cifras siguen pasando sin tarjeta, de una vez o en trozos. Tab justo detrás de una etiqueta, también con Shift y dos veces seguidas: la palabra con cifras de la casilla siguiente pide permiso y no se enseña, de una vez o tecla a tecla, y una palabra sin cifras pasa sin tarjeta; un número de tarjeta en cuatro casillas y una clave larga en dos se siguen ocultando enteros al completarse. |
| Bucle de Live | 366 (antes 361) | Con un ejecutor de mentira: Shift+Enter y un atajo con la tecla Windows que lleva Enter, permitidos, y el Enter de después, que vuelve a preguntar con el mismo texto; el valor que empieza junto a su etiqueta y sigue en otra acción, el que llega tras un espacio, aparte, tecla a tecla o con su etiqueta, el que llega en la línea siguiente tras Shift+Enter y el que llega en la casilla siguiente tras un Tab: no aparecen en la tarjeta, en la actividad ni en la consulta siguiente. Modelo, pantalla, reloj y ventanas simulados. |

Fallos provocados a propósito en las líneas de este cambio: 38, todos en `lib/live_policy.js`: 25 en las tres primeras reglas y 13 en la del Tab. Las pruebas detectan 37. El otro cambia por un salto de línea el espacio que deja el Tab, y las reglas tratan igual cualquier espacio en blanco: no cambia lo que hace el programa. De los 92 del apartado «lo pendiente por ventana, datos que llegan por partes y respuesta del ejecutor», 75 se repitieron tal cual sobre este código y se detectan todos. Los otros 17 alteraban líneas que este cambio retira o reescribe: 3 se rehicieron sobre las líneas nuevas y están entre los 38, y los otros 14 no tienen equivalente en el código nuevo. De los 132 del apartado «lo escrito y pendiente de Enter», 127 se repitieron tal cual y 5 se expresaron de nuevo sobre las líneas que cambiaron: se detectan los 132.

**Lo que no cubre.**

- **Simulado.** Nada de esto ha corrido en Windows, dentro de Electron ni con un modelo real.
- **Tras una combinación con Enter, lo escrito sigue pendiente.** Si esa combinación sí envió el texto, Live no lo sabe: el Enter siguiente en esa ventana pregunta y enseña un texto que quizá ya se envió. Lo pendiente se borra con el siguiente Enter sin más que llegue a esa ventana.
- **La forma de un dato sigue siendo una heurística.** Sin dos puntos ni signo igual, cuenta como valor solo una palabra con alguna cifra; lo demás pasa como texto.
- **La revisión sigue actuando desde la acción en la que lo escrito toma forma de dato.** Con dos puntos o signo igual, esa acción es ahora la primera del valor; sin ellos, la que completa esa forma.
- **Hay más tarjetas.** Detrás de una etiqueta con dos puntos o signo igual pregunta también una palabra de una o dos letras, aunque no sea su valor. Una frase corriente con una etiqueta seguida de una palabra con cifras pregunta sin enseñarse, y también una tabla con una de esas etiquetas en una casilla y un número en la siguiente.

## AirPilot Live · el turno del dictado y la casilla de quien escribe (30 de diciembre de 2026)

Después de una tercera revisión independiente del código, este cambio precisa cómo se decide que la frase de un dictado ya no vale después de detener, que era la regla 1 del apartado «la orden de detener con un dictado en curso y la pregunta de observar tras un bloqueo», y fija de quién es la casilla de la instrucción. Además, el dictado deja de escuchar cuando el equipo se bloquea o se suspende. No añade funciones.

Reglas que fijan las pruebas:

1. **Cada dictado lleva el turno en que se pidió, y detener cambia el turno.** El proceso principal cuenta las paradas que reconoce: ■, la tecla Esc con la ventana de Live delante o mientras Live la tiene reservada, enviar con la casilla vacía cuando hay algo en marcha y la orden de detener, escrita o dictada, sola o detrás de «pantalla N». La frase de un dictado vuelve a la ventana con el turno en que se pidió, y la ventana la envía con él. Si entre pedir el dictado y recibir su frase como instrucción hubo una parada, Live no la arranca. Lo decide el proceso principal al recibirla, que es donde se reconocen todas las paradas: no depende de que la ventana se haya enterado, ni de lo que el bucle conteste a la orden de detener, ni de lo que llegue detrás de ella. «borra las marcas», «solo guía», «pantalla N» sin más y una instrucción corriente no cambian el turno. Un dictado pedido después de la parada vale como siempre.
2. **Lo que escribe la persona no lleva turno.** Una instrucción escrita arranca aunque acabe de haber una parada. Con turno, solo arranca la frase cuyo turno es exactamente el que está en vigor.
3. **La frase dictada no espera a lo anterior.** Una frase clara se envía en cuanto llega, sin pasar por la casilla y sin esperar a que Live conteste lo que se le envió antes.
4. **La casilla es de quien escribe.** Una frase dictada nunca sustituye lo que la persona tiene escrito, lo haya escrito antes o después de pedir el dictado. La frase clara no toca la casilla. La dudosa se pone en la casilla para revisarla solo si está vacía o si guarda, sin tocar, la frase dudosa anterior; si tiene texto de la persona, Live enseña en la conversación lo que oyó y deja la casilla como estaba.
5. **La frase dudosa conserva su turno mientras nadie la cambie.** Enviada tal como llegó, sale con el turno de su dictado, y una parada posterior a ese dictado la deja sin efecto. Cambiada, es de quien la escribió y sale sin turno. Detener desde la ventana retira de la casilla la frase dudosa que nadie tocó y dice cuál era; lo que la persona escribió se queda.
6. **Una frase que no arranca por una parada no se anuncia como un fallo.** La ventana lo dice con una línea de aviso y queda en «Detenido», o sigue ocupada si lo que quedó en marcha es otra instrucción.
7. **Con el equipo bloqueado o suspendido Live no escucha.** Si el equipo se bloquea o se suspende mientras un dictado escucha, el dictado se corta, lo que el reconocedor conteste después no cuenta y Live lo dice en la conversación, una sola vez aunque lleguen los dos avisos seguidos. No es una parada de la persona: no cambia el turno, y la frase de un dictado que ya había terminado sigue valiendo. Si Electron no ofrece esos avisos, el dictado sigue acotado por su tiempo máximo de escucha.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **928 pruebas de JavaScript** (910 anteriores, menos 2 que fijaban la espera que este cambio quita, más 20 nuevas) y **207 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. Un resultado en Linux no demuestra el comportamiento en Windows.

| Grupo | Casos | Evidencia y límite |
| --- | --- | --- |
| Cableado del proceso principal | 82 (antes 72) | El dictado entrega su frase con el turno en que se pidió; con ese turno arranca si nadie detuvo después y no arranca después de ■, de la tecla Esc reservada ni de la orden de detener, sola o detrás de «pantalla N», hubiera o no algo en marcha y llegue lo que llegue detrás de la orden; ningún otro valor de turno arranca; lo escrito, sin turno, arranca; «borra las marcas», «solo guía», «pantalla N» y una instrucción corriente no cambian el turno; un dictado pedido después de la parada arranca; el aviso de bloqueo o de suspensión corta el dictado que escucha, lo dice una sola vez y no cambia el turno de una frase ya dictada. Electron y PowerShell de mentira. |
| Contrato de páginas | 60 (antes 52) | Ejecutando el script de la ventana y su puente con dobles que contestan cuando la prueba lo decide: la frase clara sale con su turno, sin esperar respuestas anteriores y sin tocar la casilla; lo escrito sale sin turno; la dudosa espera en la casilla solo si está libre, sale con su turno si nadie la cambió y sin él si se cambió; lo que la persona tiene escrito sigue en la casilla cuando llega una frase y cuando Live contesta una instrucción anterior; detener desde la ventana retira la frase dudosa sin tocar, lo dice y deja lo escrito; la negativa de Live se enseña como aviso; el puente entrega el turno al proceso principal. Sin navegador real. |

Fallos provocados a propósito en las líneas de este cambio: 53 (28 en el proceso principal, 2 en el puente y 23 en la ventana). Las pruebas detectan 51. Los otros dos no cambian lo que hace el programa: uno toma el turno al terminar de escuchar en vez de al pedir el dictado, y una parada durante la escucha ya corta ese dictado; el otro repite una parada que el bucle ya hizo. En la primera pasada, uno de los de la ventana señaló una comprobación que faltaba, la del estado de la ventana cuando la frase dudosa no se pone en la casilla; se añadió y lo detecta. Los 37 del apartado «permiso de la observación y dictado al detener» se repitieron sobre este código y se detectan todos. De los 20 del apartado de la orden de detener con un dictado en curso, 10 siguen aplicando y se detectan; los otros 10 eran de líneas que este cambio sustituyó.

Además, fuera del repositorio se ensayaron juntos la ventana, su puente y el proceso principal, con Electron, el reconocedor, el modelo y el ejecutor de mentira y la respuesta del dictado retenida a mitad de camino: 15 secuencias. En las 9 con una parada entre pedir el dictado y la llegada de su frase, la frase no produjo ninguna consulta ni ningún clic. En las 3 con un borrador escrito, el borrador siguió en la casilla. En la del equipo que se bloquea y se suspende con el dictado escuchando, el reconocedor quedó cortado, lo que contestó después no produjo ninguna consulta y la ventana lo dijo en la conversación. En la del equipo que se bloquea con una frase dudosa esperando en la casilla, la frase salió cuando la persona la envió. La de control, sin parada, hizo su consulta y su clic.

**Lo que no cubre.**

- **Nada de esto ha corrido en Windows ni dentro de Electron.** El orden en que se cruzan los mensajes entre la ventana y el proceso principal se ensayó con dobles.
- **Una parada deja sin efecto también la frase dudosa que la persona ya tenía a la vista.** Si la parada no vino de la ventana, la frase sigue en la casilla y Live no la arranca al enviarla: lo dice, y hay que dictarla o escribirla otra vez. Es a propósito: después de detener, lo dictado antes no arranca.
- **Una orden de detener dictada cuenta como cualquier otra frase dictada.** Si después de pedir ese dictado ya hubo otra parada, no se envía.
- **La frase dudosa que no se pone en la casilla queda solo en la conversación.** Para usarla hay que escribirla o dictarla otra vez.
- La ventana reconoce por su texto la frase dudosa que espera: si la persona la borra y escribe exactamente lo mismo, sigue contando como dictada.

## AirPilot Live · seis fallos de la revisión independiente del PR 27 (28 de diciembre de 2026)

Una revisión independiente del commit `ff5ea8f` señaló seis fallos en los portes de Opensky. Cada uno se reprodujo primero con una prueba que fallaba y después se corrigió. Antes se trajo a la rama la base corregida (`23c0bf1`: lo pendiente por ventana y la respuesta estricta del ejecutor), conservando lo de las dos ramas.

1. **Pulsar después de detener o de pasar a «Solo guía».** Pulsar un botón por su nombre espera primero a que el ejecutor compruebe el punto sin tocar nada. Si en esa espera la persona detiene o pasa a «Solo guía», el botón ya no se pulsa; con el cambio de modo, la instrucción termina con un aviso. Límite: un clic o un texto corrientes que ya estaban decididos siguen la regla de siempre, en la que el modo se lee al empezar la instrucción.
2. **Pulsación sin confirmar que se repetía.** Cuando Windows no confirma una pulsación, pudo haberse hecho. Su punto queda anotado y repetirla sobre el mismo punto pide permiso, como un clic sin efecto a la vista. Si consta que no se pulsó nada, repetirla no pregunta.
3. **Punto de otra ventana para la rueda.** Con el puntero prestado, la rueda gira en el punto del último clic solo si la ventana activa es la misma en la que se hizo ese clic. Si el propio clic trajo otra ventana al frente, o la ventana cambió entre pasos, la rueda va sin punto.
4. **Nombres de controles de otra ventana.** La lista de controles se lee ahora dos veces por paso: una antes de capturar y otra después. Solo se envía, y solo deja referencias que se puedan pulsar, si el lector nombra la misma ventana en las dos lecturas; al actuar, además, la ventana activa tiene que seguir siendo la de antes de capturar. Sin identidad en la primera lectura no hay segunda lectura ni lista. Coste: una lectura más por paso, antes de la captura. Límite: es una comprobación en dos momentos, como la de la ventana activa; no es una prueba continua, y el lector y el ejecutor nombran las ventanas cada uno a su manera, así que sus nombres no se comparan entre sí.
5. **Código corto en el nombre de un botón.** El filtro de nombres exigía seis cifras. Ahora tampoco pasa un nombre con «PIN», «CVV», «CVC», «code» o «código» junto a tres cifras o más, ni un nombre que sea solo cuatro cifras o más. «Código postal», «Cambiar PIN» o «Paso 2» siguen pasando.
6. **Clic en otra ventana tras esperar al ratón (ejecutor de Python).** Con el puntero prestado, el ejecutor espera hasta que la persona suelte el botón del ratón. Si hubo espera, antes de tomar el puntero vuelve a comprobar la ventana activa, la ventana bajo el punto y si es delicada; si algo cambió, no toca nada y contesta la misma negativa de siempre. Sin espera no se pregunta nada de más.

| Grupo | Pruebas | Qué prueban |
| --- | --- | --- |
| Bucle de Live | 391 (antes 359 en la base y 341 en esta rama) | Las pruebas de las dos ramas juntas (385) y seis nuevas: detener y cambiar de modo durante la comprobación; la pulsación sin confirmar, con permiso, sin él y cuando consta que no se pulsó; la rueda tras un clic que cambia de ventana, tras un cambio entre pasos y en la misma ventana; y, al actuar y en Solo guía, el orden de las dos lecturas, la lectura posterior de otra ventana y la falta de lectura anterior. Diez pruebas anteriores de la lista de controles pasan a la regla de las dos lecturas. |
| Controles por nombre | 33 (sin cambio en la cuenta) | La prueba del filtro de nombres suma doce códigos cortos que no pasan y nueve nombres corrientes con cifras o con esas palabras que sí pasan. |
| Reglas de Live | 122 (121 de la base y 1 de esta rama) | Sin pruebas nuevas: la suma de las dos ramas. |
| Cableado del proceso principal | 71 (70 de la base y 1 de esta rama) | Sin pruebas nuevas: la suma de las dos ramas. |
| Ejecutor de acciones | 94 (antes 91) | Con un escritorio de mentira y una mano en el ratón: la ventana activa o la que hay bajo el punto cambian durante la espera, para el clic y para la rueda, y no se mueve ni se pulsa nada; una ventana delicada que aparece bajo el punto espera la revisión; con la misma ventana el clic se hace y hay exactamente una mirada más; sin espera, ninguna. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **998 pruebas de JavaScript** (992 de las dos ramas juntas y 6 nuevas) y **229 de Python** (226 anteriores y 3 nuevas; 1 omitida a propósito fuera de Windows). Pasaron todas. Trece fallos provocados en las líneas nuevas, los trece detectados. Nada de esto se ejecutó en Windows: el lector de controles, la pulsación y el puntero prestado siguen sin probar sobre una ventana real. Un resultado en Linux no demuestra el comportamiento en Windows.

## AirPilot Live · la escucha de corrido conectada a la ventana, apagada por defecto (28 de diciembre de 2026)

El motor de la escucha (sección anterior) queda conectado a la ventana de Live. **Viene apagada y esta instalación no trae el reconocedor de voz**, así que el botón no aparece: hace falta el ajuste `listen` encendido y los archivos de whisper.cpp junto a la aplicación, que ningún guion de este repositorio descarga todavía.

1. **Ajuste.** `listen` es `false` por defecto y solo acepta verdadero o falso.
2. **Permiso del micrófono.** Las guardas de las ventanas negaban todos los permisos web. Ahora hay una sola excepción: sonido sin imagen, pedido por el marco principal de la ventana de Live, y solo mientras la escucha está encendida. La capa, la cámara, el micrófono junto con la cámara y la captura de pantalla siguen negados siempre.
3. **Recorrido del sonido.** La página pide el micrófono a 16 kHz, un hilo de sonido (`live_audio.js`) lo corta en bloques de 20 ms y cada bloque viaja por el canal `live:audio` al proceso principal, que lo pasa al motor. El sonido no se guarda ni sale del equipo: el reconocedor es un programa local en `127.0.0.1`.
4. **Qué pasa con una frase.** Llega a la ventana como texto y entra por el mismo camino que una instrucción escrita, con todos sus frenos. El proceso principal no la ejecuta por su cuenta. Una frase vacía no envía nada, de modo que no detiene una instrucción en marcha.
5. **Apagado.** La escucha se apaga con su botón, con Detener (■ o Esc), al bloquear o suspender el equipo, al cambiar los ajustes de voz y al cerrar. En todos los casos la ventana suelta el micrófono y se retira el permiso. Después de Detener se enciende otra vez a mano.

| Grupo | Pruebas | Qué prueban |
| --- | --- | --- |
| Ajustes de Live | 13 (antes 12) | El ajuste nuevo: apagado por defecto, y un valor que no sea verdadero o falso no lo cambia. |
| Guardas de las ventanas | 16 (antes 15) | El permiso solo pasa con sonido sin imagen, del marco principal y cuando el proceso principal lo confirma para esa ventana; una comprobación que falla lo niega. |
| Cableado del proceso principal | 80 (antes 71) | Con Electron y un reconocedor de mentira: los canales `live:listen` y `live:audio` solo atienden a la ventana de Live; sin el ajuste o sin el programa de voz no se enciende; el micrófono solo se permite a esa ventana, sin cámara y mientras está encendida; una frase llega como texto y no se ejecuta sola; Detener, el bloqueo del equipo y el cambio de ajustes la apagan; y al cerrar se cierra el programa de voz. |
| Escucha de corrido | 43 (antes 41) | El hilo de sonido entrega bloques exactos de 320 muestras en enteros de 16 bits aunque el sonido llegue en trozos de otro tamaño, sin arrastrar muestras de un bloque al siguiente, y recorta lo que se sale de escala. |
| Contrato de páginas | 58 (antes 49) | Con micrófono, contexto de sonido e hilo de mentira: el botón solo aparece si la escucha está disponible; encender pide solo sonido; cada bloque llega al proceso principal; una frase final se envía como instrucción y una vacía no detiene nada; apagar suelta el micrófono; las frases tardías no se toman; y un micrófono negado o un equipo que no da 16 kHz dejan todo suelto con su aviso. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **1020 pruebas de JavaScript** (998 anteriores y 22 nuevas) y **229 de Python** (sin cambios; 1 omitida a propósito fuera de Windows). Pasaron todas. 45 fallos provocados en la conexión: 43 detectados a la primera y 2 tras añadir pruebas. **No se abrió ningún micrófono, no se descargó ningún modelo y nada de esto corrió dentro de Electron ni en Windows**: el micrófono, el hilo de sonido y el reconocedor son dobles. Falta por decidir y probar con permiso: el guion que descargue whisper.cpp y su modelo, y una prueba con voz real.

## AirPilot Live · segunda revisión independiente del PR 27 (28 de diciembre de 2026)

La segunda revisión externa (comentario del 28 de diciembre en el PR 27, sobre `117f545`) confirmó los seis arreglos anteriores y señaló fallos nuevos. Todos se comprobaron contra el código antes de tocarlo. Lo que cambió:

1. **Detener mientras la escucha arranca.** Encender la escucha espera al permiso del micrófono y a la carga del hilo de sonido. Si en esa espera llegaba Detener, Esc o un segundo clic, el arranque terminaba después y dejaba el micrófono abierto con el botón apagado. Ahora cada arranque lleva un número de turno: Detener, Esc y el apagado lo cambian, y lo que llega tarde se suelta (micrófono y contexto de sonido) sin encender nada. Un segundo clic durante el arranque lo cancela.
2. **Sesiones y frases numeradas.** Cada encendido tiene un número de sesión que viaja con el estado, con cada bloque de sonido y con cada aviso. El proceso principal descarta bloques de otra sesión; la ventana descarta avisos de otra sesión, frases finales sin número y frases repetidas o anteriores a la última tomada. Una frase final que ya iba de camino cuando se pulsó Detener no se envía.
3. **Cambio de proveedor o modelo a mitad de frase.** Al guardar otro proveedor u otro modelo con la escucha encendida, la frase en curso se olvida. La frase ya terminada y en vuelo queda cubierta por el punto 2 solo si hubo Detener. Atar cada frase al proveedor que había al empezarla es trabajo del PR 26 (`runner.addressee()`), y se conecta al unir las dos ramas.
4. **Micrófono solo con marco principal declarado.** El permiso exige que Electron diga de forma expresa que lo pide el marco principal (`isMainFrame === true`). Antes bastaba con que no dijera lo contrario.
5. **Pulsar por nombre dos veces.** La duda sobre una pulsación se anota por punto y también por control. Repetir la misma pulsación, o un clic en el mismo punto, sin que la pantalla haya cambiado pide revisión aunque sea dentro de la misma respuesta del modelo. **Esto cambia el comportamiento de base**: dos clics iguales seguidos en una misma respuesta ya no se envían juntos.
6. **Lista de controles y ventana activa.** El lector de controles devuelve ahora el identificador de la ventana que leyó, con el mismo formato que usa el ejecutor (`ventana:proceso`). La lista solo vale para actuar si la lectura anterior a la captura, la posterior y la ventana activa del ejecutor nombran la misma. En modo guía se comparan solo las dos lecturas.
7. **Nombres que parecen claves.** El filtro de nombres normaliza el texto (NFKC) y trata como cifra cualquier dígito de Unicode, de modo que cifras de ancho completo o de otros alfabetos no pasan como letras.
8. **Puntero prestado.** El ejecutor vuelve a comprobar ventana activa, ventana bajo el punto y lugares delicados **justo antes** del clic o la rueda, con el puntero ya colocado y después de la pausa, y se niega si la ventana bajo el punto ya no es la de la primera comprobación. Antes solo repetía la comprobación si había esperado al botón.

| Grupo | Pruebas | Qué prueban |
| --- | --- | --- |
| Contrato de páginas | 71 (antes 58) | Detener o Esc mientras se espera el micrófono o el hilo de sonido, con y sin aviso del proceso principal: lo que llega después se suelta. Doble clic. Frases finales repetidas, de otra sesión o sin número. Cada bloque lleva su sesión. |
| Cableado del proceso principal | 82 (antes 80) | Bloques de una sesión vieja no llegan al motor; las frases salen numeradas; cambiar de proveedor o modelo olvida la frase en curso; el micrófono pide marco principal expreso. |
| Guardas de las ventanas | 16 | Sin `isMainFrame`, o con un valor que no sea verdadero, el micrófono se niega. |
| Bucle de Live | 395 (antes 391) | Pulsación repetida por control y por punto, también dentro de una misma respuesta; lista de controles descartada si cualquiera de las dos lecturas o la ventana activa nombra otra ventana. |
| Controles por nombre | 34 (antes 33) | Cifras de ancho completo y de otros alfabetos; el identificador de ventana solo se acepta con su formato. |
| Ejecutor de acciones | 95 (antes 94) | La ventana activa o la ventana bajo el punto cambian durante la pausa con el puntero ya colocado: cero clics, cero ruedas y el puntero vuelve a su sitio. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **1040 pruebas de JavaScript** (1020 anteriores y 20 nuevas) y **230 de Python** (229 anteriores y 1 nueva; 1 omitida a propósito fuera de Windows). Pasaron todas. 25 fallos provocados en copias fuera del repositorio: 23 detectados a la primera y 2 tras añadir pruebas.

**Límites que quedan escritos.**

- Nada de esto corrió en Windows ni dentro de Electron. El micrófono, el hilo de sonido, el reconocedor, el lector de controles y el escritorio son dobles.
- El cambio del auxiliar en C# (`native/controls/windows-helper.cs`, campo `front`) no se pudo compilar aquí. Si su formato no coincide con el del ejecutor, el efecto es que la lista de controles nunca llega al actuar, no que llegue una equivocada.
- En modo guía no hay ejecutor que confirme la ventana activa: si la persona cambia de ventana y vuelve entre las dos lecturas, la lista se acepta.
- Entre la última comprobación del ejecutor y el clic queda un instante que ninguna comprobación desde fuera puede cerrar.
- Los tres hallazgos sobre la unión con el PR 26 (orden de `chosen()`, comprobación antes de pulsar y el nombre `same` frente a `valid` en `observe()`) pertenecen a esa unión y no cambian esta rama.

## AirPilot Live · el PR 27 al día con su base corregida (29 de diciembre de 2026)

La rama de los controles por nombre y la escucha recibe la base corregida (`c797265`: la orden de detener con un dictado en curso, la pregunta de observar tras un bloqueo, los datos que se escriben por partes y el Tab detrás de una etiqueta). El único choque fue este documento. Un cambio propio de la juntura:

1. **La orden de detener apaga también la escucha de corrido.** «detente» y las demás frases de detener, escritas o dictadas, apagan la escucha y retiran el permiso del micrófono, igual que ■ y Esc. Antes solo callaban el dictado de una frase.

| Grupo | Pruebas | Qué prueban |
| --- | --- | --- |
| Reglas de Live | 131 (130 de la base y 1 de esta rama) | Las de las dos ramas, sin cambios. |
| Bucle de Live | 402 (395 de esta rama y 7 de la base) | Las de las dos ramas, sin cambios. |
| Cableado del proceso principal | 85 (82 de esta rama, 2 de la base y 1 nueva) | La orden de detener escrita, sola o detrás de «pantalla N», apaga la escucha, retira el permiso del micrófono y los bloques de sonido posteriores no llegan al motor. |
| Contrato de páginas | 74 (71 de esta rama y 3 de la base) | Las de las dos ramas, sin cambios. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **1062 pruebas de JavaScript** y **230 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas. La prueba nueva fallaba antes del cambio. Nada de esto corrió en Windows ni dentro de Electron.

## AirPilot Live · tercera revisión independiente del PR 27 (30 de diciembre de 2026)

Tres hallazgos de la revisión, reproducidos con pruebas que fallaban antes de cada cambio:

1. **Repetir una pulsación o un clic dudoso con otra referencia o a un píxel.** La duda de una pulsación por nombre se guarda ahora por ventana y nombre del control, no por su referencia, que cambia en cada lectura. La de un punto vale también para los puntos vecinos (una unidad de la escala de 0 a 1000 en cada eje) con el mismo botón y en la misma ventana. Cambia el comportamiento de base: dos clics a una unidad de distancia, sin cambio visible entre ellos, piden permiso. La duda se borra cuando se ve el efecto en ese punto y no pasa de una ventana a otra.
2. **Detener mientras la escucha arranca.** Si se detiene, se pulsa Esc o se apaga la escucha mientras el módulo de sonido aún se está cargando, el micrófono y el contexto de sonido se sueltan en ese momento, sin esperar a que la carga termine.
3. **Sesión y frase comprobadas en el proceso principal.** Cada frase de la escucha de corrido viaja con su sesión y su número. El proceso principal la admite solo con la escucha encendida, de esa sesión, con el número de la última frase entregada y una sola vez. Una frase que llega después de Detener, de apagar la escucha o de bloquear la pantalla recibe `code: 'late'` y no se envía. Lo escrito y el dictado de una frase no llevan procedencia y siguen igual.

Límites. Dos botones distintos con el mismo nombre en la misma ventana comparten la duda: el segundo pide permiso si el primero quedó sin confirmar. La vecindad de un punto es de una unidad, así que un clic repetido a dos o más unidades no se reconoce como el mismo. En «Solo guía» la correspondencia entre la ventana de la lista de controles y la activa sigue sin comprobarse, porque allí no se actúa. Entre el proceso principal y el motor queda el tramo de una frase ya admitida, que termina con Detener como cualquier instrucción.

| Grupo | Pruebas | Qué prueban |
| --- | --- | --- |
| Bucle de Live | 405 (402 y 3 nuevas) | Pulsación repetida con referencia nueva y punto desplazado; clic a una unidad de un punto dudoso; botón lejano con otro nombre; la duda se borra al verse el efecto y no pasa a otra ventana. |
| Cableado del proceso principal | 87 (85 y 2 nuevas) | Procedencia de la frase mal formada, de otra sesión, repetida o atrasada; frase que llega tras Detener, tras apagar la escucha o tras bloquear la pantalla; lo escrito sigue entrando. |
| Contrato de páginas | 79 (74 y 5 nuevas) | Cancelar durante la carga del módulo de sonido con Detener, Esc, el botón y el apagado; la frase viaja con sesión y número; una frase no admitida no detiene lo que está en marcha. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **1072 pruebas de JavaScript** y **230 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas. 17 fallos provocados en una copia: 12 detectados a la primera y 5 tras añadir pruebas. Nada de esto corrió en Windows ni dentro de Electron, y no se usó un micrófono real.
## AirPilot Live · la fila del clic y el clic de una instrucción detenida (30 de diciembre de 2026)

Dos casos de un borrador de cotización ficticio, sobre `ca6c8fb`. Los dos fallaban antes del cambio y se reprodujeron sin red, cuentas, modelo ni escritorio real.

| Caso | Antes | Ahora |
| --- | --- | --- |
| Las filas de una lista se intercambian mientras el modelo piensa y los botones «Añadir» se ven iguales | La zona del punto no cambió, así que Live hizo clic: un clic en la fila equivocada. | Live compara también la franja a la altura del clic (`row` en `lib/live_fresh.js`). Si cambió, no hace clic, se lo dice al modelo y vuelve a mirar. Si en el paso siguiente sigue cambiando, lo decide la persona. |
| La persona detiene la instrucción justo después de un clic y la siguiente propone el mismo clic | Live lo repetía: dos visitas en el borrador. | El clic queda en duda desde que se envía. Si la instrucción se detiene sin ver un cambio en ese punto, la siguiente pregunta antes de repetirlo en la misma ventana, con el mismo botón y a 20 unidades o menos del punto. Sin permiso termina en «Revisar». |

**Límites.** La franja mide `ROW` (0,4 % de sus píxeles) y es un punto de partida sin medir en un equipo real. No distingue un reordenamiento de un video en la misma franja: en ese caso Live vuelve a mirar una vez y después pregunta. No ve un cambio encima o debajo del punto, como en una cuadrícula de tarjetas. Dentro de un mismo paso, una acción anterior que cambie esa franja también frena el clic siguiente y cuesta una consulta más. La duda heredada vale solo para la instrucción siguiente y compara la ventana por el nombre que da el ejecutor: no reconoce el mismo botón si la ventana se movió o si el modelo apunta a más de 20 unidades. No cubre pulsar por nombre (`press`), que ya comprueba la identidad del control. Live no lee el borrador: no acredita que la visita conste, solo evita repetir sin preguntar.

| Suite | Pruebas | Qué cubren las nuevas |
| --- | --- | --- |
| Comparación de miradas | 26 (antes 24) | La franja: igual, cambiada lejos del punto, cambio a otra altura, cursor que parpadea, miradas no comparables. |
| Bucle de Live | 413 (antes 405) | Fila cambiada sin clic y nueva mirada, fila que sigue cambiando con y sin permiso, instrucción detenida tras un clic, punto vecino, punto lejano, otra ventana, otro botón, una sola instrucción de vigencia y clic cuyo cambio sí se vio. Tres pruebas existentes movieron sus clics a otra altura: el escritorio ficticio pinta arriba a la derecha tras cada acción y antes compartían esa franja. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **1082 pruebas de JavaScript** y **230 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas. Nada de esto corrió en Windows ni dentro de Electron.

## AirPilot Live · el PR 27 con el turno del dictado de su base (30 de diciembre de 2026)

La rama de los controles por nombre y la escucha recibe la base corregida (`1d6dab9`: el turno del dictado, la casilla de quien escribe y el corte del dictado al bloquearse el equipo). Chocaron cinco archivos. Lo propio de la juntura:

1. **`live:start` recibe cuatro datos.** La instrucción, un sitio libre para el proveedor de origen (llega con los modelos locales), la procedencia de una frase de la escucha de corrido (sesión y número) y el turno de una frase dictada. El turno se compara primero con la cuenta de paradas.
2. **Detener cuenta la parada y apaga la escucha.** ■, Esc y la orden de detener llaman a `quiet()`, que sube la cuenta y corta el dictado, y después apagan la escucha de corrido. El bloqueo y la suspensión llaman a `away()` y también la apagan.
3. **La frase de la escucha de corrido no pasa por la casilla.** Se envía directa, así que no pisa un borrador ni la frase dudosa que espera revisión.
4. La ventana ya no espera la respuesta anterior antes de usar una frase dictada: lo decide el proceso principal con el turno.

| Grupo | Pruebas | Qué prueban |
| --- | --- | --- |
| Cableado del proceso principal | 97 (87 de esta rama y 10 de la base) | Las de las dos ramas; las del turno lo pasan como cuarto dato. |
| Contrato de páginas | 87 (las de las dos ramas, sin las que fijaban la espera retirada) | El puente pasa los cuatro datos; la frase oída viaja con su sesión y su número y sin turno. |

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **1090 pruebas de JavaScript** y **230 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas. Nada de esto corrió en Windows ni dentro de Electron.

## AirPilot Live · la fila del clic junto al turno del dictado (30 de diciembre de 2026)

La rama de la fila del clic y del clic de una instrucción detenida tomó la del PR 27 en `88b71df`, sin conflictos y sin cambios en `lib/live_loop.js` ni `lib/live_fresh.js`. Las suites de las dos ramas suman sin tocarse: las 1090 de la base y las 10 de esta rama.

Resultado en el contenedor Linux (Node 22, Python 3.13 con Tk simulado): **1100 pruebas de JavaScript** y **230 de Python** (1 omitida a propósito fuera de Windows). Pasaron todas. Nada de esto corrió en Windows ni dentro de Electron.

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
