// src/tiemporeal.js — Socket.IO montado sobre el mismo servidor HTTP de la API
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

let io; // instancia única; los services la usan a través de las funciones de abajo

export function iniciarTiempoReal(servidorHttp) {
	io = new Server(servidorHttp, {
		cors: { origin: '*' }, // en la semana 14 lo restringimos como se debe
	});

	// Middleware de Socket.IO: corre UNA vez, en el handshake, antes de aceptar la conexión.
	// Es el mismo JWT de la API, pero llega en auth.token y SIN la palabra "Bearer"
	io.use((socket, next) => {
		const token = socket.handshake.auth?.token;
		if (!token) return next(new Error('Token requerido'));
		try {
			const payload = jwt.verify(token, process.env.JWT_SECRET);
			socket.usuario = { id: payload.sub, rol: payload.rol };
			next();
		} catch {
			next(new Error('Token inválido o expirado'));
		}
	});

	io.on('connection', (socket) => {
		const { id, rol } = socket.usuario;
		console.log(`🔌 Conectado: usuario ${id} (${rol})`);

		// ROOMS: el servidor decide la sala con el id del TOKEN, nunca con un dato del cliente
		socket.join(`usuario:${id}`);
		if (rol === 'ADMIN') socket.join('admins');

		socket.on('disconnect', () => {
			console.log(`🔌 Desconectado: usuario ${id}`);
		});
	});

	return io;
}

// Lo que usan los services para notificar (sin saber nada más de Socket.IO)
export function notificarUsuario(usuarioId, evento, datos) {
	if (io) io.to(`usuario:${usuarioId}`).emit(evento, datos);
}

export function notificarAdmins(evento, datos) {
	if (io) io.to('admins').emit(evento, datos);
}
