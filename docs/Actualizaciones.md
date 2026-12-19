# Actualizaciones de AirPilot para Windows

La aplicación de escritorio se distribuye desde el [repositorio público de AirPilot](https://github.com/FrankieBot/AirPilot-Windows-10-11/releases). La primera instalación y el salto desde versiones anteriores a 2.1.0 son manuales. Una copia descargada que nunca se instala o ejecuta no puede actualizarse.

## Controles del usuario

En el selector de modo, **Actualizar automáticamente al cerrar** está activado inicialmente. La casilla permite cancelar una instalación pendiente y conservar la decisión entre sesiones. **Buscar ahora** comprueba la versión sin cerrar un trabajo en curso. Una actualización verificada se aplica al salir normalmente. Vuelve a abrir AirPilot para ver la versión activa. Si cierras durante la descarga, el siguiente inicio permite reintentar.

La consulta se hace al arrancar, también en los modos directos, y cada seis horas. Ante problemas de red, límites del servicio o un archivo inválido se conserva la instalación previa. Las descargas completas se verifican de nuevo antes de usarlas.

## Confianza y privacidad

- El actualizador usa HTTPS y la API pública de GitHub sin token. No recibe direcciones arbitrarias desde el modelo ni desde la interfaz. Se comprueban el repositorio, la etiqueta estable, el estado inmutable, el nombre exacto, el tamaño y la huella SHA-256 del archivo. Se excluyen borradores, versiones preliminares y retrocesos.
- GitHub recibe los datos normales de la conexión, incluida la dirección IP. El actualizador no envía credenciales, capturas, conversaciones, inventarios ni rutas locales. El funcionamiento de Live es distinto. Cuando inicias una tarea de Live, las imágenes de pantalla llegan al proveedor de IA elegido y las acciones pueden ejecutarse sin una segunda confirmación. Cierra contenido sensible antes de iniciar una tarea.
- La confianza depende de GitHub y del control de publicación del repositorio. La huella detecta alteraciones del archivo y no sustituye la firma del editor en Windows. Esta edición se distribuye sin firma Authenticode. Si Windows bloquea el archivo, mantén las protecciones y consulta al administrador.

## Publicación por el mantenedor

1. Revisa el código y la procedencia de dependencias. Actualiza la versión en los dos manifiestos de npm y las notas. Conserva el identificador de aplicación y NSIS por usuario.
2. Ejecuta las pruebas de Python y Node, verifica ambas modalidades y valida la migración con datos sintéticos. El repositorio no debe contener claves, archivos de sesión, rutas personales ni componentes de terceros sin autorización.
3. Con autorización de publicación, una rama de entrega con formato `release/vX.Y.Z` debe apuntar al commit revisado. El flujo de GitHub Actions exige que la versión coincida. El trabajo de compilación tiene acceso de lectura. Solo el trabajo de publicación tiene permiso de escritura y recibe exclusivamente el instalador y su suma. Un pull request no activa la publicación.
4. Comprueba en GitHub que la entrega sea estable e inmutable y que el digest del instalador coincida. Un cambio en otra aplicación nunca justifica por sí solo una publicación.

## Recuperación

Si existe una regresión, desactiva las actualizaciones en el selector, cierra AirPilot y recupera un instalador anterior verificado desde Releases. Conserva una copia privada de las preferencias antes de cambiar de versión. Para corregir la distribución automática publica una versión superior corregida. No sustituyas archivos de una entrega existente.
