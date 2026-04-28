package com.enterprise.rag.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app")
public record AppProperties(Cors cors, Retrieval retrieval, Ingestion ingestion) {

    public record Cors(List<String> allowedOrigins) {
    }

    public record Retrieval(int defaultTopK, double similarityThreshold) {
    }

    public record Ingestion(int chunkSize, int chunkOverlap) {
    }
}
