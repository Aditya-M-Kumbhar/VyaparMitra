FROM node:24-alpine AS source
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY public ./public
COPY server.mjs database.mjs accounts.mjs counter-guide.mjs speech.mjs azure-language.mjs shop-api.mjs market-news.mjs shopping-voice.mjs ./
FROM node:24-alpine
WORKDIR /app
COPY --from=source /app .
ENV PORT=3000 HOST=0.0.0.0 DATA_DIR=/app/data
EXPOSE 3000
CMD ["node","server.mjs"]
