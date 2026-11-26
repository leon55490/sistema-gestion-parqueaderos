// experimentos/tercero-lento.mjs — una "API de tasas" que tarda 10 segundos en responder (Semana 9)
// Uso: node experimentos/tercero-lento.mjs (déjalo corriendo en otra terminal)
// y en .env cambia TASAS_API_URL="http://localhost:4001/lento" (reinicia la API).
// Gracias a AbortSignal.timeout(3000), la API del parqueadero aborta a los 3 s y responde 200 con usd: null.
import http from 'node:http';

http
  .createServer((req, res) => {
    console.log(`${new Date().toLocaleTimeString()} · llegó ${req.url}: respondo en 10 s…`);
    setTimeout(() => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ rates: { COP: 4000 } }));
    }, 10_000);
  })
  .listen(4001, () =>
    console.log('Tercero lento en http://localhost:4001 (Ctrl+C para detenerlo)')
  );
