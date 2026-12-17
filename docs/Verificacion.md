# Verificación técnica · AirPilot 0.3

## Estado al 16 de diciembre de 2026

Se ejecutaron **100 pruebas automatizadas en modo aislado**, 72 con Python y 28 con Node. Pasaron las 100. Se revisó también la interfaz en un navegador con datos ficticios. Ningún resultado constituye una prueba con cámara física, micrófono, captura de escritorio, una instancia real de Ollama, una cuenta conectada a un modelo o una ventana de producción.

**Cambio hacia 0.4 · destino de la marca.** Las suites tienen ahora 97 pruebas de Python y 40 de Node. Se ejecutaron el 16 de diciembre de 2026 en un contenedor Linux con Python 3.13.18 y Node 22.23.5. Pasaron 96 de Python y se omitió el caso de edición Win32. Pasaron las 40 de Node. El contenedor no tiene Tk y se usó un sustituto de importación fuera del repositorio, sin instalar paquetes. Estos resultados cubren lógica independiente de la plataforma y dobles de prueba. **No demuestran compatibilidad con Windows.**

**Pruebas automáticas.** Desde el 17 de diciembre de 2026 el workflow `.github/workflows/tests.yml` repite ambas suites en cada pull request y en `main`, en `windows-latest` y `ubuntu-latest`, con Python 3.10 y 3.14 y Node 20 y 24. No usa secretos ni cuentas. El resultado vigente es el de la última ejecución en la pestaña Actions. Un runner de Windows Server con una pantalla virtual no equivale al equipo de destino.

**Equipo de destino.** El 17 de diciembre de 2026, con autorización de Frankie, una sesión en su PC clonó el commit `81b91cc` en una carpeta temporal y repitió ambas suites en Windows 10 Pro, compilación 19045, con Python 3.14.0 y Node 24.12.0. Python ejecutó 97 pruebas, pasaron 96 y se omitió a propósito la que en Windows leería los monitores reales. El caso de edición Win32 corrió y pasó. Node pasó 40 de 40. La carpeta temporal se borró al terminar. Es una prueba nativa de Windows de suites simuladas. No se abrió la aplicación, no se capturó la pantalla y no se usaron cámara, micrófono ni cuentas.

### Cómo repetir la comprobación sin dispositivos

Desde una terminal en la carpeta del proyecto, con Python 3.10 o superior y Node 20 o superior para las pruebas de JavaScript, ejecuta los comandos siguientes.

```powershell
python -B -m unittest discover -v -s tests
node --test --test-reporter=spec tests/board.test.mjs tests/tasks.test.mjs tests/target.test.mjs
```

Si editas la interfaz, vuelve a generar el archivo portátil con `python -B offline_demo.py` antes de probar. La prueba de reproducibilidad compara el archivo con el resultado de ensamblar los módulos. Node es necesario únicamente para ejecutar las pruebas de JavaScript. La aplicación usa módulos ES en el navegador. Las pruebas no requieren instalar paquetes. En un equipo sin Windows, el caso específico de edición Win32 se omite.

| Grupo | Cobertura | Evidencia y límite |
| --- | --- | --- |
| Servidor de sesión | 14 casos | Cada módulo de la interfaz tiene ruta. Un destino dudoso responde 400 con `manual`. Loopback, recursos estáticos, origen, host, sesión, formato, tamaño, aprobación, repetición, bloqueo durante una tarea, cancelación, argumentos y destinos permitidos. Acciones de aplicaciones simuladas. |
| IA local | 7 casos | Lista de modelos, solicitudes inválidas, respuesta no conforme, tiempo de espera, error 429, cancelación y separación entre texto y órdenes. Transporte simulado. |
| Caché de manos | 2 casos | Paquete de ensayo, integridad, corrupción local y rechazo de otra procedencia. No se descargó ni ejecutó MediaPipe. |
| Edición de prueba | 1 caso | Un control EDIT oculto del propio proceso recibió texto Unicode. La identidad y el foco fueron simulados. La prueba rechazó reemplazar una selección existente. |
| Modo demostración | 2 casos | Denegación en el servidor y cabeceras de permisos para los tres sensores. |
| Tablero | 14 casos | Intenciones, límites, OBJ y GLB, malla de muestra y gestos con coordenadas sintéticas. |
| Capa nativa simulada | 16 casos | Proyección, límites, coordenadas negativas, cancelación, historial, estilos de paso de clics y ciclo de vida del proceso. Se sustituyeron las funciones Win32 de la capa por dobles de prueba. |
| Adaptadores de IA | 5 casos | Proveedores locales simulados, imágenes, historial de texto y bloqueo de destinos no admitidos. |
| Cuentas personales | 25 casos | Procesos ficticios para Codex y Claude Code. Estado sin datos personales, permisos, elección de modelo y plan, aislamiento de claves, consentimiento por imagen, datos no válidos, bloqueo de reenvío, salida parcial, cuota, tiempo, cancelación y eliminación del JPEG de ensayo. |
| HTML portátil | 5 casos | Integridad del HTML, huella del script incorporado y exclusión de adaptadores de red y dispositivos. Cada módulo se ensambla una vez, las importaciones entre módulos se resuelven y la demo ofrece los destinos de ensayo. |
| Destino de la marca · Python | 20 casos | Dos monitores iguales, cambio de monitor o de disposición entre la revisión y F8, captura vencida, DPI mixto, cuatro monitores, coordenadas negativas, disposición ilegible, F8 ocupado, cancelación, liberación del ratón y cierre de superficies al detener. La lectura de monitores, F8 y el auxiliar se sustituyeron por dobles. |
| Destino de la marca · interfaz | 12 casos | Los 30 escritorios ficticios de `tests/targets.json` se deciden igual en Python y en JavaScript. Fuente terminada o sustituida, ventana o pestaña, cambio de tamaño, captura vencida y ensayos de la demo. |
| Tareas y capa de navegador | 14 casos | Edición y pausa, acciones no permitidas, cancelación tardía, formas, deshacer, zoom, giro y liberación del ratón. |
| Revisión manual | Adicional | Se comprobó en navegador el tablero, la nota por texto, ocultar y reunir, el rechazo de una orden no admitida, la confirmación previa, la parada, el giro 3D, la entrada de voz ficticia y el marcador de la pantalla de ejemplo. En la versión 0.2 se mantuvieron tres marcas al cambiar del editor ficticio al bloc y se comprobó que el campo de abajo seguía aceptando texto. Se probó una pausa tras el primer paso de cuatro, se sustituyeron los tres restantes por una nota y se creó una sola vez. En 0.3 se ensayó Codex con imagen ficticia y marcador, Claude sin imagen y el cambio Fable/Opus. Se canceló y reabrió el formulario, se confirmó que ambas casillas empezaban vacías y se verificó que el contexto de Codex no aparecía al cambiar a Claude. |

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
- El marcador de un modelo requiere confirmación adicional. El punto viaja con el tamaño del fotograma y su antigüedad. `desktop/native.py` lee límites y DPI de los monitores antes de pedir F8 y el auxiliar los lee otra vez antes de dibujar. Solo se dibuja si un único monitor coincide con el fotograma, en píxeles físicos o escalados por DPI, el cursor está en él, la disposición no cambió y la captura tiene como máximo 120 segundos. En cualquier otro caso no se dibuja nada y la página ofrece marcar a mano o repetir la consulta. Dos monitores del mismo tamaño nunca reciben una marca automática. En una ventana se elige el punto con el ratón. La lectura de monitores no captura píxeles.
- Las pruebas de la capa usan funciones simuladas de Windows y un escritorio ficticio en el navegador. Faltan pruebas de activación de F8, orden de ventanas, paso de clics y composición con DPI mixtos sobre aplicaciones reales.

### Destino de la marca · evidencia y límites

- **Reproducción.** Antes del cambio, la prueba de dos monitores de 1920 × 1080 falló contra el código de 0.3. El auxiliar dibujó la marca en `(480, 540)` del monitor donde estaba el cursor sin poder saber cuál se había compartido.
- **Errores sembrados.** Se alteraron 16 líneas de producción, una por vez, y en cada caso falló la prueba esperada. Entre ellas están la decisión antes de F8, la segunda decisión del auxiliar, el aviso `manual` del servidor, la liberación del ratón, el cierre al detener y la respuesta tardía.
- **Ensayo en navegador.** Con Chromium sin interfaz en Linux se recorrieron 13 escenarios de `AirPilot-Demo.html` y 9 de la página conectada al servidor real con un modelo y una capa de Windows sustituidos. La pantalla compartida fue un lienzo sintético. Se comprobó que con un destino dudoso no se envía ninguna orden a Windows, que una respuesta tardía después de Detener no abre avisos y que Detener no deja una superficie que intercepte el ratón. Los guiones dependen de Playwright y no forman parte del repositorio.
- **Lectura de monitores en equipos reales.** `desktop/screens.py` usa `EnumDisplayMonitors`, `GetMonitorInfoW` y `GetDpiForMonitor`. Las suites sustituyen esas funciones. Se ejecutaron de verdad en un runner de Windows Server con una pantalla virtual y, el 17 de diciembre de 2026, en el Windows 10 de Frankie con cuatro monitores. En su equipo la lista coincidió con `GetSystemMetrics` en el número de monitores y en el escritorio virtual, con coordenadas negativas incluidas. Solo se leyeron límites y DPI. Si la lectura falla en un equipo real responde con colocación manual.
- **Monitores iguales en el equipo de destino.** Los cuatro monitores de Frankie tienen el mismo tamaño y escala de 100 %. Con la regla actual la decisión es `twins` desde cualquiera de ellos, de modo que en su equipo un punto sugerido por un modelo siempre termina en colocación manual. Se comprobó con la función pura de `desktop/layer.py` y la disposición leída. La colocación manual funciona en los cuatro, también en los de coordenadas negativas. Colocar automáticamente allí exige una prueba de identidad del monitor compartido que no dependa del tamaño, todavía sin diseñar.
- **Sin medir.** El tamaño de fotograma que entrega el navegador con escala de 125 o 150 %, el efecto del límite de 120 segundos con modelos lentos, la reconexión de pantallas, el DPI mixto sobre aplicaciones reales y Windows 11.
- **Límite conocido.** Si una ventana se mueve dentro de un monitor compartido completo, la marca queda anclada al monitor. Detectarlo requeriría otra captura y no se añadió ninguna.

## REA y método de comparación

REA analizó siete módulos JavaScript propios, con cero errores de análisis sintáctico. La cobertura semántica fue parcial. Este análisis no certifica seguridad, equivalencia ni comportamiento del programa de Mac.

- Huella del directorio UI obtenida por REA — `4c161613bcef1ea73d27e55f3dc8fab8de445b23af17a3b57f622530cdf8d96c`.
- Evidencia local del análisis — `ev_b8304a9bd428963022b576de1a2f4d2ea110f0b00a15141a305efcff4ae5abf8`.
- Pregunta pendiente — `unk_8fab5bc1acecc8e612ab3ee96a12b9636ce43845b7df50c1c4cb04a073e5bc58`. Falta observar si Skydive ofrece un tablero espacial manejable con ambas manos.

## Próxima validación con autorización

Para validar las cuentas, comenzar por comprobar la sesión del cliente elegido. Una vez autorizado el consumo, probar una sola pregunta de texto ficticia, comprobar la cuota y después evaluar una imagen de ensayo. Registrar el modelo solicitado y el confirmado cuando esté disponible, el tiempo hasta obtener la respuesta, la precisión del marcador y el cambio de uso en el proveedor. Si la autorización o el saldo no están claros, detener la prueba. Para volver al estado inicial, cerrar la sesión de AirPilot y abrir **Probar.cmd**.

La validación de dispositivos tendría que hacerse con una cámara elegida expresamente, reconocimiento de voz en español, un proyecto ficticio, un modelo multimodal local y documentos desechables. Habría que medir la proporción de gestos correctos, la latencia, la precisión de los marcadores y el comportamiento al perder foco, cancelar, cambiar de cámara o usar monitores con distintas escalas. Hasta entonces conviene usar **Probar.cmd**.
