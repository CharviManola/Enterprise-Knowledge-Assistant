package com.enterprise.rag.service;

import com.enterprise.rag.dto.DocumentLibraryItem;
import com.enterprise.rag.dto.SourceDocument;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.stream.Collectors;

@Component
public class InMemoryDocumentStore {

    private static final Set<String> STOP_WORDS = Set.of(
            "the", "and", "for", "with", "that", "this", "from", "your", "about", "into", "what",
            "when", "where", "which", "will", "would", "could", "should", "have", "has", "had",
            "there", "their", "them", "then", "than", "does", "doesnt", "cant", "across", "document",
            "documents", "internal", "policy", "policies", "guideline", "guidelines", "process",
            "processes", "system", "systems", "team", "teams"
    );

    private final List<SourceDocument> documents = new CopyOnWriteArrayList<>();

    public void addAll(List<SourceDocument> docs) {
        if (docs != null && !docs.isEmpty()) {
            documents.addAll(docs);
        }
    }

    public boolean hasDocuments() {
        return !documents.isEmpty();
    }

    public List<SourceDocument> search(String query, int topK) {
        return search(query, topK, null);
    }

    public List<SourceDocument> search(String query, int topK, List<String> documentTitles) {
        if (query == null || query.isBlank()) {
            return Collections.emptyList();
        }

        List<String> terms = extractTerms(query);
        if (terms.isEmpty()) {
            return Collections.emptyList();
        }

        Set<String> normalizedTitles = normalizeTitles(documentTitles);

        return documents.stream()
                .filter(document -> normalizedTitles.isEmpty() || normalizedTitles.contains(normalize(document.title())))
                .map(document -> Map.entry(document, score(document, terms)))
                .filter(entry -> entry.getValue() > 0)
                .sorted(Comparator.comparingDouble(Map.Entry<SourceDocument, Double>::getValue).reversed())
                .limit(topK)
                .map(Map.Entry::getKey)
                .collect(Collectors.toList());
    }

    public List<DocumentLibraryItem> listDocuments() {
        Map<String, DocumentAccumulator> library = new LinkedHashMap<>();

        for (SourceDocument document : documents) {
            String department = stringMetadata(document, "department", "General");
            String type = stringMetadata(document, "type", "General");
            String indexedAt = stringMetadata(document, "indexedAt", Instant.now().toString());
            String key = normalize(document.title()) + "::" + normalize(department) + "::" + normalize(type);

            library.compute(key, (ignored, current) -> {
                if (current == null) {
                    return new DocumentAccumulator(document.id(), document.title(), department, type, indexedAt, 1);
                }
                current.chunkCount++;
                if (indexedAt.compareTo(current.indexedAt) > 0) {
                    current.indexedAt = indexedAt;
                }
                return current;
            });
        }

        return library.values().stream()
                .sorted(Comparator.comparing(DocumentAccumulator::indexedAt).reversed())
                .map(item -> new DocumentLibraryItem(
                        item.id,
                        item.title,
                        item.department,
                        item.type,
                        "Indexed",
                        item.indexedAt,
                        item.chunkCount
                ))
                .toList();
    }

    public List<String> suggestions(List<String> documentTitles, Integer limit) {
        int safeLimit = limit == null || limit < 1 ? 3 : Math.min(limit, 6);
        Set<String> normalizedTitles = normalizeTitles(documentTitles);

        List<SourceDocument> filtered = documents.stream()
                .filter(document -> normalizedTitles.isEmpty() || normalizedTitles.contains(normalize(document.title())))
                .limit(24)
                .toList();

        if (filtered.isEmpty()) {
            return List.of();
        }

        Map<String, Integer> keywordCounts = new HashMap<>();
        for (SourceDocument document : filtered) {
            for (String term : extractSuggestionTerms(document)) {
                keywordCounts.merge(term, 1, Integer::sum);
            }
        }

        List<String> topTerms = keywordCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .map(Map.Entry::getKey)
                .filter(term -> term.length() > 2)
                .limit(safeLimit)
                .toList();

        if (topTerms.isEmpty()) {
            return fallbackSuggestions(filtered, safeLimit);
        }

        List<String> suggestions = new ArrayList<>();
        for (int index = 0; index < topTerms.size(); index++) {
            String term = topTerms.get(index);
            suggestions.add(formatSuggestion(index, term));
        }

        return suggestions;
    }

    public void clear() {
        documents.clear();
    }

    private List<String> extractTerms(String text) {
        if (text == null || text.isBlank()) {
            return Collections.emptyList();
        }
        String normalized = text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9 ]", " ").trim();
        String[] terms = normalized.split("\\s+");
        List<String> result = new ArrayList<>();
        for (String term : terms) {
            if (!term.isBlank() && term.length() > 2) {
                result.add(term);
            }
        }
        return result;
    }

    private double score(SourceDocument document, List<String> terms) {
        double score = 0.0;
        String title = normalize(document.title());
        String snippet = normalize(document.snippet());

        for (String term : terms) {
            if (title.contains(term)) {
                score += 4.0;
            }
            if (snippet.contains(term)) {
                score += 2.0;
            }
        }

        if (title.contains(String.join(" ", terms))) {
            score += 6.0;
        }

        Map<String, Object> metadata = document.metadata();
        if (metadata != null && metadata.containsKey("department")) {
            String department = normalize(String.valueOf(metadata.get("department")));
            for (String term : terms) {
                if (department.contains(term)) {
                    score += 1.0;
                }
            }
        }

        return score;
    }

    private String normalize(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT).trim();
    }

    private String stringMetadata(SourceDocument document, String key, String fallback) {
        if (document.metadata() == null) {
            return fallback;
        }
        Object value = document.metadata().get(key);
        return value == null || String.valueOf(value).isBlank() ? fallback : String.valueOf(value);
    }

    private Set<String> normalizeTitles(List<String> documentTitles) {
        if (documentTitles == null || documentTitles.isEmpty()) {
            return Set.of();
        }

        return documentTitles.stream()
                .filter(Objects::nonNull)
                .map(this::normalize)
                .filter(title -> !title.isBlank())
                .collect(Collectors.toSet());
    }

    private List<String> extractSuggestionTerms(SourceDocument document) {
        String combined = (document.title() + " " + document.snippet()).toLowerCase(Locale.ROOT);
        String[] parts = combined.replaceAll("[^a-z0-9 ]", " ").split("\\s+");
        List<String> result = new ArrayList<>();
        for (String part : parts) {
            if (!part.isBlank() && part.length() > 3 && !STOP_WORDS.contains(part)) {
                result.add(part);
            }
        }
        return result;
    }

    private List<String> fallbackSuggestions(List<SourceDocument> documents, int limit) {
        List<String> defaults = new ArrayList<>();
        for (SourceDocument document : documents) {
            if (defaults.size() >= limit) {
                break;
            }
            String title = document.title() == null || document.title().isBlank() ? "this document" : document.title();
            defaults.add("What are the key points in " + title + "?");
        }
        return defaults;
    }

    private String formatSuggestion(int index, String term) {
        String readable = term.replace('-', ' ').trim();
        return switch (index % 3) {
            case 0 -> "What does the document say about " + readable + "?";
            case 1 -> "What process should be followed for " + readable + "?";
            default -> "What rules or requirements apply to " + readable + "?";
        };
    }

    private static final class DocumentAccumulator {
        private final String id;
        private final String title;
        private final String department;
        private final String type;
        private String indexedAt;
        private int chunkCount;

        private DocumentAccumulator(String id, String title, String department, String type, String indexedAt, int chunkCount) {
            this.id = id;
            this.title = title;
            this.department = department;
            this.type = type;
            this.indexedAt = indexedAt;
            this.chunkCount = chunkCount;
        }

        private String indexedAt() {
            return indexedAt;
        }
    }
}
