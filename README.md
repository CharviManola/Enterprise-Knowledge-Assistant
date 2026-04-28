# Enterprise Knowledge Retrieval Assistant

Production-minded starter for a context-aware documentation assistant using:

- React + Vite frontend
- Spring Boot + Spring AI backend
- Pinecone vector database
- Google Gemini chat through Spring AI
- Dockerized frontend/backend services

## Architecture

```text
React UI -> Spring Boot API -> Spring AI ChatClient
                         -> Spring AI VectorStore -> Pinecone
                         -> Google Gemini chat
```

## Prerequisites

- Java 21
- Node.js 20+
- Maven 3.9+
- Docker Desktop
- Google AI API key
- Google Gemini chat and embedding models
- Pinecone API key, endpoint, and index for retrieval

For the default `textembedding-gecko-001`, create a Pinecone index with dimension `1536`.

## Environment

Copy the example file and fill in your real keys:

```bash
cp .env.example .env
```

Required values:

```bash
GOOGLE_AI_API_KEY=...
GOOGLE_CHAT_MODEL=gemini-1.5-flash
GOOGLE_EMBEDDING_MODEL=textembedding-gecko-001
PINECONE_API_KEY=...
PINECONE_ENDPOINT=https://<your-pinecone-index>.svc.<region>.pinecone.io
PINECONE_INDEX_NAME=enterprise-docs
PINECONE_NAMESPACE=default
```

## Install Dependencies

Frontend:

```bash
cd frontend
npm install
```

Backend:

```bash
cd backend
mvn dependency:go-offline
```

## Run Locally

Backend:

```bash
cd backend
mvn spring-boot:run
```

Frontend:

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173`.

## Run With Docker

```bash
docker compose up --build
```

Frontend: `http://localhost:5173`

Backend: `http://localhost:8080`

## API

- `POST /api/documents/upload` multipart upload with `files`
- `POST /api/documents/ingest-text` JSON body with `title`, `content`, optional `department`
- `POST /api/assistant/chat` ask grounded questions
- `POST /api/search` retrieve matching chunks without generating an answer
- `GET /api/health` basic health payload

## Notes

- Pinecone namespaces may not be available on every plan. Leave `PINECONE_NAMESPACE` empty if your account does not support it.
- This starter keeps document parsing focused on plain text, Markdown, JSON, CSV, and log-style files. Add Apache Tika if you want PDF/DOCX ingestion.
- The backend is intentionally stateless. Persist chat transcripts in a database if you need audit history.
