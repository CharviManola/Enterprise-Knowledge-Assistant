package com.enterprise.rag.service;

import com.enterprise.rag.dto.DocumentLibraryItem;
import com.enterprise.rag.dto.IngestTextRequest;
import com.enterprise.rag.dto.IngestionResponse;
import com.enterprise.rag.dto.SourceDocument;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class DocumentIngestionService {

    private static final Logger log = LoggerFactory.getLogger(DocumentIngestionService.class);
    private final InMemoryDocumentStore documentStore;
    private final DocumentChunker chunker;
    private final DocumentTextExtractor documentTextExtractor;
    private final GoogleGeminiClient geminiClient;
    private final PineconeClient pineconeClient;

    public DocumentIngestionService(InMemoryDocumentStore documentStore,
                                    DocumentChunker chunker,
                                    DocumentTextExtractor documentTextExtractor,
                                    GoogleGeminiClient geminiClient,
                                    PineconeClient pineconeClient) {
        this.documentStore = documentStore;
        this.chunker = chunker;
        this.documentTextExtractor = documentTextExtractor;
        this.geminiClient = geminiClient;
        this.pineconeClient = pineconeClient;
    }

    @CacheEvict(value = "searchResults", allEntries = true)
    public IngestionResponse ingestText(IngestTextRequest request) {
        List<SourceDocument> documents = toDocuments(request.title(), request.content(), request.department(), request.type(), "manual");
        documentStore.addAll(documents);
        log.info("Indexed {} chunks for document '{}'. Pinecone enabled: {}", documents.size(), request.title(), pineconeClient.isEnabled());
        return new IngestionResponse(1, documents.size(), "Text indexed successfully");
    }

    @CacheEvict(value = "searchResults", allEntries = true)
    public IngestionResponse ingestFiles(List<MultipartFile> files, String department, String type) throws IOException {
        List<SourceDocument> documents = new ArrayList<>();
        for (MultipartFile file : files) {
            DocumentTextExtractor.ExtractedDocument extracted = documentTextExtractor.extract(file);
            documents.addAll(toDocuments(extracted.title(), extracted.content(), department, type, "upload"));
        }

        if (!documents.isEmpty()) {
            documentStore.addAll(documents);
        }

        log.info("Indexed {} chunks from {} files. Pinecone enabled: {}", documents.size(), files.size(), pineconeClient.isEnabled());
        return new IngestionResponse(files.size(), documents.size(), "Files indexed successfully");
    }

    public List<DocumentLibraryItem> listDocuments() {
        return documentStore.listDocuments();
    }

    public List<String> suggestions(List<String> documentTitles, Integer limit) {
        return documentStore.suggestions(documentTitles, limit);
    }

    @CacheEvict(value = "searchResults", allEntries = true)
    public void resetDocuments() {
        documentStore.clear();
    }

    private List<SourceDocument> toDocuments(String title, String content, String department, String type, String source) {
        String normalizedTitle = title == null || title.isBlank() ? "Untitled" : title;
        List<String> chunks = chunker.chunk(content);
        List<SourceDocument> documents = new ArrayList<>();
        String indexedAt = java.time.Instant.now().toString();

        for (String chunk : chunks) {
            String id = UUID.randomUUID().toString();
            Map<String, Object> metadata = new HashMap<>();
            metadata.put("title", normalizedTitle);
            metadata.put("department", department);
            metadata.put("type", type);
            metadata.put("source", source);
            metadata.put("indexedAt", indexedAt);

            SourceDocument document = new SourceDocument(id, normalizedTitle, chunk, metadata);
            documents.add(document);

            if (pineconeClient.isEnabled()) {
                List<Double> embedding = geminiClient.embedDocument(normalizedTitle, chunk);
                pineconeClient.upsertDocument(document, embedding);
            }
        }

        return documents;
    }
}
