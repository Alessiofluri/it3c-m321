# Stufe 1 baut die Oberflaeche. Node und npm gibt es nur hier im
# Build-Container -- auf dem Rechner, der den Stack startet, ist kein npm
# noetig, nur Docker.
FROM node:22-alpine AS build
WORKDIR /app
# Erst nur die Abhaengigkeitsliste kopieren: Solange sie sich nicht
# aendert, nimmt Docker die Schicht mit npm install aus dem Cache.
COPY web-ui/package.json ./
RUN npm install
COPY web-ui/ ./
RUN npm run build

# Stufe 2 liefert aus. Sie startet von einem frischen nginx-Image, damit
# weder Node noch node_modules im Endbild landen.
FROM nginx:1.27-alpine
COPY gateway/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
