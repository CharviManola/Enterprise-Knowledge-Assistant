package com.enterprise.rag.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.gemini")
public record GoogleGeminiProperties(
        String apiKey,
        String chatModel,
        String embeddingModel,
        Integer embeddingDimensions
) {
}
