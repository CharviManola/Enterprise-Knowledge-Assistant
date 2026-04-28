package com.enterprise.rag.dto;

import jakarta.validation.constraints.NotBlank;

import java.util.List;

public record SearchRequestDto(
        @NotBlank String query,
        Integer topK,
        List<String> documentTitles
) {
}
