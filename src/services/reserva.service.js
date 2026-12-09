// src/services/reserva.service.js
// Capa de negocio de reservas (equivalente a pedidos.service.js en CampusEats).
// NO conoce req, res ni códigos HTTP directos salvo ErrorHttp de dominio.
import { prisma } from '../db.js';
import { conflicto, datosInvalidos, ErrorHttp, noEncontrado } from '../errores.js';
// Semana 11: mismos nombres que en Semana 9, pero ahora viajan por HTTP al microservicio de notificaciones (:3602)
import { enviarConfirmacionReserva, enviarReciboSalida } from '../clientes/notificaciones.cliente.js';
// Semana 11: cobro síncrono de salida y reembolso por compensación (Saga) hacia el microservicio de pagos (:3603)
import { cobrar, reembolsar } from '../clientes/pagos.cliente.js';
import { notificarOperadores, notificarUsuario } from '../tiemporeal.js';
import { esPersonal } from '../middlewares/auth.js';
import { borrar, claveRecaudoHoy } from '../cache.js';

// Tolerancia de llegada: si el vehículo no ingresa dentro de estos minutos después de fecha_inicio,
// la reserva se cancela automáticamente y el espacio vuelve a quedar libre (ver src/vencimientoReservas.js).
export const TOLERANCIA_INGRESO_MIN = Number(process.env.TOLERANCIA_INGRESO_MIN) || 20;
// Margen para la hora de ingreso: se acepta una hora de hasta 5 min en el pasado (tiempo llenando el formulario)
const MARGEN_INICIO_PASADO_MS = 5 * 60 * 1000;
const MS_HORA = 60 * 60 * 1000;
// Anticipación máxima: como el espacio queda 'reservado' desde que se crea la reserva, solo se puede reservar
// para las próximas 24 horas (así nadie bloquea una celda durante días).
export const MAX_ANTICIPACION_HORAS = 24;

// Valida la ventana de la reserva (ingreso → salida) y devuelve las horas a reservar (redondeo hacia arriba, mínimo 1).
// La salida es opcional: sin ella se estima 1 hora. Lo que se cobra al final es el tiempo real (calcularCostoSalida).
// La reserva NO vence por la hora de salida: termina solo cuando el personal registra la salida.
// exigirInicioFuturo: al crear o al cambiar la hora de ingreso no se acepta una hora ya pasada
// ni una a más de MAX_ANTICIPACION_HORAS desde ahora.
function validarVentana(inicio, fin, { exigirInicioFuturo = true } = {}) {
  if (Number.isNaN(inicio.getTime())) throw datosInvalidos('fechaInicio debe ser una fecha válida');
  if (exigirInicioFuturo && inicio.getTime() < Date.now() - MARGEN_INICIO_PASADO_MS) {
    throw datosInvalidos('La fecha y hora de ingreso no puede estar en el pasado');
  }
  if (exigirInicioFuturo && inicio.getTime() > Date.now() + MAX_ANTICIPACION_HORAS * MS_HORA) {
    throw datosInvalidos(
      `Solo se puede reservar con hasta ${MAX_ANTICIPACION_HORAS} horas de anticipación: elige una hora de ingreso más cercana`
    );
  }
  if (!fin) return 1;
  if (Number.isNaN(fin.getTime())) throw datosInvalidos('fechaFin debe ser una fecha válida');
  if (fin <= inicio) {
    throw datosInvalidos('La fecha y hora de salida debe ser posterior a la de ingreso');
  }
  return Math.max(1, Math.ceil((fin.getTime() - inicio.getTime()) / MS_HORA));
}

function invalidarCacheDia() {
  borrar(claveRecaudoHoy()).catch((err) => {
    console.error('No se pudo invalidar la caché de recaudo:', err.message);
  });
}

function extraerEspaciosReserva(reserva) {
  return (reserva.reserva_espacio || [])
    .filter((re) => re.espacios)
    .map((re) => ({
      id: Number(re.espacios.id),
      numero: re.espacios.numero,
      tipo: re.espacios.tipo,
      ubicacion: re.espacios.ubicacion,
      estado: re.espacios.estado,
    }));
}

// Qué relaciones acompañan a una reserva al leerla.
// El usuario va SIEMPRE con select: el password nunca sale en una respuesta.
const conDetalle = {
  usuarios: { select: { id: true, nombre: true, correo: true, rol: true } },
  vehiculos: { select: { id: true, usuario_id: true, placa: true, marca: true, modelo: true, color: true, tipo: true } },
  reserva_espacio: {
    include: {
      espacios: { select: { id: true, numero: true, tipo: true, estado: true, ubicacion: true } },
      tarifas: { select: { id: true, tipo_vehiculo: true, precio_hora: true, precio_dia: true } },
    },
  },
  entrada_salida: {
    orderBy: { id: 'desc' },
  },
};

function formatearReserva(reserva) {
  if (!reserva) return null;
  const totalReservado = (reserva.reserva_espacio || []).reduce(
    (acc, item) => acc + Number(item.precio_aplicado || 0),
    0
  );
  const ultimoAcceso = reserva.entrada_salida?.[0] ?? null;
  const total = ultimoAcceso?.costo_total != null ? Number(ultimoAcceso.costo_total) : totalReservado;
  // Hora máxima de llegada: fecha_inicio + tolerancia (solo tiene sentido mientras la reserva está activa)
  const limiteIngreso =
    reserva.estado === 'activa' && reserva.fecha_inicio
      ? new Date(new Date(reserva.fecha_inicio).getTime() + TOLERANCIA_INGRESO_MIN * 60 * 1000)
      : null;

  return {
    ...reserva,
    id: Number(reserva.id),
    usuario_id: reserva.usuario_id ? Number(reserva.usuario_id) : null,
    vehiculo_id: reserva.vehiculo_id ? Number(reserva.vehiculo_id) : null,
    total,
    limite_ingreso: limiteIngreso,
    tolerancia_ingreso_min: TOLERANCIA_INGRESO_MIN,
  };
}

export async function obtenerReserva(id, usuario) {
  const reserva = await prisma.reservas.findUnique({
    where: { id: BigInt(id) },
    include: conDetalle,
  });
  if (!reserva) throw noEncontrado('Reserva no encontrada');

  if (usuario && !esPersonal(usuario.rol) && Number(reserva.usuario_id) !== Number(usuario.id)) {
    throw noEncontrado('Reserva no encontrada');
  }

  return formatearReserva(reserva);
}

export async function listarReservas({ usuarioId, estado, pagina = 1, porPagina = 10, desde } = {}) {
  const where = {
    usuario_id: usuarioId ? BigInt(usuarioId) : undefined,
    estado: estado || undefined,
    created_at: desde ? { gte: new Date(desde) } : undefined,
  };

  const [datos, total] = await Promise.all([
    prisma.reservas.findMany({
      where,
      orderBy: { created_at: 'desc' },
      skip: (pagina - 1) * porPagina,
      take: porPagina,
      include: conDetalle,
    }),
    prisma.reservas.count({ where }),
  ]);

  return {
    datos: datos.map(formatearReserva),
    paginacion: {
      pagina,
      porPagina,
      total,
      totalPaginas: Math.ceil(total / porPagina),
    },
  };
}

// Regla de dominio: un vehículo solo puede reservar espacios de su mismo tipo (un carro no ocupa una celda de moto).
function validarTipoEspacio(espacio, tipoVehiculo) {
  if (espacio.tipo !== tipoVehiculo) {
    throw datosInvalidos(
      `El espacio "${espacio.numero}" es para ${espacio.tipo} y el vehículo de la reserva es ${tipoVehiculo}`
    );
  }
}

// Reserva atómicamente cada espacio (libre -> reservado) y congela su precio con la tarifa vigente.
// Se usa al crear y al editar los espacios de una reserva, dentro de la misma transacción del llamador:
// si un espacio no está libre, se lanza 409 y PostgreSQL deshace todo.
// items llega como [{ espacioId: 1 }, ...]
// tipoVehiculo: tipo del vehículo de la reserva; cada espacio debe ser de ese mismo tipo.
// horas: duración de la ventana ingreso → salida (la calcula validarVentana; 1 si no hay salida); ya no se toma de cada item.
async function reservarItems(tx, items, tipoVehiculo, horas) {
  const idsPedidos = items.map((i) => Number(i.espacioId));
  if (new Set(idsPedidos).size !== idsPedidos.length) {
    throw datosInvalidos('Un mismo espacio no puede aparecer dos veces en la reserva');
  }

  const itemsParaCrear = [];

  for (const item of items) {
    const espacio = await tx.espacios.findUnique({ where: { id: BigInt(item.espacioId) } });
    if (!espacio) throw noEncontrado(`Espacio ${item.espacioId} no existe`);

    validarTipoEspacio(espacio, tipoVehiculo);

    const { count } = await tx.espacios.updateMany({
      where: { id: espacio.id, estado: 'libre' },
      data: { estado: 'reservado' },
    });

    if (count === 0) {
      throw conflicto(`El espacio "${espacio.numero}" no está disponible para reservar`);
    }

    const tarifa = await tx.tarifas.findFirst({
      where: { tipo_vehiculo: espacio.tipo },
    });

    const precioUnitarioHora = tarifa ? Number(tarifa.precio_hora) : 3000;
    const precioAplicado = precioUnitarioHora * horas;

    itemsParaCrear.push({
      espacio_id: espacio.id,
      tarifa_id: tarifa ? tarifa.id : null,
      precio_aplicado: precioAplicado,
      fecha_reserva: new Date(),
    });
  }

  return itemsParaCrear;
}

// Un vehículo no puede estar en dos reservas abiertas (Reservado u Ocupado) a la vez: físicamente ocupa una sola celda.
// SELECT ... FOR UPDATE bloquea la fila del vehículo hasta el commit, así dos reservas simultáneas con la
// misma placa se atienden en orden y la segunda ya ve la primera.
async function validarVehiculoSinReservaAbierta(tx, vehiculo, excluirReservaId = null) {
  await tx.$queryRaw`SELECT id FROM vehiculos WHERE id = ${vehiculo.id} FOR UPDATE`;
  const abierta = await tx.reservas.findFirst({
    where: {
      vehiculo_id: vehiculo.id,
      estado: { in: ['activa', 'en_curso'] },
      ...(excluirReservaId ? { NOT: { id: BigInt(excluirReservaId) } } : {}),
    },
    select: { id: true, estado: true },
  });
  if (abierta) {
    throw conflicto(
      `El vehículo ${vehiculo.placa} ya tiene la reserva #${abierta.id} en estado ${NOMBRE_ESTADO[abierta.estado]}; termínala o cancélala antes de crear otra`
    );
  }
}

// items llega como [{ espacioId: 1 }, ...]
// fechaInicio (hora de ingreso) es obligatoria: si no llega dentro de la tolerancia la reserva se cancela sola.
// fechaFin (hora de salida) es opcional y solo sirve para estimar el valor (sin ella se estima 1 hora).
// La reserva sigue vigente hasta que el operador o el administrador registren la salida; ahí se cobra el tiempo real.
export async function crearReserva({ usuarioId, vehiculoId, fechaInicio, fechaFin, items }) {
  const inicio = new Date(fechaInicio);
  const fin = fechaFin ? new Date(fechaFin) : null;
  const horas = validarVentana(inicio, fin);

  const reserva = await prisma.$transaction(
    async (tx) => {
      const usuario = await tx.usuarios.findUnique({ where: { id: BigInt(usuarioId) } });
      if (!usuario) throw noEncontrado(`Usuario ${usuarioId} no existe`);

      const vehiculo = await tx.vehiculos.findUnique({ where: { id: BigInt(vehiculoId) } });
      if (!vehiculo) throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
      if (
        usuario.rol !== 'administrador' &&
        vehiculo.usuario_id &&
        Number(vehiculo.usuario_id) !== Number(usuarioId)
      ) {
        throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
      }

      await validarVehiculoSinReservaAbierta(tx, vehiculo);

      const itemsParaCrear = await reservarItems(tx, items, vehiculo.tipo, horas);

      // Si el administrador reserva con el vehículo de un cliente, la reserva es del dueño del vehículo:
      // así el cliente la ve en "Mis reservas", la puede cancelar y recibe los avisos y el recibo.
      const duenoId = vehiculo.usuario_id ?? BigInt(usuarioId);

      const nuevaReserva = await tx.reservas.create({
        data: {
          usuario_id: duenoId,
          vehiculo_id: BigInt(vehiculoId),
          fecha_inicio: inicio,
          fecha_fin: fin,
          estado: 'activa',
          reserva_espacio: { create: itemsParaCrear },
        },
        include: conDetalle,
      });

      return formatearReserva(nuevaReserva);
    },
    { maxWait: 15000, timeout: 15000 }
  );

  // Semana 11: orden HTTP asíncrona al microservicio de notificaciones (:3602).
  // Si notificaciones está apagado (fetch failed), la reserva ya quedó creada (201).
  if (reserva.usuarios?.correo) {
    enviarConfirmacionReserva(reserva.usuarios.correo, reserva).catch((err) => {
      console.error('No se pudo enviar el correo de confirmación:', err.message || err.code);
    });
  }

  // Semana 10: avisos en tiempo real DESPUÉS del commit, dirigidos a salas (nunca io.emit global)
  const espaciosReservados = extraerEspaciosReserva(reserva);
  notificarOperadores('reserva:nueva', {
    id: reserva.id,
    usuarioId: reserva.usuario_id,
    cliente: reserva.usuarios?.nombre ?? null,
    placa: reserva.vehiculos?.placa ?? null,
    espacios: espaciosReservados,
    total: reserva.total,
  });
  for (const esp of espaciosReservados) {
    notificarOperadores('celda:estado', esp);
  }
  notificarUsuario(reserva.usuario_id, 'reserva:estado', {
    id: reserva.id,
    estado: reserva.estado,
    total: reserva.total,
    placa: reserva.vehiculos?.placa ?? null,
    espacios: espaciosReservados,
  });

  // Reto 2 (Semana 12): invalidar la caché del reporte después del commit
  invalidarCacheDia();

  return reserva;
}

const ESTADOS_FINALES = ['completada', 'cancelada'];
// Nombre que ven los usuarios para cada estado (en la BD siguen siendo activa, en_curso, completada y cancelada)
const NOMBRE_ESTADO = { activa: 'Reservado', en_curso: 'Ocupado', completada: 'Finalizado', cancelada: 'Cancelado' };
// Flujo de la reserva: de qué estado debe venir cada cambio.
// activa (Reservado) → en_curso (Ocupado) → completada (Finalizado); activa → cancelada (Cancelado).
const ESTADO_ORIGEN = { en_curso: 'activa', cancelada: 'activa', completada: 'en_curso' };

// Mensaje 409 cuando la reserva no está en el estado de origen que exige el cambio pedido
function errorTransicion(estadoActual, estadoPedido) {
  if (ESTADOS_FINALES.includes(estadoActual)) {
    return conflicto(`La reserva ya está en estado ${NOMBRE_ESTADO[estadoActual]} y no puede cambiar de estado`);
  }
  if (estadoPedido === 'cancelada') {
    return conflicto('Solo se puede cancelar una reserva en estado Reservado: el vehículo ya ingresó');
  }
  if (estadoPedido === 'en_curso') return conflicto('La llegada de esta reserva ya fue registrada');
  return conflicto('Primero registra la llegada del vehículo: solo se puede registrar la salida de una reserva en estado Ocupado');
}

function calcularCostoSalida(reserva, ahora) {
  // Se cobra el tiempo real: desde el ingreso registrado por portería (entrada_salida.fecha_entrada) hasta la salida,
  // redondeando a la hora siguiente (mínimo 1 hora). El valor estimado al reservar no es un mínimo.
  const accesoAbierto = reserva.entrada_salida?.find((es) => !es.fecha_salida);
  const fechaIngreso = accesoAbierto?.fecha_entrada
    ? new Date(accesoAbierto.fecha_entrada)
    : new Date(reserva.fecha_inicio);
  const horasTranscurridas = Math.max(
    1,
    Math.ceil((ahora.getTime() - fechaIngreso.getTime()) / (1000 * 60 * 60))
  );
  const costoPorTiempoReal = (reserva.reserva_espacio || []).reduce((acc, item) => {
    const tarifaHora = item.tarifas
      ? Number(item.tarifas.precio_hora)
      : Number(item.precio_aplicado || 0);
    return acc + tarifaHora * horasTranscurridas;
  }, 0);

  return Math.max(1000, costoPorTiempoReal);
}

// Semana 11: Decisión de negocio del parqueadero en la salida:
// Sin pago aprobado NO se abre automáticamente la talanquera ni se libera la reserva.
// Si pagos está caído o lento -> 503 (se deriva a caja manual); si rechaza -> 402.
async function cobrarSalidaParqueadero(reservaId, monto) {
  let pago;
  try {
    pago = await cobrar({
      monto,
      referencia: `salida-res${reservaId}-${Date.now()}`,
    });
  } catch (err) {
    console.error('Pagos no disponible:', err.message);
    throw new ErrorHttp(
      503,
      'El servicio de pagos en talanquera no está disponible; acérquese a caja manual o intente en unos minutos'
    );
  }

  if (!pago.aprobado) {
    throw new ErrorHttp(402, `Pago rechazado en talanquera: ${pago.motivo}`);
  }

  return pago;
}

export async function registrarFotoPlacaIngreso(id, fotoPlacaUrl) {
  const reservaActualizada = await prisma.$transaction(async (tx) => {
    // UPDATE condicionado primero: bloquea la fila hasta el commit, así dos registros de llegada simultáneos
    // (foto + botón, o dos operadores) no crean dos ingresos; el segundo ve el ingreso ya abierto y solo cambia la foto.
    const { count } = await tx.reservas.updateMany({
      where: { id: BigInt(id), estado: { in: ['activa', 'en_curso'] } },
      data: { foto_placa_url: fotoPlacaUrl },
    });

    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
      include: {
        reserva_espacio: true,
        entrada_salida: { orderBy: { id: 'desc' } },
      },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (count === 0) {
      throw conflicto(`No se puede registrar ingreso ni foto en una reserva ${NOMBRE_ESTADO[reserva.estado] ?? reserva.estado}`);
    }

    const espacioIds = reserva.reserva_espacio
      .map((re) => re.espacio_id)
      .filter((espId) => espId !== null);

    if (espacioIds.length > 0) {
      await tx.espacios.updateMany({
        where: { id: { in: espacioIds } },
        data: { estado: 'ocupado' },
      });
    }

    const accesoAbierto = reserva.entrada_salida.find((es) => !es.fecha_salida);
    if (accesoAbierto) {
      await tx.entrada_salida.update({
        where: { id: accesoAbierto.id },
        data: { foto_placa_url: fotoPlacaUrl },
      });
    } else {
      await tx.entrada_salida.create({
        data: {
          reserva_id: reserva.id,
          fecha_entrada: new Date(),
          foto_placa_url: fotoPlacaUrl,
        },
      });
    }

    const actualizada = await tx.reservas.update({
      where: { id: BigInt(id) },
      data: {
        foto_placa_url: fotoPlacaUrl,
        estado: 'en_curso',
      },
      include: conDetalle,
    });

    return formatearReserva(actualizada);
  });

  const espaciosOcupados = extraerEspaciosReserva(reservaActualizada);
  notificarUsuario(reservaActualizada.usuario_id, 'reserva:estado', {
    id: reservaActualizada.id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
    placa: reservaActualizada.vehiculos?.placa ?? null,
    foto_placa_url: reservaActualizada.foto_placa_url,
    espacios: espaciosOcupados,
  });
  notificarOperadores('reserva:estado', {
    id: reservaActualizada.id,
    usuarioId: reservaActualizada.usuario_id,
    estado: reservaActualizada.estado,
    placa: reservaActualizada.vehiculos?.placa ?? null,
    foto_placa_url: reservaActualizada.foto_placa_url,
    total: reservaActualizada.total,
    espacios: espaciosOcupados,
  });
  for (const esp of espaciosOcupados) {
    notificarOperadores('celda:estado', esp);
  }

  invalidarCacheDia();

  return reservaActualizada;
}

// Cada cambio solo procede desde su estado de origen (ESTADO_ORIGEN), validado de forma atómica dentro
// de la transacción: así la cancelación automática tampoco pisa un ingreso registrado en el mismo instante.
// motivo: texto opcional que viaja en los eventos reserva:estado (p. ej. por qué se canceló).
export async function cambiarEstado(id, estado, { usuario = null, motivo = null } = {}) {
  const ahora = new Date();
  let pago = null;
  let costoCalculadoPrevio = null;

  // Semana 11: Si es salida ('completada'), primero calculamos el cobro con tarifas de BD y cobramos en pagos (:3603)
  // ANTES de abrir la transacción que libera el espacio y abre la talanquera.
  if (estado === 'completada') {
    const previa = await prisma.reservas.findUnique({
      where: { id: BigInt(id) },
      include: {
        reserva_espacio: { include: { tarifas: true } },
        entrada_salida: { orderBy: { id: 'desc' } },
      },
    });
    if (!previa) throw noEncontrado('Reserva no encontrada');
    // No hay salida sin ingreso: primero se registra el ingreso (en_curso) y después la salida.
    // Es una verificación temprana para no cobrar en vano; la que manda es la de la transacción.
    if (previa.estado !== 'en_curso') throw errorTransicion(previa.estado, estado);

    costoCalculadoPrevio = calcularCostoSalida(previa, ahora);
    pago = await cobrarSalidaParqueadero(id, costoCalculadoPrevio);
  }

  const reservaActualizada = await prisma
    .$transaction(async (tx) => {
      // UPDATE condicionado al estado de origen: PostgreSQL bloquea la fila hasta el commit, así que si dos
      // personas registran la llegada (o la salida) al mismo tiempo, solo una lo logra y la otra recibe 409
      // (sin ingresos duplicados ni doble cobro: el pago de la que pierde se reembolsa en el catch de abajo).
      const { count } = await tx.reservas.updateMany({
        where: { id: BigInt(id), estado: ESTADO_ORIGEN[estado] },
        data: { estado },
      });

      const reserva = await tx.reservas.findUnique({
        where: { id: BigInt(id) },
        include: {
          reserva_espacio: { include: { tarifas: true } },
          entrada_salida: { orderBy: { id: 'desc' } },
        },
      });
      if (!reserva) throw noEncontrado('Reserva no encontrada');

      // Un cliente solo opera sus reservas (si no es suya responde 404, aunque el UPDATE haya aplicado: se deshace)
      if (usuario && !esPersonal(usuario.rol) && Number(reserva.usuario_id) !== Number(usuario.id)) {
        throw noEncontrado('Reserva no encontrada');
      }

      if (count === 0) throw errorTransicion(reserva.estado, estado);

      const espacioIds = reserva.reserva_espacio
        .map((re) => re.espacio_id)
        .filter((espId) => espId !== null);

      const accesoAbierto = reserva.entrada_salida.find((es) => !es.fecha_salida);

      if (estado === 'en_curso') {
        if (espacioIds.length > 0) {
          await tx.espacios.updateMany({
            where: { id: { in: espacioIds } },
            data: { estado: 'ocupado' },
          });
        }
        if (!accesoAbierto) {
          await tx.entrada_salida.create({
            data: {
              reserva_id: reserva.id,
              fecha_entrada: ahora,
              foto_placa_url: reserva.foto_placa_url ?? null,
            },
          });
        }
      }

      if (ESTADOS_FINALES.includes(estado)) {
        if (espacioIds.length > 0) {
          await tx.espacios.updateMany({
            where: { id: { in: espacioIds } },
            data: { estado: 'libre' },
          });
        }
      }

      if (estado === 'completada') {
        const costoTotal = costoCalculadoPrevio ?? calcularCostoSalida(reserva, ahora);
        const fechaIngreso = accesoAbierto?.fecha_entrada
          ? new Date(accesoAbierto.fecha_entrada)
          : new Date(reserva.fecha_inicio);

        if (accesoAbierto) {
          await tx.entrada_salida.update({
            where: { id: accesoAbierto.id },
            data: {
              fecha_salida: ahora,
              costo_total: costoTotal,
              pago_ref: pago?.transaccionId ?? null,
            },
          });
        } else {
          await tx.entrada_salida.create({
            data: {
              reserva_id: reserva.id,
              fecha_entrada: fechaIngreso,
              fecha_salida: ahora,
              costo_total: costoTotal,
              pago_ref: pago?.transaccionId ?? null,
              foto_placa_url: reserva.foto_placa_url ?? null,
            },
          });
        }
      }

      const actualizada = await tx.reservas.update({
        where: { id: BigInt(id) },
        data: {
          estado,
          ...(estado === 'completada'
            ? { fecha_fin: ahora, pago_ref: pago?.transaccionId ?? null }
            : {}),
        },
        include: conDetalle,
      });

      return formatearReserva(actualizada);
    })
    .catch((err) => {
      // Semana 11 (Reto 2 - Compensación Saga): si ya habíamos cobrado y la transacción de BD falló,
      // solicitamos el reembolso al servicio de pagos sin bloquear y relanzamos el error.
      if (pago?.transaccionId) {
        reembolsar(pago.transaccionId).catch((errReembolso) => {
          console.error('No se pudo reembolsar el pago de salida:', errReembolso.message);
        });
      }
      throw err;
    });

  // Semana 11: Recibo de salida vía microservicio de notificaciones (:3602).
  // Si notificaciones cae, la salida y apertura de talanquera SÍ continúan (ya se cobró y confirmó en BD).
  if (estado === 'completada' && reservaActualizada.usuarios?.correo) {
    enviarReciboSalida(reservaActualizada.usuarios.correo, reservaActualizada).catch((err) => {
      console.error('No se pudo enviar el recibo de salida:', err.message || err.code);
    });
  }

  // Semana 10: Eventos de tiempo real dirigidos a salas después del commit
  const espaciosActualizados = extraerEspaciosReserva(reservaActualizada);
  const placa = reservaActualizada.vehiculos?.placa ?? null;
  const fechaSalida =
    reservaActualizada.entrada_salida?.[0]?.fecha_salida ?? reservaActualizada.fecha_fin ?? null;

  notificarUsuario(reservaActualizada.usuario_id, 'reserva:estado', {
    id: reservaActualizada.id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
    pago_ref: reservaActualizada.pago_ref ?? null,
    placa,
    espacios: espaciosActualizados,
    ...(motivo ? { motivo } : {}),
  });

  notificarOperadores('reserva:estado', {
    id: reservaActualizada.id,
    usuarioId: reservaActualizada.usuario_id,
    estado: reservaActualizada.estado,
    total: reservaActualizada.total,
    pago_ref: reservaActualizada.pago_ref ?? null,
    placa,
    espacios: espaciosActualizados,
    ...(motivo ? { motivo } : {}),
  });

  for (const esp of espaciosActualizados) {
    notificarOperadores('celda:estado', esp);
    if (esp.estado === 'libre') {
      notificarOperadores('celda:libre', esp);
    }
  }

  if (estado === 'completada') {
    const acceso = reservaActualizada.entrada_salida?.[0] ?? null;
    const fechaEntrada = acceso?.fecha_entrada ?? null;
    const horasCobradas =
      fechaEntrada && fechaSalida
        ? Math.max(1, Math.ceil((new Date(fechaSalida).getTime() - new Date(fechaEntrada).getTime()) / MS_HORA))
        : null;
    const eventoSalida = {
      reservaId: reservaActualizada.id,
      placa,
      fechaEntrada,
      horas: horasCobradas,
      espacios: espaciosActualizados.map((e) => e.numero),
      costoTotal: reservaActualizada.total,
      pagoRef: reservaActualizada.pago_ref ?? null,
      fechaSalida,
    };
    notificarUsuario(reservaActualizada.usuario_id, 'vehiculo:saliendo', eventoSalida);
    notificarOperadores('vehiculo:saliendo', {
      ...eventoSalida,
      usuarioId: reservaActualizada.usuario_id,
    });
  }

  // Reto 2 (Semana 12): invalidar el reporte del día al ingresar, salir o cancelar
  invalidarCacheDia();

  return reservaActualizada;
}

// Cancela las reservas 'activa' cuyo vehículo no ingresó dentro de la tolerancia (fecha_inicio + TOLERANCIA_INGRESO_MIN).
// Reutiliza cambiarEstado: libera los espacios, avisa por Socket.IO al cliente y a portería e invalida la caché.
// Devuelve cuántas reservas canceló.
export async function cancelarReservasSinIngreso(ahora = new Date()) {
  const limite = new Date(ahora.getTime() - TOLERANCIA_INGRESO_MIN * 60 * 1000);
  const vencidas = await prisma.reservas.findMany({
    where: { estado: 'activa', fecha_inicio: { lt: limite } },
    select: { id: true },
  });

  let canceladas = 0;
  for (const { id } of vencidas) {
    try {
      await cambiarEstado(Number(id), 'cancelada', {
        motivo: `No ingresó dentro de los ${TOLERANCIA_INGRESO_MIN} minutos de tolerancia`,
      });
      canceladas += 1;
    } catch (err) {
      // 409: el operador registró el ingreso justo antes; cualquier otro error se reintenta en la próxima pasada
      if (err.codigo !== 409) console.error(`No se pudo cancelar la reserva vencida #${id}:`, err.message);
    }
  }
  return canceladas;
}

// Salida (solo operador o administrador): se cobra el tiempo entre el ingreso y la salida,
// se libera el espacio y se avisa al cliente y a portería.
export async function registrarSalida(id) {
  return cambiarEstado(id, 'completada');
}

export async function cancelarReserva(id, usuario) {
  // Cliente dueño, operador o administrador; solo mientras la reserva está 'activa' (Reservado)
  return cambiarEstado(id, 'cancelada', { usuario });
}

export async function actualizarReserva(id, { vehiculoId, fechaInicio, fechaFin, items }, usuario) {
  let espaciosLiberados = [];

  const actualizada = await prisma.$transaction(async (tx) => {
    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (usuario && usuario.rol !== 'administrador' && Number(reserva.usuario_id) !== Number(usuario.id)) {
      throw noEncontrado('Reserva no encontrada');
    }

    if (reserva.estado !== 'activa') {
      throw conflicto('Solo se pueden modificar reservas en estado activa');
    }

    const data = {};

    // Vehículo con el que queda la reserva: el nuevo si se envía, si no el que ya tenía.
    let vehiculoFinal = reserva.vehiculo_id
      ? await tx.vehiculos.findUnique({ where: { id: reserva.vehiculo_id } })
      : null;

    if (vehiculoId !== undefined) {
      const vehiculo = await tx.vehiculos.findUnique({
        where: { id: BigInt(vehiculoId) },
      });
      if (!vehiculo) throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
      if (
        usuario &&
        usuario.rol !== 'administrador' &&
        vehiculo.usuario_id &&
        Number(vehiculo.usuario_id) !== Number(usuario.id)
      ) {
        throw noEncontrado(`Vehículo ${vehiculoId} no existe`);
      }
      if (String(vehiculo.id) !== String(reserva.vehiculo_id)) {
        await validarVehiculoSinReservaAbierta(tx, vehiculo, reserva.id);
      }
      data.vehiculo_id = BigInt(vehiculoId);
      vehiculoFinal = vehiculo;
    }

    if (!vehiculoFinal && (vehiculoId !== undefined || items !== undefined)) {
      throw datosInvalidos('Debes indicar el vehículo (vehiculoId) con el que vas a usar el espacio');
    }

    // Si solo cambia el vehículo, los espacios que ya tiene la reserva deben ser de su tipo
    if (vehiculoId !== undefined && items === undefined) {
      const actuales = await tx.reserva_espacio.findMany({
        where: { reserva_id: reserva.id },
        include: { espacios: true },
      });
      for (const re of actuales) {
        if (re.espacios) validarTipoEspacio(re.espacios, vehiculoFinal.tipo);
      }
    }

    // Ventana ingreso → salida: si cambian las fechas o los espacios, se valida y se recalculan las horas.
    // La hora de ingreso solo se exige futura si realmente cambia (el formulario reenvía la actual,
    // y un cliente que va unos minutos tarde debe poder editar otros datos).
    let horas = null;
    if (fechaInicio !== undefined || fechaFin !== undefined || items !== undefined) {
      const inicioFinal = fechaInicio !== undefined ? new Date(fechaInicio) : new Date(reserva.fecha_inicio);
      // fechaFin: null quita la hora de salida (vuelve a 1 hora reservada, se cobra el tiempo real al salir)
      const finFinal =
        fechaFin !== undefined
          ? fechaFin
            ? new Date(fechaFin)
            : null
          : reserva.fecha_fin
            ? new Date(reserva.fecha_fin)
            : null;

      const inicioCambia =
        fechaInicio !== undefined &&
        Math.abs(inicioFinal.getTime() - new Date(reserva.fecha_inicio).getTime()) >= 60 * 1000;
      horas = validarVentana(inicioFinal, finFinal, { exigirInicioFuturo: inicioCambia });

      if (fechaInicio !== undefined) data.fecha_inicio = inicioFinal;
      if (fechaFin !== undefined) data.fecha_fin = finFinal;
    }

    // Solo cambian las fechas: se recongela el precio de los espacios actuales con la tarifa vigente
    if (horas !== null && items === undefined) {
      const actuales = await tx.reserva_espacio.findMany({
        where: { reserva_id: reserva.id },
        include: { espacios: true },
      });
      for (const re of actuales) {
        const tarifa = re.espacios
          ? await tx.tarifas.findFirst({ where: { tipo_vehiculo: re.espacios.tipo } })
          : null;
        const precioHora = tarifa ? Number(tarifa.precio_hora) : 3000;
        await tx.reserva_espacio.update({
          where: { id: re.id },
          data: { precio_aplicado: precioHora * horas, ...(tarifa ? { tarifa_id: tarifa.id } : {}) },
        });
      }
    }

    // Cambio de espacios: libera los actuales y reserva los nuevos en la MISMA transacción.
    // Si algún espacio nuevo no está libre (409), PostgreSQL deshace también la liberación.
    if (items !== undefined) {
      if (!Array.isArray(items) || items.length === 0) {
        throw datosInvalidos('items debe ser un arreglo con al menos un espacio');
      }
      const idsNuevos = items.map((i) => Number(i.espacioId));
      if (new Set(idsNuevos).size !== idsNuevos.length) {
        throw datosInvalidos('Un mismo espacio no puede aparecer dos veces en la reserva');
      }

      const actuales = await tx.reserva_espacio.findMany({
        where: { reserva_id: reserva.id },
        select: { espacio_id: true },
      });
      const idsActuales = actuales.map((a) => a.espacio_id);

      if (idsActuales.length > 0) {
        await tx.espacios.updateMany({
          where: { id: { in: idsActuales }, estado: 'reservado' },
          data: { estado: 'libre' },
        });
      }
      await tx.reserva_espacio.deleteMany({ where: { reserva_id: reserva.id } });

      const nuevos = await reservarItems(tx, items, vehiculoFinal.tipo, horas);
      await tx.reserva_espacio.createMany({
        data: nuevos.map((n) => ({ ...n, reserva_id: reserva.id })),
      });

      const idsNuevosSet = new Set(idsNuevos.map(String));
      espaciosLiberados = idsActuales.filter((espId) => !idsNuevosSet.has(String(espId)));
    }

    const guardada = await tx.reservas.update({
      where: { id: BigInt(id) },
      data,
      include: conDetalle,
    });

    return formatearReserva(guardada);
  }, { maxWait: 15000, timeout: 15000 });

  // Tiempo real después del commit: los espacios liberados y los nuevos cambian de estado
  if (items !== undefined) {
    const espaciosReserva = extraerEspaciosReserva(actualizada);
    const liberados = espaciosLiberados.length
      ? await prisma.espacios.findMany({
          where: { id: { in: espaciosLiberados } },
          select: { id: true, numero: true, tipo: true, ubicacion: true, estado: true },
        })
      : [];

    for (const esp of liberados) {
      const formateado = { ...esp, id: Number(esp.id) };
      notificarOperadores('celda:estado', formateado);
      if (formateado.estado === 'libre') notificarOperadores('celda:libre', formateado);
    }
    for (const esp of espaciosReserva) {
      notificarOperadores('celda:estado', esp);
    }

    const evento = {
      id: actualizada.id,
      estado: actualizada.estado,
      total: actualizada.total,
      placa: actualizada.vehiculos?.placa ?? null,
      espacios: espaciosReserva,
    };
    notificarUsuario(actualizada.usuario_id, 'reserva:estado', evento);
    notificarOperadores('reserva:estado', { ...evento, usuarioId: actualizada.usuario_id });
  }

  invalidarCacheDia();
  return actualizada;
}

export async function eliminarReserva(id) {
  await prisma.$transaction(async (tx) => {
    const reserva = await tx.reservas.findUnique({
      where: { id: BigInt(id) },
      select: { id: true, estado: true },
    });
    if (!reserva) throw noEncontrado('Reserva no encontrada');

    if (reserva.estado !== 'cancelada') {
      throw conflicto('Solo se pueden eliminar reservas en estado cancelada');
    }

    await tx.entrada_salida.deleteMany({ where: { reserva_id: BigInt(id) } });
    await tx.reserva_espacio.deleteMany({ where: { reserva_id: BigInt(id) } });
    await tx.reservas.delete({ where: { id: BigInt(id) } });
  });

  invalidarCacheDia();
  return true;
}
