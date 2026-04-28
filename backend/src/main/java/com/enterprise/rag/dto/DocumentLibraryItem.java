package com.enterprise.rag.dto;

public record DocumentLibraryItem(
        String id,
        String title,
        String department,
        String type,
        String status,
        String indexedAt,
        int chunkCount
) {
}
