<p align="center">
  <img src="assets/brand/airpilot-icon.png" width="144" alt="Icono de AirPilot">
</p>

<h1 align="center">AirPilot para Windows</h1>

<p align="center">
  <strong>Un copiloto de escritorio que te muestra, encima de tus aplicaciones, dónde está lo que buscas.</strong>
</p>

<p align="center">
  Pregunta en español sobre lo que ves, recibe indicaciones dibujadas sobre la pantalla y sigue trabajando debajo de ellas.<br>
  Pensado para Windows 10 y 11. Tú decides qué se comparte y cuándo se detiene.
</p>

<p align="center">
  <img alt="Windows 10 y 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4">
  <img alt="Estado: prototipo" src="https://img.shields.io/badge/estado-prototipo-orange">
  <img alt="Python 3.10 o posterior" src="https://img.shields.io/badge/Python-3.10%2B-3776AB">
  <a href="LICENSE.md"><img alt="Licencia: PolyForm Noncommercial o Small Business" src="https://img.shields.io/badge/licencia-PolyForm%20NC%20%7C%20Small%20Business-6f42c1"></a>
  <a href="#toda-ayuda-es-bienvenida"><img alt="Pull requests bienvenidos" src="https://img.shields.io/badge/PRs-bienvenidos-brightgreen"></a>
</p>

<p align="center">
  <sub><strong>Español</strong> ·
  <a href="docs/readme/README_en.md">English</a> ·
  <a href="docs/readme/README_zh.md">简体中文</a> ·
  <a href="docs/readme/README_hi.md">हिन्दी</a> ·
  <a href="docs/readme/README_pt-BR.md">Português (Brasil)</a> ·
  <a href="docs/readme/README_ru.md">Русский</a> ·
  <a href="docs/readme/README_ja.md">日本語</a> ·
  <a href="docs/readme/README_de.md">Deutsch</a> ·
  <a href="docs/readme/README_fr.md">Français</a> ·
  <a href="docs/readme/README_ko.md">한국어</a> ·
  <a href="docs/readme/README_ar.md">العربية</a></sub>
</p>

<p align="center">
  <a href="#prueba-la-capa-en-un-minuto">Probar la demo</a> ·
  <a href="#toda-ayuda-es-bienvenida">Colaborar</a> ·
  <a href="ROADMAP.md">Plan</a> ·
  <a href="SECURITY.md">Seguridad</a> ·
  <a href="#licencia">Licencia</a>
</p>

<p align="center">
  <a href="assets/readme/airpilot-comercial-en.mp4"><img src="assets/readme/airpilot-comercial.webp" width="880" alt="Animación conceptual de AirPilot, primero en inglés y después en español. Una persona pregunta en voz alta dónde están los subtítulos automáticos y AirPilot se lo señala encima de un editor de video ficticio. Después traduce una reunión, corrige una orden a mitad de tarea y mueve un tablero con las manos."></a>
</p>

<p align="center">
  <sub><strong>Visión del proyecto.</strong> Animación conceptual con aplicaciones ficticias: enseña hacia dónde va AirPilot, no lo que hace hoy. Lo que ya está comprobado se explica en el estado del proyecto, más abajo.<br>
  <strong>Project vision.</strong> A concept animation with made-up apps: it shows where AirPilot is heading, not what it does today.<br>
  Video completo · Full video: <a href="assets/readme/airpilot-comercial-en.mp4">English</a> · <a href="assets/readme/airpilot-comercial-es.mp4">Español</a></sub>
</p>

<p align="center">
  <sub><em>This Spanish README is the reference. The translations are machine-made and may contain errors. Issues and pull requests are welcome in Spanish or English.</em></sub>
</p>

**Versión 0.3 · 16 de diciembre de 2026**

AirPilot es un asistente independiente de escritorio. Tiene una capa para escribir y dibujar sobre aplicaciones, tareas por pasos, guía visual opcional y un tablero con gestos. No incluye el motor de Skydive, una cuenta de ChatGPT ni código de Friday.

> **Estado del proyecto.** AirPilot es un prototipo en desarrollo. Hoy están comprobadas la demo y las pruebas simuladas. La capa sobre aplicaciones reales, las cuentas conectadas, los sensores y la precisión de la guía todavía no se han validado de extremo a extremo. Los límites comprobados están en [docs/Verificacion.md](docs/Verificacion.md).

> **Toda ayuda es bienvenida.** Reportar un fallo, proponer una idea, corregir un texto o enviar un cambio ayudan por igual, y no hace falta pedir acceso. [Mira cómo colaborar](#toda-ayuda-es-bienvenida).

## Cuentas IA

En **Cuentas IA** puedes elegir ChatGPT con Codex o Claude con Claude Code. Los modelos solicitados son GPT-6.3 Astra y Fable 5.2 con razonamiento Max. También puedes elegir Opus 5.5. La simulación permite ensayar ambas opciones sin consultar ninguna cuenta.

- Para probarlo abre **Probar.cmd → Cuentas IA**, elige ChatGPT o Claude y pulsa **Guardar → Pantalla de ejemplo → Enviar**. Marca la imagen y la aprobación ficticia antes de simular la consulta.
- En el modo experimental de Windows, cada programa gestiona su propia sesión. Una consulta real puede consumir cuota o créditos de pago. AirPilot pide autorización para cada consulta externa y deja la imagen desmarcada. El acceso real y la facturación de tus cuentas están pendientes de validación.
- Consulta [Suscripciones.md](docs/Suscripciones.md) para conocer los pasos, el límite de Fable, los controles de privacidad y las fuentes oficiales.

## Prueba la capa en un minuto

Descarga [AirPilot-Demo.html](./AirPilot-Demo.html) con el botón de descarga de GitHub o extrae el [ZIP completo](https://github.com/FrankieBot/AirPilot-Windows/archive/refs/heads/main.zip). Abre el archivo HTML en Chrome o Edge. También puedes usar **Probar.cmd** en la carpeta extraída.

1. Pulsa **Anotar pantalla**. Aparece un editor ficticio con una marca sobre la transcripción.
2. Escribe «Revisar el corte», pulsa **Texto** y haz clic en la línea de tiempo. Usa **Flecha**, **Marco** o **Lápiz** y arrastra para dibujar.
3. Cambia a **Notas** en la barra. Pulsa **Insertar ejemplo** o escribe. Puedes seguir trabajando debajo de las marcas. Arrastra la barra desde la palabra Capa para moverla.
4. Prueba **Deshacer**, **Limpiar** y **Usar apps**. La X de la barra quita la capa. **Detener** también cancela las tareas.
5. Pulsa **Tareas → Girar modelo → Revisar pasos → Iniciar**. Pausa, edita los pasos pendientes y continúa. También puedes ensayar «abre el Bloc de notas y escribe Revisar el viernes» en **Control**.
6. Para ensayar una indicación visual, usa **Pantalla de ejemplo → Enviar → Consultar en local → Mostrar en la capa**. Revisa y edita el texto antes de confirmar.

La demo funciona dentro de la página, sin instalar Python ni conectarse a internet. Los ejemplos de dictado y respuestas se generan a partir de plantillas. El archivo HTML excluye los adaptadores de dispositivos y red. El tablero admite archivos que selecciones manualmente. Guarda las notas que quieras conservar antes de salir.

## Capa nativa de Windows

**Iniciar.cmd** abre el modo experimental de Windows con Python 3.10 o superior, Tk y un navegador reciente. La cámara, la voz y la captura de pantalla empiezan apagadas. Este modo sigue pendiente de validación sobre aplicaciones reales.

- Pulsa **Anotar pantalla**, revisa el aviso, apunta al monitor elegido y presiona **F8**. La capa transparente se sitúa sobre las aplicaciones del escritorio normal. No requiere grabar la pantalla.
- Desde Control puedes usar «escribe en pantalla Revisar la fecha», «dibuja una flecha» o «dibuja un marco». Confirma con F8 antes de 16 segundos. El límite desde Control es de 90 caracteres por etiqueta y desde la barra es de 160.
- Cada gesto usa una superficie temporal de entrada. Al soltar el ratón vuelve a poder usarse la aplicación inferior. **Esc**, clic derecho, **Usar apps** o 25 segundos sin terminar cancelan el trazo. La barra ocupa el área donde está situada. Arrástrala desde AirPilot si tapa un control.
- Las marcas permanecen al cambiar de aplicación. Están ancladas al monitor y no siguen automáticamente al contenido al mover o desplazar una ventana. Repite la activación en otro monitor para cambiar el destino. Se guardan hasta 96 marcas por monitor. **Limpiar** afecta el monitor activo y **Cerrar** retira todas las capas.
- En **Guía IA** puedes consultar un fotograma aprobado y llevar una sugerencia a la pantalla. Si compartiste todo el monitor se calcula la posición proporcionalmente. Comprueba que sea el mismo monitor y que el contenido no haya cambiado. En una ventana o pestaña indica manualmente el punto. Un cambio de proporción superior al 2 % bloquea la proyección automática.
- La capa podría no verse en escritorios seguros, ventanas privilegiadas, pantalla completa exclusiva u otras ventanas que se fuercen al frente. El paso de clics, el orden de las ventanas y el uso de monitores con escalas DPI distintas aún deben comprobarse en condiciones reales.

## Tareas y guía

**Tareas** acepta de 1 a 8 órdenes. Usa una por línea, un punto y coma o «y luego». El plan se revisa antes de empezar. Cada acción sobre Windows conserva su propia confirmación. Los clics, las consultas a la IA y la activación de sensores están fuera de las secuencias. Puedes pausar, cambiar lo pendiente u omitir un paso. Una acción ya enviada puede terminar aunque pauses. Cerrar el panel pausa la tarea.

Para usar un modelo local con el modo de Windows, abre **Cuentas IA → Local**, elige el servicio, pulsa **Detectar modelos**, selecciona uno y guarda. Si lo autorizas, la guía reutiliza los últimos tres turnos de texto, con un máximo de 1,200 caracteres por intervención y sin imágenes anteriores. Al cambiar de modelo, desactivar el contexto, pulsar **Olvidar conversación** o **Detener** se elimina este historial. Las tarjetas creadas siguen disponibles hasta retirarlas o cerrar la sesión.

| Función | Cómo usarla | Límite actual |
| --- | --- | --- |
| Tablero | Arrastra MD, TXT, PNG, JPG, WebP, OBJ o GLB. También puedes usar Importar. | 24 tarjetas por sesión, 8 MB por archivo y 150 kB por nota. GLB usa la primera geometría triangular sin compresión, sin texturas ni animación. |
| Notas | Escribe «nota Llamar al cliente». Edita con el lápiz y guarda una copia Markdown. | La X oculta. Reunir recupera las ocultas. La papelera quita una tarjeta de la sesión tras confirmar. El archivo original queda intacto. |
| Control | Prueba «abre calculadora», «abre Paint» o «abre el Bloc de notas». | Se pide confirmación. El servicio no admite comandos de consola ni rutas arbitrarias. |
| Escribir | Escribe «escribe Buenos días». Confirma, activa el Bloc de notas, coloca el cursor en el editor y pulsa F8. | Una línea de hasta 500 caracteres. Se rechaza una selección activa. Prueba primero con un documento vacío. |
| Clic y desplazamiento | En Control usa «clic», «sube» o «baja». Activa el destino, apunta con el ratón y pulsa F8. | Clic en Bloc de notas, Paint o Calculadora. Desplazamiento también en Word, Excel, Chrome, Edge, Firefox, Acrobat Reader y LibreOffice. Algunas apps pueden ignorar el mensaje. |
| Anotación | Escribe «señala Revisar aquí» o «dibuja». Confirma, elige el monitor con el puntero y pulsa F8. | Las marcas persisten hasta retirarlas o cerrar la capa. |
| Voz | Activa el micrófono tras leer el aviso o dicta en el cuadro con Windows + H. El idioma inicial es español de Puerto Rico. | Una frase por turno. El reconocimiento del navegador puede procesar el audio en línea. Las preguntas se revisan antes de enviar. |
| Guía IA con suscripción | Elige Codex o Claude Code en **Cuentas IA**. Revisa la sesión en el cliente oficial y el contenido de cada envío. | Uso personal experimental. Puede consumir créditos. Ningún cliente se activa en la demo. |
| Guía IA local | Elige Ollama en 11434 o un servidor local compatible con Chat Completions en 1234 o 8080. | El modelo aconseja. Su respuesta no activa órdenes. El historial es opcional. No se inicia Ollama ni se descargan modelos de lenguaje automáticamente. |
| Visión | Elige **Compartir pantalla** y selecciona una ventana de prueba. Prueba Señalar, Traducir, Revisar o CapCut. Revisa la imagen antes de enviarla a un modelo con visión. | Solo un fotograma por consulta. El punto aparece en la copia y puede trasladarse a la capa bajo confirmación. El programa no escucha el audio del sistema ni edita videos. |
| Manos | Usa **Activar gestos**. La primera vez, autoriza la descarga del motor y permite la cámara. La tecla C fuera de un campo de texto cambia de cámara. | El seguimiento opera dentro del tablero. Hace falta calibrar los umbrales con cámara real. El ratón funciona sin descargas ni cámara. |

## Gestos y ratón

- **Mover**. Junta índice y pulgar sobre la tarjeta o arrástrala con el ratón.
- **Girar**. Sostén la pinza casi quieta un segundo y gira la muñeca. Con ratón usa Mayús mientras arrastras.
- **Ampliar**. Separa ambas pinzas o usa la rueda. Para girar con el teclado, selecciona con Tab y pulsa R.
- **Apartar**. Suelta la pinza con velocidad. Con ratón, arrastra y suelta rápido cerca del borde.
- **Reunir**. Acerca rápidamente las palmas abiertas tras separarlas o escribe «ordena».
- **Atraer**. Apunta a una tarjeta medio segundo con el índice y el pulgar separados, luego cierra el puño.

## Privacidad y parada

Solo el modo con Python necesita un servidor. Este escucha en 127.0.0.1, en un puerto aleatorio. No compartas la dirección de inicio. El tablero conserva las tarjetas en memoria hasta cerrar o recargar. AirPilot no sincroniza el tablero. Las consultas a Codex y Claude Code que apruebes se procesan en la nube. Para enviar una imagen a Codex se crea un JPEG temporal. Los programas externos y el navegador tienen sus propias políticas.

- **Detener** o dos pulsaciones de Esc en un segundo, con el tablero activo, apagan los sensores y cancelan órdenes pendientes. Mientras el control de Windows espera F8, un Esc o 16 segundos sin confirmar cancelan la acción.
- Detener cierra las capas y descarta la respuesta pendiente. El servicio de IA puede terminar una inferencia ya iniciada. Deshacer una edición realizada corresponde a la aplicación de destino. Nunca pruebes un clic sobre una operación sensible.
- Para salir usa el botón de encendido. Si cierras la ventana sin salir, el servidor se apaga tras unos tres minutos sin actividad. También puedes cerrar la consola con Ctrl+C. No se crea un servicio de inicio automático.
- Los componentes de gestos se guardan localmente en `vendor/hands-0.10.14` y quedan excluidos de Git. Para retirarlos, cierra AirPilot y quita esa carpeta. Haz una copia de tus notas antes de actualizar o sustituir la carpeta del proyecto.

[Comparativa, reseñas y escenarios](docs/Referencias.md) · [Arquitectura, pruebas y límites](docs/Verificacion.md)

## Toda ayuda es bienvenida

AirPilot se construye a la vista de todos y cualquier aporte cuenta, grande o pequeño. No necesitas pedir acceso ni permisos: en GitHub basta con un fork y un pull request.

| Quieres | Cómo hacerlo |
| --- | --- |
| Reportar un fallo o proponer una idea | [Abre un issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/new/choose), en español o en inglés. |
| Enviar un cambio | Haz un fork, trabaja en una rama y abre un pull request. Los pasos están en [CONTRIBUTING.md](CONTRIBUTING.md). |
| Empezar por algo pequeño | Las tareas pensadas para empezar llevan la etiqueta [good first issue](https://github.com/FrankieBot/AirPilot-Windows-10-11/labels/good%20first%20issue). |
| Mejorar una traducción | Los README traducidos están en [docs/readme](docs/readme). Son traducciones automáticas: corrige lo que veas y abre un pull request. |
| Avisar de un problema de seguridad | Hazlo en privado, como explica [SECURITY.md](SECURITY.md). |

**Convenio de colaboración.** En cada pull request, un bot te pide aceptar el [convenio de colaboración](CLA.md) con un comentario de una sola frase, en la que confirmas que leíste la licencia y el convenio y que aceptas sus términos. El bot deja constancia y marca el pull request como aceptado.

- Conservas la autoría y los derechos de tu aporte. Cada pull request queda en GitHub con tu usuario como constancia pública.
- Le das permiso a 3AiS Co. para publicar tu aporte con el proyecto y licenciarlo, también en licencias comerciales.
- El convenio no incluye pago y no impide acordar otra cosa por escrito con 3AiS Co.
- Aceptarlo no cambia tus permisos en el repositorio, ni hace falta: cada cambio entra por pull request y lo revisa el mantenedor.

La convivencia se rige por el [código de conducta](CODE_OF_CONDUCT.md).

## Licencia

AirPilot es de código disponible (*source-available*). No es «open source» según la definición de la Open Source Initiative.

- **Gratis** para uso personal y no comercial, y para empresas con menos de 100 personas y menos de un millón de dólares (USD) de ingresos en el año fiscal anterior, según los límites exactos de las licencias.
- **Con licencia comercial** para las empresas que igualan o superan cualquiera de esos dos límites. [COMMERCIAL.md](COMMERCIAL.md) explica cómo pedirla.

Los términos que aplican son los de [LICENSE.md](LICENSE.md). Copyright 2026 3AiS Co. El nombre y el icono de AirPilot no se licencian con el código, como explica [assets/brand/README.md](assets/brand/README.md).
