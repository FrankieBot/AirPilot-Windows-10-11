# AirPilot en WSL 2 y Linux

**22 de diciembre de 2026 · Base de desarrollo y pruebas simuladas**

La aplicación instalada, su instalador NSIS, el actualizador, AirPilotRTC y las funciones nativas de Live (captura de pantalla, entrada de ratón y teclado, capa Tk, voz y clientes de suscripción de Windows) siguen siendo exclusivos de Windows 10/11 x64. En WSL 2 y Linux se puede desarrollar y verificar la lógica portable, ejecutar las pruebas simuladas y servir la interfaz en modo de prueba sin tocar el escritorio, los dispositivos ni los modelos.

## Requisitos

- Python 3.10 o posterior con su biblioteca estándar. Las pruebas no necesitan Tkinter; la capa de anotaciones solo lo pide al abrirse en Windows.
- Node.js 20 o posterior (incluye npm) para las pruebas de JavaScript. Las pruebas no instalan paquetes ni necesitan `npm install`.
- En WSL 2, el repositorio puede vivir en `/mnt/c/...` o en el sistema de archivos de la distribución.

## Pruebas simuladas

Desde la raíz del repositorio:

```bash
python3 -B -m unittest discover -s tests
npm run test:node
npm run check:claims
```

`python3 -B -m unittest discover -s tests` omite un caso que exige Windows (la edición Win32) y ejecuta el resto con escritorios, procesos y funciones Win32 simulados. `npm run test:node` ejecuta las pruebas de JavaScript sin Electron ni dependencias instaladas. `npm run check:claims` ejecuta de nuevo las pruebas de JavaScript para contar sus casos y contrasta las cifras y los nombres de archivo de `README.md` y `docs/Verificacion.md`; tarda alrededor de medio minuto.

## Vista previa local de la interfaz

```bash
python3 -B airpilot.py --preview
```

El servidor escucha solo en `127.0.0.1`, en un puerto aleatorio, e imprime la dirección. Ábrela en un navegador para cargar la interfaz con datos ficticios: al no llevar token en la URL, la interfaz entra en modo demostración y no llama al escritorio, a los dispositivos ni a ningún modelo. En WSL 2, el reenvío local de Windows permite normalmente abrir esa misma dirección desde el navegador de Windows; si no, accede a ella desde dentro de la distribución. `Ctrl+C` cierra el servidor.

En WSL 2 sin navegador, usa `--preview`: `--demo` sin `--preview` intenta abrir un navegador y termina si no encuentra ninguno.

## Qué sigue siendo solo de Windows

| Pieza | En WSL 2 o Linux |
| --- | --- |
| `airpilot.py --preview` y las pruebas simuladas | Funcionan con Python de Linux; la vista previa y los dobles de prueba no acceden a Win32. |
| `desktop/live_actions.py`, `desktop/live_shield.py`, `desktop/live_bench.py` | Al ejecutarse fuera de Windows responden que solo funcionan en Windows. |
| `desktop/native.py` | El módulo se importa sin llamar a Win32; `perform()` rechaza la orden con «Esta orden requiere Windows». |
| `desktop/overlay.py` | Se importa sin Tkinter; `Win`, `Palette` y `main` explican que la capa necesita Windows o Tk. |
| `desktop/subscriptions.py` y `lib/subscriptions.js` | Los clientes oficiales de Codex y Claude Code que busca son los de Windows. |
| Captura, teclado, ratón, voz y teclas globales F8/Esc | Solo Windows (`live_main.js`, PowerShell y Win32). |
| Instalador, actualizador y AirPilotRTC | Solo Windows x64 (`npm run dist`, NSIS y la DLL con koffi). |
| `main.js` completo y `npm start` | Electron se empaqueta y prueba en Windows; no forman parte de esta base. |

## Archivos relacionados

- `desktop/overlay.py`: importación diferida de Tkinter y mensajes explícitos fuera de Windows o sin Tk.
- `lib/python.js`: resuelve `python.exe` o `python3` según la plataforma y acepta una plataforma y un módulo de rutas inyectables para probar ambos caminos.
- `tests/test_layers.py` y `tests/updates.test.mjs`: casos nuevos de importación sin Tk, rechazo claro y resolución de Python en Linux y Windows.
- `.github/workflows/linux.yml`: ejecuta ambas suites, `check:claims` y una prueba de `--preview` en Ubuntu.
- `docs/Verificacion.md`: resultados de la ejecución y lo que falta por comprobar.

## Límites

Un resultado en WSL 2 o Linux no demuestra el comportamiento en Windows. Las funciones nativas de Live, la aplicación Electron, el instalador y el actualizador siguen necesitando una sesión autorizada en Windows. La integración continua de Linux no se ha ejecutado todavía en GitHub; la primera ejecución queda pendiente de publicar la rama con autorización.
