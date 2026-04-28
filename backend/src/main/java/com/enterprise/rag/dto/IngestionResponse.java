package com.enterprise.rag.dto;

public record IngestionResponse(
        int documentsReceived,
        int chunksIndexed,
        String message
) {
}
