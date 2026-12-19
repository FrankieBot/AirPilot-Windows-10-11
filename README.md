# AirPilot para Windows

**Versión 1.1 · 19 de diciembre de 2026 · 3AiS Co.**

AirPilot es el asistente de escritorio original para **Windows 10/11**: capa para anotar y dibujar sobre las aplicaciones, tareas por pasos, guía visual con IA, tablero con gestos y voz. Esta entrega lo empaqueta como aplicación de Windows con instalador (`AirPilot-Setup-1.1.0.exe`) y sin modo demo: la interfaz y el servidor local son los originales (`airpilot.py`, `desktop/`, `ui/`) y el entorno Python con Tk viaja incluido en el instalador.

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

1. Ejecuta **AirPilot-Setup-1.1.0.exe** y sigue el asistente (instalación por usuario, sin administrador).
2. Abre **AirPilot** desde el escritorio o el menú Inicio. Se inicia el servidor local y se abre la ventana de la app con la interfaz original (**AirPilot · Mi tablero**).
3. Pulsa **Cuentas IA** para elegir ChatGPT (Codex) o Claude (Claude Code); revisa la sesión y guarda.
4. Para salir pulsa el botón de encendido de la barra (o cierra la ventana; el servidor se apaga tras unos minutos sin actividad).

El ejecutable `AirPilot.exe` inicia el backend incluido (`resources\backend`, Python embebido con Tk) y abre la interfaz; incluye `resources\AirPilotRTC.dll` (componente AirPilotRTC 1.0.0).

## Estructura del repositorio

| Archivo | Función |
| --- | --- |
| `airpilot.py` | Servidor local original (127.0.0.1, puerto aleatorio, token por sesión) y apertura de la ventana de app. |
| `desktop/` | Módulos originales: `native.py` (Win32), `layer.py`, `layer_host.py`, `overlay.py` (capa Tk), `brain.py`, `subscriptions.py`, `hands.py`. |
| `ui/` | Interfaz original (`index.html`, `app.mjs`, `board.mjs`, `tasks.mjs`, `layer.mjs`, `gesture.mjs`, `mesh.mjs`, `logic.mjs`, `desk.css`). |
| `main.js` | Envoltorio Electron: inicia `airpilot.py` con el Python embebido, registra AirPilotRTC y cierra el backend al salir. |
| `lib/rtc.js`, `native/airpilotrtc/`, `scripts/build-rtc.cmd` | Componente nativo AirPilotRTC 1.0.0. |
| `scripts/build-backend.py` | Prepara `build/runtime/python` (Python embebido + Tk) para el instalador. |
| `tests/` | 72 pruebas Python originales + pruebas JS de tablero, tareas y RTC. |

### Compilar el instalador

```powershell
npm install
node scripts/build-rtc.mjs      # compila build/AirPilotRTC.dll (Visual Studio Build Tools)
python scripts/build-backend.py # prepara build/runtime/python (Python embebido + Tk)
npm run dist                    # release/AirPilot-Setup-1.1.0.exe
npm start                       # desarrollo (usa el Python del sistema)
python -B -m unittest discover -s tests
npm run test:node
```

## Prototipo y archivos de referencia

`AirPilot-Demo.html`, `Probar.cmd`, `offline_demo.py`, `Iniciar.cmd` y `CLAUDE.md` pertenecen al prototipo 0.3 y se conservan como referencia y para las pruebas; la app instalada no los usa ni abre ningún modo demo.
