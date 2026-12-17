<p align="center">
  <img src="../../assets/brand/airpilot-icon.png" width="144" alt="AirPilot 图标">
</p>

<h1 align="center">AirPilot Windows 版</h1>

<p align="center">
  <strong>一款桌面副驾驶，直接在你的应用程序上方标出你要找的东西在哪里。</strong>
</p>

<p align="center">
  用西班牙语询问你在屏幕上看到的内容，获得直接画在屏幕上的指引，并在标记下方继续工作。<br>
  为 Windows 10 和 11 设计。分享什么、何时停止，都由你决定。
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
  <strong>简体中文</strong> ·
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
  <a href="#demo">试用演示</a> ·
  <a href="#contribute">参与贡献</a> ·
  <a href="../../ROADMAP.md">路线图</a> ·
  <a href="../../SECURITY.md">安全</a> ·
  <a href="#license">许可</a>
</p>

<p align="center">
  <a href="../../assets/readme/airpilot-comercial-en.mp4"><img src="../../assets/readme/airpilot-comercial.webp" width="880" alt="AirPilot 概念动画，先英语后西班牙语。一个人开口询问自动字幕在哪里，AirPilot 就在一款虚构的视频编辑器上方把它标出来。随后它翻译一场会议、在任务进行到一半时更正指令，并用手移动白板。"></a>
</p>

<p align="center">
  <sub><strong>项目愿景。</strong> 使用虚构应用制作的概念动画：它展示的是 AirPilot 的发展方向，而不是它目前的功能。画面文字先为英语，后为西班牙语。<br>
  完整视频：<a href="../../assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="../../assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

> **关于本译文。** 本页是[西班牙语 README](../../README.md) 的机器翻译摘要，于 2026 年 12 月 17 日根据提交 `39f4712` 制作，可能存在错误。内容以西班牙语 README 为准，[许可证](../../LICENSE.md)和[贡献者协议](../../CLA.md)以英文原文为准。欢迎通过 pull request 提交更正。

AirPilot 是一款独立的桌面助手。它提供一个可在应用程序上方书写和绘图的图层、分步任务、可选的视觉指引，以及支持手势的白板。它不包含 Skydive 的引擎、ChatGPT 账号，也不包含 Friday 的代码。

> **项目状态。** AirPilot 是一个仍在开发中的原型。目前已验证的只有演示和模拟测试。覆盖真实应用程序的图层、已连接的账号、传感器以及指引的准确度，尚未经过端到端验证。

> **语言。** 应用程序及其完整文档均为西班牙语。本页中的按钮名称保留西班牙语原文，与屏幕上显示的一致。完整指南请见[西班牙语版](../../README.md)和[英语版](README_en.md)。计划推出英语界面，目前尚未提供。

<a id="demo"></a>

## 一分钟试用图层

用 GitHub 的下载按钮下载 [AirPilot-Demo.html](../../AirPilot-Demo.html)，然后在 Chrome 或 Edge 中打开。演示在页面内运行，无需安装 Python，也无需联网。

1. 点击 **Anotar pantalla**（标注屏幕）。会出现一个虚构的编辑器，转录功能上带有一个标记。
2. 输入一段简短的文字，点击 **Texto**（文字），再点击时间线。使用 **Flecha**（箭头）、**Marco**（方框）或 **Lápiz**（画笔），拖动即可绘制。
3. 在工具栏中切换到 **Notas**（笔记）并输入内容。你可以在标记下方继续工作。
4. 试试 **Deshacer**（撤销）、**Limpiar**（清除）和 **Usar apps**（使用应用）。工具栏上的 X 会移除图层，**Detener**（停止）还会取消任务。

<a id="contribute"></a>

## 欢迎任何帮助

AirPilot 的开发过程完全公开，任何贡献无论大小都很重要。你不需要申请访问权限：在 GitHub 上 fork 仓库并提交 pull request 即可。

| 你想要 | 怎么做 |
| --- | --- |
| 报告问题或提出想法 | [创建 issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose)，可使用西班牙语或英语。 |
| 提交更改 | fork 仓库，在分支上工作，然后提交 pull request。具体步骤见 [CONTRIBUTING.md](../../CONTRIBUTING.md)。 |
| 从小处着手 | 适合入门的任务带有 [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue) 标签。 |
| 改进翻译 | 各语言的 README 位于 [docs/readme](.)。它们是机器翻译：发现问题请直接修改并提交 pull request。 |
| 报告安全问题 | 请私下报告，方法见 [SECURITY.md](../../SECURITY.md)。 |

**贡献者协议。** 在每个 pull request 中，机器人会请你用一句英文评论接受[贡献者协议](../../CLA.md)，确认你已阅读许可证和协议并接受其条款。机器人会留下记录，并将该 pull request 标记为已接受。

- 你保留贡献内容的署名和权利。每个 pull request 都会以你的用户名保留在 GitHub 上，作为公开记录。
- 你授权 3AiS Co. 随项目发布你的贡献并对其进行许可，包括以商业许可的方式。
- 该协议不包含报酬，也不妨碍你与 3AiS Co. 另行达成书面约定。
- 接受协议不会改变你在仓库中的权限，也没有这个必要：每项更改都通过 pull request 进入，并由维护者审核。

社区交流遵循[行为准则](../../CODE_OF_CONDUCT.md)。

<a id="license"></a>

## 许可

AirPilot 是源码可见（source-available）软件。按照 Open Source Initiative 的定义，它不是“开源”软件。

- **免费**：个人和非商业用途，以及人数少于 100 人且上一财年收入低于一百万美元（USD）的公司，具体以各许可证的确切限制为准。
- **需要商业许可**：达到或超过上述任一限制的公司。申请方式见 [COMMERCIAL.md](../../COMMERCIAL.md)。

适用的条款以 [LICENSE.md](../../LICENSE.md) 为准。Copyright 2026 3AiS Co.。AirPilot 的名称和图标不随代码一并许可，详见 [assets/brand/README.md](../../assets/brand/README.md)。
