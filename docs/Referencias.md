# De las demostraciones a las pruebas de AirPilot

Corte de la revisión · 16 de diciembre de 2026

## Evidencia de partida

La copia interna de **Skydive** y el **Codex Manual** de OpenAI, actualizados el 16 de diciembre, describen voz, texto, video de pantalla, anotaciones y control interrumpible. [ChatGPT Learn](https://learn.chatgpt.com/docs/features/skydive) identifica macOS 26 o posterior. El [Centro de ayuda](https://help.openai.com/en/articles/20001745-using-skydive-on-your-mac) distingue la guía de la ejecución y limita la disponibilidad actual a Mac. El [anuncio del 14 de diciembre](https://openai.com/es-ES/index/meet-skydive/) menciona que Windows está en desarrollo. No establece una fecha de lanzamiento.

La ausencia de gestos en estas fuentes no demuestra que el producto sea incapaz de interpretar manos. Reconocer dedos visibles en una app de cámara y asociar posiciones de manos a objetos 3D en cada fotograma son capacidades distintas. La segunda queda sin confirmar en Skydive.

## Qué aportan los creadores

Se revisaron las transcripciones automáticas de los tres primeros videos y los capítulos publicados de los otros dos. La tabla resume lo descrito por los autores. La columna de pruebas se actualizó para la versión 0.2. Las afirmaciones de rendimiento y precisión no se han reproducido en Mac. Los tiempos son puntos de entrada para volver a revisar la demostración.

| Referencia | Observación | Qué se puede probar aquí |
| --- | --- | --- |
| [Alex Finn · 02:32](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=152s) | Construye una comparación visual en Excalidraw y describe cómo cambia una instrucción al hablar. | Separar una pregunta de una orden de control. Hay contexto de texto opcional y tareas que se pueden corregir. La conversación continua y la edición de diagramas están pendientes. |
| [Alex Finn · 05:03](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=303s) | Pide traducción sobre video y contadores por interlocutor. | Traducir texto visible en un fotograma aprobado. La traducción de audio y el seguimiento de interlocutores quedan fuera de esta versión. |
| [Alex Finn · 12:14](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=734s) | Describe probar software, anotar hallazgos y devolver comentarios al entorno de desarrollo. | El acceso Revisar solicita observaciones visibles. Guardar la respuesta como Markdown permite conservar una revisión. |
| [Alex Finn · 19:00](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=1140s) | Relata una edición de CapCut mediante transcripción y eliminación de pausas. | El acceso CapCut pide localizar el control de transcripción. El ensayo marca una interfaz ficticia. No se modifican proyectos de video. |
| [Alex Finn · 21:26](https://www.youtube.com/watch?v=8V-f9Eka0rM&t=1286s) | Describe anotación y explicación de jugadas en video. | Pasar una marca de una imagen fija a la capa persistente y dibujar a mano. No hay análisis continuo. |
| [Adam Stewart · 07:29](https://www.youtube.com/watch?v=u3q9B4JcaSg&t=449s) y [09:39](https://www.youtube.com/watch?v=u3q9B4JcaSg&t=579s) | Considera satisfactorios el conteo de dedos en Photo Booth y el juego de manos. Luego solicita instrucciones para aprender Blender. | Seguir manos en un módulo separado y ofrecer guía visual sin ejecutar acciones. |
| [Dot CSV Lab · 02:11](https://www.youtube.com/watch?v=bdr2ttnrrq8&t=131s) y [10:05](https://www.youtube.com/watch?v=bdr2ttnrrq8&t=605s) | Corrige una instrucción sobre archivos y cuestiona si hacer clic siempre es la vía más eficiente. | Pausar el plan, sustituir pasos pendientes y cancelar antes de F8. Sin borrado de archivos. |
| [Arsh Goyal · 02:40](https://www.youtube.com/watch?v=cUJUVNi-yb8&t=160s) | El autor incluye disposición de varias ventanas y personalización. | La organización automática se limita al tablero. |
| [Chaen · 02:34](https://www.youtube.com/watch?v=ADOM9jRE2Xg&t=154s) | Enumera PowerPoint, calendario y borradores de correo. | Ejemplos futuros para guía visual con datos ficticios. No hay envío de correo. |

## Referencias técnicas

- [morluto/rea](https://github.com/morluto/rea) sirvió para registrar la pregunta abierta sobre gestos y analizar estáticamente los módulos JavaScript propios. No se analizó el ejecutable de Mac.
- [storytold/craft-anything](https://github.com/storytold/craft-anything) describe una modalidad de reconstrucción a partir de observaciones externas. Se aplicó ese método al definir funciones, escenarios y pruebas. No se ejecutó su motor ni se utilizó su modo profundo.
- [Samin12/friday](https://github.com/Samin12/friday) describe tarjetas con notas, imágenes y modelos 3D, gestos con una y dos manos y un acceso a la voz. Su [licencia](https://github.com/Samin12/friday/blob/main/LICENSE) indica AGPL-3.0. Los módulos de AirPilot se escribieron independientemente. No se importaron fuentes, recursos gráficos ni scripts del repositorio. La integración con asistentes externos, la exploración de carpetas completas y el enlace promocional del original no se replicaron.
- La guía oficial describe un asistente de baja latencia. No existen mediciones aquí que sustenten equivalencia de velocidad, calidad o cobertura con Skydive. Para contrastar comportamiento faltaría una sesión de referencia autorizada en un Mac compatible, con ejemplos inocuos y reproducibles.

## Recomendación de producto

Priorizar la experiencia de escritorio que seguiría aportando valor si se publica Skydive en Windows. El primer ensayo útil para edición es localizar la transcripción en una copia de un proyecto, comprobar la indicación y guardar las observaciones sin alterar la línea de tiempo. Para medirlo, usar diez pantallas ficticias con objetivos conocidos y comparar tiempo hasta localizar el control, aciertos y acciones involuntarias. Aún no hay línea base. La meta propuesta es localizar al menos ocho de diez controles y registrar cero acciones involuntarias.
