# AirPilot para Windows

**Versión 1.0.1 · 19 de diciembre de 2026 · 3AiS Co.**

AirPilot es un asistente independiente de escritorio para **Windows 10/11**. Esta versión es una aplicación nativa de escritorio (Electron) que conversa contigo usando **tu suscripción de ChatGPT (Codex)** o **tu suscripción de Claude (Claude Code)**, sin necesidad de API key. No incluye el motor de Skydive, una cuenta de ChatGPT ni código de Friday.

## Cuentas IA (sin API)

En **⚙ Ajustes** eliges el proveedor:

| Proveedor | Cómo se conecta | Requisito |
| --- | --- | --- |
| **ChatGPT (Codex)** | Ejecuta `codex exec` con la sesión local del cliente oficial | `codex login status` debe indicar «Logged in using ChatGPT» |
| **Claude (Claude Code)** | Ejecuta `claude -p` con la sesión local del cliente oficial | `claude auth status --json` debe indicar `claude.ai` |
| **API compatible (OpenAI)** | Llama a `/chat/completions` con URL base y clave | Opcional; no es necesario para las suscripciones |

- El botón **Comprobar sesión** verifica el cliente elegido sin pedir una inferencia.
- El **razonamiento** (Bajo, Medio, Alto, Max) y el **modelo** se eligen en Ajustes. En Codex, deja el modelo vacío para usar el predeterminado del cliente (los modelos disponibles dependen del plan; la app avisa si la cuenta no admite el elegido). En Claude se ofrecen Opus 5.5 y Fable 5.2 (requiere plan Max/Ultra; Fable se bloquea si el cliente no identifica un plan Max o Ultra).
- Cada consulta puede consumir cuota o créditos de tu suscripción. AirPilot no lee credenciales ni almacena tokens: la sesión vive en Codex y en Claude Code. No hay reintentos automáticos ni cambio de proveedor en silencio.
- Mientras AirPilot responde, el botón de envío se convierte en **■ Detener** para cancelar la consulta en curso.
- No hay modo demo ni respuestas simuladas: cada respuesta viene del cliente real (Codex o Claude Code) o de tu API. Si el proveedor API no tiene clave, la app muestra un error y no inventa respuestas.

Consulta [docs/Suscripciones.md](docs/Suscripciones.md) para el detalle de los clientes, permisos, privacidad y límites.

## Instalar y usar

1. Ejecuta **AirPilot-Setup-1.0.0.exe** (instalador NSIS) y sigue el asistente.
2. Abre **AirPilot** desde el escritorio o el menú Inicio.
3. Entra en **⚙ Ajustes**, elige ChatGPT (Codex) o Claude (Claude Code) y pulsa **Comprobar sesión**.
4. Guarda y escribe tu mensaje en el cuadro inferior. El historial de chats se conserva en el equipo.

La ventana muestra la marca **AirPilot — 3AiS Co.** y el proveedor activo.

## Estructura del proyecto

| Archivo | Función |
| --- | --- |
| `main.js` | Proceso principal de Electron: ventana, configuración (`config.json` en los datos de usuario) e IPC. |
| `preload.js` | Puente seguro (`contextIsolation`) para la interfaz. |
| `index.html`, `styles.css`, `renderer.js` | Interfaz de chat en español: sesiones, Ajustes, comprobación de sesión, Detener. |
| `lib/subscriptions.js` | Adaptadores de Codex y Claude Code: búsqueda del ejecutable, entorno limitado, ejecución sin consola, lectura de eventos JSON y traducción de errores. |
| `lib/api.js` | Proveedor alternativo compatible con OpenAI. |
| `lib/rtc.js` + `build/AirPilotRTC.dll` | Componente nativo **AirPilotRTC 1.0.0** (C, fuente en `native/airpilotrtc/`). La app lo carga con koffi y muestra su versión en el pie (`v1.0.1 · RTC 1.0.0`). |
| `assets/icon.ico`, `assets/icon.png` | Icono de AirPilot. |
| `tests/electron-subscriptions.test.mjs` | Pruebas de análisis de respuestas, errores, rutas y entorno. |

### Compilar e instalar desde el código

```powershell
npm install
scripts\build-rtc.cmd   # compila build\AirPilotRTC.dll con los Build Tools de Visual Studio (lo hacen npm run pack/dist automáticamente)
npm run dist          # genera release\AirPilot-Setup-1.0.1.exe (instalador NSIS)
npm run pack          # genera solo la carpeta release\win-unpacked
npm start             # abre la app en desarrollo
npm run test:node     # pruebas JS (suscripciones, RTC, tablero, tareas)
```

El paquete instalado queda así: `AirPilot.exe`, `resources\AirPilotRTC.dll`, `resources\app.asar` y los binarios de Electron. El instalador crea accesos directos y se puede firmar después con un certificado de firma de código real de 3AiS Co.

La app está pensada para Windows 10/11 x64. El instalador permite elegir carpeta, crea accesos directos en el escritorio y el menú Inicio y se instala por usuario (no requiere administrador).

## Prototipo anterior (Python / navegador)

Los archivos de la versión 0.3 siguen en el repositorio como referencia: `airpilot.py`, `desktop/`, `ui/`, `AirPilot-Demo.html`, `Iniciar.cmd`, `Probar.cmd`, `tests/*.py`, `CLAUDE.md`, [docs/Verificacion.md](docs/Verificacion.md), [docs/Referencias.md](docs/Referencias.md). Ese prototipo incluía capa de anotación, tareas por pasos, tablero y gestos; no es necesario para usar la app de escritorio.

## Privacidad y parada

- AirPilot no lee archivos de credenciales ni almacena tokens. El texto de la conversación se envía únicamente al cliente que elijas (Codex o Claude Code) y este lo procesa con las políticas de tu cuenta.
- Los procesos de los clientes se ejecutan en una carpeta temporal que se borra al terminar, sin shell, con un entorno de variables limitado y sin heredar claves de API.
- **Detener** (■) cancela la consulta local; el proveedor podría completar el procesamiento de una solicitud ya recibida.
- Los chats se guardan solo en este equipo (almacenamiento local de la ventana); la configuración se guarda en `%APPDATA%\AirPilot\config.json`.
- AirPilot es para uso personal en el equipo de su titular. Antes de distribuirlo o alojarlo, revisa los términos de OpenAI y Anthropic.
