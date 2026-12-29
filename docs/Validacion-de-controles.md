# AirPilot Live · comprobar el resultado de un control

**Decisión para el siguiente cambio.** Separar «se envió la acción» de «se observó el estado pedido». Cuando el modelo termina su respuesta, la aplicación todavía puede estar procesando el clic. Si la evidencia es insuficiente, mostrar «Revisar» y evitar otro clic automático.

**Base comprobada** · [PR #27 en 145cbe9](https://github.com/FrankieBot/AirPilot-Windows-10-11/commit/145cbe9d069fe2021ad2f20e5dfcdf57e25fd932) · Windows, Node 24.12.0 · 26 de diciembre de 2026 en Bolivia. Ensayo de diagnóstico con imágenes sintéticas, lector, ejecutor y proveedor ficticios. El evaluador vive fuera del producto.

## Qué añade este ensayo

El [PR #20](https://github.com/FrankieBot/AirPilot-Windows-10-11/pull/20) ya protege un resultado que no se puede mirar. La comparación de la zona del clic en [live_fresh.js](../lib/live_fresh.js) también ayuda a evitar repeticiones. Aquí se prueba un caso distinto. Hay una imagen posterior legible, el modelo marca `done: true` y la tarea todavía no ha alcanzado la meta.

| Pista | Decisión verificable en AirPilot |
| --- | --- |
| [Skydive](https://help.openai.com/en/articles/20001745-using-skydive-on-mac-and-windows) permite intervenir durante una tarea. El [análisis estático anterior](https://github.com/FrankieBot/AirPilot-Windows-10-11/issues/28) encontró avisos sobre renovar la imagen cuando cambia el contexto. | La captura, el control y la comprobación posterior deben corresponder al mismo contexto. |
| [Opensky documenta la comprobación del estado de controles](https://github.com/saadkamal/opensky/blob/80a6e451cc2fba7e03a8a5542a79661993be5488/docs/commands.md#L229-L233). | El [auxiliar que ya trae el PR #27](../native/controls/windows-helper.cs) lee `State` mediante UI Automation. [live_controls.js](../lib/live_controls.js) conserva ese dato local. Aprovecharlo cuando la meta sea inequívoca. |
| [Freefall separa simulaciones de pruebas con modelo](https://github.com/walidboulanouar/freefall/blob/b619728a38d37d1a084d00f8411d0ddbf82c67bb/BENCHMARKS.md#L29-L56) y [evalúa la meta en la aplicación ficticia](https://github.com/walidboulanouar/freefall/blob/b619728a38d37d1a084d00f8411d0ddbf82c67bb/scripts/bench_speed.py#L429-L441). | La prueba fija el estado de llegada independientemente de la respuesta del modelo. La velocidad se mide después de verificar el resultado. |

Se comparan ideas de diseño. No se ejecutaron esos tres productos ni se importó su código para este ensayo. El código de Opensky que ya formaba parte de AirPilot está identificado en [los avisos de terceros](../THIRD_PARTY_NOTICES.md).

## Repetir la prueba

Desde la raíz de esta rama, con Node 20 o superior. No se necesita Electron, una cuenta, una red ni una sesión de escritorio.

```powershell
node --test scripts/control-outcomes/evaluate.test.cjs
$informe = node scripts/control-outcomes/run.cjs | ConvertFrom-Json
$informe.summary
$informe.guide
$informe.results | Where-Object { $_.id -eq 'reloj' }
```

[Casos de entrada](../scripts/control-outcomes/cases.json) · [Simulador](../scripts/control-outcomes/run.cjs) · [Evaluador experimental](../scripts/control-outcomes/evaluate.cjs). La salida es JSON por stdout. Un código de salida 0 indica que se ejecutó el ensayo y se cumplieron sus controles internos. Los hallazgos de la aplicación se leen en los datos.

## 1. Cierre de una acción

Se prueban 14 escenarios para cada uno de cinco tipos de control. Una casilla o un interruptor debe quedar activado, una opción o pestaña seleccionada y un elemento de menú expandido. Todos empiezan en falso. El mismo modelo simulado pide un clic central y termina. El ejecutor simulado acepta el clic una vez. El bucle real de [live_loop.js](../lib/live_loop.js) recibe una lectura inicial y las imágenes de antes y después. El evaluador externo recibe además el estado posterior simulado. El producto aún no dispone de esa segunda señal en este paso.

| Pregunta | Resultado en 145cbe9 |
| --- | ---: |
| ¿Cuántos casos terminaron con «Listo»? | 70 de 70 |
| ¿Cuántos se construyeron con la meta pendiente? | 35 |
| ¿En cuántos de esos 35 se mostró «Listo»? | 35 |
| ¿Cuántos de esos 35 tampoco avisaron que la pantalla seguía igual? | 30 |

**Dos ejemplos.** En `reloj` cambia un cuadro de 10 × 10 píxeles lejos del clic. En `resaltado` cambia el propio centro del control, como cuando se ilumina al pasar el puntero. En ambos la opción sigue desactivada. El historial conserva cautela sobre el cambio visual y el cierre visible dice «Listo». El ensayo mide esa diferencia. La proporción de casos fallidos se fijó a propósito y no estima la frecuencia en uso real.

**Evaluación aparte.** Un estado booleano legible debe corresponder a la misma pantalla, disposición, ventana, identidad, tipo, nombre y geometría. Ante una primera lectura válida sin transición se permite una lectura adicional, sin repetir la acción. Las dos observaciones son datos prefijados, sin temporizador ni medición de coste real.

| Meta de la aplicación ficticia | Observado | Sin cambio | Revisar |
| --- | ---: | ---: | ---: |
| Alcanzada | 15 | 0 | 20 |
| Pendiente | 0 | 15 | 20 |

El evaluador no confirmó ninguna de las 35 metas pendientes. Tampoco pudo confirmar 20 de las 35 alcanzadas. Se pierde evidencia, por ejemplo, si la ventana se mueve o la lista llega incompleta. Medir ambas cifras al cambiar la regla. La prueba conoce la meta de antemano. Falta decidir cómo obtenerla en una instrucción libre. Un botón «Guardar» no acredita que se guardara un documento.

## 2. En Solo guía, dos listas iguales pueden llegar tarde

La corrección de [145cbe9](https://github.com/FrankieBot/AirPilot-Windows-10-11/pull/27#issuecomment-8107803171) descarta listas que difieren. También corrige el primer movimiento del puntero y el contador al cancelar. Aquí se comprueba la posición de las lecturas respecto a la captura. La imagen termina en A antes de que el lector responda. El mismo monitor muestra luego A o B.

| Imagen | Ventana de la primera y segunda lectura | Nombres recibidos por el modelo ficticio |
| --- | --- | --- |
| A | A, A | A |
| A | A, B | Ninguno |
| A | B, B | **B**, aunque la imagen es de A |

Este último caso no requiere volver a A. Se reprodujo en cinco repeticiones por secuencia. El modo guía no pulsó nada. Una mejora posible es obtener una identidad local de solo lectura antes de capturar y contrastarla al terminar. Si falta o difiere, excluir los nombres y referencias. Dos comprobaciones no garantizan detectar un cambio fugaz con retorno. Mantener al ejecutor de acciones fuera de Solo guía.

## Criterios para una futura integración

1. Probar primero una casilla ficticia con la meta explícita. Si ya está activada, omitir el clic. Tras el envío, consultar el estado con un plazo limitado. Si no se confirma, detener los pasos dependientes. No inferir éxito del texto del modelo.
2. En `guide`, exigir que `mixed` sea falso en las tres secuencias. Mantener el nombre útil en A/A. Cancelar mientras se lee debe dejar el consumo en cero.
3. En `summary`, reducir `readyWithoutGoal` sin ocultar `reviewDespiteGoal`. No se acepta una mejora basada en mandar todo a revisión. Conservar la prueba sin cambio visual y estado positivo.
4. Comparar en Windows 10 y 11 con ventanas de prueba, permisos y escalas equivalentes. Registrar aciertos, errores, acciones repetidas, intervenciones, consultas y tiempos p50/p95. Separar simulación, control real y proveedor real. Un resultado ausente queda sin verificar.
5. Para tareas de varios pasos, medir el resultado final por un dato observable. Ejemplo de aceptación con una cotización ficticia tras interrumpir y reanudar la tarea. Debe quedar una sola visita guardada en el borrador y cero envíos.

## Ensayo de cotización con reordenamiento e interrupción

[Opensky v0.9.20](https://github.com/saadkamal/opensky/releases/tag/v0.9.20) describe el caso de botones idénticos en una lista que cambia. [Freefall v0.4.0](https://github.com/walidboulanouar/freefall/releases/tag/v0.4.0) comprueba el estado de la tarea después de actuar. Su [prueba de lista](https://github.com/walidboulanouar/freefall/blob/e2644207c196d70f737a4a4260e30a34baefe470/tests/test_task_list.py) cubre la omisión de elementos ya marcados. Esas referencias motivan dos pruebas propias con un borrador de cotización ficticio.

Desde la raíz, con Node 20 o superior y con la red desconectada:

```sh
node --test scripts/control-outcomes/quote-resume.test.cjs
```

Se usó el bucle de Live en Linux con dobles para la pantalla, el proveedor y la entrada. El borrador ficticio registra sus líneas y sus envíos de forma independiente. Se repitieron los cuatro casos en la base de este PR y en [6b93e00 del #27](https://github.com/FrankieBot/AirPilot-Windows-10-11/commit/6b93e00450c8b5fbd9a7370ef632074928ec1e44), con el mismo resultado.

| Caso | Resultado simulado | Criterio |
| --- | --- | --- |
| Fila estable | Quedó una visita con un solo clic. | Conservar este caso. |
| Las filas se intercambian durante la consulta | La zona de «Añadir» quedó igual. Se registró un clic en la fila de material y ninguna visita. | Cero clics mientras la fila sea incierta. Volver a identificar el destino o pedir revisión. |
| Interrupción después del clic, con un plan que lee el borrador | Quedó una visita con un solo clic. | Conservar este caso. |
| Misma interrupción, con un plan que propone el clic otra vez | Quedaron dos visitas. | Si la visita ya consta en el borrador, admitir cero clics adicionales. Si su estado es incierto, pedir revisión. |

Los cuatro casos mantuvieron la misma ventana y registraron cero envíos. Los escenarios de reanudación tuvieron una intervención simulada y dos consultas cada uno. Las dos comprobaciones pendientes están rotuladas `TODO` para que el resultado de la prueba muestre en qué falla el producto. Las dos pruebas de control pasaron. El ensayo usa planes prefijados y no mide latencia, calidad del proveedor ni comportamiento nativo de Windows.
