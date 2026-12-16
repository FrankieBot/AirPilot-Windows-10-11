# Verificación técnica · AirPilot 0.1

## Estado al 16 de diciembre de 2026

Se ejecutaron **38 pruebas automatizadas en modo aislado**, 24 con Python y 14 con Node. Pasaron las 38. Se revisó también la interfaz en un navegador con datos ficticios. Ningún resultado constituye una prueba con cámara física, micrófono, captura de escritorio, una instancia real de Ollama o una ventana de producción.

### Cómo repetir la comprobación sin dispositivos

Desde una terminal en la carpeta del proyecto, con Python 3.10 o superior y Node 20 o superior para las pruebas de JavaScript, ejecuta los comandos siguientes.

```powershell
python -B -m unittest discover -v -s tests
node --test --test-reporter=spec tests/board.test.mjs
```

Node es necesario únicamente para ejecutar las pruebas de JavaScript. La aplicación usa módulos ES en el navegador. Las pruebas no requieren instalar paquetes. En un equipo sin Windows, el caso específico de edición Win32 se omite.

| Grupo | Cobertura | Evidencia y límite |
| --- | --- | --- |
| Servidor de sesión | 12 casos | Loopback, recursos estáticos, origen, host, sesión, formato, tamaño, aprobación, repetición, bloqueo durante una tarea, cancelación, argumentos y destinos permitidos. Acciones de aplicaciones simuladas. |
| IA local | 7 casos | Lista de modelos, solicitudes inválidas, respuesta no conforme, tiempo de espera, error 429, cancelación y separación entre texto y órdenes. Transporte simulado. |
| Caché de manos | 2 casos | Paquete de ensayo, integridad, corrupción local y rechazo de otra procedencia. No se descargó ni ejecutó MediaPipe. |
| Edición de prueba | 1 caso | Un control EDIT oculto del propio proceso recibió texto Unicode. La identidad y el foco fueron simulados. La prueba rechazó reemplazar una selección existente. |
| Modo demostración | 2 casos | Denegación en el servidor y cabeceras de permisos para los tres sensores. |
| Tablero | 14 casos | Intenciones, límites, OBJ y GLB, malla de muestra y gestos con coordenadas sintéticas. |
| Revisión manual | Adicional | Se comprobó en navegador el tablero, la nota por texto, ocultar y reunir, el rechazo de una orden no admitida, la confirmación previa, la parada, el giro 3D, la entrada de voz ficticia y el marcador de la pantalla de ejemplo. |

## Diseño y límites de confianza

1. **Sesión**. `airpilot.py` abre un puerto aleatorio en IPv4 local y una ventana del navegador. La clave efímera se entrega como fragmento. Las operaciones POST exigen origen, host y clave de sesión. El servidor no publica directorios completos.
2. **Control**. `ui/logic.mjs` reconoce una gramática corta. `desktop/native.py` valida otra vez la acción, los argumentos y el tipo de destino. F8 se registra temporalmente cuando se prepara una acción sobre otra ventana. El sistema puede ignorar mensajes Win32 y algunas aplicaciones elevadas pueden impedirlos. Solicitar una acción no comprueba su efecto.
3. **Guía**. `desktop/brain.py` usa únicamente el puerto local 11434. Solo acepta un modelo instalado que supere el filtro local. La respuesta se reduce a texto y, si hay imagen, dos coordenadas opcionales en porcentaje. Nunca se interpreta como código, HTML ni una orden del sistema. La precisión del punto depende del modelo. El primer uso real requiere verificar la configuración y privacidad de la instancia local de Ollama.
4. **Cámara**. `desktop/hands.py` admite una descarga opcional del paquete @mediapipe/tasks-vision 0.10.14 de npm y el modelo Hand Landmarker float16 v1 de Google. Verifica la integridad SHA-512 contra los metadatos de npm y crea un inventario SHA-256 de la caché. La primera descarga del modelo confía en HTTPS y su ubicación versionada. La caché queda en el equipo. `ui/gesture.mjs` transforma los puntos en acciones de tablero, sin salida de ratón de Windows.
5. **Datos**. No hay telemetría de la aplicación, registro de contenido ni reintento automático de operaciones. Los nombres de archivos, notas y fotogramas se mantienen en la sesión. La voz del navegador es opcional y puede transmitirse al proveedor de reconocimiento. Compartir con Ollama una imagen en la que aparezca la vista previa de cámara también compartiría esos píxeles.
6. **Cancelación**. Se rechazan solicitudes duplicadas con el mismo identificador y se acepta una operación prolongada por vez. Detener descarta respuestas posteriores y cierra sensores. Una operación externa ya aceptada puede terminar. No existe reversión automática de clics.

## REA y método de comparación

REA analizó cinco módulos JavaScript propios, con cero errores de análisis sintáctico. La cobertura semántica fue parcial. Este análisis no certifica seguridad, equivalencia ni comportamiento del programa de Mac.

- Huella del directorio UI obtenida por REA — `c7858b0952194a7169ba1902272ee77905a348f5b2a8093df259f86ff723e5e7`.
- Evidencia local del análisis — `ev_d705e32c8603199eb79e6ddcfe46e1dcf1caea0ff34cc8d1efcdc507f6be75bc`.
- Pregunta pendiente — `unk_8fab5bc1acecc8e612ab3ee96a12b9636ce43845b7df50c1c4cb04a073e5bc58`. Falta observar si Skydive ofrece un tablero espacial manejable con ambas manos.

## Próxima validación con autorización

El siguiente ensayo tendría que hacerse con una cámara elegida expresamente, reconocimiento de voz en español, un proyecto ficticio, un modelo multimodal local y documentos desechables. Habría que medir la proporción de gestos correctos, la latencia, la precisión de los marcadores y el comportamiento al perder foco, cancelar, cambiar de cámara o usar monitores con distintas escalas. Hasta entonces conviene usar **Probar.cmd**.
