# servicios/pagos/Dockerfile — Pasarela simulada de cobro en talanquera
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 3603
CMD ["node", "src/server.js"]
