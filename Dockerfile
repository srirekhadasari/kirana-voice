FROM node:24-alpine

WORKDIR /app

# Install dependencies and build production frontend
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

# Ensure SQLite data directory exists
RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV DB_PATH=/app/data/kirana-voice.db

EXPOSE 3000

CMD ["npm", "start"]
