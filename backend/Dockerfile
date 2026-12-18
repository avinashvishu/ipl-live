# One image for all backend microservices; docker-compose picks the service via `command`.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/shared/package.json backend/shared/
COPY backend/services/gateway/package.json backend/services/gateway/
COPY backend/services/auth-service/package.json backend/services/auth-service/
COPY backend/services/team-service/package.json backend/services/team-service/
COPY backend/services/notification-service/package.json backend/services/notification-service/
COPY backend/services/match-service/package.json backend/services/match-service/
RUN npm ci --omit=dev --ignore-scripts
COPY backend ./backend
ENV NODE_ENV=production
USER node
