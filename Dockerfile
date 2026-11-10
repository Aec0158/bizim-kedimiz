# Compatibility origin for the existing biz8m-kedimiz Render web service.
# The primary static site builds the app; this serves that same release without
# moving the user's Firebase/localStorage session to a different origin.
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --chown=node:node server/legacy-origin.mjs ./server/legacy-origin.mjs
USER node
EXPOSE 10000
CMD ["node", "server/legacy-origin.mjs"]
