package com.enterprise.rag.dto;

import java.time.Instant;
import java.util.List;

public record ChatResponse(
        String answer,
        String sessionId,
        List<SourceDocument> sources,
        Instant generatedAt
) {
}
