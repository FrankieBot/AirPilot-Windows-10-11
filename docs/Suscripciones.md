# Usar tus cuentas en AirPilot para Windows

**Versión 1.0 · 19 de diciembre de 2026 · Uso personal · 3AiS Co.**

AirPilot usa las sesiones que **Codex** y **Claude Code** ya tienen iniciadas en tu PC. No necesitas API key, no pide contraseñas y no lee archivos de credenciales. No existe modo demo: sin sesión o sin clave del proveedor API, AirPilot muestra el error y no responde con textos simulados.

## Elegir proveedor

Abre **⚙ Ajustes** y elige:

| Proveedor | Modelos sugeridos | Comprobación de sesión | Requisito |
| --- | --- | --- | --- |
| ChatGPT (Codex) | Predeterminado del cliente (opcional: `gpt-6.2-sol`, `gpt-6.1-sol`… según tu cuenta) | `codex login status` → «Logged in using ChatGPT» | Tener Codex instalado e iniciado con «Sign in with ChatGPT» |
| Claude (Claude Code) | `claude-opus-5-5`, `claude-fable-5-2` (Max) | `claude auth status --json` → `authMethod: claude.ai` | Tener Claude Code instalado e iniciado con tu cuenta Claude |
| API compatible (OpenAI) | `gpt-4o-mini`, `gpt-4.1-mini`… | No aplica | URL base, modelo y API key propios (opcional) |

Pulsa **Comprobar sesión** para verificar el cliente elegido (no hace ninguna consulta de IA). Luego **Guardar**. El proveedor activo aparece en la cabecera del chat.

### Si falta la sesión

- **ChatGPT**: en una terminal abre `codex` y usa `codex login` → **Sign in with ChatGPT**. Comprueba con `codex login status`.
- **Claude**: abre `claude` e inicia sesión con tu cuenta personal (`/login` si hace falta). Comprueba con `claude auth status --json`.

AirPilot busca `codex.exe` en `%USERPROFILE%\.local\bin` y en la instalación npm de usuario (`%APPDATA%\npm\node_modules\@openai\codex\...`), y `claude.exe` en `%USERPROFILE%\.local\bin`. Si no lo encuentra, instala el cliente con su instalador oficial.

## Qué se ejecuta en cada consulta

- **Codex**: `codex exec --ignore-user-config --ephemeral --skip-git-repo-check --sandbox read-only --model <modelo> --color never` con `model_reasoning_effort`, sin herramientas de shell, sin búsqueda web, sin MCP y salida JSON por líneas (`--json`). La conversación viaja por la entrada estándar.
- **Claude Code**: `claude -p --model <modelo> --effort <nivel> --safe-mode --restricted --tools "" --strict-mcp-config --no-session-persistence --input-format stream-json --output-format stream-json`. La conversación viaja como un mensaje de usuario por la entrada estándar.
- Antes de cada consulta se vuelve a comprobar la sesión. Fable 5.2 solo se permite si Claude Code identifica un plan Max o Ultra.
- Los procesos se ejecutan en una carpeta temporal que se borra al terminar, sin intérprete de comandos, con un entorno limitado (sin `*_API_KEY` ni destinos alternativos).
- Límites: 15 s para comprobar la sesión y 240 s para la consulta. Cancelar con **■ Detener** termina el proceso local.

## Consumo y límites

- Cada mensaje puede consumir cuota o créditos de tu suscripción. El uso depende de tu plan y del cliente oficial.
- AirPilot no consulta saldos ni impone topes de facturación; no reintenta ni cambia de proveedor automáticamente.
- El texto de la conversación se envía solo al proveedor que elijas. Los chats se guardan en tu equipo y la configuración en `%APPDATA%\AirPilot\config.json`.

## Diagnóstico

| Síntoma | Qué revisar |
| --- | --- |
| «No encontré el cliente de Windows» | Instala Codex o Claude Code con su instalador oficial y vuelve a pulsar Comprobar sesión. |
| «No se pudo confirmar esa sesión» | Inicia sesión en el cliente; AirPilot rechaza claves de API o sesiones no reconocidas. |
| «Fable requiere un plan Max o Ultra» | Elige Opus 5.5 o revisa el plan de Claude. |
| «Límite de uso o saturación» | Revisa el uso en tu cuenta antes de repetir. |
| «Falló la consulta» | Comprueba el modelo, el nivel de razonamiento y tu cuota en el cliente oficial. |
| «No se pudo conectar con el proveedor» | Solo para el proveedor API: revisa la URL base y la conexión. |

AirPilot es una app de escritorio para uso personal en el equipo de su titular. Para distribuir acceso a terceros, usa una integración autorizada por cada proveedor.
