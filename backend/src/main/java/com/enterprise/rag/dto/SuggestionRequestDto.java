package com.enterprise.rag.dto;

import java.util.List;

public record SuggestionRequestDto(
        List<String> documentTitles,
        Integer limit
) {
}
