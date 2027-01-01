FROM python:3.13-slim AS app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY sanad ./sanad
COPY knowledge ./knowledge
COPY migrations ./migrations
COPY sim ./sim
USER nobody

FROM app AS tests
USER root
COPY requirements-dev.txt pyproject.toml ./
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY tests ./tests
COPY eval ./eval
USER nobody
CMD ["pytest", "-p", "no:cacheprovider"]
