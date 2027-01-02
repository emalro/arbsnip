# Arbsnip

Expansor de texto para Chrome, Edge, Brave, otros navegadores Chromium y Firefox. Sin cuenta y sin límites.

## Instalar
1. Bajá `arbsnip-<versión>.zip` del último [release](../../releases/latest) y descomprimilo (o cloná este repo).
2. Abrí `chrome://extensions` y activá **Modo de desarrollador**.
3. **Cargar descomprimida** y elegí la carpeta `arbsnip`.
4. Recargá las pestañas que ya estaban abiertas. Probá `/hola` en cualquier campo de texto.

### Firefox (140 o más nuevo)
1. Abrí `about:debugging#/runtime/this-firefox` y tocá **Cargar complemento temporal**.
2. Elegí `arbsnip/manifest.json`.
3. En la página de Arbsnip que se abre, tocá **Permitir en todas las páginas** (Firefox no lo da solo).

Un complemento temporal se borra al cerrar Firefox. Para que quede instalado, hay que firmarlo en [addons.mozilla.org](https://addons.mozilla.org/developers/) (puede ser sin publicarlo). Antes de cerrar Firefox, exportá tus snippets desde Ajustes.

`Alt+Shift+S` abre el buscador de snippets.

## Comandos
| Comando | Ejemplo |
|---|---|
| Formularios | `{formtext: name=x; default=Ana}` `{formparagraph}` `{formmenu: A; B; C; multiple=yes}` `{formdate: DD/MM/YYYY}` |
| Bloque opcional | `{formtoggle: name=extra}...{endformtoggle}` |
| Fórmulas | `{=round(precio * 1.21, 2)}` `{run: t = a + b}` `` {=`nombre con espacios`} `` |
| Lógica | `{if: x > 3}...{elseif: x = 1}...{else}...{endif}` |
| Repetición | `{repeat: 3}...{endrepeat}` `{repeat: for x in [1,2]}{=x}{endrepeat}` |
| Fecha y hora | `{time: DD/MM/YYYY HH:mm; shift=+1W -2D}` (texto literal entre corchetes: `D [de] MMMM`) |
| Contexto | `{clipboard}` `{cursor}` `{site: title}` `{site: text; selector=h1}` `{import: /firma}` |
| Web | `{urlload: https://...; path=a.b; name=var}` `{urlsend: https://...; body=...}` |
| IA | `{ai: instrucción}` (requiere tu clave de API, en Ajustes) |
| Automatización | `{key: tab}` `{key: enter}` `{click: selector=#id}` `{wait: 2s}` |
| Tablas | `{=lookup("tabla", "col", valor, "otra")}` `{repeat: for f in table("tabla")}` |

## Tablas de decisión
En Datos, cada fila es una regla; las columnas `=x` son resultados y las demás condiciones. `decide_all("tabla")` devuelve todas las filas que cumplen y `decide("tabla")` la primera. Celdas: `AR`, `UY|CL`, `!=AR`, `>=10`, `10..20`, `*`. La pestaña Guía tiene un ejemplo para cargar.

Funciones: upper, lower, proper, trim, len, substring, replace, split, join, contains, startswith, endswith, round, floor, ceil, abs, min, max, sum, count, number, seq, random, if.

Para una llave literal: `\{`.

## Límites
- No funciona en páginas `chrome://` ni en la Chrome Web Store. En Google Docs funciona "pegando" el texto (soporte nuevo, puede fallar si Google cambia el editor).
- Donde no hay campo o el navegador bloquea extensiones, el buscador (`Alt+Shift+S`) copia el snippet al portapapeles.
- Sin sincronización en la nube ni equipos: se comparte con Exportar/Importar.
- Algunos sitios ignoran las teclas simuladas. Tab y Enter están emulados.
- La sintaxis se parece a la de Text Blaze pero no es 100% compatible, y no importa sus archivos.

Los efectos al insertar se apagan en Ajustes. La pestaña **Guía** explica cada función.

Para actualizar: reemplazá el contenido de la carpeta instalada, tocá el botón de recargar en `chrome://extensions` y recargá las pestañas. No elimines la extensión, porque se borran tus snippets.

- **Guardar selección:** seleccioná texto en una web, clic derecho, **Guardar en Arbsnip**.
- **Atajos:** pueden ser cualquier texto (`/firma`, `;firma`, `xfirma`).
- **Sugerencias:** al empezar a escribir un atajo aparece la lista: con un símbolo (`/`, `;`, `#`…) desde el primer carácter, y con letra (`osee`) desde el segundo, solo si algún atajo empieza así; `Tab` inserta, las flechas eligen y `Esc` la cierra. Se apaga en Ajustes.
- **Carpetas por sitio:** el botón 🌐 de una carpeta elige sitios (ej.: `crm.empresa.com`). Ahí sus snippets aparecen primero en el buscador y en las sugerencias.
- **Plantillas de email:** en Guía, **Cargar plantillas de email** agrega la carpeta Emails: `/primer`, `/insistir`, `/reunion`, `/cotizar`, `/cobro` y `/gracias`. Con el atajo se completa el cuerpo.
- **Email en Gmail:** en el editor, **Email** guarda Para, CC y Asunto de cada snippet (aceptan comandos, como `{=factura}`). En un email nuevo de Gmail, el atajo o el buscador completan todo, esté el cursor en Para, CC, Asunto o el cuerpo; en una respuesta, solo el cuerpo. El botón **✉ Email** del buscador abre un email nuevo ya completo: en la misma pestaña si estás en Gmail, si no en otra (ahí el cuerpo va sin formato, sin acciones, y usa la cuenta de Google principal). Nunca lo envía. Las direcciones viajan al exportar o compartir el snippet.
- **Historial:** el buscador de la barra muestra los últimos insertados con lo que completaste; un clic los vuelve a insertar con esos datos. Se apaga o borra en Ajustes.
- **Validar campos:** `required=sí` y `format=number|amount|email|digits|digits:22` en una pregunta. Si no cumple, el formulario avisa y no deja insertar.
- **Contador:** `{counter: casos; pad=4}` inserta 0001, 0002… Sube solo al insertar de verdad y se reinicia en Ajustes.
- **Sitios en pausa:** el botón de la barra pausa Arbsnip en el sitio actual; la lista se edita en Ajustes.
- **Copia automática:** opcional, en Ajustes. Guarda un archivo por día en Descargas › Arbsnip, solo si hubo cambios. Pide permiso de descargas al activarla.
- **Tema:** claro, oscuro o como el sistema, en Ajustes.
- **Probar:** el botón del editor inserta el snippet en el campo de prueba sin guardarlo.

- **Carpetas:** ✎ o doble clic para renombrar; arrastralas (o `Alt`+`↑`/`↓`) para ordenarlas. Arrastrá un snippet a otra carpeta para moverlo.

- **Vista interactiva:** los campos se completan dentro del texto, en el editor y en el formulario; las fórmulas se recalculan al escribir. `{error: mensaje}` bloquea la inserción.

## Editor visual
**Nuevo** está arriba de la lista. En el editor, el nombre es el título; abajo van el atajo y la carpeta. A la derecha: **Editar / Vista previa**, **Probar**, **Guardar** y **⋯** (Compartir y Eliminar).

- **Barra de formato:** negrita, cursiva, subrayado, tachado, enlace, imagen, color, resaltado, alineación, fuente, tamaño, listas, subíndice y superíndice, quitar formato, copiar formato, tabla, emojis, **✨ Escribir con IA** y **🔎 buscar y reemplazar**. Un snippet con formato se guarda como HTML (limpio de scripts) y se inserta sin formato en campos de texto simple.
- **Comandos:** en el panel de la derecha, con buscador. Clic o arrastrar: aparecen como etiquetas dentro del texto; tocá una para cambiar sus opciones. **Fecha de hoy** abre la lista de formatos con un ejemplo de hoy.
- **Compartir** (en ⋯): descarga el snippet y lo copia; quien lo recibe lo carga en Ajustes › Importar.
- La barra muestra lo más usado; **Más formato** abre el resto. **Código** muestra la sintaxis; los dos modos editan el mismo snippet.

Pruebas: `node arbsnip/test.js`. En Chrome real: `npm i -D playwright && CHROME=/ruta/a/chrome node e2e.js`, y `node ui-test.js dark` (o `light`) para revisar que la pantalla conserve todas sus funciones.

Cada PR tiene que anotar su cambio en [CHANGELOG.md](CHANGELOG.md).
