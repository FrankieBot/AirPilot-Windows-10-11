# AirPilot para Windows

Asistente experimental de escritorio y tablero de gestos. Versión 0.1 · 16 de diciembre de 2026.

AirPilot es una implementación independiente. El tablero es propio, el control de Windows acepta un conjunto pequeño de órdenes y la guía visual opcional funciona con un modelo local. No incluye el motor de Skydive, una cuenta de ChatGPT ni código de Friday.

## Empieza por la simulación

1. Descarga el [ZIP de la rama principal](https://github.com/FrankieBot/AirPilot-Windows/archive/refs/heads/main.zip) con tu sesión de GitHub abierta. Extrae la carpeta completa en una ubicación con permiso de escritura.
2. Haz doble clic en **Probar.cmd**. Necesitas Windows, Python 3.10 o superior con Tk y un navegador reciente. En el equipo de desarrollo se detectó Python 3.14. La consola ejecuta el servicio local mientras el tablero está abierto.
3. Pulsa **Simular gestos**. El nudo se desplaza, gira y cambia de tamaño con coordenadas generadas para la prueba. Pulsa **Reunir tarjetas** en la barra izquierda para restaurar la vista.
4. Pulsa **Pantalla de ejemplo → Enviar → Consultar en local**. Un marcador identifica la transcripción en un editor ficticio. La respuesta está predefinida.
5. Pulsa **Dictar por voz → Enviar** para crear una nota de ejemplo. En **Control** escribe «abre calculadora» y elige **Simular**. Verás una confirmación de ensayo.
6. Usa el botón de salida para cerrar. Las notas están en memoria. Guarda las que quieras conservar con la flecha de descarga.

**Probar.cmd** bloquea la cámara, el micrófono y la captura de pantalla mediante permisos del navegador. El servidor rechaza acciones de escritorio, instalaciones y peticiones al modelo. Puedes abrir archivos por tu cuenta y descargar tus notas.

## Uso con dispositivos reales

**Iniciar.cmd** habilita la versión experimental. La cámara, la voz y el acceso a la pantalla empiezan apagados. Este modo aún requiere validación con dispositivos y aplicaciones reales.

| Función | Cómo usarla | Límite actual |
| --- | --- | --- |
| Tablero | Arrastra MD, TXT, PNG, JPG, WebP, OBJ o GLB. También puedes usar Importar. | 24 tarjetas por sesión, 8 MB por archivo y 150 kB por nota. GLB usa la primera geometría triangular sin compresión, sin texturas ni animación. |
| Notas | Escribe «nota Llamar al cliente». Edita con el lápiz y guarda una copia Markdown. | La X oculta. Reunir recupera las ocultas. La papelera quita una tarjeta de la sesión tras confirmar. El archivo original queda intacto. |
| Control | Prueba «abre calculadora», «abre Paint» o «abre el Bloc de notas». | Se pide confirmación. El servicio no admite comandos de consola ni rutas arbitrarias. |
| Escribir | Escribe «escribe Buenos días». Confirma, activa el Bloc de notas, coloca el cursor en el editor y pulsa F8. | Una línea de hasta 500 caracteres. Se rechaza una selección activa. Prueba primero con un documento vacío. |
| Clic y desplazamiento | En Control usa «clic», «sube» o «baja». Activa el destino, apunta con el ratón y pulsa F8. | Clic en Bloc de notas, Paint o Calculadora. Desplazamiento también en Word, Excel, Chrome, Edge, Firefox, Acrobat Reader y LibreOffice. Algunas apps pueden ignorar el mensaje. |
| Anotación | Escribe «señala Revisar aquí» o «dibuja». Confirma, elige el monitor con el puntero y pulsa F8. | La etiqueta dura 5 segundos. En dibujo, arrastra, usa clic derecho para limpiar y Esc para salir. El dibujo se cierra a los 90 segundos. |
| Voz | Activa el micrófono tras leer el aviso o dicta en el cuadro con Windows + H. El idioma inicial es español de Puerto Rico. | Una frase por turno. El reconocimiento del navegador puede procesar el audio en línea. Las preguntas se revisan antes de enviar. |
| Guía IA | Abre Ollama en Windows. En Ajustes selecciona un modelo instalado. Escribe una pregunta. | El modelo aconseja. Su respuesta no activa órdenes. Cada consulta es independiente. No se inicia Ollama ni se descargan modelos de lenguaje automáticamente. |
| Visión | Elige **Compartir pantalla** y selecciona una ventana de prueba. Prueba Señalar, Traducir, Revisar o CapCut. Revisa la imagen antes de enviarla a un modelo con visión. | Solo un fotograma por consulta. El punto aparece sobre una copia de la imagen. El programa no escucha el audio del sistema ni edita videos. |
| Manos | Usa **Activar gestos**. La primera vez, autoriza la descarga del motor y permite la cámara. La tecla C fuera de un campo de texto cambia de cámara. | El seguimiento opera dentro del tablero. Hace falta calibrar los umbrales con cámara real. El ratón funciona sin descargas ni cámara. |

## Gestos y ratón

- **Mover**. Junta índice y pulgar sobre la tarjeta o arrástrala con el ratón.
- **Girar**. Sostén la pinza casi quieta un segundo y gira la muñeca. Con ratón usa Mayús mientras arrastras.
- **Ampliar**. Separa ambas pinzas o usa la rueda. Para girar con el teclado, selecciona con Tab y pulsa R.
- **Apartar**. Suelta la pinza con velocidad. Con ratón, arrastra y suelta rápido cerca del borde.
- **Reunir**. Acerca rápidamente las palmas abiertas tras separarlas o escribe «ordena».
- **Atraer**. Apunta a una tarjeta medio segundo con el índice y el pulgar separados, luego cierra el puño.

## Privacidad y parada

El servidor solo escucha en 127.0.0.1, en un puerto aleatorio. No compartas la dirección de inicio. El tablero conserva las tarjetas en memoria hasta cerrar o recargar. No hay sincronización con una nube ni guardado automático de notas, capturas o grabaciones. Los programas externos y el navegador tienen sus propias políticas.

- **Detener** o dos pulsaciones de Esc en un segundo, con el tablero activo, apagan los sensores y cancelan órdenes pendientes. Mientras el control de Windows espera F8, un Esc o 16 segundos sin confirmar cancelan la acción.
- Detener descarta la respuesta pendiente. Ollama puede terminar una inferencia ya iniciada. Deshacer una edición realizada corresponde a la aplicación de destino. Nunca pruebes un clic sobre una operación sensible.
- Para salir usa el botón de encendido. Si cierras la ventana sin salir, el servidor se apaga tras unos tres minutos sin actividad. También puedes cerrar la consola con Ctrl+C. No se crea un servicio de inicio automático.
- Los componentes de gestos se guardan localmente en `vendor/hands-0.10.14` y quedan excluidos de Git. Para retirarlos, cierra AirPilot y quita esa carpeta. Haz una copia de tus notas antes de actualizar o sustituir la carpeta del proyecto.

[Comparativa, reseñas y escenarios](docs/Referencias.md) · [Arquitectura, pruebas y límites](docs/Verificacion.md)
