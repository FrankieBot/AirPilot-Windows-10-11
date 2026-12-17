<p align="center">
  <img src="../../assets/brand/airpilot-icon.png" width="144" alt="AirPilot のアイコン">
</p>

<h1 align="center">AirPilot for Windows</h1>

<p align="center">
  <strong>探しているものがどこにあるかを、アプリの上に直接示してくれるデスクトップコパイロット。</strong>
</p>

<p align="center">
  画面に見えているものについてスペイン語で質問すると、画面上に描かれた案内が表示され、その下でそのまま作業を続けられます。<br>
  Windows 10 と 11 向け。何を共有し、いつ止めるかはあなたが決めます。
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
  <strong>日本語</strong> ·
  <a href="README_de.md">Deutsch</a> ·
  <a href="README_fr.md">Français</a> ·
  <a href="README_ko.md">한국어</a> ·
  <a href="README_ar.md">العربية</a></sub>
</p>

<p align="center">
  <a href="#demo">デモを試す</a> ·
  <a href="#contribute">貢献する</a> ·
  <a href="../../ROADMAP.md">ロードマップ</a> ·
  <a href="../../SECURITY.md">セキュリティ</a> ·
  <a href="#license">ライセンス</a>
</p>

<p align="center">
  <a href="../../assets/readme/airpilot-comercial-en.mp4"><img src="../../assets/readme/airpilot-comercial.webp" width="880" alt="AirPilot のコンセプトアニメーション。最初は英語、次にスペイン語です。自動字幕がどこにあるかを声でたずねると、AirPilot が架空の動画編集アプリの上にその場所を示します。続いて会議を翻訳し、作業の途中で指示を訂正し、手でボードを動かします。"></a>
</p>

<p align="center">
  <sub><strong>プロジェクトのビジョン。</strong> 架空のアプリを使ったコンセプトアニメーションです。AirPilot が目指す方向を示すもので、現在できることを示すものではありません。画面上の文字は最初が英語、次がスペイン語です。<br>
  フル動画：<a href="../../assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="../../assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

> **この翻訳について。** このページは[スペイン語の README](../../README.md) を機械翻訳した要約で、2026 年 12 月 17 日にコミット `39f4712` をもとに作成しました。誤りが含まれている可能性があります。スペイン語の README が基準であり、[ライセンス](../../LICENSE.md)と[コントリビューター契約](../../CLA.md)は英語の原文が適用されます。修正は pull request で歓迎します。

AirPilot は独立したデスクトップアシスタントです。アプリの上に文字や図を描けるレイヤー、ステップごとのタスク、任意で使える視覚ガイド、ジェスチャーで操作できるボードを備えています。Skydive のエンジン、ChatGPT のアカウント、Friday のコードは含まれていません。

> **プロジェクトの状況。** AirPilot は開発中のプロトタイプです。現時点で確認できているのは、デモとシミュレーションによるテストです。実際のアプリ上でのレイヤー、連携アカウント、センサー、ガイドの精度は、まだエンドツーエンドで検証されていません。

> **言語。** アプリと完全なドキュメントはスペイン語です。このページのボタン名は、画面に表示されるとおりスペイン語のままにしています。完全なガイドは[スペイン語](../../README.md)と[英語](README_en.md)で読めます。英語のインターフェースは計画中で、まだ利用できません。

<a id="demo"></a>

## 1 分でレイヤーを試す

GitHub のダウンロードボタンで [AirPilot-Demo.html](../../AirPilot-Demo.html) をダウンロードし、Chrome または Edge で開きます。デモはページ内で動作し、Python のインストールもインターネット接続も不要です。

1. **Anotar pantalla**（画面に注釈）を押します。架空のエディターが表示され、文字起こしの上にマークが付いています。
2. 短いラベルを入力し、**Texto**（テキスト）を押してからタイムラインをクリックします。**Flecha**（矢印）、**Marco**（枠）、**Lápiz**（鉛筆）を選び、ドラッグして描きます。
3. バーで **Notas**（メモ）に切り替えて入力します。マークの下でそのまま作業を続けられます。
4. **Deshacer**（元に戻す）、**Limpiar**（消去）、**Usar apps**（アプリを使う）を試します。バーの X でレイヤーが消え、**Detener**（停止）はタスクもキャンセルします。

<a id="contribute"></a>

## どんな協力も歓迎します

AirPilot は公開の場で開発されており、大小を問わずすべての貢献に意味があります。アクセス権や許可を求める必要はありません。GitHub で fork して pull request を送るだけです。

| やりたいこと | 方法 |
| --- | --- |
| 不具合を報告する、アイデアを提案する | スペイン語または英語で [issue を作成](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose)してください。 |
| 変更を送る | fork してブランチで作業し、pull request を開きます。手順は [CONTRIBUTING.md](../../CONTRIBUTING.md) にあります。 |
| 小さなことから始める | はじめての人向けのタスクには [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue) ラベルが付いています。 |
| 翻訳を改善する | 翻訳版の README は [docs/readme](.) にあります。機械翻訳なので、気づいた点を直して pull request を開いてください。 |
| セキュリティの問題を知らせる | [SECURITY.md](../../SECURITY.md) の説明に従い、非公開で報告してください。 |

**コントリビューター契約。** pull request ごとに、ボットが[コントリビューター契約](../../CLA.md)への同意を求めます。英語 1 文のコメントで、ライセンスと契約を読み、その条件に同意することを確認します。ボットは記録を残し、その pull request を同意済みとして表示します。

- 貢献した内容の著作者であることと権利は、あなたに残ります。各 pull request は、あなたのユーザー名とともに公開の記録として GitHub に残ります。
- 3AiS Co. に対し、あなたの貢献をプロジェクトとともに公開し、商用ライセンスを含めてライセンスする許可を与えます。
- 契約に報酬は含まれませんが、3AiS Co. と書面で別の取り決めをすることを妨げるものではありません。
- 同意してもリポジトリでの権限は変わりませんし、その必要もありません。すべての変更は pull request を通じて入り、メンテナーがレビューします。

コミュニティでのやり取りは[行動規範](../../CODE_OF_CONDUCT.md)に従います。

<a id="license"></a>

## ライセンス

AirPilot はソースアベイラブル（source-available）のソフトウェアです。Open Source Initiative の定義による「オープンソース」ではありません。

- **無料**: 個人利用と非商用利用、および人数が 100 人未満で、前会計年度の収益が 100 万米ドル（USD）未満の企業。正確な上限は各ライセンスの定めによります。
- **商用ライセンスが必要**: 上記 2 つの上限のいずれかに達する、または超える企業。申し込み方法は [COMMERCIAL.md](../../COMMERCIAL.md) にあります。

適用される条件は [LICENSE.md](../../LICENSE.md) のとおりです。Copyright 2026 3AiS Co. AirPilot の名称とアイコンはコードと一緒にはライセンスされません。詳しくは [assets/brand/README.md](../../assets/brand/README.md) をご覧ください。
