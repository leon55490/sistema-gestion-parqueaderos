// experimentos/rollback-reserva.mjs — Comprueba que si algo falla a mitad de $transaction,
// la base de datos vuelve exactamente a como estaba (ROLLBACK automático).
// Uso:  node experimentos/rollback-reserva.mjs [puerto]      (por defecto: 3600)
const puerto = process.argv[2] ?? '3600';
const API = `http://localhost:${puerto}/api`;
const json = { 'Content-Type': 'application/json' };

// 0. Obtener tokens JWT de administrador y cliente
const loginAdmin = await (
  await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ correo: 'admin@parqueadero.com', password: 'admin123' }),
  })
).json();

const loginCliente = await (
  await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ correo: 'carlos@cliente.com', password: 'cliente123' }),
  })
).json();

const headersAdmin = { ...json, Authorization: `Bearer ${loginAdmin.token}` };
const headersCliente = { ...json, Authorization: `Bearer ${loginCliente.token}` };

// 1. Asegurar que el espacio 1 (A-01) esté 'libre' y el espacio 2 (A-02) esté 'ocupado' (requiere rol administrador)
await fetch(`${API}/espacios/1`, { method: 'PUT', headers: headersAdmin, body: JSON.stringify({ estado: 'libre' }) });
await fetch(`${API}/espacios/2`, { method: 'PUT', headers: headersAdmin, body: JSON.stringify({ estado: 'ocupado' }) });

const antesReservas = (await (await fetch(`${API}/reservas`, { headers: headersAdmin })).json()).paginacion.total;
const antesEspacio1 = (await (await fetch(`${API}/espacios/1`)).json()).estado;

console.log(`Estado antes -> Espacio 1 (A-01): ${antesEspacio1} | Total reservas: ${antesReservas}`);

// 2. Intentar reservar en una sola transacción el espacio 1 (libre) y el espacio 2 (ocupado).
// El paso 1 dentro de $transaction cambia A-01 a 'reservado', pero el paso 2 falla en A-02 con 409.
const res = await fetch(`${API}/reservas`, {
  method: 'POST',
  headers: headersCliente,
  body: JSON.stringify({
    vehiculoId: 1,
    // Ventana obligatoria de ingreso/salida: ingreso en 10 minutos, salida 2 horas después
    fechaInicio: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    fechaFin: new Date(Date.now() + 130 * 60 * 1000).toISOString(),
    items: [
      { espacioId: 1 }, // este sí está libre
      { espacioId: 2 }, // este está ocupado -> provocará fallo y ROLLBACK
    ],
  }),
});

const cuerpo = await res.json();
console.log(`Respuesta de POST /api/reservas: HTTP ${res.status} ->`, cuerpo);

// 3. Verificar que el espacio 1 volvió a 'libre' y no se creó ninguna reserva huérfana
const despuesReservas = (await (await fetch(`${API}/reservas`, { headers: headersAdmin })).json()).paginacion.total;
const despuesEspacio1 = (await (await fetch(`${API}/espacios/1`)).json()).estado;

console.log(`Estado después -> Espacio 1 (A-01): ${despuesEspacio1} | Total reservas: ${despuesReservas}`);
console.log(
  despuesEspacio1 === 'libre' && despuesReservas === antesReservas
    ? '✅ ROLLBACK verificado: la base volvió exactamente a como estaba.'
    : '💥 Falló el rollback: quedaron cambios parciales.'
);
