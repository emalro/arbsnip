// Plantillas de email que carga el botón de la Guía.
(function (root) {
  const EMAILS = [
    ['Primer contacto', '/primer', '{=motivo}', 'Hola {formtext: name=nombre; required=sí}:\n\nTe escribo de {formtext: name=empresa; required=sí} por {formtext: name=motivo; required=sí}.\n\n¿Te interesa que te cuente más? Si preferís, coordinamos una llamada corta.\n\nSaludos,\n{cursor}'],
    ['Seguimiento sin respuesta', '/insistir', 'Seguimiento: {=tema}', 'Hola {formtext: name=nombre; required=sí}:\n\nTe escribo de nuevo por {formtext: name=tema; required=sí}. ¿Pudiste verlo?\n\nSi necesitás más información, avisame y te la paso.\n\nSaludos,\n{cursor}'],
    ['Propuesta de reunión', '/reunion', 'Propuesta de reunión', 'Hola {formtext: name=nombre; required=sí}:\n\n¿Podés reunirte el {formdate: dddd D [de] MMMM; name=fecha; default=hoy(1)} a las {formtext: name=hora; default=10:00; required=sí}? {formmenu: name=modalidad; Por videollamada; Por teléfono; En persona}.\n\nSi no te queda bien, pasame un par de horarios que te sirvan.\n\nSaludos,\n{cursor}'],
    ['Envío de presupuesto', '/cotizar', 'Presupuesto', 'Hola {formtext: name=nombre; required=sí}:\n\nTe paso el presupuesto: el total es de ${formtext: name=monto; required=sí; format=amount}. Es válido hasta el {formdate: DD/MM/YYYY; name=validez; default=hoy(15)}.\n\nSi tenés dudas o querés ajustar algo, respondeme este email.\n\nSaludos,\n{cursor}'],
    ['Recordatorio de pago', '/cobro', 'Recordatorio de pago: factura {=factura}', 'Hola {formtext: name=nombre; required=sí}:\n\nTe recuerdo que la factura {formtext: name=factura; required=sí}, por ${formtext: name=monto; required=sí; format=amount}, tiene fecha de vencimiento el {formdate: DD/MM/YYYY; name=vencimiento}.\n\nSi ya la pagaste, no hace falta que hagas nada.\n\nSaludos,\n{cursor}'],
    ['Agradecimiento', '/gracias', 'Gracias', 'Hola {formtext: name=nombre; required=sí}:\n\nMuchas gracias por {formtext: name=motivo; required=sí}.\n\nCualquier cosa que necesites, escribime.\n\nSaludos,\n{cursor}'],
  ].map(([name, shortcut, subject, body]) => ({ name, shortcut, folder: 'Emails', body, rich: false, to: '', cc: '', subject }));
  if (typeof module !== 'undefined') module.exports = EMAILS; else root.EMAILS = EMAILS;
})(globalThis);
