# ---- Build stage: compile the React/TypeScript app ----
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# `npm run build` should run `tsc -b && vite build`, so type errors fail the image build
RUN npm run build

# ---- Serve stage: static files + /api reverse proxy ----
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
