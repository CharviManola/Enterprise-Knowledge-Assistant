package com.enterprise.rag.dto;

import jakarta.validation.constraints.NotBlank;

import java.util.List;

public record ChatRequest(
        @NotBlank String question,
        String sessionId,
        Integer topK,
        List<String> documentTitles
) {
}
