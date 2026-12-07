// src/tiemporeal.js — Socket.IO montado sobre el mismo servidor HTTP de la API
// Autenticación con el mismo JWT en el handshake y salas decididas por el servidor (nunca io.emit global).
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { obtenerJwtSecret } from './middlewares/auth.js';

let io = null; // instancia única; los services la usan solo mediante las funciones exportadas abajo

function escaparHtml(texto) {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Token requerido'));
    }

    try {
      const payload = jwt.verify(token, obtenerJwtSecret());
      socket.usuario = { id: Number(payload.sub), rol: payload.rol };
      next();
    } catch {
      return next(new Error('Token inválido o expirado'));
    }
  });

  io.on('connection', (socket) => {
    const { id, rol } = socket.usuario;

    // ROOMS: el servidor asigna las salas con el id y rol extraídos del JWT verificado,
    // jamás con datos enviados por el cliente.
    socket.join(`usuario:${id}`);

    if (rol === 'administrador') {
      socket.join('operadores');
    }

    console.log(`🔌 Conectado: usuario ${id} (${rol})`);

    // Comunicación cliente -> cabina de operadores: el remitente "de" sale siempre del JWT y el texto se sanea contra XSS
    socket.on('ping-operador', (texto) => {
      if (typeof texto !== 'string') return;
      const limpio = texto.trim().slice(0, 200);
      if (!limpio) return;
      io.to('operadores').emit('mensaje-cliente', { de: id, mensaje: escaparHtml(limpio) });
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

// Alias compatible con la convención de CampusEats
export const notificarAdmins = notificarOperadores;
