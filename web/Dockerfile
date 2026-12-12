# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_BASE=
ARG VITE_SITE_URL=https://ababawa.tssv85.com
ARG VITE_YANDEX_VERIFICATION=
ARG VITE_GOOGLE_SITE_VERIFICATION=
ENV VITE_API_BASE=${VITE_API_BASE}
ENV VITE_SITE_URL=${VITE_SITE_URL}
ENV VITE_YANDEX_VERIFICATION=${VITE_YANDEX_VERIFICATION}
ENV VITE_GOOGLE_SITE_VERIFICATION=${VITE_GOOGLE_SITE_VERIFICATION}
RUN npm run build

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
