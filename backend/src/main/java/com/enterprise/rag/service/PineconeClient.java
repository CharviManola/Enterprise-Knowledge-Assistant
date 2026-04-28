package com.enterprise.rag.service;

import com.enterprise.rag.config.PineconeProperties;
import com.enterprise.rag.dto.SourceDocument;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Component
public class PineconeClient {

    private static final Logger log = LoggerFactory.getLogger(PineconeClient.class);
    private final RestTemplate restTemplate;
    private final PineconeProperties properties;
    private final boolean enabled;
    private final String endpoint;

    public PineconeClient(RestTemplate restTemplate, PineconeProperties properties) {
        this.restTemplate = restTemplate;
        this.properties = properties;
        this.enabled = StringUtils.hasText(properties.apiKey())
                && StringUtils.hasText(properties.endpoint())
                && StringUtils.hasText(properties.indexName());
        this.endpoint = enabled ? properties.endpoint().replaceAll("/+$", "") : null;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void upsertDocument(SourceDocument document, List<Double> embedding) {
        if (!enabled || embedding == null || embedding.isEmpty()) {
            return;
        }

        try {
            String url = String.format("%s/vectors/upsert", endpoint);
            HttpEntity<Map<String, Object>> request = new HttpEntity<>(buildUpsertBody(document, embedding), buildHeaders());
            restTemplate.postForEntity(url, request, Map.class);
        } catch (Exception ex) {
            log.warn("Failed to upsert document to Pinecone: {}", ex.getMessage());
        }
    }

    public List<SourceDocument> query(String userQuery, List<Double> vector, int topK) {
        if (!enabled || vector == null || vector.isEmpty()) {
            return List.of();
        }

        try {
            String url = String.format("%s/query", endpoint);
            HttpEntity<Map<String, Object>> request = new HttpEntity<>(buildQueryBody(vector, topK), buildHeaders());
            ResponseEntity<Map> response = restTemplate.postForEntity(url, request, Map.class);
            return parseMatches(response.getBody());
        } catch (Exception ex) {
            log.warn("Pinecone query failed: {}", ex.getMessage());
            return List.of();
        }
    }

    private Map<String, Object> buildUpsertBody(SourceDocument document, List<Double> embedding) {
        Map<String, Object> metadata = new HashMap<>();
        metadata.put("title", document.title());
        metadata.put("snippet", document.snippet());
        metadata.put("source", document.metadata().getOrDefault("source", "upload"));
        metadata.put("department", document.metadata().getOrDefault("department", ""));

        Map<String, Object> vector = new HashMap<>();
        vector.put("id", document.id());
        vector.put("values", embedding);
        vector.put("metadata", metadata);

        return Map.of(
                "namespace", properties.namespace(),
                "vectors", List.of(vector)
        );
    }

    private Map<String, Object> buildQueryBody(List<Double> vector, int topK) {
        return Map.of(
                "vector", vector,
                "topK", topK,
                "includeMetadata", true,
                "namespace", properties.namespace()
        );
    }

    private HttpHeaders buildHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("Api-Key", properties.apiKey());
        return headers;
    }

    @SuppressWarnings("unchecked")
    private List<SourceDocument> parseMatches(Map body) {
        if (body == null) {
            return List.of();
        }

        Object matches = body.get("matches");
        if (!(matches instanceof List<?> matchList)) {
            return List.of();
        }

        return matchList.stream()
                .filter(Map.class::isInstance)
                .map(Map.class::cast)
                .map(this::toSourceDocument)
                .filter(Objects::nonNull)
                .collect(Collectors.toList());
    }

    @SuppressWarnings("unchecked")
    private SourceDocument toSourceDocument(Map match) {
        Object metadataObj = match.get("metadata");
        if (!(metadataObj instanceof Map<?, ?>)) {
            return null;
        }

        Map<String, Object> metadata = (Map<String, Object>) metadataObj;
        String title = String.valueOf(metadata.getOrDefault("title", "Untitled"));
        String snippet = String.valueOf(metadata.getOrDefault("snippet", ""));
        Map<String, Object> meta = new HashMap<>();
        if (metadata.containsKey("department")) {
            meta.put("department", metadata.get("department"));
        }
        if (metadata.containsKey("source")) {
            meta.put("source", metadata.get("source"));
        }

        return new SourceDocument(String.valueOf(match.getOrDefault("id", title)), title, snippet, meta);
    }
}
