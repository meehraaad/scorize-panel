# ---- build ----
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY . .
ARG VITE_ENABLE_PWA=true
ENV VITE_ENABLE_PWA=$VITE_ENABLE_PWA
# "true" only on the test server (with VITE_ENABLE_PWA=false): sw.js removes the old worker (vite.config.ts).
ARG VITE_PWA_SELF_DESTROY=false
ENV VITE_PWA_SELF_DESTROY=$VITE_PWA_SELF_DESTROY
# "true" only on the test server: keeps the assessment preview pages in the build.
ARG VITE_ASSESSMENT_PREVIEW=false
ENV VITE_ASSESSMENT_PREVIEW=$VITE_ASSESSMENT_PREVIEW
# The test server only: comma-separated ON_SERVER entries to turn on (src/lib/applicant/onServer.ts).
ARG VITE_SERVER_FEATURES=
ENV VITE_SERVER_FEATURES=$VITE_SERVER_FEATURES
# Where the panel is served: `/panel/` behind the site's main nginx, `/` on panel.scorize.com.
ARG PANEL_BASE=/panel/
ENV PANEL_BASE=$PANEL_BASE
RUN pnpm build \
 # Pre-compress so nginx serves .gz without spending CPU on every request.
 && find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.svg' -o -name '*.json' -o -name '*.webmanifest' \) -exec gzip -9 -k {} \; \
 # Source maps stay out of the public image (upload them to an error tracker instead).
 && find dist -name '*.map' -delete

# ---- serve ----
# Runs as the unprivileged `nginx` user (uid 101) instead of root, so it listens on 8080.
FROM nginxinc/nginx-unprivileged:1.31-alpine
ARG PANEL_BASE=/panel/
# Read by the entrypoint, which writes nginx.conf.template into conf.d with them filled in.
ENV PANEL_BASE=$PANEL_BASE
ENV NGINX_ENVSUBST_FILTER=^PANEL_BASE
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html${PANEL_BASE}
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://127.0.0.1:8080${PANEL_BASE}healthz" >/dev/null || exit 1
