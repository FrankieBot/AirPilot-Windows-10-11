<p align="center">
  <img src="../../assets/brand/airpilot-icon.png" width="144" alt="AirPilot 아이콘">
</p>

<h1 align="center">Windows용 AirPilot</h1>

<p align="center">
  <strong>찾고 있는 것이 어디에 있는지 앱 위에 바로 보여 주는 데스크톱 코파일럿.</strong>
</p>

<p align="center">
  화면에 보이는 것에 대해 스페인어로 물어보면 화면 위에 그려진 안내를 받고, 그 아래에서 계속 작업할 수 있습니다.<br>
  Windows 10과 11용으로 만들었습니다. 무엇을 공유하고 언제 멈출지는 사용자가 정합니다.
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
  <a href="README_de.md">Deutsch</a> ·
  <a href="README_fr.md">Français</a> ·
  <strong>한국어</strong> ·
  <a href="README_ar.md">العربية</a></sub>
</p>

<p align="center">
  <a href="#demo">데모 사용해 보기</a> ·
  <a href="#contribute">기여하기</a> ·
  <a href="../../ROADMAP.md">로드맵</a> ·
  <a href="../../SECURITY.md">보안</a> ·
  <a href="#license">라이선스</a>
</p>

<p align="center">
  <a href="../../assets/readme/airpilot-comercial-en.mp4"><img src="../../assets/readme/airpilot-comercial.webp" width="880" alt="AirPilot 콘셉트 애니메이션으로, 먼저 영어로 나오고 이어서 스페인어로 나옵니다. 한 사람이 자동 자막이 어디 있는지 말로 묻자 AirPilot이 가상의 동영상 편집기 위에 그 위치를 표시합니다. 이어서 회의를 번역하고, 작업 도중에 명령을 바로잡고, 손으로 보드를 움직입니다."></a>
</p>

<p align="center">
  <sub><strong>프로젝트 비전.</strong> 가상의 앱으로 만든 콘셉트 애니메이션입니다. AirPilot이 나아가는 방향을 보여 주는 것이며, 현재 할 수 있는 일을 보여 주는 것이 아닙니다. 화면의 글자는 먼저 영어, 이어서 스페인어로 나옵니다.<br>
  전체 동영상: <a href="../../assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="../../assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

> **이 번역에 대하여.** 이 페이지는 [스페인어 README](../../README.md)를 기계 번역한 요약본으로, 2026년 12월 17일에 커밋 `39f4712`를 기준으로 만들었습니다. 오류가 있을 수 있습니다. 기준 문서는 스페인어 README이며, [라이선스](../../LICENSE.md)와 [기여자 계약](../../CLA.md)은 영어 원문이 적용됩니다. 수정 제안은 pull request로 보내 주세요.

AirPilot은 독립적인 데스크톱 도우미입니다. 앱 위에 글을 쓰고 그림을 그릴 수 있는 레이어, 단계별 작업, 선택 사항인 시각 안내, 제스처로 다루는 보드를 제공합니다. Skydive의 엔진, ChatGPT 계정, Friday의 코드는 포함되어 있지 않습니다.

> **프로젝트 상태.** AirPilot은 개발 중인 프로토타입입니다. 현재까지 확인된 것은 데모와 시뮬레이션 테스트입니다. 실제 앱 위의 레이어, 연결된 계정, 센서, 안내의 정확도는 아직 처음부터 끝까지 검증되지 않았습니다.

> **언어.** 앱과 전체 문서는 스페인어로 되어 있습니다. 이 페이지의 버튼 이름은 화면에 표시되는 그대로 스페인어로 두었습니다. 전체 안내는 [스페인어](../../README.md)와 [영어](README_en.md)로 볼 수 있습니다. 영어 인터페이스는 계획 중이며 아직 제공되지 않습니다.

<a id="demo"></a>

## 1분 만에 레이어 사용해 보기

GitHub의 다운로드 버튼으로 [AirPilot-Demo.html](../../AirPilot-Demo.html)을 내려받아 Chrome 또는 Edge에서 엽니다. 데모는 페이지 안에서 실행되며, Python 설치나 인터넷 연결이 필요 없습니다.

1. **Anotar pantalla**(화면에 표시하기)를 누릅니다. 가상의 편집기가 나타나고, 전사 기능 위에 표시가 하나 있습니다.
2. 짧은 문구를 입력하고 **Texto**(텍스트)를 누른 다음 타임라인을 클릭합니다. **Flecha**(화살표), **Marco**(테두리), **Lápiz**(연필)를 선택하고 드래그해서 그립니다.
3. 막대에서 **Notas**(메모)로 전환해 입력합니다. 표시 아래에서 계속 작업할 수 있습니다.
4. **Deshacer**(실행 취소), **Limpiar**(지우기), **Usar apps**(앱 사용)를 사용해 봅니다. 막대의 X는 레이어를 없애고, **Detener**(중지)는 작업도 취소합니다.

<a id="contribute"></a>

## 어떤 도움이든 환영합니다

AirPilot은 모두가 볼 수 있는 곳에서 만들어지며, 크든 작든 모든 기여가 소중합니다. 접근 권한을 요청할 필요가 없습니다. GitHub에서 fork하고 pull request를 보내면 됩니다.

| 하고 싶은 일 | 방법 |
| --- | --- |
| 버그 신고 또는 아이디어 제안 | 스페인어나 영어로 [issue를 열어 주세요](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose). |
| 변경 사항 보내기 | fork한 뒤 브랜치에서 작업하고 pull request를 엽니다. 단계는 [CONTRIBUTING.md](../../CONTRIBUTING.md)에 있습니다. |
| 작은 일부터 시작하기 | 처음 시작하기 좋은 작업에는 [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue) 라벨이 붙어 있습니다. |
| 번역 개선하기 | 번역된 README는 [docs/readme](.)에 있습니다. 기계 번역이므로 잘못된 부분을 고쳐 pull request를 열어 주세요. |
| 보안 문제 알리기 | [SECURITY.md](../../SECURITY.md)의 설명에 따라 비공개로 알려 주세요. |

**기여자 계약.** pull request마다 봇이 영어 한 문장으로 된 댓글로 [기여자 계약](../../CLA.md)에 동의해 달라고 요청합니다. 이 문장으로 라이선스와 계약을 읽었으며 그 조건에 동의한다는 것을 확인합니다. 봇은 기록을 남기고 해당 pull request를 동의 완료로 표시합니다.

- 기여한 내용의 저작자 지위와 권리는 본인에게 남습니다. 각 pull request는 본인의 사용자 이름과 함께 GitHub에 공개 기록으로 남습니다.
- 3AiS Co.가 기여한 내용을 프로젝트와 함께 공개하고, 상업용 라이선스를 포함해 라이선스할 수 있도록 허락합니다.
- 계약에는 보수가 포함되지 않으며, 3AiS Co.와 서면으로 다른 내용을 합의하는 것을 막지 않습니다.
- 동의해도 저장소에서의 권한은 바뀌지 않으며, 바뀔 필요도 없습니다. 모든 변경은 pull request로 들어오고 메인테이너가 검토합니다.

커뮤니티 활동은 [행동 강령](../../CODE_OF_CONDUCT.md)을 따릅니다.

<a id="license"></a>

## 라이선스

AirPilot은 소스 공개형(source-available) 소프트웨어입니다. Open Source Initiative의 정의에 따른 ‘오픈 소스’는 아닙니다.

- **무료**: 개인적, 비상업적 용도와, 인원이 100명 미만이고 직전 회계연도 매출이 100만 미국 달러(USD) 미만인 회사. 정확한 한도는 각 라이선스에 따릅니다.
- **상업용 라이선스 필요**: 위 두 한도 중 하나라도 같거나 넘는 회사. 신청 방법은 [COMMERCIAL.md](../../COMMERCIAL.md)에 있습니다.

적용되는 조건은 [LICENSE.md](../../LICENSE.md)에 있습니다. Copyright 2026 3AiS Co. AirPilot의 이름과 아이콘은 코드와 함께 라이선스되지 않으며, 자세한 내용은 [assets/brand/README.md](../../assets/brand/README.md)에 있습니다.
