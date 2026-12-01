# 3c-landing

Landing de 3C Construcciones. Se publica en Cloudflare Workers (archivos
estáticos + un Worker que recibe el formulario).

## Cómo está armado

- `index.html`, `styles.css`, `script.js`, `images/`, `favicon.png`: el sitio.
- `src/worker.js`: recibe el lead del formulario y lo reenvía a Airtable y a
  3C-Laravel, en paralelo (si uno falla, el otro igual lo recibe).
  Atiende `POST /api/enviar-lead` y también la ruta vieja
  `POST /.netlify/functions/enviar-lead`, que es la que usa `script.js`.
- `wrangler.jsonc`: configuración del Worker.
- `.assetsignore`: archivos del repo que no se publican.
- `netlify/functions/enviar-lead.js`: la versión de Netlify. Queda solo
  mientras dura la mudanza; se borra cuando Netlify deje de servir el sitio.

## Variables (Cloudflare → Workers & Pages → 3c-landing → Settings → Variables and Secrets)

Cargarlas como **Secret**:

- `AIRTABLE_WEBHOOK_URL`: URL del webhook de Airtable.
- `LARAVEL_LEADS_URL`: URL del endpoint, ej. `https://3c.ejemplo.com/api/leads`.
- `LARAVEL_LEADS_TOKEN`: mismo valor que `LANDING_WEBHOOK_TOKEN` en el `.env`
  de 3C-Laravel.

Si falta una de las URL, el lead igual va al otro destino. Si faltan las dos,
el formulario responde error (el WhatsApp se abre igual).

## Probar en local

Crear `.dev.vars` (no se sube al repo) con las tres variables y correr
`npx wrangler dev`.
