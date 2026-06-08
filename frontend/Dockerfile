FROM node:20-slim

WORKDIR /app

# Install deps first for layer caching. Source is bind-mounted in dev (see
# docker-compose.yml), with an anonymous volume preserving the image's node_modules.
COPY package.json package-lock.json* ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
