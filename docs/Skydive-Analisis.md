# Análisis estático de Skydive (app de Codex) — 19 de diciembre de 2026

Análisis de solo lectura de la app instalada `C:\Program Files\WindowsApps\OpenAI.Codex_26.1215.4371.0_x64__2p2nqsd0c76g0\app\resources\skydive` y del paquete Electron que la lanza (`app.asar`). No se ejecutó Skydive ni se modificó ningún archivo del paquete. Sirve para entender cómo está hecho el original al que AirPilot se quiere parecer.

## Componentes

| Archivo | Qué es |
| --- | --- |
| `Skydive.exe` (13,3 MB) | App nativa WinUI 3 escrita en **Swift** (`swift*.dll`, `WinUIEdit.dll`, XAML propios: `Skydive.xaml`, `Welcome.xaml`, `Feedback.xaml`, `TaskPill.xaml`…). Captura con DXGI/D3D11 y Windows Graphics Capture, dibuja con **Direct2D** y composición DWM/DirectComposition, audio con WASAPI/MediaFoundation. |
| `SkydiveRTC.dll` (10,5 MB) | **WebRTC** nativo (libwebrtc: H.264/VP8, Opus, ICE/STUN/TURN, DTLS/SCTP data channel). Exporta 23 funciones `skydive_rtc_*`: `create_v5`, `offer`, `answer`, `try_answer`, `video`, `audio_v2`, `configure_video`, `video_bitrate`, `take_keyframe_request`, `statistics_v2/v4`, `watch_reservation`, `destroy`, etc. |
| `resources.pri` + `*.xaml` | Textos localizados y plantillas de la interfaz (píldora de tareas, avisos, compositor, bienvenida, feedback). |
| `app.asar` (proceso principal de Codex) | Lanza `resources/skydive/Skydive.exe` y lo controla por un **named pipe** `\.\pipe\codex-skydive-<32 hex>` con token propio (variables `SKYDIVE_SETTINGS_SOCKET`, `SKYDIVE_SETTINGS_TOKEN`, `SKYDIVE_HELPER`, `SKYDIVE_BACKGROUND_LAUNCH`). Protocolo: líneas JSON `{sequence, refresh, id, value}`, respuestas con `sections/controls` (toggle, choice, slider, text, action, info, shortcut), mensajes `agent-ready <build>`, `open-composer`, `open-settings`, y comandos `{sequence:0, open, sidebar, anchor, reveal, onboardingPromo}`, `{stop}`, `{login, miniShortcut}`, `{handoff}`. |

## Cómo funciona el ciclo (evidencia en cadenas y exports)

- **Vídeo continuo**: `SkydiveRTC.dll` mantiene una sesión WebRTC con el "Transceiver" de OpenAI. Señalización: `https+skydive-v1://chatgpt.com/realtime/sd` con cabecera `X-OpenAI-Authorization`; antes puede abrir un canal reservado (`watch_reservation` / `unwatch_reservation`, tabla SQLite cifrada `rtc_reservation`) y si no abre hace una "regular offer". La pantalla se comparte ("Skydive shares the display under your pointer"; "Skydive sends a live view of your screen to OpenAI and can click and type across apps").
- **Voz**: micrófono WASAPI → Opus (`opusPacketMilliseconds`, `audioWindowSeconds`) por el transceiver de audio; los frames se envían a OpenAI (aviso en la app: "When your mic is on, Skydive sends audio to OpenAI"). La app reserva un canal WebRTC de voz (`VoiceReservationWindows`, `reservation_ready/failed`).
- **Control del escritorio**: `DesktopControl/*` en Swift. Un "model cursor" recibe comandos con coordenadas en píxeles de la imagen (o deltas `+`/`-` en píxeles de escritorio), clics, arrastres, rueda (`scrollDY[,DX]`, 120 = una muesca), teclado (teclas con nombre o `CHAR` según el layout, texto Unicode en una línea) y espera acuses de Windows (`UnacknowledgedMouseDown/Up/Move`, `UnacknowledgedKeyDown/Up`, "The foreground window changed", UIPI: "An elevated window blocked input"). Mantiene las pulsaciones entre órdenes y las libera si una falla.
- **Anotaciones gráficas**: capas Direct2D (`RasterInkViewWindows`, `DrawingSurfaceWindows`, `DrawingHostWindows`, `DrawingScene`) con un "platter" de herramientas y botón de cierre. Lenguaje de dibujo para el modelo: `line X1,Y1,X2,Y2 [COLOR] [stroke COLOR] [width N] [id NAME]`, `box`, `circle CX,CY,R`, `arc`, `polyline`, `label X,Y … : TEXT`, `text1`, `bg on/off`, `selection copy/cut/paste`, `canvas ID,X,Y,WIDTH,HEIGHT`. Los trazos se excluyen de la captura (`WDA_EXCLUDEFROMCAPTURE`: "Could not exclude this drawing from capture"). También hay lienzos `.skydivecanvas` y un sistema de archivos virtual con parches `*** Begin Patch / Add File / Update File / Delete File`.
- **Tareas**: tablas SQLite `tasks(id,title,state,reason,hidden,origin_cursor,created,changed,activated,deactivated)` e `history_entries`; UI de píldoras de tarea. Cada orden se ancla a la entrada de origen (`origin_cursor`).
- **Interrupción**: las ofertas WebRTC son efímeras (`stop`, `temporary_offer`, `StopOffer`); la app corta la sesión de voz y de vídeo y avisa ("The voice task cannot accept another instruction") hasta reanudar con una nueva.
- **UI**: compositor/píldora propia con paso de clic (`ComposerPointerWindows`: "Could not pass pointer input through the composer"), atajo de lanzador registrado por el usuario (`LauncherHotKeyWindows`) y pantallas de onboarding/feedback.

## Qué significa para AirPilot

- El original consigue la baja latencia con una **conexión WebRTC dedicada a los servidores de OpenAI** y herramientas nativas Swift/Direct2D/WinUI. Ese transporte depende de la cuenta y de endpoints internos de OpenAI (`chatgpt.com/realtime/sd`, `X-OpenAI-Authorization`) que AirPilot, con suscripciones vía `codex`/`claude` CLI, no puede usar tal cual.
- Lo replicable de forma independiente: (1) captura y overlay nativos (Direct2D o ventana Electron transparente siempre encima), (2) bucle rápido de captura → modelo → acción con coordenadas de imagen y acuses de foco, (3) lenguaje de acciones de entrada y de dibujo como el de arriba, (4) tareas en SQLite con pausa/reanudación, (5) voz por turnos (dictado) mientras no haya canal de audio en tiempo real.
- Con las suscripciones actuales (Codex CLI / Claude Code) el turno es por invocación (`codex exec` / `claude -p`); para acercarse a la latencia de Skydive habría que mantener el proceso/llamada lo más ligera posible o usar un modelo local. La alternativa de paridad total sería usar la cuenta de ChatGPT con su propio cliente Skydive, no AirPilot.

## Método

Análisis estático con el enfoque del skill REA (`morluto/rea`, reverse-engineer-anything): inventario del paquete, extracción de cadenas ASCII/UTF-16 con `strings.py`, tabla de exports/imports PE con `dumpbin`, lectura del encabezado del `asar` y búsqueda de contexto en sus modulos JS. Copias de trabajo en `airpilot-sync\skydive-src` y `airpilot-sync\extracted` (fuera del repo). Queda pendiente la verificación dinámica (red, tráfico WebRTC y comportamiento en vivo), que no se intentó.
