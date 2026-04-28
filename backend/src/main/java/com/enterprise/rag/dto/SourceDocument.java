package com.enterprise.rag.dto;

import java.util.Map;

public record SourceDocument(
        String id,
        String title,
        String snippet,
        Map<String, Object> metadata
) {
}
