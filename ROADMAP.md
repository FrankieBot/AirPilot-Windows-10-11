# Roadmap

AirPilot is a prototype. What exists today is described in
[README.md](README.md), and what has actually been verified, and how, is in
[docs/Verificacion.md](docs/Verificacion.md). Nothing below is a promise or a
date. The detailed plan, with the evidence each item needs before it can be
called done, is kept in
[CLAUDE.md, section 6](CLAUDE.md#6-plan-de-trabajo-hasta-una-versión-validada).

Work is taken in this order:

1. **Annotation layer.** Put a mark on the right monitor or refuse to place it:
   identical monitors, mixed DPI, displays that change, click-through, focus
   and clean shutdown of the helper process.
2. **AI accounts.** Harden the adapters for the official command-line clients
   against changed output, expired sessions, hung processes and leftover
   temporary files.
3. **Visual guidance.** Measure accuracy and correct abstention on synthetic
   screenshots, including images that contain misleading instructions.
4. **Voice and interruption.** Compare local speech recognition for Caribbean
   Spanish, deliberate activation, and interrupting or correcting a task
   midway.
5. **Application control.** Evaluate Windows UI Automation to find controls by
   role and name and to verify the result of an action.
6. **Gestures and board.** Calibrate hand tracking, measure false gestures, and
   keep mouse and keyboard fully usable without it.
7. **Release.** Decide the supported Windows versions, then packaging, update,
   uninstall, accessibility and recovery on a clean machine.

The interface is in Spanish today. The maintainer wants the app to be usable
in English as well as Spanish; that work is planned and its place in the order
above is not decided yet.

All testing is simulated until the maintainer authorizes real-world validation
of a specific capability. See [CONTRIBUTING.md](CONTRIBUTING.md) for what that
means for contributions.
