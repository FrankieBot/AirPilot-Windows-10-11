<p align="center">
  <img src="../../assets/brand/airpilot-icon.png" width="144" alt="AirPilot-Symbol">
</p>

<h1 align="center">AirPilot für Windows</h1>

<p align="center">
  <strong>Ein Desktop-Copilot, der dir direkt über deinen Anwendungen zeigt, wo das ist, was du suchst.</strong>
</p>

<p align="center">
  Frage auf Spanisch nach dem, was du siehst, erhalte Hinweise, die auf den Bildschirm gezeichnet werden, und arbeite darunter weiter.<br>
  Gemacht für Windows 10 und 11. Du entscheidest, was geteilt wird und wann Schluss ist.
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
  <a href="README_en.md">English</a> ·
  <a href="README_zh.md">简体中文</a> ·
  <a href="README_hi.md">हिन्दी</a> ·
  <a href="README_pt-BR.md">Português (Brasil)</a> ·
  <a href="README_ru.md">Русский</a> ·
  <a href="README_ja.md">日本語</a> ·
  <strong>Deutsch</strong> ·
  <a href="README_fr.md">Français</a> ·
  <a href="README_ko.md">한국어</a> ·
  <a href="README_ar.md">العربية</a></sub>
</p>

<p align="center">
  <a href="#demo">Demo ausprobieren</a> ·
  <a href="#contribute">Mitmachen</a> ·
  <a href="../../ROADMAP.md">Fahrplan</a> ·
  <a href="../../SECURITY.md">Sicherheit</a> ·
  <a href="#license">Lizenz</a>
</p>

<p align="center">
  <a href="../../assets/readme/airpilot-comercial-en.mp4"><img src="../../assets/readme/airpilot-comercial.webp" width="880" alt="Konzeptanimation von AirPilot, zuerst auf Englisch, dann auf Spanisch. Eine Person fragt laut, wo die automatischen Untertitel sind, und AirPilot zeigt die Stelle über einem erfundenen Videoeditor. Danach übersetzt es eine Besprechung, korrigiert einen Befehl mitten in der Aufgabe und bewegt ein Board mit den Händen."></a>
</p>

<p align="center">
  <sub><strong>Projektvision.</strong> Konzeptanimation mit erfundenen Anwendungen: Sie zeigt, wohin sich AirPilot entwickelt, nicht was es heute kann. Der Text im Bild erscheint zuerst auf Englisch, dann auf Spanisch.<br>
  Ganzes Video: <a href="../../assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="../../assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

> **Über diese Übersetzung.** Diese Seite ist eine maschinell übersetzte Zusammenfassung des [spanischen README](../../README.md), erstellt am 17. Dezember 2026 auf Grundlage des Commits `39f4712`. Sie kann Fehler enthalten. Maßgeblich ist das spanische README, und die [Lizenz](../../LICENSE.md) sowie die [Beitragsvereinbarung](../../CLA.md) gelten im englischen Original. Korrekturen sind per Pull Request willkommen.

AirPilot ist ein unabhängiger Desktop-Assistent. Er bietet eine Ebene zum Schreiben und Zeichnen über Anwendungen, Aufgaben in Schritten, eine optionale visuelle Anleitung und ein Board mit Gestensteuerung. Die Skydive-Engine, ein ChatGPT-Konto oder Code von Friday sind nicht enthalten.

> **Projektstand.** AirPilot ist ein Prototyp in Entwicklung. Geprüft sind bisher die Demo und die simulierten Tests. Die Ebene über echten Anwendungen, die verbundenen Konten, die Sensoren und die Genauigkeit der Anleitung wurden noch nicht durchgängig validiert.

> **Sprache.** Die Anwendung und die vollständige Dokumentation sind auf Spanisch. Die Namen der Schaltflächen bleiben auf dieser Seite spanisch, so wie sie auf dem Bildschirm stehen. Die vollständige Anleitung gibt es auf [Spanisch](../../README.md) und [Englisch](README_en.md). Eine englische Oberfläche ist geplant und noch nicht verfügbar.

<a id="demo"></a>

## Die Ebene in einer Minute ausprobieren

Lade [AirPilot-Demo.html](../../AirPilot-Demo.html) über die Download-Schaltfläche von GitHub herunter und öffne die Datei in Chrome oder Edge. Die Demo läuft innerhalb der Seite, ohne Python-Installation und ohne Internetverbindung.

1. Klicke auf **Anotar pantalla** (Bildschirm beschriften). Es erscheint ein fiktiver Editor mit einer Markierung über der Transkription.
2. Gib eine kurze Beschriftung ein, klicke auf **Texto** (Text) und dann auf die Zeitleiste. Wähle **Flecha** (Pfeil), **Marco** (Rahmen) oder **Lápiz** (Stift) und ziehe, um zu zeichnen.
3. Wechsle in der Leiste zu **Notas** (Notizen) und schreibe. Unter den Markierungen kannst du weiterarbeiten.
4. Probiere **Deshacer** (Rückgängig), **Limpiar** (Leeren) und **Usar apps** (Apps benutzen) aus. Das X in der Leiste entfernt die Ebene, und **Detener** (Stopp) bricht zusätzlich die Aufgaben ab.

<a id="contribute"></a>

## Jede Hilfe ist willkommen

AirPilot entsteht öffentlich, und jeder Beitrag zählt, ob groß oder klein. Du musst weder Zugriff noch Berechtigungen anfragen: Auf GitHub genügen ein Fork und ein Pull Request.

| Du möchtest | So geht es |
| --- | --- |
| Einen Fehler melden oder eine Idee vorschlagen | [Eröffne ein Issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose), auf Spanisch oder Englisch. |
| Eine Änderung einreichen | Erstelle einen Fork, arbeite in einem Branch und eröffne einen Pull Request. Die Schritte stehen in [CONTRIBUTING.md](../../CONTRIBUTING.md). |
| Mit etwas Kleinem anfangen | Aufgaben für den Einstieg tragen das Label [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue). |
| Eine Übersetzung verbessern | Die übersetzten README-Dateien liegen in [docs/readme](.). Es sind maschinelle Übersetzungen: Korrigiere, was dir auffällt, und eröffne einen Pull Request. |
| Ein Sicherheitsproblem melden | Melde es vertraulich, wie in [SECURITY.md](../../SECURITY.md) beschrieben. |

**Beitragsvereinbarung.** Bei jedem Pull Request bittet dich ein Bot, die [Beitragsvereinbarung](../../CLA.md) mit einem Kommentar aus einem einzigen englischen Satz anzunehmen. Damit bestätigst du, dass du die Lizenz und die Vereinbarung gelesen hast und ihre Bedingungen annimmst. Der Bot hält das fest und markiert den Pull Request als angenommen.

- Du behältst die Urheberschaft und die Rechte an deinem Beitrag. Jeder Pull Request bleibt mit deinem Benutzernamen als öffentlicher Nachweis auf GitHub.
- Du erlaubst 3AiS Co., deinen Beitrag mit dem Projekt zu veröffentlichen und zu lizenzieren, auch unter kommerziellen Lizenzen.
- Die Vereinbarung sieht keine Bezahlung vor und hindert dich nicht daran, mit 3AiS Co. schriftlich etwas anderes zu vereinbaren.
- Die Annahme ändert deine Berechtigungen im Repository nicht, und das ist auch nicht nötig: Jede Änderung kommt per Pull Request und wird vom Maintainer geprüft.

Für das Miteinander gilt der [Verhaltenskodex](../../CODE_OF_CONDUCT.md).

<a id="license"></a>

## Lizenz

AirPilot ist Software mit verfügbarem Quellcode (*source-available*). Sie ist nicht «Open Source» im Sinne der Definition der Open Source Initiative.

- **Kostenlos** für die private und nicht kommerzielle Nutzung sowie für Unternehmen mit weniger als 100 Personen und weniger als einer Million US-Dollar (USD) Umsatz im vorangegangenen Steuerjahr, nach den genauen Grenzen der Lizenzen.
- **Mit kommerzieller Lizenz** für Unternehmen, die eine dieser beiden Grenzen erreichen oder überschreiten. [COMMERCIAL.md](../../COMMERCIAL.md) erklärt, wie man sie anfragt.

Es gelten die Bedingungen in [LICENSE.md](../../LICENSE.md). Copyright 2026 3AiS Co. Name und Symbol von AirPilot werden nicht mit dem Code lizenziert, wie [assets/brand/README.md](../../assets/brand/README.md) erklärt.
