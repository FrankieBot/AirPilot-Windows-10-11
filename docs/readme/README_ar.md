<p align="center">
  <img src="../../assets/brand/airpilot-icon.png" width="144" alt="أيقونة AirPilot">
</p>

<h1 align="center" dir="rtl">AirPilot لنظام Windows</h1>

<p align="center" dir="rtl">
  <strong>مساعد لسطح المكتب يُريك، فوق تطبيقاتك مباشرة، أين يوجد ما تبحث عنه.</strong>
</p>

<p align="center" dir="rtl">
  اسأل بالإسبانية عمّا تراه، واحصل على إرشادات مرسومة على الشاشة، وواصل العمل تحتها.<br>
  مصمَّم لنظامي Windows 10 و11. أنت من يقرّر ما الذي يُشارَك ومتى يتوقف.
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
  <a href="README_ko.md">한국어</a> ·
  <strong>العربية</strong></sub>
</p>

<p align="center" dir="rtl">
  <a href="#demo">جرّب العرض التجريبي</a> ·
  <a href="#contribute">ساهم</a> ·
  <a href="../../ROADMAP.md">خارطة الطريق</a> ·
  <a href="../../SECURITY.md">الأمان</a> ·
  <a href="#license">الترخيص</a>
</p>

<p align="center">
  <a href="../../assets/readme/airpilot-comercial-en.mp4"><img src="../../assets/readme/airpilot-comercial.webp" width="880" alt="رسوم متحركة تصورية لـ AirPilot، بالإنجليزية أولاً ثم بالإسبانية. يسأل شخص بصوته عن مكان الترجمة التلقائية فيشير AirPilot إليها فوق محرر فيديو خيالي. بعد ذلك يترجم اجتماعاً، ويصحح أمراً في منتصف المهمة، ويحرك لوحة باليدين."></a>
</p>

<p align="center" dir="rtl">
  <sub><strong>رؤية المشروع.</strong> رسوم متحركة تصورية بتطبيقات خيالية: تُظهر إلى أين يتجه AirPilot، لا ما يفعله اليوم. النص الظاهر على الشاشة بالإنجليزية أولاً ثم بالإسبانية.<br>
  الفيديو الكامل: <a href="../../assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="../../assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

<div dir="rtl">

> **عن هذه الترجمة.** هذه الصفحة ملخّص مترجَم آليًا لملف [README بالإسبانية](../../README.md)، أُعدّ في 17 ديسمبر 2026 اعتمادًا على الإيداع `39f4712`. قد تحتوي على أخطاء. المرجع هو ملف README بالإسبانية، ويسري [الترخيص](../../LICENSE.md) و[اتفاقية المساهمين](../../CLA.md) بنصّهما الأصلي بالإنجليزية. نرحّب بالتصحيحات عبر pull request.

AirPilot مساعد مستقل لسطح المكتب. يوفّر طبقة للكتابة والرسم فوق التطبيقات، ومهامّ على خطوات، وإرشادًا بصريًا اختياريًا، ولوحة تعمل بالإيماءات. لا يتضمّن محرّك Skydive ولا حساب ChatGPT ولا شيفرة من Friday.

> **حالة المشروع.** AirPilot نموذج أولي قيد التطوير. ما تم التحقق منه حتى اليوم هو العرض التجريبي والاختبارات بالمحاكاة. أما الطبقة فوق التطبيقات الحقيقية، والحسابات المتصلة، والمستشعرات، ودقة الإرشاد، فلم يُتحقَّق منها بعدُ من البداية إلى النهاية.

> **اللغة.** التطبيق ووثائقه الكاملة بالإسبانية. أسماء الأزرار في هذه الصفحة باقية بالإسبانية كما تظهر على الشاشة. الدليل الكامل متاح [بالإسبانية](../../README.md) و[بالإنجليزية](README_en.md). واجهة باللغة الإنجليزية مخطط لها وليست متاحة بعد.

<a id="demo"></a>

## جرّب الطبقة في دقيقة واحدة

نزّل [AirPilot-Demo.html](../../AirPilot-Demo.html) بزر التنزيل في GitHub وافتح الملف في Chrome أو Edge. يعمل العرض التجريبي داخل الصفحة، دون تثبيت Python ودون اتصال بالإنترنت.

1. اضغط **Anotar pantalla** (التعليق على الشاشة). يظهر محرّر وهمي وعليه علامة فوق خانة التفريغ النصي.
2. اكتب تسمية قصيرة، واضغط **Texto** (نص)، ثم انقر على الخط الزمني. استخدم **Flecha** (سهم) أو **Marco** (إطار) أو **Lápiz** (قلم) واسحب لترسم.
3. انتقل إلى **Notas** (ملاحظات) في الشريط واكتب. يمكنك مواصلة العمل تحت العلامات.
4. جرّب **Deshacer** (تراجع) و**Limpiar** (مسح) و**Usar apps** (استخدام التطبيقات). علامة X في الشريط تزيل الطبقة، و**Detener** (إيقاف) يلغي المهام أيضًا.

<a id="contribute"></a>

## كل مساعدة مرحَّب بها

يُبنى AirPilot أمام الجميع، وكل مساهمة لها قيمتها، كبيرة كانت أم صغيرة. لا تحتاج إلى طلب وصول أو صلاحيات: يكفي في GitHub إنشاء fork ثم pull request.

| تريد | كيف تفعل ذلك |
| --- | --- |
| الإبلاغ عن خلل أو اقتراح فكرة | [افتح issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose) بالإسبانية أو بالإنجليزية. |
| إرسال تعديل | أنشئ fork، واعمل في فرع، ثم افتح pull request. الخطوات في [CONTRIBUTING.md](../../CONTRIBUTING.md). |
| البدء بشيء صغير | المهام المناسبة للبداية تحمل الوسم [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue). |
| تحسين ترجمة | ملفات README المترجمة موجودة في [docs/readme](.). هي ترجمات آلية: صحّح ما تراه وافتح pull request. |
| الإبلاغ عن مشكلة أمنية | افعل ذلك بشكل خاص، كما يشرح [SECURITY.md](../../SECURITY.md). |

**اتفاقية المساهمين.** في كل pull request يطلب منك بوت قبول [اتفاقية المساهمين](../../CLA.md) بتعليق من جملة واحدة بالإنجليزية، تؤكد فيها أنك قرأت الترخيص والاتفاقية وأنك تقبل شروطهما. يحتفظ البوت بسجل لذلك ويضع على الـ pull request علامة «مقبول».

- تحتفظ بنسبة العمل إليك وبحقوقك في مساهمتك. يبقى كل pull request على GitHub باسم مستخدمك سجلًّا علنيًا.
- تمنح 3AiS Co. الإذن بنشر مساهمتك مع المشروع وترخيصها، بما في ذلك ضمن تراخيص تجارية.
- لا تتضمّن الاتفاقية أي مقابل مالي، ولا تمنع الاتفاق كتابيًا على شيء آخر مع 3AiS Co.
- قبولها لا يغيّر صلاحياتك في المستودع، ولا حاجة إلى ذلك: كل تعديل يدخل عبر pull request ويراجعه المشرف على المشروع.

يخضع التعامل داخل المجتمع لـ[مدوّنة السلوك](../../CODE_OF_CONDUCT.md).

<a id="license"></a>

## الترخيص

AirPilot برنامج متاح المصدر (source-available). وهو ليس «مفتوح المصدر» وفق تعريف Open Source Initiative.

- **مجاني** للاستخدام الشخصي وغير التجاري، وللشركات التي يقل عدد أفرادها عن 100 شخص وتقل إيراداتها عن مليون دولار أمريكي (USD) في السنة المالية السابقة، وفق الحدود الدقيقة المنصوص عليها في التراخيص.
- **بترخيص تجاري** للشركات التي تبلغ أحد هذين الحدّين أو تتجاوزه. يشرح [COMMERCIAL.md](../../COMMERCIAL.md) طريقة طلبه.

الشروط السارية هي الواردة في [LICENSE.md](../../LICENSE.md). Copyright 2026 3AiS Co. اسم AirPilot وأيقونته غير مرخَّصين مع الشيفرة، كما يشرح [assets/brand/README.md](../../assets/brand/README.md).

</div>
