FROM node:22-alpine

# Install ffmpeg
RUN apk add --no-cache ffmpeg

WORKDIR /app

# Install server deps
COPY server/package*.json ./server/
RUN cd server && npm install --production

# Install client deps and build
COPY client/package*.json ./client/
RUN cd client && npm install

COPY client/ ./client/
RUN cd client && npm run build

# Copy server source
COPY server/ ./server/

# Serve built client from server
RUN mkdir -p /app/server/public
RUN cp -r /app/client/dist/* /app/server/public/

EXPOSE 3000

CMD ["node", "server/index.js"]
