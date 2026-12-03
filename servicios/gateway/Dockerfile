# servicios/gateway/Dockerfile — API Gateway del parqueadero (sin Prisma)
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 3600
CMD ["node", "src/server.js"]
