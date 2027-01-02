# Changelog

Cada PR agrega una línea en "Sin publicar". Al publicar una versión, esas líneas pasan a una sección con su número.

## Sin publicar
- Corregido: en un email nuevo de Gmail, el atajo y el buscador insertaban solo el cuerpo; ahora completan también Para, CC y Asunto, aunque el cursor esté en uno de esos campos.
- El ✉ del buscador es un botón **✉ Email**; si ya estás en Gmail, abre el email en la misma pestaña. Sin un campo donde insertar, tocar el nombre de un snippet con Para, CC o Asunto también abre el email.
- Para, CC y Asunto en cada snippet, y ✉ en el buscador de la barra para abrir el email completo en Gmail (sin enviarlo). Las plantillas de email traen asunto.
- Plantillas de email: un botón en la Guía agrega la carpeta "Emails" con seis mensajes editables (primer contacto, seguimiento, reunión, presupuesto, cobro y agradecimiento). No toca tus snippets y saltea las que choquen con un atajo tuyo.
- Pantalla de snippets rediseñada: columnas planas con el editor al centro; Nuevo arriba de la lista; el nombre como título; Editar/Vista previa, Probar, Guardar y un menú ⋯ con Compartir y Eliminar; barra de formato en una línea con "Más formato"; comandos y etiquetas con un punto de color en lugar de emojis; sin degradados. El buscador de la barra sigue el mismo estilo.
- Corregido: el doble clic sobre el nombre de una carpeta no la renombraba (la plegaba).
- `ui-test.js`: prueba en Chrome que la pantalla conserve sus 62 funciones, en tema oscuro y claro.
- Cada release de GitHub lleva adjunto `arbsnip-<versión>.zip`, armado solo al publicarlo.

## 2.3.0 (2026-12-27)
- Sugerencias también para atajos que empiezan con letra (`osee`): desde 2 letras, sin distinguir mayúsculas, y solo si algún atajo empieza así.
- Carpetas por sitio (🌐 en la carpeta): en esos sitios sus snippets aparecen primero en el buscador y en las sugerencias.
- Historial: el buscador de la barra muestra los últimos insertados con sus datos y los reinserta con un clic. Se apaga y se borra en Ajustes.
- Validación en preguntas: `required=sí` y `format=` (número, monto, email, solo números o una cantidad exacta de dígitos). El formulario avisa y no deja insertar.
- Comando `{counter}`: número que sube con cada inserción, con inicio y ceros adelante. Se ve y se reinicia en Ajustes.
- Corregido: al poner un enlace sobre texto seleccionado, el texto se borraba y quedaba solo la dirección.
- Sonido suave al insertar un snippet: una hoja que se apoya (roce de papel y golpecito), corto y a volumen bajo. Si insertás varios seguidos suena como mucho una vez cada 2 segundos. Se apaga en Ajustes › Efectos al insertar.
- Las carpetas de la lista se pliegan y despliegan (▾/▸ o clic en el nombre); plegadas muestran cuántos snippets tienen y se recuerdan. Al buscar se abren solas.
- Las columnas del editor (lista, editor, comandos) cambian de ancho arrastrando el separador o con las flechas; se recuerda, y doble clic vuelve al ancho original.
- Editor nuevo: nombre, atajo con ▶ Probar y carpeta arriba; ✏️ Editar / 👁 Vista previa; comandos en un panel a la derecha con buscador; Compartir y Eliminar abajo del panel.
- Barra de formato completa (negrita, cursiva, subrayado, tachado, enlace, imagen, colores, resaltado, alineación, fuente, tamaño, listas, subíndice, superíndice, quitar y copiar formato), tablas, emojis, ✨ Escribir con IA y buscar y reemplazar (Ctrl+F).
- Los snippets con formato se guardan como HTML y se limpian (sin scripts ni eventos) antes de mostrarlos o insertarlos. Los del formato viejo (`**negrita**`) se pasan a HTML al editarlos.
- "Fecha de hoy" abre un menú de formatos con un ejemplo de hoy.
- Compartir un snippet: lo descarga y lo copia en el formato de Importar.
- Copia de seguridad automática (opcional, en Ajustes): una vez por día guarda un archivo en Descargas › Arbsnip, solo si hubo cambios.
- Sitios en pausa: Arbsnip no expande atajos ahí. Se pausa el sitio actual desde el botón de la barra o se edita la lista en Ajustes.
- Las sugerencias funcionan con atajos que empiezan con cualquier símbolo (`;firma`, `#dir`), no solo `/`.
- Tema claro u oscuro a mano, además de "como el sistema".
- Compatible con Firefox 140 o más nuevo (instalación en el README). En Firefox, Arbsnip pide el permiso para funcionar en las páginas la primera vez.
- Las tablas de Datos se editan en una grilla (agregar y borrar filas y columnas) y las tablas de decisión tienen un probador: completás los valores y ves qué filas cumplen y qué devuelve `decide()`. El CSV sigue disponible.
- Si no hay un campo donde insertar, o la página bloquea extensiones, el buscador copia el snippet al portapapeles (los campos del formulario quedan con su valor inicial).
- Soporte para Google Docs: el texto se inserta "pegando", y el formulario y las sugerencias aparecen sobre el documento. Las teclas simuladas (`{key: ...}`) llevan el código numérico que esperan Docs y otros editores.
- Funciona en campos de email y en editores que no muestran lo que escribís: Arbsnip recuerda las teclas para detectar el atajo y lo borra con Retroceso.
- Funciona en editores dentro de marcos en blanco (iframes `about:blank`), que usan muchos editores de texto enriquecido.
- La carpeta de la extensión pasa de `atajo` a `arbsnip`, y el README usa el nombre nuevo. Si tenías la versión anterior instalada, exportá tus snippets antes de cargar la carpeta nueva.

## 2.2.0
- La app pasa a llamarse Arbsnip (antes Atajo), con logo "A".
- `hoy()` / `hoy(N)` en fórmulas y como valor inicial de campos de fecha.

## 2.1.0
- "+ Nuevo" en la barra del editor; Exportar/Importar pasan a Ajustes.
- Guía reescrita para los modos Visual y Código.
- Corregido el botón de probar animación en Ajustes.

## 2.0.0
- Editor visual por defecto, con bloques y opciones en lenguaje simple. El modo código sigue disponible.

## 1.6.0
- Vista interactiva: los campos se completan dentro del texto.
- `{error: ...}` bloquea la inserción; Enter inserta.

## 1.5.0
- Los snippets se arrastran de una carpeta a otra.

## 1.4.0
- Carpetas renombrables y ordenables.

## 1.3.0
- Clic derecho para guardar texto seleccionado como snippet.
- Sugerencias al escribir `/`; botón Probar en el editor.
- Corregido `{key: tab}` en editores enriquecidos.

## 1.2.2
- El formulario de inserción sigue el modo oscuro del sistema.

## 1.2.1
- Corregidos: formulario que no se cerraba con Escape, atajo que quedaba seleccionado al cancelar y atajos trabados si la web borraba el formulario.

## 1.2.0
- Tablas de decisión (`decide`, `decide_all`).
- Resaltado de sintaxis en el editor y la guía.

## 1.1.0
- Confeti y aviso animado al insertar.
- Interfaz rediseñada con pestañas e iconos; pestaña Guía.
