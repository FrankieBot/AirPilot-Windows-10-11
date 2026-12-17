# AirPilot para Windows · Guía de continuidad para Claude Code

**Frankie (FrankieBot)** · Español de Puerto Rico · 16 de diciembre de 2026

**Repositorio público** [FrankieBot/AirPilot-Windows-10-11](https://github.com/FrankieBot/AirPilot-Windows-10-11) · **Rama base** `main` · **Versión revisada** [0.3 · ce493d9](https://github.com/FrankieBot/AirPilot-Windows-10-11/commit/ce493d92bf59a79bf17a41485a028edf7b6a7b5d)

## 1. Empieza aquí

Frankie quiere un asistente personal para Windows que le permita pedir ayuda en español sobre lo que ve, recibir indicaciones dibujadas **encima de las aplicaciones abiertas**, corregir una tarea mientras trabaja y aprovechar sus suscripciones de ChatGPT y Claude. El tablero espacial y los gestos toman como referencia Friday. El recorrido prioritario es encontrar un control en un editor de video, señalarlo sin alterar el proyecto y seguir usando el editor debajo de las marcas. El 17 de diciembre de 2026 pidió además que AirPilot se pueda usar al menos en español y en inglés, pensando en empresas de Estados Unidos y Europa.

**Estado real.** Hay un prototipo funcional, una demo portátil y adaptadores experimentales. Las 100 pruebas de referencia pasaron en modo aislado. La capa sobre aplicaciones reales, las cuentas conectadas, los sensores y la precisión de la guía siguen sin validación de extremo a extremo. No declares equivalencia con Skydive ni un porcentaje de avance sin mediciones.

**Frankie indicó «Usa solo pruebas simuladas por ahora».** Desarrolla con imágenes sintéticas, clientes falsos y ventanas propias de prueba. Esta instrucción cubre las pruebas de AirPilot. No lances desde la app otro Claude Code, Codex, Ollama o Qwen, ni consultes sesiones reales, actives cámara o micrófono, captures el escritorio, descargues modelos o consumas cuota sin autorización posterior. No se han autorizado compras, publicación pública ni cambios en cuentas.

**Primer encargo recomendado.** Sigue el apartado 5 y resuelve la ambigüedad entre monitores antes de ampliar el control del escritorio. Mantén la versión anterior recuperable. Trabaja sobre el repositorio existente. Si recibes solo este archivo, busca primero una copia local del repositorio y solicita acceso únicamente si no lo tienes. Evita crear un segundo proyecto o sobrescribir archivos locales.

### Cómo retomar la sesión

1. Identifica la raíz, la rama, el último commit y cambios locales. Si la versión es posterior a la indicada aquí, contrasta las diferencias y conserva el trabajo existente. Nunca restaures la rama a este commit solo para coincidir con la guía.
2. Lee [README.md](README.md) para los flujos, [Verificacion.md](docs/Verificacion.md) para los límites comprobados, [Suscripciones.md](docs/Suscripciones.md) para las cuentas y [Referencias.md](docs/Referencias.md) para la investigación. Si una explicación y el código difieren, reproduce la diferencia y corrige la documentación.
3. Ejecuta la línea base antes de cambiar código. Aísla el trabajo en una rama pequeña, por ejemplo `feat/overlay-target-validation`, si no existe una rama de trabajo acordada. Respeta los cambios ajenos y revisa el diff. El repositorio es público: no subas datos personales, credenciales, capturas reales ni registros privados.
4. Sigue las instrucciones de Frankie sobre investigación. Primero revisa los documentos y la base interna disponible. Los enlaces de este archivo son referencias y pistas de investigación. Para investigación externa nueva, espera una solicitud explícita. No envíes código privado ni capturas a buscadores.

## 2. Arranque y pruebas reproducibles

Usa PowerShell en la raíz del repositorio. La aplicación requiere Python 3.10 o posterior, Tk para la capa nativa y Chrome o Edge reciente. Node 20 o posterior se usa para pruebas. La demo portátil se abre sin Python. Los tests actuales usan bibliotecas estándar. No hace falta instalar paquetes para empezar.

```powershell
git status --short --branch
git log -1 --oneline
python --version
node --version
python -B -m unittest discover -v -s tests
node --test --test-reporter=spec tests/board.test.mjs tests/tasks.test.mjs tests/target.test.mjs tests/i18n.test.mjs
```

En Windows, con Python 3.14.0 y Node 24.12.0, se repitieron **72 pruebas Python y 28 JavaScript**, todas satisfactorias. Los 25 casos de suscripciones están incluidos en las 72. El control EDIT de prueba pertenece al propio proceso, está oculto y usa identidad y foco simulados. En otros sistemas ese caso puede omitirse. Si agregas más archivos de pruebas de Node, incorpóralos al comando.

**Después del cambio del apartado 5** había 97 pruebas Python y 40 JavaScript. **Con la pantalla indicada por la persona** hay 115 y 50. Se ejecutaron en un contenedor Linux con Python 3.13.18 y Node 22.23.5. Pasaron 114 de Python y se omitió el caso EDIT. Pasaron las 50 de JavaScript. Ese contenedor no tiene Tk. Para importar `desktop/overlay.py` se usó un sustituto de importación fuera del repositorio, sin instalar nada. **Estas cifras no prueban el comportamiento en Windows.**

**Con español e inglés** hay 141 pruebas Python y 72 JavaScript. Se ejecutaron el 17 de diciembre de 2026 en el mismo contenedor Linux. Pasaron 140 de Python y se omitió el caso EDIT. Pasaron las 72 de JavaScript. Tampoco prueban el comportamiento en Windows y no se han repetido en el equipo de Frankie.

**En el equipo de Frankie.** El 17 de diciembre de 2026, con su autorización, una sesión en su PC clonó el commit `81b91cc` en una carpeta temporal y repitió ambas suites en Windows 10 Pro, compilación 19045, con Python 3.14.0 y Node 24.12.0. Python ejecutó 97, pasaron 96 y se omitió a propósito el caso que en Windows leería los monitores reales. El caso EDIT corrió y pasó. JavaScript pasó 40 de 40. Después leyó límites y DPI con `desktop/screens.py`, sin capturar imagen, y la carpeta se borró. Las suites siguen siendo simuladas. Esto demuestra que corren en ese Windows. No demuestra el comportamiento de la capa sobre aplicaciones reales. La pantalla indicada por la persona se añadió después y no se ha repetido en ese equipo.

**Pruebas automáticas.** Desde el 17 de diciembre de 2026, `.github/workflows/tests.yml` repite las dos suites en cada pull request y en `main`. Usa `windows-latest` y `ubuntu-latest`, con Python 3.10 y 3.14 y Node 20 y 24. No necesita secretos ni cuentas. En Windows añade un paso que lee los monitores del propio runner con `desktop/screens.py`, solo límites y DPI. El resultado de cada commit está en la pestaña Actions del repositorio. El runner es Windows Server con una pantalla virtual. No sustituye la validación en Windows 10 u 11 con monitores reales. Si agregas archivos de pruebas, incorpóralos también al workflow. La ejecución 49961563893 pasó en los cuatro trabajos sobre el commit `10176db`, que ya incluye la pantalla indicada por la persona.

| Entrada | Qué hace | Cuándo usarla |
| --- | --- | --- |
| `.\Probar.cmd` o `AirPilot-Demo.html` | Abre la demo con plantillas y aplicaciones ficticias. El HTML excluye los adaptadores de red y sensores. | Ahora. Confirma que la cabecera dice SIMULACIÓN. |
| `python -B airpilot.py --demo` | Abre la interfaz con servidor local en modo demo. El servidor bloquea las rutas de dispositivos, modelos y acciones. | Para comprobar el comportamiento del servidor aislado. |
| `python -B airpilot.py --preview` | Sirve una vista temporal sin abrir el navegador ni imprimir la clave. | Para depurar la interfaz con datos ficticios. |
| `.\Iniciar.cmd` | Abre el modo experimental para Windows. Pantalla, micrófono y cámara empiezan apagados. | Reservado para la fase real autorizada. |

**Idioma.** Sin indicar nada, la página abre en español si el navegador está en español y en inglés para cualquier otro idioma. El botón de la cabecera lo cambia en el momento. `python -B airpilot.py --lang en`, `.\Iniciar.cmd --lang en` y `AirPilot-Demo.html?lang=en` lo fijan desde el arranque, y `es` hace lo propio. La pestaña recuerda la última elección al recargar y la olvida al cerrarse. En inglés la cabecera de la demo dice SIMULATION.

**Después de editar la interfaz**, ejecuta `python -B offline_demo.py`, repite ambas suites y revisa `git diff --check` y `git status --short`. Un texto nuevo para la persona se escribe en español en el código y necesita su inglés en `ui/i18n.mjs` o en `desktop/words.py`. Las suites fallan si falta. No edites el HTML generado a mano. Si añades un módulo, revisa la lista de rutas en `airpilot.py` y el orden de ensamblaje en `offline_demo.py`. El generador sustituye adaptadores mediante fragmentos de texto. Un cambio de nombre puede romperlo. Verifica la huella del script y que el archivo siga sin acceso a red, cámara, pantalla ni dictado real.

## 3. Qué se construyó y dónde trabajar

| Versión | Entrega acumulada |
| --- | --- |
| [0.1 · d91d45f](https://github.com/FrankieBot/AirPilot-Windows-10-11/commit/d91d45f3909c5a0b7c226202485275eb1b13bd8e) | Tablero, importación de archivos, gestos, órdenes, guía local, simulación y primeras pruebas. |
| [0.2 · 759b7f9](https://github.com/FrankieBot/AirPilot-Windows-10-11/commit/759b7f9850b244df4f1deba68b75dcd5c9d5b8af) | Capa persistente para Windows, tareas editables, contexto de texto opcional y demo HTML independiente. |
| [0.3 · ce493d9](https://github.com/FrankieBot/AirPilot-Windows-10-11/commit/ce493d92bf59a79bf17a41485a028edf7b6a7b5d) | Cuentas IA, clientes locales oficiales, revisión del envío, consentimiento por imagen y casos de error simulados. |

| Componente | Archivos y contrato actual |
| --- | --- |
| Sesión | `airpilot.py` abre `127.0.0.1` en un puerto aleatorio. Valida Host, Origin y X-AirPilot al recibir POST. Un trabajo prolongado a la vez, ID de petición no reutilizable y señal de cancelación. `/stop` y `/exit` deben seguir disponibles. `/screens` entrega límites y escala de los monitores para numerarlos, sin leer píxeles, y la demo lo rechaza. No expongas el servidor en la red. |
| Interfaz | `ui/index.html`, `ui/desk.css` y `ui/app.mjs`. Control, Tareas y Guía IA están separados. `settings` elige cliente. `approveClient` revisa el envío. `ask` toma un fotograma y crea la tarjeta de respuesta. `action` solicita la confirmación. `stop` invalida respuestas tardías. `ui/target.mjs` decide en la página si un punto de una captura todavía se puede colocar y contiene los escritorios ficticios del ensayo. También numera las pantallas y decide si la que indicó la persona sigue valiendo. |
| Idiomas | El español es el texto de origen en el código y sirve de clave. `ui/i18n.mjs` guarda el inglés de la página y `tr`, `phrase`, `put`, `attr` y `localize` lo aplican. `desktop/words.py` guarda el inglés del lado de Windows y `say` lo aplica. La página envía `X-AirPilot-Lang` en cada POST y el servidor traduce errores y mensajes al responder. Las decisiones se toman siempre sobre el texto en español. La barra de la capa cambia de idioma con cada orden. El modelo recibe sus instrucciones en el idioma de la página y su respuesta nunca se traduce. Solo se admiten `es` y `en`. |
| Órdenes y tareas | Las órdenes se entienden en español y en inglés sin importar el idioma de la página, por ejemplo «pantalla 2» y «screen 2». `ui/logic.mjs` interpreta una gramática acotada. «pantalla 2» y «pantalla principal» son la orden `pick`, que indica la pantalla compartida y no se admite dentro de una secuencia. `ui/tasks.mjs` prepara 1 a 8 pasos, pausa, edición de pendientes, omisión y cancelación. No admite automatizar clics, consultas de IA ni activación de sensores en una secuencia. |
| Ejecución Win32 | `desktop/native.py` valida de nuevo tipo, valor, aplicación y foco. Abre Bloc de notas, Calculadora o Paint. Escribe una línea de hasta 500 caracteres en controles admitidos del Bloc de notas, sin reemplazar una selección. El clic y el desplazamiento tienen listas distintas de destinos autorizados. |
| Capa nativa | `desktop/layer.py` contiene geometría e historial. `desktop/layer_host.py` administra un auxiliar por sesión mediante canales privados JSON. `desktop/overlay.py` crea las superficies Tk/Win32 y la barra. `ui/layer.mjs` representa la experiencia dentro de la demo. `desktop/screens.py` lee límites y DPI de los monitores, sin capturar píxeles. `aim`, `unique` y `fits` en `layer.py` deciden el destino de un punto sin tocar Win32. `order` y `number` numeran las pantallas y `screen_spec` valida la pantalla que indicó la persona. |
| Guía | `desktop/brain.py` valida texto, preferencias, historial y JPEG. Acepta Ollama en 11434 y servidores locales compatibles en 1234 u 8080. `desktop/subscriptions.py` implementa los dos clientes personales. La salida admitida es texto y, si hay imagen, coordenadas opcionales. |
| Tablero | `ui/board.mjs` y `ui/mesh.mjs` manejan 24 tarjetas por sesión, notas, imágenes y mallas OBJ/GLB. Límite de 8 MB por archivo, 150 kB por nota. GLB admite la primera geometría triangular sin compresión, sin texturas ni animación. Las notas se pueden exportar a Markdown. |
| Gestos | `ui/gesture.mjs` interpreta pinza, giro, zoom con dos manos, lanzar, atraer y reunir. Se limita al tablero. `desktop/hands.py` prepara opcionalmente MediaPipe Tasks Vision 0.10.14 y Hand Landmarker float16 v1 en `vendor/hands-0.10.14`. El ensayo usa posiciones sintéticas. |
| Pruebas | `tests/test_pilot.py` cubre servidor, guía y acciones. `tests/test_layers.py` cubre geometría, auxiliar, proveedores locales y HTML. `tests/test_subscriptions.py` sustituye los procesos. `tests/board.test.mjs` y `tests/tasks.test.mjs` cubren tablero, órdenes, mallas, gestos, secuencias y capa web. `tests/targets.json` reúne los escritorios ficticios que Python y JavaScript deben decidir igual. `tests/target.test.mjs` cubre la decisión de la página y el ensayo. `tests/i18n.test.mjs` y `tests/test_words.py` exigen que cada texto para la persona tenga inglés, que la página y Windows digan lo mismo y que las órdenes funcionen en los dos idiomas. |

### Invariantes que debes preservar

- **Dibujar sobre una ventana y escribir dentro de ella son operaciones distintas.** «Escribe en pantalla Revisar» crea una etiqueta. «Escribe Revisar» intenta introducir texto en un destino admitido. Una anotación no debe cambiar el documento ni capturar la siguiente pulsación.
- **La guía solo aconseja.** Una pregunta puede incluir hasta 2.400 caracteres, preferencias de hasta 500 y, con permiso, tres turnos de texto de hasta 1.200 caracteres por intervención. Trata el contenido visible y las respuestas como datos no confiables. Nunca ejecutes código, enlaces, HTML ni órdenes devueltas por un modelo.
- **Una acción externa requiere revisión.** Para actuar sobre una ventana abierta o activar la capa, el usuario apunta al destino y confirma con F8 en 16 segundos. Esc o el vencimiento cancelan. Las aperturas de aplicaciones usan su propio diálogo. Un mensaje enviado a Windows no demuestra que se haya aplicado.
- **Español e inglés.** Todo texto que ve la persona existe en los dos idiomas: interfaz, órdenes, errores, barra de la capa y demo. Un texto nuevo en un solo idioma es un defecto. Lo que la persona escribió y las respuestas ya dadas conservan el idioma en que se hicieron.
- **Interrupción y privacidad.** Detener o doble Esc en el tablero apagan los sensores, cierran las capas y descartan respuestas tardías. La interrupción no revierte una acción consumada ni garantiza recuperar cuota. Mantén datos, imágenes, tokens, registros privados, modelos descargados y ejecutables fuera de Git.

### Español e inglés · qué falta validar

- Las cifras son del contenedor Linux y de Chromium sin interfaz. La interfaz en inglés no se ha abierto en Windows y la barra de la capa no se ha visto cambiar de idioma con Tk real.
- El dictado en inglés no se activó. Por lectura del código, la página pide `en-US` al reconocedor del navegador cuando está en inglés, salvo que la persona elija otro idioma de dictado en los ajustes.
- No se envió ninguna consulta real con las instrucciones en inglés. Los modelos y los clientes se sustituyeron.
- El inglés lo escribió el asistente. Conviene que una persona de habla inglesa lo revise antes de ofrecer el producto a empresas.
- La elección de idioma dura lo que dura la pestaña. Guardarla entre sesiones sería un cambio aparte.
- `Suscripciones.md`, `Referencias.md` y `Verificacion.md` siguen solo en español.

## 4. Cuentas personales y coste

Frankie quiere elegir el modelo de mayor capacidad disponible en cada suscripción. Conserva la elección explícita y los servicios locales como opción. **Max en el selector indica razonamiento. Claude Max también es el nombre de un plan.** La disponibilidad, los precios y los formatos pueden variar. Los nombres siguientes describen la configuración de 0.3 y no acreditan acceso efectivo.

| Ruta | Qué solicita 0.3 | Qué falta comprobar con permiso |
| --- | --- | --- |
| ChatGPT mediante Codex | `gpt-6.3-astra` con `max`. `codex login status` debe identificar ChatGPT. `codex exec` usa una sesión efímera en modo de solo lectura y salida JSON por líneas. | Acceso en Plus, disponibilidad de Max, formato de eventos, imagen y uso registrado. El nombre mostrado corresponde a la solicitud. No garantiza el modelo servido. |
| Claude mediante Claude Code | `claude-fable-5-2` con `max` o `claude-opus-5-5` con `max` por selección manual. `claude auth status --json` debe indicar `claude.ai`. `claude -p` recibe bloques de texto e imagen por entrada estándar. La respuesta final debe informar el modelo en `modelUsage`. | Plan detectado, compatibilidad de las opciones de aislamiento, capacidad visual, modelo aplicado y cuota. Fable se bloquea si el cliente no identifica Max o Ultra. |
| Servicio local opcional | Se había identificado Qwen 3.5 de 4B en el equipo. No se ejecutó. | Comprobar en su momento disponibilidad, visión, memoria y latencia con una imagen ficticia. No asumir que la instalación o el modelo siguen iguales. |

- En el desarrollo se consultaron la ayuda y los metadatos locales de Codex CLI 0.147.0 y Claude Code 2.1.330. La referencia de Anthropic de ese momento pedía 2.1.321 o posterior para Fable 5.2. No se comprobó una sesión real. El botón **Simular comprobación** no informa sobre la cuenta.
- En 0.3 se buscan ejecutables nativos en `%USERPROFILE%\.local\bin` y, para Codex, en la distribución npm de usuario bajo `%APPDATA%\npm`. El entorno de los procesos usa una lista limitada de variables. No se copian credenciales ni se admiten claves de API como sustitución. Las sesiones se gestionan en el cliente oficial de cada proveedor.
- El diagnóstico manual usa `/check-client` con aprobación. `/ask` vuelve a comprobar la sesión antes de invocar el modelo. Se requieren `approve` y `acceptUsage` y, para enviar un JPEG, `approveImage`. La casilla para adjuntar la imagen empieza desmarcada en cada consulta externa. El texto de la pregunta viaja por entrada estándar. Codex recibe un JPEG temporal cuando se aprueba. Claude recibe la imagen en el mensaje.
- El estado tiene un plazo de 15 segundos y la consulta de 180. No reintentes automáticamente, no cambies de proveedor en silencio y no muestres diagnósticos de autenticación sin filtrar. Cambiar de modelo o proveedor borra los turnos previos. Las preferencias, las tarjetas y el borrador pueden permanecer visibles.
- La documentación consultada indica que Fable puede consumir hasta el 50 % de la cuota semanal compartida en Max y Ultra. En Pro suele requerir créditos de uso. En modo programático puede gastar créditos sin un aviso adicional. AirPilot solicita confirmación, pero no mide saldos ni garantiza coste cero. Si el plan o coste es incierto, conserva el bloqueo y continúa en simulación.
- El objetivo actual es uso personal en el equipo de Frankie. Antes de distribuir o alojar el producto, revisar por separado los términos de ambos proveedores y las licencias. No ofrecer acceso de clientes mediante las credenciales personales del propietario.

## 5. Primera tarea propuesta para 0.4 · Colocar la marca en el monitor correcto

**Estado del 17 de diciembre de 2026.** La corrección está implementada en la rama `claude/project-thread-m0qwwu` con pruebas simuladas. Sus suites pasaron en GitHub Actions y en el Windows 10 de Frankie. Después, a pedido de Frankie, se añadió que la persona indique cuál pantalla compartió cuando hay varias iguales. Esa parte se probó en el contenedor Linux y en GitHub Actions, y no se ha repetido en su equipo. Falta la revisión de Frankie y la validación de la capa sobre aplicaciones reales. Los pasos 1 a 5 se conservan abajo como registro del encargo. El resumen de lo construido y de lo pendiente está al final de este apartado.

**Problema reproducible en 0.3.** En `ui/app.mjs`, `ask` obtiene un fotograma, determina si se comparte un monitor completo y guarda su proporción. Una respuesta válida puede crear la tarjeta «Ubicación estimada». Al pulsar «Mostrar en la capa», el usuario edita la etiqueta y confirma. `desktop/layer.py` proyecta el punto sobre el monitor que contiene el cursor al pulsar F8. Una diferencia de proporción superior al 2 % bloquea la proyección. Dos monitores de 1920 × 1080 son indistinguibles con ese criterio. También puede haber cambiado la interfaz desde la captura.

**Resultado esperado.** Si el origen, el destino o la vigencia son inciertos, ofrecer colocar la etiqueta manualmente o repetir la consulta. No adivinar dónde debería aparecer. Conservar la posibilidad de dibujar y escribir manualmente sin capturar la pantalla.

1. Escribe primero un caso que reproduzca el problema con dos monitores ficticios de igual tamaño, uno a la izquierda del principal. Cubre un cambio de monitor entre la revisión y F8. Conserva los casos existentes de proporción distinta y coordenadas negativas.
2. Separa la decisión de proyectar de la operación Win32. Diseña el estado mínimo por captura para invalidar un punto al finalizar o sustituir la fuente, cambiar la geometría o perder la correspondencia con el destino. Una etiqueta del navegador, la resolución o una proporción por sí solas no demuestran identidad. No guardes identificadores persistentes sin necesidad.
3. Valida la decisión también en Python justo antes de colocar la marca. El contrato de 0.3 para `point_spec` aceptaba exactamente `x`, `y` y `ratio`. Si cambia, actualiza ambos extremos y las pruebas. Mantén la ruta manual cuando no exista un identificador fiable. No añadas capturas ocultas ni cambies los permisos.
4. En la demo, deja ensayar «Monitor A», «Monitor B» y una ventana movida con el mismo fotograma sintético. Comprueba al menos posiciones 0 %, 50 % y 100 %, escalas de 100 %, 125 % y 150 %, F8 ocupado, cancelación, fuente terminada y respuesta tardía.
5. Cierra la tarea cuando las pruebas demuestren que un destino ambiguo no recibe una marca automática, la colocación manual sigue disponible y Detener no deja una superficie que intercepte el ratón. Regenera el HTML y documenta qué queda por medir con equipos físicos.

**Ejemplo para una prueba unitaria.** Para un monitor con límites `(-1920, 0, 0, 1080)` y un punto al 25 % horizontal y 50 % vertical, la función de geometría actual devuelve coordenadas locales `(480, 540)`. Su posición física sería `(-1440, 540)`. No sumes el origen dos veces. Una conversión correcta no prueba que sea el monitor elegido.

### Qué quedó construido

- **Regla.** Un punto sugerido por un modelo se coloca solo si se cumplen todas estas condiciones. La captura es de un monitor completo. La misma fuente sigue activa con el mismo tamaño. La captura tiene como máximo 120 segundos, contando la espera de F8. Entre los monitores conectados hay **exactamente uno** cuyo tamaño coincide con el fotograma, en píxeles físicos o en píxeles escalados por su DPI, con 2 píxeles de tolerancia. El cursor está en ese monitor al pulsar F8. La disposición de los monitores no cambió entre la revisión y F8. Si algo falla no se dibuja nada y la página ofrece **Marcar a mano** o **Repetir la consulta**. Si varios monitores coinciden con el fotograma, solo decide lo que indique la persona.
- **Pantalla indicada.** El tamaño nunca desempata entre pantallas iguales. La persona dice cuál compartió de tres maneras. Con la orden «pantalla 2» o «pantalla principal», por texto o por voz. En el mapa numerado del diálogo «Texto sobre la pantalla». O señalándola: si no ha dicho nada, AirPilot le pide llevar el cursor a la pantalla que compartió y pulsar F8, y esa queda indicada. La página la recuerda mientras siga la misma sesión de compartir con el mismo tamaño. La olvida al dejar de compartir, al detener o cuando Windows responde que cambiaron los monitores o que esa pantalla no coincide. Sin indicación, el rechazo sigue siendo `twins`. Los números son propios de AirPilot, por filas de arriba abajo y de izquierda a derecha, y pueden no coincidir con los de Configuración de Windows. «Principal» es la pantalla en (0, 0). Si la persona señala otra pantalla por error, la marca sale en esa y queda recordada hasta que la corrija.
- **Contrato.** `point_spec` acepta exactamente `x`, `y`, `width`, `height` y `age`. `x` e `y` son porcentajes. `width` y `height` son el tamaño del fotograma en píxeles. `age` son los milisegundos desde la captura. Una disposición de monitores es una lista de `(left, top, right, bottom, dpi)` en píxeles físicos. `/action` acepta además `screen`, separado de `point` y solo junto a un punto de modelo. Puede faltar, ser `"pointer"` o ser `{number, layout}` con el número y la disposición que vio la persona. Cuando hubo indicación, la respuesta trae `screen` con el número y la disposición para que la página la recuerde.
- **Dos fronteras.** `native.annotate` lee los monitores y rechaza antes de pedir F8. El auxiliar vuelve a leerlos y decide con `aim` justo antes de dibujar. La página decide con `pointFor` al pulsar el botón y otra vez al cerrar la confirmación. Una marca manual no lee la disposición ni usa el punto. Las dos fronteras reciben la pantalla indicada y la comprueban otra vez. Debe existir en la misma disposición, coincidir con el fotograma y tener el cursor al pulsar F8.
- **Estado por captura.** La página guarda el número de la sesión de compartir, el tipo de superficie, el tamaño del fotograma y la hora. La pantalla indicada se guarda con ese número de sesión, ese tamaño y la disposición en que se dijo. No guarda identificadores del navegador ni nada entre sesiones.
- **Rechazos.** `Uncertain` lleva un código. Los códigos nativos son `twins`, `shape`, `aim`, `layout`, `stale`, `screens` y `claim`, que es una pantalla indicada que no coincide con el fotograma. La página añade `source`, `window` y `geometry`. El servidor responde 400 con `manual: true` y el código en `code`. Un `screen` mal formado es un error corriente, sin salida manual. Los textos viven en `desktop/layer.py` y `ui/target.mjs`, y `tests/targets.json` comprueba que coinciden.
- **Demo.** En «Texto sobre la pantalla» hay un selector **Destino de ensayo** con un monitor a 100, 125 y 150 %, Monitor A, Monitor B, cuatro pantallas iguales, ventana movida y F8 ocupado. Todos usan el mismo fotograma sintético. Con varias pantallas iguales el diálogo muestra el mapa numerado. Monitor A y Monitor B ya no terminan en manual: la marca sale en la pantalla señalada y queda recordada. El rechazo se ensaya eligiendo en el mapa una pantalla distinta de la del cursor.

### Qué falta medir con equipos físicos

- `screens.monitors()` llama a `EnumDisplayMonitors`, `GetMonitorInfoW` y `GetDpiForMonitor`. Las suites sustituyen esas funciones. Se ejecutó de verdad en dos sitios. Uno es el paso de monitores del workflow de pruebas, en un runner de Windows Server con una pantalla virtual. El otro es el Windows 10 de Frankie, el 17 de diciembre de 2026, con cuatro monitores. Allí la lista coincidió con `GetSystemMetrics` en el número de monitores y en el escritorio virtual, con coordenadas negativas incluidas. Falta Windows 11 y un equipo con escalas distintas. Si la lectura falla, responde `screens` y queda la colocación manual.
- **Monitores iguales en el equipo de destino.** Los cuatro monitores de Frankie tienen el mismo tamaño y escala de 100 %. Esa ejecución no ejercitó el DPI mixto. Sin indicación, `aim` responde `twins` desde cualquiera de los cuatro. Se comprobó con la función pura y la disposición leída, fuera de su equipo. Con la pantalla indicada la marca se puede colocar, pero ese recorrido solo se ensayó con monitores, F8 y auxiliar sustituidos. No se ha ejecutado en su equipo ni con una pantalla compartida de verdad.
- **La identidad descansa en la persona.** AirPilot comprueba que la pantalla indicada exista, coincida con el fotograma y tenga el cursor. No puede comprobar que sea la que el navegador comparte. Reconocerla por su contenido exigiría leer títulos de ventanas o la imagen, que es un permiso nuevo y no se añadió.
- La orden «pantalla 2» por voz se probó como texto. El dictado real no se activó.
- No está medido qué tamaño informa Chrome o Edge para un monitor completo con escala de 125 o 150 %. Por eso se aceptan píxeles físicos y escalados. Si el navegador reduce el fotograma, la respuesta será `shape` y habrá que ajustar la regla con datos reales.
- El límite de 120 segundos es una propuesta. Con modelos lentos puede dejar muchas respuestas en colocación manual. Revisarlo con latencias reales.
- Una ventana que se mueve dentro de un monitor compartido completo no se detecta. La marca sigue anclada al monitor. Detectarlo exigiría una captura nueva, que no se añadió.
- Siguen sin validar el paso de clics, el foco, F8 real, la reconexión de pantallas y el DPI mixto sobre aplicaciones reales.
- El ensayo de navegador se hizo con Chromium sin interfaz en Linux. Los guiones usan Playwright y no están en el repositorio porque Playwright no es una dependencia aprobada.

## 6. Plan de trabajo hasta una versión validada

Las prioridades y las metas numéricas son propuestas para revisar con Frankie. La columna de cierre describe evidencia que falta. No implica que esas funciones ya estén aprobadas para ejecución real.

| Orden | Trabajo pendiente | Evidencia para cerrar |
| --- | --- | --- |
| 1 · Capa | Resolver el apartado 5. Revisar paso de clics, foco, barra, alineación, reconexión de pantallas, cambios de resolución y limpieza del auxiliar. | Simular cuatro monitores y DPI mixto. Con permiso, comprobar que se puede escribir y hacer clic debajo de las marcas al cambiar de aplicación. |
| 2 · Cuentas | Reforzar pruebas de cambios en la salida de los clientes, sesión caducada, rutas de instalación, cambio de plan, procesos colgados y limpieza de temporales tras interrupción. | Con permiso separado por proveedor, comprobar sesión y después una sola pregunta ficticia. Revisar consumo antes de ensayar un JPEG sintético. Documentar modelo pedido, modelo confirmado si existe, tiempo y cuota. |
| 3 · Guía visual | Crear diez capturas sintéticas con controles conocidos, traducción, panel oculto, objetivo ausente e instrucciones engañosas dentro de la imagen. | Medir aciertos dentro del rectángulo objetivo, abstenciones correctas y latencia. Meta inicial propuesta de al menos 8 de 10 en casos con objetivo visible y cero acciones involuntarias. Una plantilla de demo no mide la calidad de un modelo. |
| 4 · Voz e interrupción | Ahora se dicta una frase por turno. Comparar reconocimiento local en español de Puerto Rico, activación deliberada, respuesta hablada opcional, cancelación durante la respuesta y corrección de una orden a mitad de tarea. | Empezar con secuencias de texto y eventos simulados. Después, con permiso, medir tiempo de interrupción, transcripciones incorrectas y activaciones accidentales. Sin escucha permanente por defecto. |
| 5 · Control de aplicaciones | Investigar Windows UI Automation para identificar elementos por función y nombre, verificar el resultado de una orden y pausar si cambia el foco. Mantener el control manual y la lista de destinos. | Ensayar sobre una aplicación desechable. Rechazar controles ambiguos, credenciales, confirmaciones sensibles y aplicaciones fuera del alcance. Nunca convertir texto del modelo en comandos de consola. |
| 6 · Gestos y tablero | Calibrar distancia, luz, mano dominante, pérdida de seguimiento, dos manos y consumo de CPU. Revisar navegación por teclado y legibilidad. | Medir precisión y falsos gestos con puntos sintéticos y luego con cámara autorizada. Ratón y teclado deben funcionar aunque falle MediaPipe. |
| 7 · Entrega | Elegir las versiones de Windows que realmente se van a soportar. Evaluar empaquetado, actualización, desinstalación, hashes de dependencias, licencias, accesibilidad, prueba en equipo limpio y recuperación. | Instalar y retirar una compilación en un entorno de prueba aprobado. Comprobar que no queden procesos, capturas ni inicio automático. Conservar una versión anterior para volver atrás. |

**Capacidades todavía abiertas.** La vista previa de pantalla es local y la guía analiza un fotograma aprobado por turno. Faltan conversación audiovisual continua de baja latencia, seguimiento de objetos al desplazar una ventana, traducción de audio, detección de interlocutores y actuación general entre aplicaciones. No enciendas el envío continuo para imitar un video. Primero diseña consentimiento visible, parada inmediata, coste máximo y procesamiento local cuando sea posible.

**Alcance por decidir.** Clasifica con Frankie cuáles de esos comportamientos son imprescindibles para la primera versión. La edición autónoma de proyectos de CapCut o Excalidraw, la organización de ventanas del sistema, la exploración de carpetas completas de Friday y las integraciones con correo o calendarios no están implementadas. Son candidatos, no compromisos. La guía visual para CapCut no modifica la línea de tiempo.

### Comprobaciones de regresión que deben sobrevivir

- **Capa.** En la demo, pulsa Anotar pantalla, añade texto, una flecha y un marco. Cambia del editor ficticio a Notas, escribe debajo y comprueba Deshacer, Limpiar y Cerrar. En la capa nativa el historial tiene 96 marcas por monitor. Una marca está anclada a la pantalla y no se conserva entre sesiones. El trazo temporal libera la entrada al terminar, cancelar o agotar 25 segundos.
- **Cuentas.** Simula ChatGPT con imagen aprobada. Cancela y verifica que el borrador sigue disponible. Reabre y comprueba que el consentimiento está vacío. Cambia a Claude y consulta solo texto. Alterna Fable y Opus. Verifica que no se comparte la conversación entre clientes.
- **Tareas.** Ejecuta la plantilla de giro, pausa después del primer paso, sustituye los pasos pendientes por una nota y comprueba que aparece una sola vez. Cancela durante una respuesta lenta. La llegada tardía de datos no debe ejecutar el siguiente paso.
- **Errores.** Cubre permisos denegados, entrada vacía, duplicados, JSON incompleto, coordenadas imposibles, límites de uso, tiempo agotado y pérdida de conexión. Los tests no deben necesitar iniciar sesión, hardware externo ni red pública.

## 7. Fuentes utilizadas y calidad de la evidencia

El punto de partida es la petición de Frankie, el código y las pruebas del repositorio. La base interna ClaudeGPT-KB tenía copias del 16 de diciembre de 2026 de Skydive, Codex Manual y documentación de Claude Code. Si esa base no está disponible, los enlaces y notas siguientes permiten retomar el análisis. Esta guía resume la revisión de 0.3. Revalida información cambiante cuando se autorice investigación externa.

### Documentación de producto y clientes

- **Skydive.** [Guía de uso](https://learn.chatgpt.com/docs/features/skydive), [manual de Codex](https://learn.chatgpt.com/docs/codex-manual.md), [Centro de ayuda de OpenAI](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac) y [anuncio](https://openai.com/es-ES/index/meet-skydive/). Referencias para entrada por voz o texto, guía, anotación, acciones e interrupción. La revisión ubicaba la versión en Mac y mencionaba Windows en desarrollo, sin fecha confirmada. Al reanudar la investigación autorizada, revisa si ya existe una versión de Windows antes de duplicar trabajo.
- **OpenAI.** [Autenticación](https://learn.chatgpt.com/docs/auth), [Codex no interactivo](https://learn.chatgpt.com/docs/non-interactive-mode), [planes y consumo](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) y [modelos y esfuerzo](https://help.openai.com/en/articles/20001354-choosing-a-model-in-chatgpt). [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) y [limitaciones](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations) se estudiaron como alternativa. AirPilot no ha implementado su propio flujo OAuth.
- **Anthropic.** [Plan personal y modo programático](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), [uso de Claude Code con una suscripción](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan), [Fable y sus límites](https://support.claude.com/en/articles/15424964-claude-fable-models-on-your-plan), [modelos](https://code.claude.com/docs/en/model-config), [CLI](https://code.claude.com/docs/en/cli-reference), [modo no interactivo](https://code.claude.com/docs/en/headless) y [condiciones de integración](https://code.claude.com/docs/en/legal-and-compliance). Para mantener este archivo, consulta la [guía de memoria de proyecto](https://code.claude.com/docs/en/memory).

### Método y repositorios originales

- [morluto/rea](https://github.com/morluto/rea) se utilizó para documentar una pregunta abierta y analizar los siete módulos JavaScript propios. Hubo cero errores sintácticos y cobertura semántica parcial. Las huellas e identificadores están en `docs/Verificacion.md`. No se examinó un binario de Mac.
- [storytold/craft-anything](https://github.com/storytold/craft-anything) aportó el enfoque de reconstrucción por observación. Se definieron comportamientos y pruebas independientes. No se ejecutó el motor ni su modo profundo.
- [Samin12/friday](https://github.com/Samin12/friday) inspiró tarjetas, mallas, gestos de una y dos manos y acceso por voz. Su [licencia de referencia](https://github.com/Samin12/friday/blob/main/LICENSE) es AGPL-3.0. No se incorporaron sus fuentes, scripts ni recursos. Mantén separada la implementación propia. Antes de reutilizar material, revisa licencia, origen y obligaciones.
- No está demostrado que Skydive tenga o carezca de un tablero espacial de dos manos. Reconocer dedos en una imagen y controlar objetos mediante gestos son pruebas diferentes. Si se consigue un Mac compatible y autorizado, comparar tareas idénticas con datos sintéticos y registrar pasos, tiempos y errores observados.

### Demostraciones de YouTube

Se consultaron transcripciones automáticas de Alex Finn, Adam Stewart y Dot CSV Lab. Para Arsh Goyal y Chaen se usaron capítulos publicados. Los videos orientan pruebas de producto. No prueban por sí solos rendimiento, permisos o disponibilidad.

| Referencia | Escenario que conviene reproducir |
| --- | --- |
| [Alex Finn · 02:32](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=152s) y [05:03](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=303s) | Corregir una instrucción en Excalidraw, separar traducción de texto visible de traducción de audio y conteo por interlocutor. |
| [Alex Finn · 12:14](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=734s), [19:00](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=1140s) y [21:26](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=1286s) | Revisar una interfaz, encontrar transcripción en CapCut y anotar sobre un video. Priorizar estas tres pruebas para Frankie. |
| [Adam Stewart · 07:29](https://www.youtube.com/watch?v=u3q9B4JcaSg&t=449s) y [09:39](https://www.youtube.com/watch?v=u3q9B4JcaSg&t=579s) | Separar reconocimiento de manos y guía visual de Blender. |
| [Dot CSV Lab · 02:11](https://www.youtube.com/watch?v=bdr2ttnrrq8&t=131s) y [10:05](https://www.youtube.com/watch?v=bdr2ttnrrq8&t=605s) | Rectificar una orden y comparar clics con controles accesibles. No borrar archivos en la prueba. |
| [Arsh Goyal · 02:40](https://www.youtube.com/watch?v=cUJUVNi-yb8&t=160s) y [Chaen · 02:34](https://www.youtube.com/watch?v=ADOM9jRE2Xg&t=154s) | Evaluar organización de ventanas y guía en PowerPoint, calendario y borradores de correo con contenido ficticio. |

## 8. Recursos nuevos que conviene investigar

Estas son **pistas de trabajo aún sin evaluar para AirPilot**. No son dependencias instaladas ni resultados verificados. Investiga por orden de utilidad y añade solo lo que cierre una brecha medible. Antes de cambiar la arquitectura, compara la solución actual con las alternativas en precisión, latencia, coste, privacidad, licencia y mantenimiento.

| Prioridad | Recursos recomendados | Pregunta que deben resolver |
| --- | --- | --- |
| Alta · monitores | Microsoft Learn sobre [varios monitores](https://learn.microsoft.com/en-us/windows/win32/gdi/multiple-display-monitors), [DPI por monitor](https://learn.microsoft.com/en-us/windows/win32/hidpi/high-dpi-desktop-application-development-on-windows), [WM_DPICHANGED](https://learn.microsoft.com/en-us/windows/win32/hidpi/wm-dpichanged) y [SetWindowPos](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos) | ¿Cómo mantener las coordenadas correctas, el orden de las ventanas y el foco cuando cambia la escala o se desconecta un monitor? |
| Alta · captura | [Screen Capture del W3C](https://www.w3.org/TR/screen-capture/), [getDisplayMedia en MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia) y [Windows.Graphics.Capture](https://learn.microsoft.com/en-us/windows/uwp/audio-video-camera/screen-capture) | ¿Qué información identifica de forma fiable el origen autorizado? Si el navegador no basta, comparar selección manual y captura nativa sin ampliar permisos por defecto. |
| Alta · control | [Microsoft UI Automation](https://learn.microsoft.com/en-us/windows/win32/winauto/entry-uiauto-win32) y [Accessibility Insights para Windows](https://accessibilityinsights.io/docs/windows/overview/) | ¿Se puede localizar un control y verificar su estado antes y después sin depender de coordenadas ni leer información privada? |
| Alta · calidad | [Playwright](https://playwright.dev/docs/test-intro) y [unittest.mock](https://docs.python.org/3/library/unittest.mock.html) | ¿Cómo automatizar los recorridos de la demo, impedir conexiones externas durante las pruebas y detectar cambios en los eventos de los clientes? |
| Media · manos | [MediaPipe Hand Landmarker para web](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js) y [Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) | ¿Conviene separar la inferencia del hilo de interfaz? Medir fluidez y errores. Evaluar hashes fijos para los archivos del primer uso. |
| Media · voz local | [whisper.cpp](https://github.com/ggml-org/whisper.cpp), [faster-whisper](https://github.com/SYSTRAN/faster-whisper) y [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) | Comparar privacidad, español caribeño, ruido, latencia y uso de CPU frente al dictado actual. Estudiar primero, sin instalar ni activar el micrófono. |
| Entrega | [PyInstaller](https://pyinstaller.org/en/stable/) y [MSIX](https://learn.microsoft.com/en-us/windows/msix/overview) | ¿Cómo distribuir una versión verificable y reversible que incluya Tk, el auxiliar y los módulos de interfaz, sin incluir cuentas ni modelos privados? |

## 9. Cómo dar por terminado un cambio

1. Deja una prueba reproducible por cada fallo corregido. Registra versión, entorno, pasos, resultado esperado y observado, sin datos personales. Distingue prueba unitaria, simulación de navegador, prueba de hardware y observación en Mac.
2. Repite las suites, inspecciona la demo, actualiza los documentos afectados y revisa el diff. Si hay una regresión, conserva el trabajo de Frankie y revierte solo el cambio propio en la rama correspondiente. La demo es la vía de uso mientras se investiga.
3. Informa en español breve qué cambió, cómo probarlo, qué pasó, qué queda pendiente y qué decisión necesita Frankie. Adjunta el commit si se guardó en GitHub. No llames «completo» a un comportamiento que solo se haya visto en una plantilla.
4. Para declarar lista la primera versión, acuerda con Frankie el alcance, confirma la matriz de Windows soportada, documenta resultados reales autorizados de cada función esencial y demuestra instalación, parada, limpieza y recuperación. Mantén las demás funciones como experimentales o pendientes.

**Mensaje sugerido para iniciar el trabajo con Claude Code**

> Lee esta guía y los documentos del repositorio. Comprueba la rama y las pruebas de referencia. Continúa con la primera tarea del apartado 5, empezando por una prueba que reproduzca el fallo. Implementa la corrección y actualiza la demo y la documentación. Mantén solo pruebas simuladas. No uses mis cuentas, mi pantalla, mis dispositivos ni mis créditos. Al terminar, muéstrame el resultado, la evidencia y lo que todavía necesita mi autorización.
