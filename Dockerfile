FROM node:20-slim

WORKDIR /app

# Install deps first (cached layer)
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# Copy source
COPY src/ ./src/

# Data directory for SQLite (mount a Railway volume to /app/data in settings)
RUN mkdir -p /app/data

# Health check hits the built-in HTTP endpoint
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:${HEALTH_PORT:-8080}/health').then(r=>{if(!r.ok)throw 1}).catch(()=>process.exit(1))"

EXPOSE ${HEALTH_PORT:-8080}

CMD ["node", "src/index.js"]
