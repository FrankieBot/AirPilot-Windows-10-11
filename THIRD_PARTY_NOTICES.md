# Avisos de terceros

AirPilot incluye código portado de los proyectos siguientes. Cada uno conserva su aviso de derechos y su licencia.

## Opensky

- Origen: https://github.com/saadkamal/opensky, versión 0.9.17 (commit `a1515a1`).
- Qué se portó: el lector de controles de Windows por UI Automation.
  - `native/controls/windows-helper.cs`, de `app/controls/windows-helper.cs` (casi íntegro).
  - `lib/live_controls.js`, de `app/controls/windows.js` y `app/controls/map.js` (adaptado a AirPilot Live).
  - `scripts/build-controls.cjs`, de `scripts/windows-helper.js` (adaptado).
- También se portó el puntero prestado: Live toma el puntero para el clic y se lo devuelve a la persona.
  - En `desktop/live_actions.py`, la función `_borrow`, de la clase `Pointer` de `app/pointer.js` (reescrita en Python y adaptada).

```
MIT License

Copyright (c) 2026 Saad Kamal and Opensky contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
