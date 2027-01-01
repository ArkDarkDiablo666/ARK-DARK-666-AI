# Cùng một phiên bản với package @cloudflare/sandbox.
# Thay RUNTIME_IMAGE khi build image Python/Rust/GCC/Java/Go.
ARG RUNTIME_IMAGE=node:24-trixie-slim
FROM ${RUNTIME_IMAGE}
COPY --from=docker.io/cloudflare/sandbox:1.0.3 /usr/local/bin/sandbox-shim /usr/local/bin/sandbox-shim
USER root
RUN mkdir -p /work /opt/ark69-wheels && chmod 777 /work
WORKDIR /work
CMD ["sleep", "infinity"]
