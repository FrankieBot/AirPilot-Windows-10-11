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

AirPilot Live trabaja por pasos con la pantalla que elijas.

- **Visión continua de la pantalla**: en cada paso captura una pantalla completa y la envía al modelo como imagen, en bucle hasta terminar (máx. 8 pasos). Con varias pantallas captura solo la que le indiques (ver **Varias pantallas**).
- **Acciones en tiempo real**: clic, doble clic, clic derecho, movimiento, desplazamiento con la rueda (en muescas, hasta 10 por acción), teclado (`ctrl+s`, teclas especiales) y texto Unicode por SendInput. Se ejecutan de una en una, con una marca ámbar que avisa dónde va a actuar, y lo delicado espera tu permiso (ver **Frenos de Live**).
- **Anotaciones gráficas interactivas**: el modelo dibuja cajas, círculos, líneas, flechas y textos sobre una capa transparente siempre encima, sin robar el ratón; la capa se oculta al capturar para no ensuciar la imagen.
- **Voz y acciones simultáneas**: el botón 🎤 dicta una frase con Windows Speech en el idioma que elijas (español o inglés) y lanza la instrucción; puedes escribir o dictar otra mientras trabaja. Si el micrófono predeterminado de Windows está silenciado, no hay micrófono o falta el reconocedor de ese idioma, AirPilot dice la causa en vez de «silencio». Una frase poco clara se queda en la caja para que la revises antes de enviarla.
- **Interrupción y redirección instantánea**: **Esc** detiene desde cualquier ventana mientras AirPilot trabaja, igual que ■ (se mata la consulta en curso y no se ejecuta ninguna acción más); enviar una instrucción nueva redirige al instante.
- **Proveedor**: Claude Code (`claude-opus-5-5`, o `claude-fable-5-2` con plan Max/Ultra) o ChatGPT Codex (modelo predeterminado del cliente), usando la suscripción local sin API key. La sesión se comprueba una vez al inicio de cada instrucción (no en cada paso) para bajar la latencia.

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

### Órdenes que Live resuelve sin consultar al modelo

Tres órdenes cortas, escritas o dictadas, se resuelven en el propio equipo: Live no captura la pantalla, no consulta al modelo y no gasta del tope de consumo. Contesta en su registro qué hizo.

| Dices | Qué hace |
| --- | --- |
| `detente`, `detén`, `para`, `alto`, `basta`, `cancela`, `no sigas`, `stop`, `cancel`, `halt` | Detiene la instrucción en marcha. Si no había ninguna, lo dice. |
| `borra las marcas`, `limpia las anotaciones`, `quita los dibujos`, `clear the marks` | Borra lo que AirPilot dibujó sobre la pantalla. No toca ningún documento. |
| `solo guía`, `modo guía`, `guide only` | Detiene lo que estuviera haciendo y pasa a **Solo guía**: desde ahí AirPilot indica y no toca nada. |

- **Solo cuenta la frase entera.** `para el video` o `borra las marcas del documento` son instrucciones corrientes y van al modelo. Se admite cortesía alrededor (`por favor`, `oye`, `ya`, `gracias`, `please`).
- **Ninguna le da más alcance a AirPilot.** Las tres detienen, borran lo suyo o le quitan permiso para actuar. No existe una frase para volver a **Actuar**: eso se escoge a mano en el selector, para que un dictado mal entendido no le devuelva el ratón y el teclado.
- **Como cualquier texto nuevo, detienen la instrucción en marcha.** Escribir `borra las marcas` a mitad de una tarea también la corta; el botón «Limpiar marcas» de la ventana no.
- `pantalla N` (apartado anterior) también se resuelve sin consultar y se puede combinar: `pantalla 2, detente`.

La lista es corta a propósito y es un punto de partida. Con dictado real no se ha ensayado todavía (ver `docs/Verificacion.md`).

### Traza de cada instrucción

Al terminar cada instrucción, Live añade una línea a su registro con lo que pasó. Este ejemplo sale de una prueba simulada; los tiempos no son una medición:

> Traza: 2 consultas a claude-opus-5-5 (esfuerzo max, lo pedido), 2,4 s en el modelo (1,2 s y 1,2 s). 2 capturas y 2 miradas. El modelo pidió 3 acciones sobre el equipo: 1 enviada y 2 sin enviar; el ejecutor rechazó 1 (ventana activa: 1). 1 marca o espera. 1 permiso pedido, 1 concedido, 5,0 s de espera. Duración total: 7,8 s.

- **Qué cuenta**: las consultas y cuánto tardó cada una, las capturas y las miradas locales, las acciones que pidió el modelo y cuántas llegaron al equipo, las que rechazó el ejecutor y por cuál motivo, los permisos pedidos y cuánto se te esperó.
- **Qué no lleva**: nada de lo que escribiste, de lo que contestó el modelo, de lo que se tecleó ni de la pantalla. Son cuentas, duraciones y valores de listas cerradas. No se guarda en ningún archivo: queda en el registro de la ventana hasta que la cierras.
- **Cómo leerla**: el modelo y el esfuerzo son los que AirPilot pidió según tus ajustes, no una confirmación de lo que sirvió el proveedor. Las consultas son la cuenta propia de AirPilot, la misma del tope de consumo, no el gasto real de tu plan: AirPilot no conoce ese costo. «Sin enviar» incluye lo que AirPilot frenó antes de llegar al ejecutor (una zona que cambió, un permiso no concedido, una parada); el motivo de cada caso sale en su propio aviso del registro.
- Las órdenes que Live resuelve sin consultar no dejan traza: su aviso ya dice que no hubo consulta.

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
- **Ritmo visible**: una acción a la vez, con una pausa de 150, 400 o 1000 ms y una marca ámbar en el punto donde va a actuar.
- **Solo guía**: en este modo AirPilot no toca el ratón ni el teclado; solo explica y dibuja sobre la pantalla.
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

## Desarrollo en WSL 2 y Linux

La aplicación instalada, el instalador, el actualizador, AirPilotRTC y las funciones nativas de Live (captura, entrada, capa Tk, voz) siguen siendo exclusivos de Windows 10/11 x64. En WSL 2 y Linux se pueden ejecutar las pruebas simuladas de Python y JavaScript sin instalar paquetes, y servir la interfaz en modo demostración sin acceso al escritorio, dispositivos ni modelos:

```bash
python3 -B -m unittest discover -s tests
npm run test:node
python3 -B airpilot.py --preview
```

`--preview` imprime la dirección local; en WSL 2 puedes abrirla en el navegador de Windows o cargarla dentro de la distribución. Consulta [docs/WSL2-Linux.md](docs/WSL2-Linux.md) para los requisitos, los comandos y los límites.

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
| `lib/live_orders.js` | Órdenes que Live resuelve sin consultar al modelo: `detente`, `borra las marcas` y `solo guía`. Solo decide si un texto es una de ellas. |
| `lib/live_trace.js` | Traza de cada instrucción de Live: consultas, segundos, acciones enviadas y sin enviar, permisos. Solo cuentas y duraciones; nada de contenido y nada en disco. |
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
