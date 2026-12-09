// experimentos/carrera-reservas.mjs — 20 clientes intentan reservar EL MISMO espacio libre AL MISMO TIEMPO.
// Con 1 solo espacio libre (ej: A-01), solo alcanza para 1 reserva. ¿Cuántas acepta tu API? ¿En qué estado queda?
// Uso:  node experimentos/carrera-reservas.mjs [idEspacio] [puerto]      (por defecto: 1 = A-01, y 3600)
const id = process.argv[2] ?? '1';
const puerto = process.argv[3] ?? '3600';
const API = `http://localhost:${puerto}/api`;
const json = { 'Content-Type': 'application/json' };

// 0. Autenticarse como administrador (para liberar el espacio) y como cliente Carlos (para crear las reservas)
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

// 1. Dejar el espacio en estado 'libre' antes de la prueba (requiere rol administrador)
const actual = await (await fetch(`${API}/espacios/${id}`)).json();
if (actual.error) throw new Error(`El espacio ${id} no existe: corre npx prisma db seed primero`);
await fetch(`${API}/espacios/${id}`, {
  method: 'PUT',
  headers: headersAdmin,
  body: JSON.stringify({ estado: 'libre' }),
});

// 2. Disparar 20 reservas simultáneas sobre el mismo espacio, autenticadas con el JWT de Carlos
// (el usuarioId sale de req.usuario.id en el servidor, nunca del body)
// Ventana obligatoria de ingreso/salida: ingreso en 10 minutos, salida 2 horas después
const ingreso = new Date(Date.now() + 10 * 60 * 1000);
const reserva = {
  vehiculoId: 1,
  fechaInicio: ingreso.toISOString(),
  fechaFin: new Date(ingreso.getTime() + 2 * 60 * 60 * 1000).toISOString(),
  items: [{ espacioId: Number(id) }],
};

const codigos = await Promise.all(
  Array.from({ length: 20 }, () =>
    fetch(`${API}/reservas`, {
      method: 'POST',
      headers: headersCliente,
      body: JSON.stringify(reserva),
    }).then((r) => r.status)
  )
);

// 3. Resultado
const final = await (await fetch(`${API}/espacios/${id}`)).json();
const aceptadas = codigos.filter((c) => c === 201).length;
const rechazadas = codigos.filter((c) => c === 409).length;

console.log(
  `Aceptadas (201): ${aceptadas}  ·  Rechazadas (409): ${rechazadas}  ·  Estado final de ${final.numero}: ${final.estado}`
);
console.log(
  aceptadas > 1
    ? '💥 Se aceptó más de 1 reserva para el mismo espacio libre: condición de carrera.'
    : '✅ La base no dejó sobre-reservar el mismo espacio (updateMany atómico con estado="libre" dentro de $transaction).'
);
