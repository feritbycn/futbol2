FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared ./shared
COPY match-engine ./match-engine
COPY server ./server
COPY admin-panel ./admin-panel
RUN npm ci --workspace @fi/server --workspace @fi/shared --workspace @fi/match-engine --include-workspace-root=false || npm install --workspace @fi/server --workspace @fi/shared --workspace @fi/match-engine
WORKDIR /app/server
EXPOSE 3000
CMD ["npx", "tsx", "src/index.ts"]
