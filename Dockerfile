FROM python:3.11-slim
WORKDIR /app
COPY . .
ENV PORT=8765
EXPOSE 8765
CMD ["python", "server.py"]
