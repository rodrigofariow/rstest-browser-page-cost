# The Playwright image of the version the project pins, so its browsers match.
FROM mcr.microsoft.com/playwright:v1.65.2-noble

WORKDIR /repro
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN node scripts/generate.mjs
