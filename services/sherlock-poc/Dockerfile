FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Official sherlock-project/sherlock v0.16.2, pinned to an immutable commit.
ADD https://codeload.github.com/sherlock-project/sherlock/tar.gz/a38ba54fda799cd786a2ab67a50143e1a63169e6 /tmp/sherlock.tar.gz
RUN echo "a17e6381d694ae4ed0f946914a8ebf3ce3022f22fce0183ef5f518c006df5965  /tmp/sherlock.tar.gz" | sha256sum -c - \
    && python -m pip install --no-cache-dir /tmp/sherlock.tar.gz \
    && rm /tmp/sherlock.tar.gz \
    && sherlock --version

WORKDIR /app
COPY runner.py /app/runner.py
RUN chown -R 65532:65532 /app
USER 65532:65532

ENV SHERLOCK_POC_HOST=0.0.0.0 \
    SHERLOCK_POC_PORT=8765
EXPOSE 8765
CMD ["python", "/app/runner.py"]
