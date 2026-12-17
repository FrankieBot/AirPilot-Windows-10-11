<p align="center">
  <img src="../../assets/brand/airpilot-icon.png" width="144" alt="AirPilot icon">
</p>

<h1 align="center">AirPilot for Windows</h1>

<p align="center">
  <strong>A desktop copilot that shows you, on top of your applications, where the thing you are looking for is.</strong>
</p>

<p align="center">
  Ask in Spanish about what you see, get pointers drawn over the screen and keep working underneath them.<br>
  Made for Windows 10 and 11. You decide what is shared and when it stops.
</p>

<p align="center">
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4">
  <img alt="Status: prototype" src="https://img.shields.io/badge/status-prototype-orange">
  <img alt="Python 3.10 or later" src="https://img.shields.io/badge/Python-3.10%2B-3776AB">
  <a href="../../LICENSE.md"><img alt="License: PolyForm Noncommercial or Small Business" src="https://img.shields.io/badge/license-PolyForm%20NC%20%7C%20Small%20Business-6f42c1"></a>
  <a href="#contribute"><img alt="Pull requests welcome" src="https://img.shields.io/badge/PRs-welcome-brightgreen"></a>
</p>

<p align="center">
  <sub><a href="../../README.md">Español</a> ·
  <strong>English</strong> ·
  <a href="README_zh.md">简体中文</a> ·
  <a href="README_hi.md">हिन्दी</a> ·
  <a href="README_pt-BR.md">Português (Brasil)</a> ·
  <a href="README_ru.md">Русский</a> ·
  <a href="README_ja.md">日本語</a> ·
  <a href="README_de.md">Deutsch</a> ·
  <a href="README_fr.md">Français</a> ·
  <a href="README_ko.md">한국어</a> ·
  <a href="README_ar.md">العربية</a></sub>
</p>

<p align="center">
  <a href="#demo">Try the demo</a> ·
  <a href="#contribute">Contribute</a> ·
  <a href="../../ROADMAP.md">Roadmap</a> ·
  <a href="../../SECURITY.md">Security</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <a href="../../assets/readme/airpilot-comercial-en.mp4"><img src="../../assets/readme/airpilot-comercial.webp" width="880" alt="AirPilot concept animation, first in English and then in Spanish. A person asks out loud where the automatic captions are and AirPilot points to them on top of a made-up video editor. It then translates a meeting, corrects a command halfway through a task and moves a board by hand."></a>
</p>

<p align="center">
  <sub><strong>Project vision.</strong> A concept animation with made-up apps: it shows where AirPilot is heading, not what it does today. What is already checked is explained in the project status, below.<br>
  Full video: <a href="../../assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="../../assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

> **About this translation.** This page is a machine translation of the [Spanish README](../../README.md), made on 17 December 2026 from commit `39f4712`. It may contain mistakes. The Spanish README is the reference, and the [license](../../LICENSE.md) and the [contributor agreement](../../CLA.md) apply as written in English. Corrections are welcome by pull request.

**Version 0.3 · 16 December 2026**

AirPilot is an independent desktop assistant. It has a layer for writing and drawing over applications, step-by-step tasks, optional visual guidance and a board with gestures. It does not include the Skydive engine, a ChatGPT account or code from Friday.

> **Project status.** AirPilot is a prototype in development. What is checked today is the demo and the simulated tests. The layer over real applications, the connected accounts, the sensors and the accuracy of the guidance have not yet been validated end to end. The verified limits are in [docs/Verificacion.md](../Verificacion.md) (in Spanish).

> **Language.** The app's interface is in Spanish today. An English interface is planned and is not available yet. Button names and sample commands are kept in Spanish on this page, as they appear on screen, with an English gloss the first time.

> **All help is welcome.** Reporting a bug, proposing an idea, fixing a sentence or sending a change all help equally, and you do not need to ask for access. [See how to contribute](#contribute).

## AI accounts

In **Cuentas IA** (AI accounts) you can choose ChatGPT with Codex or Claude with Claude Code. The models requested are GPT-6.3 Astra and Fable 5.2 with Max reasoning. You can also choose Opus 5.5. The simulation lets you rehearse both options without querying any account.

- To try it, open **Probar.cmd → Cuentas IA**, choose ChatGPT or Claude and press **Guardar → Pantalla de ejemplo → Enviar** (Save → Sample screen → Send). Tick the image and the fictitious approval before simulating the query.
- In the experimental Windows mode, each program manages its own session. A real query can use quota or paid credits. AirPilot asks for authorization before every external query and leaves the image unticked. Real access and billing on your accounts are pending validation.
- See [Suscripciones.md](../Suscripciones.md) (in Spanish) for the steps, the Fable limit, the privacy controls and the official sources.

<a id="demo"></a>

## Try the layer in one minute

Download [AirPilot-Demo.html](../../AirPilot-Demo.html) with GitHub's download button or extract the [full ZIP](https://github.com/FrankieBot/AirPilot-Windows-10-11/archive/refs/heads/main.zip). Open the HTML file in Chrome or Edge. You can also use **Probar.cmd** in the extracted folder.

1. Press **Anotar pantalla** (Annotate screen). A fictitious editor appears with a mark over the transcription.
2. Type «Revisar el corte», press **Texto** (Text) and click on the timeline. Use **Flecha** (Arrow), **Marco** (Frame) or **Lápiz** (Pencil) and drag to draw.
3. Switch to **Notas** (Notes) in the bar. Press **Insertar ejemplo** (Insert sample) or type. You can keep working underneath the marks. Drag the bar by the word Capa to move it.
4. Try **Deshacer** (Undo), **Limpiar** (Clear) and **Usar apps** (Use apps). The X on the bar removes the layer. **Detener** (Stop) also cancels the tasks.
5. Press **Tareas → Girar modelo → Revisar pasos → Iniciar** (Tasks → Rotate model → Review steps → Start). Pause, edit the pending steps and continue. You can also rehearse «abre el Bloc de notas y escribe Revisar el viernes» (open Notepad and type a line) in **Control**.
6. To rehearse a visual pointer, use **Pantalla de ejemplo → Enviar → Consultar en local → Mostrar en la capa** (Sample screen → Send → Ask locally → Show on the layer). Review and edit the text before confirming.

The demo runs inside the page, without installing Python or connecting to the internet. The dictation samples and the answers are generated from templates. The HTML file leaves out the device and network adapters. The board accepts files that you select by hand. Save the notes you want to keep before leaving.

## Native Windows layer

**Iniciar.cmd** opens the experimental Windows mode with Python 3.10 or later, Tk and a recent browser. Camera, voice and screen capture start switched off. This mode is still pending validation on real applications.

- Press **Anotar pantalla**, read the notice, point at the monitor you choose and press **F8**. The transparent layer sits over the applications of the normal desktop. It does not require recording the screen.
- From Control you can use «escribe en pantalla Revisar la fecha» (write a label on screen), «dibuja una flecha» (draw an arrow) or «dibuja un marco» (draw a frame). Confirm with F8 within 16 seconds. The limit from Control is 90 characters per label and from the bar it is 160.
- Each gesture uses a temporary input surface. When you release the mouse, the application underneath can be used again. **Esc**, a right click, **Usar apps** or 25 seconds without finishing cancel the stroke. The bar takes up the area where it sits. Drag it by the word AirPilot if it covers a control.
- The marks stay when you switch applications. They are anchored to the monitor and do not automatically follow the content when a window is moved or scrolled. Repeat the activation on another monitor to change the target. Up to 96 marks are kept per monitor. **Limpiar** affects the active monitor and **Cerrar** (Close) removes all layers.
- In **Guía IA** (AI guidance) you can ask about an approved frame and take a suggestion to the screen. If you shared the whole monitor, the position is calculated proportionally. Check that it is the same monitor and that the content has not changed. For a window or a tab, indicate the point by hand. A change in aspect ratio above 2 % blocks automatic projection.
- The layer may not be visible on secure desktops, privileged windows, exclusive full screen or other windows that force themselves to the front. Click pass-through, window order and the use of monitors with different DPI scales still have to be checked in real conditions.

## Tasks and guidance

**Tareas** (Tasks) accepts 1 to 8 commands. Use one per line, a semicolon or «y luego» (and then). The plan is reviewed before it starts. Each action on Windows keeps its own confirmation. Clicks, AI queries and sensor activation are outside sequences. You can pause, change what is pending or skip a step. An action already sent may finish even if you pause. Closing the panel pauses the task.

To use a local model with the Windows mode, open **Cuentas IA → Local**, choose the service, press **Detectar modelos** (Detect models), select one and save. If you authorize it, the guidance reuses the last three text turns, with a maximum of 1,200 characters per turn and without earlier images. Changing the model, switching off the context, pressing **Olvidar conversación** (Forget conversation) or **Detener** deletes this history. The cards already created remain available until you remove them or close the session.

| Feature | How to use it | Current limit |
| --- | --- | --- |
| Board | Drag MD, TXT, PNG, JPG, WebP, OBJ or GLB. You can also use Importar (Import). | 24 cards per session, 8 MB per file and 150 kB per note. GLB uses the first uncompressed triangular geometry, without textures or animation. |
| Notes | Type «nota Llamar al cliente». Edit with the pencil and save a Markdown copy. | The X hides. Reunir (Gather) brings back the hidden ones. The bin removes a card from the session after confirming. The original file stays intact. |
| Control | Try «abre calculadora», «abre Paint» or «abre el Bloc de notas» (open Calculator, Paint or Notepad). | Confirmation is requested. The service does not accept console commands or arbitrary paths. |
| Typing | Type «escribe Buenos días». Confirm, bring Notepad to the front, place the cursor in the editor and press F8. | One line of up to 500 characters. An active selection is rejected. Try it first with an empty document. |
| Click and scroll | In Control use «clic», «sube» or «baja» (click, up, down). Activate the target, point with the mouse and press F8. | Click in Notepad, Paint or Calculator. Scroll also in Word, Excel, Chrome, Edge, Firefox, Acrobat Reader and LibreOffice. Some apps may ignore the message. |
| Annotation | Type «señala Revisar aquí» or «dibuja». Confirm, choose the monitor with the pointer and press F8. | Marks persist until you remove them or close the layer. |
| Voice | Turn on the microphone after reading the notice, or dictate into the box with Windows + H. The initial language is Puerto Rican Spanish. | One sentence per turn. The browser's recognition may process the audio online. Questions are reviewed before sending. |
| AI guidance with a subscription | Choose Codex or Claude Code in **Cuentas IA**. Check the session in the official client and the content of each submission. | Experimental personal use. It can use credits. No client is activated in the demo. |
| Local AI guidance | Choose Ollama on 11434 or a local server compatible with Chat Completions on 1234 or 8080. | The model advises. Its answer does not trigger commands. History is optional. Ollama is not started and no language models are downloaded automatically. |
| Vision | Choose **Compartir pantalla** (Share screen) and select a test window. Try Señalar, Traducir, Revisar or CapCut (Point, Translate, Review or CapCut). Review the image before sending it to a model with vision. | Only one frame per query. The point appears on the copy and can be moved to the layer under confirmation. The program does not listen to system audio or edit videos. |
| Hands | Use **Activar gestos** (Turn on gestures). The first time, authorize the engine download and allow the camera. The C key outside a text field switches camera. | Tracking works inside the board. The thresholds still need calibrating with a real camera. The mouse works without downloads or a camera. |

## Gestures and mouse

- **Move**. Bring index finger and thumb together over the card, or drag it with the mouse.
- **Rotate**. Hold the pinch almost still for a second and turn your wrist. With the mouse, hold Shift while dragging.
- **Zoom**. Move both pinches apart or use the wheel. To rotate with the keyboard, select with Tab and press R.
- **Push away**. Release the pinch with speed. With the mouse, drag and let go quickly near the edge.
- **Gather**. Quickly bring your open palms together after separating them, or type «ordena».
- **Pull**. Point at a card for half a second with index finger and thumb apart, then close your fist.

## Privacy and stopping

Only the Python mode needs a server. It listens on 127.0.0.1, on a random port. Do not share the start address. The board keeps the cards in memory until you close or reload. AirPilot does not sync the board. The queries to Codex and Claude Code that you approve are processed in the cloud. To send an image to Codex, a temporary JPEG is created. External programs and the browser have their own policies.

- **Detener** or two presses of Esc within a second, with the board active, switch off the sensors and cancel pending commands. While the Windows control is waiting for F8, one Esc or 16 seconds without confirming cancel the action.
- Detener closes the layers and discards the pending answer. The AI service may finish an inference that has already started. Undoing an edit that was made is up to the target application. Never try a click on a sensitive operation.
- To exit, use the power button. If you close the window without exiting, the server shuts down after about three minutes without activity. You can also close the console with Ctrl+C. No auto-start service is created.
- The gesture components are stored locally in `vendor/hands-0.10.14` and are excluded from Git. To remove them, close AirPilot and delete that folder. Make a copy of your notes before updating or replacing the project folder.

[Comparison, reviews and scenarios](../Referencias.md) · [Architecture, tests and limits](../Verificacion.md) (both in Spanish)

<a id="contribute"></a>

## All help is welcome

AirPilot is built in the open and every contribution counts, big or small. You do not need to ask for access or permissions: on GitHub a fork and a pull request are enough.

| You want to | How to do it |
| --- | --- |
| Report a bug or propose an idea | [Open an issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose), in Spanish or English. |
| Send a change | Fork the repository, work on a branch and open a pull request. The steps are in [CONTRIBUTING.md](../../CONTRIBUTING.md). |
| Start with something small | Tasks meant for getting started carry the [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue) label. |
| Improve a translation | The translated READMEs are in [docs/readme](.). They are machine translations: fix what you see and open a pull request. |
| Report a security problem | Do it privately, as [SECURITY.md](../../SECURITY.md) explains. |

**Contributor agreement.** On each pull request, a bot asks you to accept the [contributor agreement](../../CLA.md) with a one-sentence comment, in which you confirm that you read the license and the agreement and that you accept their terms. The bot keeps a record and marks the pull request as accepted.

- You keep authorship of your contribution and the rights to it. Each pull request stays on GitHub under your username as a public record.
- You give 3AiS Co. permission to publish your contribution with the project and to license it, including under commercial licenses.
- The agreement does not include payment and does not prevent agreeing something else in writing with 3AiS Co.
- Accepting it does not change your permissions in the repository, and it does not need to: every change comes in through a pull request and the maintainer reviews it.

Community conduct follows the [code of conduct](../../CODE_OF_CONDUCT.md).

<a id="license"></a>

## License

AirPilot is source-available. It is not "open source" under the Open Source Initiative's definition.

- **Free** for personal and noncommercial use, and for companies with fewer than 100 people and less than one million US dollars (USD) of revenue in the prior tax year, under the exact limits of the licenses.
- **With a commercial license** for companies that reach or exceed either of those two limits. [COMMERCIAL.md](../../COMMERCIAL.md) explains how to request one.

The terms that apply are those in [LICENSE.md](../../LICENSE.md). Copyright 2026 3AiS Co. The AirPilot name and icon are not licensed with the code, as [assets/brand/README.md](../../assets/brand/README.md) explains.
