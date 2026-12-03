// =============================================
//  3C CONSTRUCCIONES — Formulario
//  Envía el lead (Laravel + Airtable, vía la función del sitio) + abre WhatsApp
// =============================================

const WHATSAPP_NUMBER = '5493516871817'; // +54 9 3516 87-1817 (sin +, sin espacios)

// Función de nuestro propio dominio (sin CORS). En Cloudflare la atiende src/worker.js,
// que reenvía el lead a Laravel y a Airtable del lado del servidor.
const LEAD_ENDPOINT = '/.netlify/functions/enviar-lead';

// --- Envío del lead (no bloquea el flujo) ---
function crearLead(datos) {
  const payload = {
    nombre: datos.nombre,
    telefono: datos.telefono,
    email: datos.email,
    zona: datos.zona,
    metros: datos.metros,
    tipoProyecto: datos.tipoProyecto,                            // "Casa nueva" | "Ampliación" | "Reforma"
    plazo: datos.plazo || undefined,                             // "Lo antes posible" | "En los próximos 3 meses" | "En los próximos 6 meses" | "Todavía estoy evaluando"
    tieneProyectoArquitectonico: datos.tieneProyecto,            // true / false
    tieneTerrenoPropio: datos.tieneTerreno,                      // true / false
    tieneFinanciamientoEnCurso: datos.tieneFinanciamiento,       // true / false
    notas: datos.notas || ''
  };

  fetch(LEAD_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).catch(function (error) {
    console.error('Error enviando lead:', error);
    // El flujo de WhatsApp sigue igual aunque esto falle
  });
}

// --- Validación por campo ---
const REGLAS = {
  nombre: function (v) { return v ? '' : 'Escribí tu nombre.'; },
  telefono: function (v) {
    if (!v) return 'Escribí un teléfono para que te podamos responder.';
    if (v.replace(/\D/g, '').length < 8) return 'El teléfono parece incompleto. Revisá que tenga la característica.';
    return '';
  },
  email: function (v) {
    if (!v) return 'Escribí tu email.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Revisá el email: le falta algo.';
    return '';
  },
  tipoProyecto: function (v) { return v ? '' : 'Elegí el tipo de proyecto.'; }
};

function valorDe(id) {
  return document.getElementById(id).value.trim();
}

function mostrarError(id, mensaje) {
  const campo = document.getElementById(id);
  const error = document.getElementById('err-' + id);
  if (mensaje) {
    error.textContent = mensaje;
    error.hidden = false;
    campo.setAttribute('aria-invalid', 'true');
  } else {
    error.textContent = '';
    error.hidden = true;
    campo.removeAttribute('aria-invalid');
  }
}

function validar(id) {
  const mensaje = REGLAS[id](valorDe(id));
  mostrarError(id, mensaje);
  return !mensaje;
}

// Valida una lista de campos y lleva el foco al primero con error
function validarCampos(ids) {
  let primero = null;
  ids.forEach(function (id) {
    if (!validar(id) && !primero) primero = id;
  });
  if (primero) document.getElementById(primero).focus();
  return !primero;
}

// El error aparece al salir del campo, y se corrige mientras se escribe
Object.keys(REGLAS).forEach(function (id) {
  const campo = document.getElementById(id);
  campo.addEventListener('blur', function () {
    if (campo.value.trim() || campo.getAttribute('aria-invalid')) validar(id);
  });
  campo.addEventListener('input', function () {
    if (campo.getAttribute('aria-invalid')) validar(id);
  });
  campo.addEventListener('change', function () {
    if (campo.getAttribute('aria-invalid')) validar(id);
  });
});

// --- Pasos del formulario ---
const paso1 = document.getElementById('paso-1');
const paso2 = document.getElementById('paso-2');
const pasoLabel = document.getElementById('paso-label');

function irAlPaso(n) {
  paso1.hidden = n !== 1;
  paso2.hidden = n !== 2;
  pasoLabel.textContent = 'Paso ' + n + ' de 2';
  document.getElementById('contacto').scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById(n === 1 ? 'nombre' : 'email').focus({ preventScroll: true });
}

document.getElementById('btn-seguir').addEventListener('click', function () {
  if (validarCampos(['nombre', 'telefono'])) irAlPaso(2);
});

document.getElementById('btn-volver').addEventListener('click', function () {
  irAlPaso(1);
});

// Enter en el paso 1 avanza en lugar de enviar
paso1.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
    e.preventDefault();
    document.getElementById('btn-seguir').click();
  }
});

// --- Submit del formulario ---
document.getElementById('contactForm').addEventListener('submit', function (e) {
  e.preventDefault();

  // Si alguien envía desde el paso 1, primero pasa al paso 2
  if (!paso1.hidden) {
    document.getElementById('btn-seguir').click();
    return;
  }

  // Validación
  if (!validarCampos(['nombre', 'telefono'])) { irAlPaso(1); return; }
  if (!validarCampos(['email', 'tipoProyecto'])) return;

  // Recolección de datos
  const datos = {
    nombre:              valorDe('nombre'),
    telefono:            valorDe('telefono'),
    email:               valorDe('email'),
    zona:                valorDe('zona'),
    metros:              valorDe('metros'),
    tipoProyecto:        document.getElementById('tipoProyecto').value,
    plazo:               document.getElementById('plazo').value,
    tieneTerreno:        document.getElementById('tieneTerreno').checked,
    tieneProyecto:       document.getElementById('tieneProyecto').checked,
    tieneFinanciamiento: document.getElementById('tieneFinanciamiento').checked,
    notas:               valorDe('notas')
  };

  // PASO 1 — Enviar lead (dispara y sigue, no espera respuesta)
  crearLead(datos);

  // Avisa a GTM que se envió un lead válido (sirve para Google Analytics u otras etiquetas)
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: 'lead_enviado' });
  // Meta: evento Lead directo, solo con el formulario validado. No crear además una etiqueta Lead en GTM (contaría doble).
  if (typeof fbq === 'function') fbq('track', 'Lead');

  // PASO 2 — Armar mensaje de WhatsApp
  let mensaje = `Hola, soy *${datos.nombre}*.\n\n`;
  mensaje += `- Telefono: ${datos.telefono}\n`;
  mensaje += `- Email: ${datos.email}\n`;

  if (datos.zona)         mensaje += `- Zona / localidad: ${datos.zona}\n`;
  if (datos.metros)       mensaje += `- Metros cuadrados aproximados: ${datos.metros}\n`;
  if (datos.tipoProyecto) mensaje += `- Tipo de proyecto: ${datos.tipoProyecto}\n`;
  if (datos.plazo)        mensaje += `- Plazo estimado de inicio: ${datos.plazo}\n`;

  mensaje += `- Terreno propio: ${datos.tieneTerreno ? 'Si' : 'No'}\n`;
  mensaje += `- Proyecto arquitectonico: ${datos.tieneProyecto ? 'Si' : 'No'}\n`;
  mensaje += `- Financiamiento en curso: ${datos.tieneFinanciamiento ? 'Si' : 'No'}\n`;

  if (datos.notas) mensaje += `\n- Notas: ${datos.notas}\n`;

  mensaje += `\nEstoy interesado/a en recibir más información y un presupuesto de 3C Construcciones.`;

  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensaje)}`;

  // PASO 3 — Mostrar la confirmación (con un botón por si WhatsApp no se abre solo)
  document.getElementById('ok-nombre').textContent = datos.nombre.split(' ')[0];
  document.getElementById('ok-whatsapp').href = url;
  document.getElementById('contactForm').hidden = true;
  const ok = document.getElementById('form-ok');
  ok.hidden = false;
  ok.scrollIntoView({ block: 'center' });
  ok.focus({ preventScroll: true });
  document.body.classList.add('lead-enviado');

  // PASO 4 — Abrir WhatsApp en pestaña nueva
  window.open(url, '_blank');
});

// --- Botón flotante: aparece después del hero y se oculta cuando el formulario está a la vista ---
(function () {
  const boton = document.getElementById('flotantes');
  const hero = document.querySelector('.hero');
  const contacto = document.getElementById('contacto');
  const ctaFinal = document.querySelector('.cta-final');
  if (!boton || !('IntersectionObserver' in window)) return;

  const visibles = new Set();
  const actualizar = function () {
    boton.classList.toggle('flotantes--visible', visibles.size === 0);
  };
  const observador = new IntersectionObserver(function (entradas) {
    entradas.forEach(function (entrada) {
      if (entrada.isIntersecting) visibles.add(entrada.target);
      else visibles.delete(entrada.target);
    });
    actualizar();
  }, { rootMargin: '-25% 0px -25% 0px' }); // cuenta solo lo que ocupa la franja central de la pantalla
  [hero, contacto, ctaFinal].forEach(function (el) { if (el) observador.observe(el); });
})();

// Clic en el WhatsApp flotante: evento propio para medirlo aparte del lead
(function () {
  const wa = document.getElementById('wa-flotante');
  if (!wa) return;
  wa.addEventListener('click', function () {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'click_whatsapp_flotante' });
  });
})();

// Video de obra: se descarga y se reproduce solo cuando está en pantalla.
// Tocándolo se pausa o se reanuda (para quien prefiera que no se mueva).
(function () {
  const video = document.getElementById('video-obra');
  if (!video) return;
  let pausadoAMano = false;
  const reproducir = function () {
    const intento = video.play();
    if (intento && intento.catch) intento.catch(function () {});
  };
  video.addEventListener('click', function () {
    if (video.paused) { pausadoAMano = false; reproducir(); }
    else { pausadoAMano = true; video.pause(); }
  });
  if (!('IntersectionObserver' in window)) { reproducir(); return; }
  new IntersectionObserver(function (entradas) {
    entradas.forEach(function (entrada) {
      if (entrada.isIntersecting) { if (!pausadoAMano) reproducir(); }
      else { video.pause(); }
    });
  }, { rootMargin: '200px 0px' }).observe(video);
})();
