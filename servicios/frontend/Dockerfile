# servicios/frontend/Dockerfile — Microservicio Frontend SPA (React + TypeScript + Vite servido por Nginx)
# Etapa 1: compilación estática con Node 24 Alpine (siguiendo la convención del repositorio)
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# IMPORTANTE: URL accesible desde el navegador del usuario hacia el API Gateway (nunca nombre interno de contenedor)
ARG VITE_API_URL=http://localhost:3600
ENV VITE_API_URL=${VITE_API_URL}

RUN npm run build

# Etapa 2: servidor web ligero Nginx Alpine sin código fuente ni node_modules
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
