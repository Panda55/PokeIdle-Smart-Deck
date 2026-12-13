FROM node:24-bookworm-slim
WORKDIR /srv
RUN mkdir -p /data && chown node:node /data
COPY --chown=node:node server.cjs stripe.cjs config.cjs transfer.cjs ./
USER node
ENV DB_PATH=/data/subscriptions.db BIND_HOST=0.0.0.0 PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.cjs"]
