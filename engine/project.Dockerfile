FROM node:22-bookworm@sha256:9e8b1147e80ab337b0f2f41bfac690fea276ca07260da6131096cee403152d63
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit && if [ -d node_modules/better-sqlite3 ]; then npm rebuild better-sqlite3; fi
USER node
