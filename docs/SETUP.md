# Setup Guide

## 1. Install Platform Tools

macOS with Homebrew:

```bash
brew install maven
brew install --cask docker
```

Start Docker Desktop after installing it.

## 2. Create Pinecone Index

Use a serverless Pinecone index with:

- Metric: cosine
- Dimension: `1536` for `text-embedding-3-small`
- Name matching `PINECONE_INDEX_NAME`

## 3. Configure Secrets

```bash
cp .env.example .env
```

Then edit `.env` with your real API keys.

## 4. Download Dependencies

```bash
cd frontend
npm install
```

```bash
cd ../backend
mvn dependency:go-offline
```

## 5. Start The App

Terminal 1:

```bash
cd backend
mvn spring-boot:run
```

Terminal 2:

```bash
cd frontend
npm run dev
```

Visit `http://localhost:5173`.
