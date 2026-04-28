package com.enterprise.rag.service;

import com.enterprise.rag.config.AppProperties;
import com.enterprise.rag.dto.SourceDocument;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class RetrievalService {

    private static final Logger log = LoggerFactory.getLogger(RetrievalService.class);
    private final InMemoryDocumentStore documentStore;
    private final AppProperties properties;
    private final PineconeClient pineconeClient;
    private final GoogleGeminiClient geminiClient;

    public RetrievalService(InMemoryDocumentStore documentStore,
                            AppProperties properties,
                            PineconeClient pineconeClient,
                            GoogleGeminiClient geminiClient) {
        this.documentStore = documentStore;
        this.properties = properties;
        this.pineconeClient = pineconeClient;
        this.geminiClient = geminiClient;
    }

    @Cacheable(cacheNames = "searchResults", key = "#query + ':' + (#topK == null ? 'default' : #topK) + ':' + (#documentTitles == null ? 'all' : #documentTitles.toString())")
    public List<SourceDocument> search(String query, Integer topK) {
        return search(query, topK, null);
    }

    @Cacheable(cacheNames = "searchResults", key = "#query + ':' + (#topK == null ? 'default' : #topK) + ':' + (#documentTitles == null ? 'all' : #documentTitles.toString())")
    public List<SourceDocument> search(String query, Integer topK, List<String> documentTitles) {
        int safeTopK = topK == null || topK < 1 ? properties.retrieval().defaultTopK() : Math.min(topK, 12);
        List<SourceDocument> localResults = documentStore.search(query, safeTopK, documentTitles);

        // Prefer documents indexed in the current running workspace so the UI
        // doesn't mix fresh local uploads with stale vectors from older sessions.
        if (documentStore.hasDocuments() || (documentTitles != null && !documentTitles.isEmpty())) {
            return localResults;
        }

        if (pineconeClient.isEnabled()) {
            try {
                List<Double> queryEmbedding = geminiClient.embedQuery(query);
                List<SourceDocument> results = pineconeClient.query(query, queryEmbedding, safeTopK);
                if (!results.isEmpty()) {
                    return results;
                }
            } catch (Exception ex) {
                log.warn("Pinecone search failed, falling back to local search", ex);
            }
        }

        return localResults;
    }
}
