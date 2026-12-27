// Guía de comandos. De acá salen los botones del editor y la sección de ayuda.
(function (root) {
  const HELP = [
    ['Formularios', 'Texto', 'Pide un dato de una línea antes de insertar.', '{formtext: name=nombre; default=Ana}', 'Pregunta corta'],
    ['Formularios', 'Párrafo', 'Campo de varias líneas.', '{formparagraph: name=detalle}', 'Respuesta larga'],
    ['Formularios', 'Menú', 'Lista para elegir una opción. Con multiple=yes, varias.', '{formmenu: name=opcion; A; B; C}', 'Lista de opciones'],
    ['Formularios', 'Casilla', 'Incluye el bloque solo si la marcás.', '{formtoggle: name=extra}texto opcional{endformtoggle}', 'Casilla'],
    ['Formularios', 'Validar', 'required=sí no deja insertar si queda vacío. format pide number, amount (monto), email, digits o digits:22 (cantidad exacta de dígitos).', '{formtext: name=cbu; required=sí; format=digits:22}'],
    ['Formularios', 'Elegir fecha', 'Muestra un calendario. Empieza en Hoy(); hoy(7) es dentro de 7 días.', '{formdate: DD/MM/YYYY; name=fecha; default=hoy()}', 'Elegir fecha'],
    ['Cálculos y lógica', 'Fórmula', 'Calcula con números o texto. Podés usar los nombres de tus campos.', '{=round(100 * 1.21, 2)}', 'Calcular'],
    ['Cálculos y lógica', 'Repetir respuesta', 'Vuelve a escribir un dato que ya pediste.', '{=nombre}', 'Repetir respuesta'],
    ['Cálculos y lógica', 'Variable', 'Guarda un resultado para usarlo después.', '{run: total = 10 * 3}{=total}'],
    ['Cálculos y lógica', 'Si', 'Muestra un texto u otro según una condición.', '{if: opcion = "A"}elegiste A{else}otra{endif}', 'Si…'],
    ['Cálculos y lógica', 'Repetir', 'Repite un bloque varias veces o recorre una lista.', '{repeat: for n in [1,2,3]}ítem {=n}\n{endrepeat}', 'Repetir'],
    ['Datos', 'Hoy', 'Fecha u hora actual. shift suma o resta (D días, W semanas, M meses).', '{time: DD/MM/YYYY; shift=+7D}', 'Fecha de hoy'],
    ['Datos', 'Portapapeles', 'Pega lo último que copiaste.', '{clipboard}', 'Portapapeles'],
    ['Datos', 'Página', 'Lee el título, la dirección, el dominio o el texto seleccionado.', '{site: title}', 'Datos de la página'],
    ['Datos', 'Tabla', 'Busca un valor en una tabla que cargaste en Datos.', '{=lookup("clientes", "id", "1", "nombre")}'],
    ['Datos', 'Importar', 'Inserta otro snippet dentro de este (usá su atajo).', '{import: /hola}', 'Otro snippet'],
    ['Cálculos y lógica', 'Bloquear', 'Muestra un aviso y no deja insertar. Usalo dentro de un {if}.', '{if: 1 > 2}{error: Falta completar un dato}{endif}', 'Bloquear'],
    ['Tablas de decisión', 'Todas las reglas', 'Recorre todas las filas que cumplen.', '{repeat: for r in decide_all("promos")}• {=r.promo}\n{endrepeat}'],
    ['Tablas de decisión', 'Primera regla', 'Toma la primera fila que cumple. Necesita campos con los nombres de las columnas.', '{run: r = decide("envios")}{=r.costo}'],
    ['Datos', 'Contador', 'Número que sube cada vez que insertás el snippet. start elige el primero y pad agrega ceros. Se reinicia en Ajustes.', '{counter: casos; start=100; pad=5}', 'Contador'],
    ['Escritura', 'Cursor', 'Deja el cursor en este punto al terminar.', '{cursor}', 'Cursor'],
    ['Escritura', 'Nota', 'Comentario para vos; no se inserta.', '{note}recordatorio{endnote}'],
    ['Web e IA', 'Traer de web', 'Lee datos de una API. path elige un campo del JSON.', '{urlload: https://api.ejemplo.com/dato; path=valor}'],
    ['Web e IA', 'Enviar a web', 'Manda datos a una dirección al insertar.', '{urlsend: https://ejemplo.com/hook; body=texto}'],
    ['Web e IA', 'IA', 'Genera texto con tu clave de API (se cobra por uso).', '{ai: Resumí en una línea: {clipboard}}', 'Pedir a la IA'],
    ['Automatización', 'Tecla', 'Simula una tecla, por ejemplo tab para pasar de campo.', '{key: tab}', 'Apretar tecla'],
    ['Automatización', 'Clic', 'Hace clic en un elemento de la página (selector CSS).', '{click: selector=#enviar}', 'Hacer clic'],
    ['Automatización', 'Esperar', 'Pausa antes de seguir (máximo 30 s).', '{wait: 1s}', 'Esperar'],
  ].map(([group, label, desc, code, block]) => ({ group, label, desc, code, block }));
  if (typeof module !== 'undefined') module.exports = HELP; else root.HELP = HELP;
})(globalThis);
