package com.enterprise.rag.service;

import com.enterprise.rag.config.AppProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
public class DocumentChunker {

    private final AppProperties properties;

    public DocumentChunker(AppProperties properties) {
        this.properties = properties;
    }

    public List<String> chunk(String content) {
        String normalized = content == null ? "" : content.replace("\r\n", "\n").trim();
        if (normalized.isBlank()) {
            return List.of();
        }

        int chunkSize = Math.max(300, properties.ingestion().chunkSize());
        int overlap = Math.min(Math.max(0, properties.ingestion().chunkOverlap()), chunkSize / 2);
        List<String> chunks = new ArrayList<>();

        int start = 0;
        while (start < normalized.length()) {
            int end = Math.min(start + chunkSize, normalized.length());
            int naturalBreak = findNaturalBreak(normalized, start, end);
            if (naturalBreak > start + 200) {
                end = naturalBreak;
            }

            chunks.add(normalized.substring(start, end).trim());
            if (end == normalized.length()) {
                break;
            }
            start = Math.max(0, end - overlap);
        }

        return chunks;
    }

    private int findNaturalBreak(String text, int start, int end) {
        int paragraph = text.lastIndexOf("\n\n", end);
        if (paragraph > start) {
            return paragraph;
        }

        int sentence = text.lastIndexOf(". ", end);
        if (sentence > start) {
            return sentence + 1;
        }

        int line = text.lastIndexOf('\n', end);
        return line > start ? line : end;
    }
}
