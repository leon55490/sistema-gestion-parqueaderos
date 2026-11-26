// src/middlewares/subirImagen.js — recibe la foto de la placa al ingresar al parqueadero (multipart/form-data)
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { ErrorHttp } from '../errores.js';

const permitidos = ['image/jpeg', 'image/png', 'image/webp'];

const almacenamiento = multer.diskStorage({
  destination: 'uploads/placas', // con una ruta en texto, Multer crea la carpeta si no existe
  filename: (_req, file, cb) => {
    // Nombre aleatorio + extensión original: nunca confíes en el nombre enviado por el cliente
    const nombre = crypto.randomUUID() + path.extname(file.originalname).toLowerCase();
    cb(null, nombre);
  },
});

export const subirImagen = multer({
  storage: almacenamiento,
  limits: { fileSize: 2 * 1024 * 1024 }, // máximo 2 MB
  fileFilter: (_req, file, cb) => {
    // Solo imágenes permitidas según el tipo MIME declarado
    if (!permitidos.includes(file.mimetype)) {
      // 415 Unsupported Media Type: un ErrorHttp para que lo responda el manejador central
      return cb(new ErrorHttp(415, 'Solo se permiten imágenes JPG, PNG o WebP'));
    }
    cb(null, true);
  },
});
