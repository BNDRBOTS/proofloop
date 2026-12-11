FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends git bash ca-certificates coreutils \
 && rm -rf /var/lib/apt/lists/* \
 && corepack enable \
 && corepack prepare pnpm@10.34.10 --activate \
 && useradd --create-home --uid 10001 helper

USER helper
WORKDIR /workspace
ENV HOME=/workspace/.home
CMD ["sleep", "infinity"]
