// src/tiemporeal.js — Socket.IO montado sobre el mismo servidor HTTP de la API
// Autenticación con el mismo JWT en el handshake y salas decididas por el servidor (nunca io.emit global).
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { esPersonal, obtenerJwtSecret } from './middlewares/auth.js';
import { estaRevocado, huellaToken } from './revocacion.js';

let io = null; // instancia única; los services la usan solo mediante las funciones exportadas abajo

const MAX_MENSAJE = 200;
// Anti-spam de la cabina: cada usuario puede enviar como máximo LIMITE_MENSAJES avisos cada VENTANA_MENSAJES_MS
const LIMITE_MENSAJES = 5;
const VENTANA_MENSAJES_MS = 30 * 1000;
const enviosPorUsuario = new Map(); // id de usuario -> marcas de tiempo de sus últimos avisos

// Devuelve true si el usuario aún puede enviar (y registra el envío); se cuenta por usuario, no por pestaña
function puedeEnviar(usuarioId) {
  const ahora = Date.now();
  const recientes = (enviosPorUsuario.get(usuarioId) ?? []).filter((t) => ahora - t < VENTANA_MENSAJES_MS);
  if (recientes.length >= LIMITE_MENSAJES) {
    enviosPorUsuario.set(usuarioId, recientes);
    return false;
  }
  recientes.push(ahora);
  enviosPorUsuario.set(usuarioId, recientes);
  return true;
}

function escaparHtml(texto) {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Normaliza un texto recibido por socket: string, recortado y saneado contra XSS. Devuelve null si no sirve.
function limpiarTexto(texto) {
  if (typeof texto !== 'string') return null;
  const limpio = texto.trim().slice(0, MAX_MENSAJE);
  return limpio ? escaparHtml(limpio) : null;
}

// Confirma al emisor si el evento trae callback (acknowledgement); los clientes antiguos sin callback siguen funcionando
function responder(ack, datos) {
  if (typeof ack === 'function') ack(datos);
}

export function iniciarTiempoReal(servidorHttp) {
  const origenesPermitidos = (
    process.env.ORIGENES_PERMITIDOS ?? 'http://localhost:3600,http://localhost:3601,http://localhost:5173'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  io = new Server(servidorHttp, {
    cors: {
      origin: origenesPermitidos, // Semana 14: lista blanca estricta (misma variable que Express)
      methods: ['GET', 'POST'],
    },
  });

  // Middleware de Socket.IO: corre UNA vez en el handshake antes de aceptar la conexión.
  // Recibe el mismo JWT de la API en auth.token (SIN el prefijo "Bearer").
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Token requerido'));
    }

    let payload;
    try {
      payload = jwt.verify(token, obtenerJwtSecret());
    } catch {
      return next(new Error('Token inválido o expirado'));
    }

    // Un token cerrado con POST /api/auth/logout tampoco abre WebSockets
    if (await estaRevocado(token)) {
      return next(new Error('Token revocado: la sesión fue cerrada'));
    }

    socket.usuario = {
      id: Number(payload.sub),
      rol: payload.rol,
      nombre: typeof payload.nombre === 'string' ? payload.nombre : null,
    };
    socket.data.huella = huellaToken(token); // permite cerrar solo los sockets de la sesión revocada
    next();
  });

  io.on('connection', (socket) => {
    const { id, rol, nombre } = socket.usuario;

    // ROOMS: el servidor asigna las salas con el id y rol extraídos del JWT verificado,
    // jamás con datos enviados por el cliente.
    socket.join(`usuario:${id}`);

    // Personal del parqueadero (administrador u operador de portería)
    if (esPersonal(rol)) {
      socket.join('operadores');
    }

    console.log(`🔌 Conectado: usuario ${id} (${rol})`);

    // Comunicación cliente -> cabina de operadores: el remitente "de" sale siempre del JWT y el texto se sanea contra XSS
    socket.on('ping-operador', (texto, ack) => {
      const limpio = limpiarTexto(texto);
      if (!limpio) return responder(ack, { ok: false, error: 'Mensaje vacío o inválido' });
      if (!puedeEnviar(id)) {
        return responder(ack, {
          ok: false,
          error: `Enviaste demasiados mensajes seguidos; espera unos segundos (máximo ${LIMITE_MENSAJES} cada ${VENTANA_MENSAJES_MS / 1000} s)`,
        });
      }

      io.to('operadores').emit('mensaje-cliente', {
        de: id,
        nombre: nombre ? escaparHtml(nombre) : null,
        mensaje: limpio,
        fecha: new Date().toISOString(),
      });
      responder(ack, { ok: true });
    });

    // Comunicación cabina -> cliente: solo el personal puede responder, y solo a la sala privada del destinatario.
    // Datos esperados: { para: <id del usuario>, mensaje: <texto> }
    socket.on('responder-cliente', async (datos, ack) => {
      if (!esPersonal(rol)) {
        return responder(ack, { ok: false, error: 'Solo el personal del parqueadero puede responder' });
      }

      const para = Number(datos?.para);
      if (!Number.isInteger(para) || para < 1) {
        return responder(ack, { ok: false, error: 'Destinatario inválido' });
      }

      const limpio = limpiarTexto(datos?.mensaje);
      if (!limpio) return responder(ack, { ok: false, error: 'Mensaje vacío o inválido' });

      // Los mensajes no se guardan: si el cliente no tiene la app abierta, se le avisa al operador en vez de perderlo en silencio
      const conectados = await io.in(`usuario:${para}`).fetchSockets();
      if (conectados.length === 0) {
        return responder(ack, {
          ok: false,
          error: 'El cliente no está conectado en este momento; el mensaje no se entregó',
        });
      }

      const respuesta = {
        de: id,
        nombre: nombre ? escaparHtml(nombre) : null,
        rol,
        mensaje: limpio,
        fecha: new Date().toISOString(),
      };

      // Al cliente: su sala privada
      io.to(`usuario:${para}`).emit('mensaje-operador', respuesta);
      // A la cabina: para que los demás operadores vean que el aviso ya fue atendido
      io.to('operadores').emit('respuesta-operador', { ...respuesta, para });
      responder(ack, { ok: true });
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Desconectado: usuario ${id}`);
    });
  });

  return io;
}

// Emite únicamente a la sala privada del dueño del recurso (usuario:<id>)
export function notificarUsuario(usuarioId, evento, datos) {
  if (io && usuarioId != null) {
    io.to(`usuario:${Number(usuarioId)}`).emit(evento, datos);
  }
}

// Emite únicamente a la sala del personal operativo/administrador (operadores)
export function notificarOperadores(evento, datos) {
  if (io) {
    io.to('operadores').emit(evento, datos);
  }
}

// Cierra los WebSockets abiertos con un token revocado (logout). Las demás sesiones del usuario siguen conectadas.
export async function desconectarSesion(usuarioId, huella) {
  if (!io) return;
  const sockets = await io.in(`usuario:${Number(usuarioId)}`).fetchSockets();
  for (const s of sockets) {
    if (s.data?.huella === huella) s.disconnect(true);
  }
}

// Alias compatible con la convención de CampusEats
export const notificarAdmins = notificarOperadores;
