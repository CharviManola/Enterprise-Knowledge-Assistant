package com.enterprise.rag.dto;

import jakarta.validation.constraints.NotBlank;

public record IngestTextRequest(
        @NotBlank String title,
        @NotBlank String content,
        String department,
        String type
) {
}
