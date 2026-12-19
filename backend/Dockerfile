# One image for every backend microservice.
#  - Default command runs ALL five services in one container (gateway listens on $PORT or 4000).
#  - docker-compose / Kubernetes override the command to run one service per container.
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/shared/package.json backend/shared/
COPY backend/services/gateway/package.json backend/services/gateway/
COPY backend/services/auth-service/package.json backend/services/auth-service/
COPY backend/services/team-service/package.json backend/services/team-service/
COPY backend/services/notification-service/package.json backend/services/notification-service/
COPY backend/services/match-service/package.json backend/services/match-service/
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY backend ./backend
ENV NODE_ENV=production
USER node
EXPOSE 4000
CMD ["npm", "start"]
