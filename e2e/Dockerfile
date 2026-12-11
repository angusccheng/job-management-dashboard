# Playwright runner built from a DockerHub image (the evaluator guarantees DockerHub access;
# mcr.microsoft.com/playwright is a different registry, so we avoid it).
FROM node:22-bookworm

WORKDIR /e2e

COPY package.json package-lock.json ./
RUN npm ci \
 && npx playwright install --with-deps chromium

COPY . .

CMD ["npx", "playwright", "test"]
