FROM node:24-alpine

WORKDIR /app

RUN addgroup --system --gid 10001 careerreach && adduser --system --uid 10001 --ingroup careerreach careerreach

COPY --chown=10001:10001 package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY --chown=10001:10001 . .

# Next.js writes its production output during the build. The work directory is
# root-owned by default, so create the build directory with the runtime user's
# ownership before dropping privileges.
RUN install -d -o 10001 -g 10001 .next

ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL} \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1

USER 10001:10001
RUN npm run build

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3000').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["npm", "run", "start"]
