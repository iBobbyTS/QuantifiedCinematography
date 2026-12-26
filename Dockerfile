FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=npm_ca \
    if [ -f /run/secrets/npm_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; fi && \
    npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --offline --omit=dev --no-audit --no-fund

FROM node:24-alpine AS production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/data/videos ./src/data/videos
COPY --from=build /app/src/schema.ts /app/src/library.ts /app/src/metrics.ts ./src/
COPY server ./server
COPY package.json ./
ENV HOST=0.0.0.0 PORT=5173 QC_DATA_DIR=/data NODE_ENV=production
RUN chmod -R a+rX src server dist package.json && mkdir -p /data && chown node:node /data
USER node
EXPOSE 5173
CMD ["node", "--experimental-strip-types", "server/start.mjs"]
