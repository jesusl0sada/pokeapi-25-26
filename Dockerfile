## Multi-stage Dockerfile para la Pokédex (Node + Alpine)
### Construcción ligera y ejecución en usuario no-root

FROM node:18-alpine AS builder
WORKDIR /app

# Instalar dependencias de build
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# Copiar el resto del código
COPY . .

# Build step (no necesario si no hay build, pero mantenemos para futuras mejoras)
RUN echo "built"

FROM node:18-alpine
WORKDIR /app

# Crear usuario no-root
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

# Copiar dependencias desde builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app .

USER appuser

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node","server.js"]
