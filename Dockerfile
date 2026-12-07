# Dockerfile — la imagen del core del Sistema de Gestión de Parqueaderos (Semana 12)
# 1. Imagen base: Node 24 sobre Alpine, un Linux mínimo
FROM node:24-alpine

# 2. Directorio de trabajo dentro del contenedor
WORKDIR /app

# 3. Primero SOLO lo que define dependencias y esquema Prisma para aprovechar la caché de capas.
#    prisma/ y prisma.config.js van aquí porque el postinstall ejecuta "prisma generate"
COPY package.json package-lock.json prisma.config.js ./
COPY prisma ./prisma

# 4. Instala exactamente lo del package-lock.json (y genera el cliente de Prisma)
RUN npm ci

# 5. Copia el resto del código fuente (respetando .dockerignore)
COPY . .

# 6. Documenta el puerto interno en el que escucha el core
EXPOSE 3601

# 7. Arranque: aplica las migraciones pendientes en PostgreSQL y levanta Express + Socket.IO
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
