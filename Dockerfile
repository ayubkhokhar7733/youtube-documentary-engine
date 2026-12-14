FROM node:22-bookworm-slim

# System dependencies for FFmpeg, Python, and Remotion headless Chromium
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python3-pip \
    python3-venv \
    ca-certificates \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxkbcommon0 \
    libxrandr2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy manifests first for layer caching
COPY package.json ./
COPY engine/package.json engine/package-lock.json ./engine/

RUN npm --prefix engine ci --no-audit --no-fund

# Create Python venv for Edge-TTS, faster-whisper, and procedural SFX
RUN python3 -m venv /app/pipeline/.venv && \
    /app/pipeline/.venv/bin/pip install --no-cache-dir --upgrade pip && \
    /app/pipeline/.venv/bin/pip install --no-cache-dir edge-tts faster-whisper numpy scipy requests

# Copy full workspace
COPY . .

# Pre-generate procedural SFX library inside container image
RUN /app/pipeline/.venv/bin/python /app/pipeline/sfx/generate_sfx.py

ENV HOST=0.0.0.0
ENV PORT=3847
EXPOSE 3847

CMD ["node", "dashboard/server.mjs"]
