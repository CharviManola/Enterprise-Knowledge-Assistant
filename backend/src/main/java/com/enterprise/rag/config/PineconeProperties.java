package com.enterprise.rag.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.pinecone")
public record PineconeProperties(
        String apiKey,
        String endpoint,
        String indexName,
        String namespace
) {
}
