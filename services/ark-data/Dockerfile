FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 POLARS_MAX_THREADS=2 OMP_NUM_THREADS=2 TOKENIZERS_PARALLELISM=false ARK74_DOCLING_MODELS=/models HF_HUB_OFFLINE=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libglib2.0-0 libgl1 libgomp1 tesseract-ocr tesseract-ocr-eng tesseract-ocr-vie && rm -rf /var/lib/apt/lists/*
COPY requirements.txt constraints-cpu.txt ./
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt -c constraints-cpu.txt && useradd --create-home --uid 10001 ark
COPY app.py worker.py ./
RUN mkdir -p /models && chown -R ark:ark /app /models
USER ark
EXPOSE 8080
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8080","--workers","1","--no-access-log"]
