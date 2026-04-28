package com.enterprise.rag.dto;

import java.util.List;

public record SearchResponse(
        String query,
        List<SourceDocument> results
) {
}
