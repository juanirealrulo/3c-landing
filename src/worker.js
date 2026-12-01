// =============================================
//  Cloudflare Worker — Proxy hacia Airtable + 3C-Laravel
//
//  Reemplaza a netlify/functions/enviar-lead.js. Hace exactamente lo mismo:
//  recibe el lead del formulario (mismo dominio, sin CORS) y lo reenvía al
//  webhook de Airtable y al endpoint de leads de 3C-Laravel, en paralelo y
//  de forma independiente (si uno falla, el otro igual recibe el lead).
//
//  Rutas que atiende:
//    POST /api/enviar-lead                 (ruta nueva)
//    POST /.netlify/functions/enviar-lead  (ruta vieja, la que usa script.js hoy)
//  Se aceptan las dos para que la mudanza no requiera tocar script.js.
//  Todo lo demás (index.html, styles.css, imágenes) lo sirve Cloudflare
//  como archivos estáticos sin pasar por este código.
//
//  Variables (Cloudflare → Workers → este Worker → Settings → Variables and Secrets),
//  todas como "Secret":
//    AIRTABLE_WEBHOOK_URL  URL del webhook de Airtable
//    LARAVEL_LEADS_URL     ej. https://3c.ejemplo.com/api/leads
//    LARAVEL_LEADS_TOKEN   mismo valor que LANDING_WEBHOOK_TOKEN en el .env de 3C-Laravel
// =============================================

const RUTAS_LEAD = new Set(['/api/enviar-lead', '/.netlify/functions/enviar-lead']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!RUTAS_LEAD.has(url.pathname)) {
      // No es la ruta del formulario: se sirve como archivo estático (o 404).
      return env.ASSETS.fetch(request);
    }

    // Solo aceptamos POST
    if (request.method !== 'POST') {
      return new Response('Método no permitido', { status: 405 });
    }

    try {
      const datos = await request.json().catch(() => ({}));

      const payloadAirtable = {
        nombre: datos.nombre,
        telefono: datos.telefono,
        zona: datos.zona,
        metros: datos.metros,
        tipoProyecto: datos.tipoProyecto,
        tieneProyectoArquitectonico: datos.tieneProyectoArquitectonico,
        tieneTerrenoPropio: datos.tieneTerrenoPropio,
        tieneFinanciamientoEnCurso: datos.tieneFinanciamientoEnCurso,
        notas: datos.notas || ''
      };

      const payloadLaravel = {
        nombre: datos.nombre,
        telefono: datos.telefono,
        email: datos.email,
        zona: datos.zona,
        metros: datos.metros,
        tipoProyecto: datos.tipoProyecto,
        plazo: datos.plazo,
        tieneProyectoArquitectonico: datos.tieneProyectoArquitectonico,
        tieneTerrenoPropio: datos.tieneTerrenoPropio,
        tieneFinanciamientoEnCurso: datos.tieneFinanciamientoEnCurso,
        notas: datos.notas || ''
      };

      // Ambos envíos corren en paralelo e independientes (allSettled, no all).
      const [resultadoAirtable, resultadoLaravel] = await Promise.allSettled([
        env.AIRTABLE_WEBHOOK_URL
          ? fetch(env.AIRTABLE_WEBHOOK_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payloadAirtable)
            })
          : Promise.resolve(null),
        env.LARAVEL_LEADS_URL
          ? fetch(env.LARAVEL_LEADS_URL, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Landing-Token': env.LARAVEL_LEADS_TOKEN || ''
              },
              body: JSON.stringify(payloadLaravel)
            })
          : Promise.resolve(null)
      ]);

      const fallo = (r, configurado) => configurado && (
        r.status === 'rejected' || !r.value || !r.value.ok
      );
      const erroresAirtable = fallo(resultadoAirtable, env.AIRTABLE_WEBHOOK_URL);
      const erroresLaravel = fallo(resultadoLaravel, env.LARAVEL_LEADS_URL);

      if (erroresAirtable || erroresLaravel) {
        const detalle = (r) => r.status === 'rejected' ? r.reason?.message : r.value?.status;
        console.error('Error enviando lead', {
          airtable: env.AIRTABLE_WEBHOOK_URL ? detalle(resultadoAirtable) : 'sin configurar',
          laravel: env.LARAVEL_LEADS_URL ? detalle(resultadoLaravel) : 'sin configurar'
        });
      }

      // Error total solo si ningún destino configurado recibió el lead.
      const algunoConfigurado = env.AIRTABLE_WEBHOOK_URL || env.LARAVEL_LEADS_URL;
      const ningunoRecibio = (!env.AIRTABLE_WEBHOOK_URL || erroresAirtable)
        && (!env.LARAVEL_LEADS_URL || erroresLaravel);
      if (!algunoConfigurado || ningunoRecibio) {
        return new Response('No se pudo enviar el lead a ningún destino', { status: 502 });
      }

      return new Response('Lead enviado correctamente', { status: 200 });

    } catch (error) {
      return new Response('Error interno: ' + error.message, { status: 500 });
    }
  }
};
