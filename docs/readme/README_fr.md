<p align="center">
  <img src="../../assets/brand/airpilot-icon.png" width="144" alt="Icône d'AirPilot">
</p>

<h1 align="center">AirPilot pour Windows</h1>

<p align="center">
  <strong>Un copilote de bureau qui vous montre, par-dessus vos applications, où se trouve ce que vous cherchez.</strong>
</p>

<p align="center">
  Posez une question en espagnol sur ce que vous voyez, recevez des indications dessinées à l'écran et continuez à travailler en dessous.<br>
  Conçu pour Windows 10 et 11. Vous décidez de ce qui est partagé et du moment où tout s'arrête.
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
  <strong>Français</strong> ·
  <a href="README_ko.md">한국어</a> ·
  <a href="README_ar.md">العربية</a></sub>
</p>

<p align="center">
  <a href="#demo">Essayer la démo</a> ·
  <a href="#contribute">Contribuer</a> ·
  <a href="../../ROADMAP.md">Feuille de route</a> ·
  <a href="../../SECURITY.md">Sécurité</a> ·
  <a href="#license">Licence</a>
</p>

<p align="center">
  <a href="../../assets/readme/airpilot-comercial-en.mp4"><img src="../../assets/readme/airpilot-comercial.webp" width="880" alt="Animation conceptuelle d'AirPilot, d'abord en anglais puis en espagnol. Une personne demande à voix haute où se trouvent les sous-titres automatiques et AirPilot les lui montre par-dessus un éditeur vidéo fictif. Ensuite, il traduit une réunion, corrige une commande en cours de tâche et déplace un tableau avec les mains."></a>
</p>

<p align="center">
  <sub><strong>Vision du projet.</strong> Animation conceptuelle avec des applications fictives : elle montre vers où va AirPilot, pas ce qu'il fait aujourd'hui. Le texte à l'écran est d'abord en anglais, puis en espagnol.<br>
  Vidéo complète : <a href="../../assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="../../assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

> **À propos de cette traduction.** Cette page est un résumé traduit automatiquement du [README en espagnol](../../README.md), réalisé le 17 décembre 2026 à partir du commit `39f4712`. Elle peut contenir des erreurs. Le README en espagnol fait référence, et la [licence](../../LICENSE.md) ainsi que l'[accord de contribution](../../CLA.md) s'appliquent dans leur version originale en anglais. Les corrections sont les bienvenues par pull request.

AirPilot est un assistant de bureau indépendant. Il propose un calque pour écrire et dessiner par-dessus les applications, des tâches par étapes, un guidage visuel facultatif et un tableau à gestes. Il n'inclut ni le moteur de Skydive, ni un compte ChatGPT, ni du code de Friday.

> **État du projet.** AirPilot est un prototype en cours de développement. Sont vérifiés aujourd'hui la démo et les tests simulés. Le calque sur des applications réelles, les comptes connectés, les capteurs et la précision du guidage n'ont pas encore été validés de bout en bout.

> **Langue.** L'application et sa documentation complète sont en espagnol. Les noms des boutons restent en espagnol sur cette page, tels qu'ils apparaissent à l'écran. Le guide complet existe en [espagnol](../../README.md) et en [anglais](README_en.md). Une interface en anglais est prévue et n'est pas encore disponible.

<a id="demo"></a>

## Essayez le calque en une minute

Téléchargez [AirPilot-Demo.html](../../AirPilot-Demo.html) avec le bouton de téléchargement de GitHub, puis ouvrez le fichier dans Chrome ou Edge. La démo fonctionne dans la page, sans installer Python ni se connecter à internet.

1. Cliquez sur **Anotar pantalla** (annoter l'écran). Un éditeur fictif apparaît, avec une marque sur la transcription.
2. Saisissez une courte étiquette, cliquez sur **Texto** (texte) puis sur la ligne de temps. Utilisez **Flecha** (flèche), **Marco** (cadre) ou **Lápiz** (crayon) et faites glisser pour dessiner.
3. Passez à **Notas** (notes) dans la barre et écrivez. Vous pouvez continuer à travailler sous les marques.
4. Essayez **Deshacer** (annuler), **Limpiar** (effacer) et **Usar apps** (utiliser les applications). Le X de la barre retire le calque, et **Detener** (arrêter) annule aussi les tâches.

<a id="contribute"></a>

## Toute aide est la bienvenue

AirPilot se construit au vu de tous et chaque contribution compte, grande ou petite. Inutile de demander un accès ou des autorisations : sur GitHub, un fork et une pull request suffisent.

| Vous voulez | Comment faire |
| --- | --- |
| Signaler un bogue ou proposer une idée | [Ouvrez une issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose), en espagnol ou en anglais. |
| Envoyer une modification | Faites un fork, travaillez sur une branche et ouvrez une pull request. Les étapes sont dans [CONTRIBUTING.md](../../CONTRIBUTING.md). |
| Commencer par quelque chose de petit | Les tâches pensées pour débuter portent l'étiquette [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue). |
| Améliorer une traduction | Les README traduits se trouvent dans [docs/readme](.). Ce sont des traductions automatiques : corrigez ce que vous voyez et ouvrez une pull request. |
| Signaler un problème de sécurité | Faites-le en privé, comme l'explique [SECURITY.md](../../SECURITY.md). |

**Accord de contribution.** À chaque pull request, un bot vous demande d'accepter l'[accord de contribution](../../CLA.md) par un commentaire d'une seule phrase en anglais, dans laquelle vous confirmez avoir lu la licence et l'accord et en accepter les termes. Le bot en garde la trace et marque la pull request comme acceptée.

- Vous conservez la paternité et les droits de votre contribution. Chaque pull request reste sur GitHub avec votre nom d'utilisateur, comme trace publique.
- Vous autorisez 3AiS Co. à publier votre contribution avec le projet et à la concéder sous licence, y compris sous des licences commerciales.
- L'accord ne prévoit pas de paiement et n'empêche pas de convenir d'autre chose par écrit avec 3AiS Co.
- L'accepter ne change pas vos droits sur le dépôt, et ce n'est pas nécessaire : chaque modification arrive par pull request et le mainteneur la relit.

La vie de la communauté suit le [code de conduite](../../CODE_OF_CONDUCT.md).

<a id="license"></a>

## Licence

AirPilot est un logiciel à code source disponible (*source-available*). Ce n'est pas de l'« open source » au sens de la définition de l'Open Source Initiative.

- **Gratuit** pour un usage personnel et non commercial, et pour les entreprises de moins de 100 personnes et de moins d'un million de dollars américains (USD) de revenus sur l'exercice fiscal précédent, selon les limites exactes des licences.
- **Sous licence commerciale** pour les entreprises qui atteignent ou dépassent l'une de ces deux limites. [COMMERCIAL.md](../../COMMERCIAL.md) explique comment la demander.

Les conditions applicables sont celles de [LICENSE.md](../../LICENSE.md). Copyright 2026 3AiS Co. Le nom et l'icône d'AirPilot ne sont pas concédés avec le code, comme l'explique [assets/brand/README.md](../../assets/brand/README.md).
