# Usar tus cuentas en AirPilot para Windows

**Versión 0.3 · 16 de diciembre de 2026 · Uso personal**

AirPilot permite pedir una segunda opinión sobre una pregunta o un fotograma. Elige **ChatGPT con Codex** o **Claude con Claude Code**. Cada programa conserva su propia sesión. No pegues contraseñas, claves de API ni códigos de acceso en el tablero.

**Estado de esta versión**. Se probaron los dos recorridos con datos ficticios. Quedan pendientes la autenticación real, la disponibilidad por cuenta, el consumo efectivo, la recepción de imágenes y la precisión del marcador con un modelo conectado. La guía no comparte un video continuo ni permite que el modelo ejecute acciones en el escritorio.

## Ensayo sin conexión

1. Abre **Probar.cmd** o [AirPilot-Demo.html](../AirPilot-Demo.html) en Chrome o Edge. Comprueba que arriba diga **SIMULACIÓN**.
2. En **Cuentas IA**, selecciona ChatGPT o Claude. Pulsa **Simular comprobación**. El resultado es ficticio.
3. Pulsa **Guardar → Pantalla de ejemplo → Enviar**. Verás el destino, la pregunta y la imagen opcional.
4. Para ensayar la guía visual, marca **Incluir solo esta imagen** y la aprobación simulada. Pulsa **Simular consulta**. Si dejas la imagen desmarcada, solo se ensaya el texto.
5. Busca **Mostrar en la capa** en la tarjeta de ubicación, edita la etiqueta y confirma. Prueba también **Cancelar** y cambia de proveedor para comprobar que el contexto anterior se descarta.

## Qué opción elegir

| Cuenta en tu PC | Modelo solicitado | Condición y consumo |
| --- | --- | --- |
| ChatGPT en Codex | GPT-6.3 Astra, razonamiento Max | OpenAI indica que en Plus y Pro se puede comprobar el acceso a Max eligiendo Astra por nombre. Ultra en Codex corresponde a Pro. El uso depende del plan, la configuración y la cuota disponible. |
| Claude en Claude Code | Fable 5.2, razonamiento Max | AirPilot exige que el programa identifique Max o Ultra. En estos planes personales, Fable puede ocupar hasta el 50 % del límite semanal compartido. No representa una cuota adicional. |
| Claude en Claude Code | Opus 5.5, razonamiento Max | Alternativa manual si prefieres reservar Fable o si tu sesión no confirma el plan necesario. Depende de los permisos y el uso disponible. |

**Max en el selector es el nivel de razonamiento.** Claude Max es también el nombre de un plan. Elegir ese nivel no confirma tu plan ni cambia tu suscripción.

**Atención al consumo.** En Claude Pro, el uso ordinario de Fable se factura con créditos de uso, salvo condiciones promocionales que debes verificar. Al superar la cuota incluida también puede consumir créditos en Max y Ultra. En modo programático Claude Code puede cobrar esos créditos sin otro aviso. AirPilot exige una aprobación por consulta y bloquea Fable con Pro o plan desconocido. Esa protección es una decisión de AirPilot y no un límite técnico del proveedor.

**Si quieres evitar cualquier gasto adicional**, revisa en cada cuenta los créditos disponibles, el uso adicional y la recarga automática antes de enviar. AirPilot no comprueba saldos ni impone un tope de facturación. Si hay dudas, cancela y sigue en simulación. No se activa ningún complemento de pago desde la aplicación.

## Cuando decidas pasar al modo real

- **ChatGPT**. En tu terminal abre `codex`. Si hace falta iniciar sesión, usa `codex login` y elige **Sign in with ChatGPT**. Desde el cliente comprueba `/model` y `/status`. También puedes revisar el uso en la configuración de ChatGPT.
- **Claude**. Abre `claude` e inicia sesión en el flujo de Anthropic con tu cuenta personal. Si hace falta, usa `/login`. Revisa `/model` y los límites del plan en la configuración de uso de Claude. No publiques ni compartas la salida del diagnóstico de autenticación.
- **AirPilot**. Abre **Iniciar.cmd → Cuentas IA**, elige un cliente y pulsa **Comprobar sesión**. Este paso invoca el comando de estado del cliente, sin pedir una inferencia. No verifica el saldo, el modelo ni el nivel de razonamiento. Guardar la elección lleva a **Guía IA**. La sesión se comprueba de nuevo justo antes de cada envío.
- **Primera comprobación**. Cuando autorices el consumo, empieza con una pregunta ficticia de texto, sin preferencias ni historial. Comprueba el uso en el proveedor. Solo después ensaya una imagen de prueba sin datos personales. Cada respuesta puede tener errores. Revisa la posición antes de pasar una marca a la capa.

La configuración dura hasta que se recarga o cierra el tablero. Para regresar a un servicio local, elige **Cuentas IA → Local**, detecta modelos, selecciona uno y guarda. Para desconectar el tablero pulsa **Detener** y sal. No se cierra la sesión de tus otros programas. Una consulta que ya llegó al proveedor podría completar su procesamiento y generar consumo.

## Qué recibe quién

- Solo el cliente elegido recibe el texto de la pregunta, las instrucciones de formato de AirPilot, tus preferencias y, si activas esa opción, hasta tres turnos previos de texto. El formulario de revisión muestra el contenido personal que se va a adjuntar. Las preferencias de estilo se conservan durante la sesión, incluso al cambiar de cliente. Puedes retirarlas en **Idioma, preferencias y memoria**.
- La imagen es opcional y empieza desmarcada en cada consulta externa. Se envía un único JPEG. Para Codex se escribe en una carpeta temporal y se retira al concluir el proceso en condiciones normales. Claude Code lo recibe en la entrada estándar. Las imágenes no se añaden al historial. El cambio de modelo o proveedor elimina los turnos de la guía, pero las tarjetas y el borrador siguen visibles.
- Los clientes oficiales se conectan a sus proveedores y pueden incluir sus propias instrucciones y metadatos. Sus políticas de privacidad, retención, organización y facturación siguen vigentes. Un proceso interrumpido abruptamente puede dejar archivos temporales. Evita capturas de cuentas, credenciales, conversaciones privadas o datos de clientes.
- El modo sin conexión utiliza plantillas y excluye las interfaces de red y sensores. La versión experimental con Python distingue los servicios locales de las consultas que salen a internet. El dictado del navegador tiene su propio aviso y puede utilizar un servicio externo.

## Cómo se integra y qué queda fuera

| Opción oficial | Uso en esta versión |
| --- | --- |
| [Codex en modo no interactivo](https://learn.chatgpt.com/docs/non-interactive-mode) y [autenticación](https://learn.chatgpt.com/docs/auth) | Se usa `codex exec` con la sesión local del cliente. Se solicita modo efímero, entorno de solo lectura, sin configuración personal, sin búsqueda web y sin herramientas de consola. |
| [Sign in with ChatGPT para aplicaciones locales](https://developers.openai.com/siwc/token-sharing-open-source) | Vía oficial alternativa para solicitar autorización de uso del plan en solicitudes compatibles. Requiere registro OAuth y consentimiento. No concede acceso al historial de ChatGPT. No se ha implementado un segundo sistema de acceso en AirPilot. |
| [Claude Code y el plan personal](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan) | Se llama a tu propio `claude -p` sin modificar el ejecutable. Se piden modo seguro, herramientas vacías, sin comandos, sin servidores MCP personales y sin guardar la conversación. La configuración administrada puede prevalecer. |
| [Condiciones de integración de Anthropic](https://code.claude.com/docs/en/legal-and-compliance) | El acceso se realiza en el programa de Anthropic. AirPilot está pensado para la persona que opera este PC. No ofrece un inicio de sesión Claude.ai a terceros ni distribuye credenciales. Para un producto alojado o para clientes, revisa las condiciones y usa una integración comercial autorizada. |

Los dos adaptadores se ejecutan en un directorio temporal, sin intérprete de comandos. Se transmite la consulta por la entrada estándar. El entorno del proceso se forma con una lista limitada de variables de Windows, sin claves de API, rutas de perfiles personalizados ni destinos alternativos de red. AirPilot descarta el diagnóstico original y solo devuelve la identidad del servicio y, cuando está disponible, el tipo de plan personal de Claude. No lee archivos de credenciales ni almacena tokens de proveedores.

El servidor de sesión exige una autorización explícita por operación, acepta una operación prolongada a la vez y bloquea identificadores repetidos. Permite 15 segundos para comprobar la sesión y 180 para la consulta. AirPilot no reintenta ni elige otro proveedor automáticamente. El cliente o servicio puede aplicar sus propias políticas. En Claude Code se revisa que el modelo solicitado figure en el uso devuelto. En Codex el nombre mostrado refleja la solicitud y no certifica el motor efectivo.

Solo se muestra el texto de respuesta y, con imagen, un punto opcional dentro de la imagen. Ningún resultado de la guía se interpreta como un comando para Windows. Las herramientas de control y anotación mantienen sus confirmaciones.

## Diagnóstico sin exponer secretos

| Si ocurre esto | Acción recomendada |
| --- | --- |
| Cliente no encontrado | Usa la instalación oficial de Windows. Se admiten los ejecutables en `%USERPROFILE%\.local\bin` y la distribución nativa de Codex para Windows dentro del paquete npm de usuario en `%APPDATA%\npm`. Se omiten archivos de comandos y rutas proporcionadas por mensajes. |
| No se confirma la sesión | Verifica la cuenta en el cliente. La comprobación requiere ChatGPT en Codex o el método `claude.ai` en Claude Code. Se rechazan claves de API, proveedores alternativos y respuestas de estado desconocidas. Las instalaciones con perfiles especiales pueden no coincidir. |
| No aparece el plan necesario | Revisa el plan en Claude. El bloqueo local de Fable protege frente a un coste que no se puede determinar con certeza. Puedes seleccionar Opus manualmente. |
| Se agota el tiempo o el límite | Revisa la actividad y los créditos en la cuenta antes de repetir. Detener la operación local no revierte consumo remoto. |
| Respuesta sin marcador | Comprueba que autorizaste la imagen y que el control se ve. Un texto sin coordenadas válidas no se convierte en una marca. |

El desarrollo se contrastó con la ayuda local de Codex CLI 0.147.0 y Claude Code 2.1.330. Anthropic indica que Fable 5.2 requiere Claude Code 2.1.321 o posterior. Las opciones disponibles y los formatos de salida pueden cambiar al actualizar.

## Fuentes oficiales complementarias

- OpenAI explica [la selección de modelos y niveles](https://help.openai.com/en/articles/20001354-choosing-a-model-in-chatgpt), [el uso de Codex con ChatGPT](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) y [los límites de la integración directa](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations).
- Anthropic describe [el uso con una suscripción](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan), [la cuota de Fable](https://support.claude.com/en/articles/15424964-claude-fable-models-on-your-plan), [la configuración del modelo y la facturación sin aviso](https://code.claude.com/docs/en/model-config) y [las opciones de Claude Code](https://code.claude.com/docs/en/cli-reference).
