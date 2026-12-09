# DoseVeda — production image (Next.js standalone server, ~150 MB).
# Build:  docker build -t doseveda .
# Run:    docker run -p 3000:3000 doseveda            (offline demo, no AI)
#         docker run -p 3000:3000 -e AI_PROVIDER=ollama -e OLLAMA_BASE_URL=http://<gpu-host>:11434 doseveda

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    AI_PROVIDER=mock
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
