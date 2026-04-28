package com.enterprise.rag.service;

import com.enterprise.rag.config.GoogleGeminiProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Component
public class GoogleGeminiClient {

    private static final Logger log = LoggerFactory.getLogger(GoogleGeminiClient.class);
    private static final String BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
    private static final String DEFAULT_CHAT_MODEL = "gemini-2.5-flash";
    private static final String DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001";
    private static final Map<String, String> LEGACY_CHAT_MODEL_ALIASES = Map.of(
            "gemini-1.5-flash", DEFAULT_CHAT_MODEL,
            "gemini-1.5-flash-001", DEFAULT_CHAT_MODEL,
            "gemini-1.5-flash-002", DEFAULT_CHAT_MODEL,
            "gemini-2.0-flash", DEFAULT_CHAT_MODEL
    );
    private static final Map<String, String> LEGACY_EMBEDDING_MODEL_ALIASES = Map.of(
            "textembedding-gecko-001", DEFAULT_EMBEDDING_MODEL,
            "text-embedding-004", DEFAULT_EMBEDDING_MODEL,
            "embedding-001", DEFAULT_EMBEDDING_MODEL
    );
    private final RestTemplate restTemplate;
    private final GoogleGeminiProperties properties;

    public GoogleGeminiClient(RestTemplate restTemplate, GoogleGeminiProperties properties) {
        this.restTemplate = restTemplate;
        this.properties = properties;
    }

    public String chat(String systemPrompt, String userPrompt) {
        String model = resolveChatModel();
        String url = String.format("%s/%s:generateContent?key=%s", BASE_URL, model, properties.apiKey());

        Map<String, Object> request = new HashMap<>();
        List<Map<String, Object>> contents = new ArrayList<>();
        contents.add(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", userPrompt))
        ));
        request.put("contents", contents);
        request.put("systemInstruction", Map.of(
                "parts", List.of(Map.of("text", systemPrompt))
        ));
        request.put("generationConfig", Map.of("temperature", 0.25));

        try {
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(request, buildHeaders());
            ResponseEntity<Map> response = restTemplate.postForEntity(url, entity, Map.class);
            return extractMessage(response.getBody());
        } catch (HttpStatusCodeException ex) {
            log.error("Gemini chat failed: {} {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new GeminiException(buildServiceErrorMessage("chat", model, ex));
        } catch (Exception ex) {
            log.error("Gemini chat failed", ex);
            throw new GeminiException("Unable to generate response from Gemini: " + ex.getMessage());
        }
    }

    public List<Double> embedQuery(String text) {
        return embedText(text, "RETRIEVAL_QUERY", null);
    }

    public List<Double> embedDocument(String title, String text) {
        return embedText(text, "RETRIEVAL_DOCUMENT", title);
    }

    private List<Double> embedText(String text, String taskType, String title) {
        String model = resolveEmbeddingModel();
        String url = String.format("%s/%s:embedContent?key=%s", BASE_URL, model, properties.apiKey());
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("content", Map.of("parts", List.of(Map.of("text", text))));
        request.put("taskType", taskType);

        if (title != null && !title.isBlank()) {
            request.put("title", title);
        }

        Integer dimensions = properties.embeddingDimensions();
        if (dimensions != null && dimensions > 0) {
            request.put("outputDimensionality", dimensions);
        }

        try {
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(request, buildHeaders());
            ResponseEntity<Map> response = restTemplate.postForEntity(url, entity, Map.class);
            return extractEmbedding(response.getBody());
        } catch (HttpStatusCodeException ex) {
            log.error("Gemini embedding failed: {} {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new GeminiException(buildServiceErrorMessage("embedding", model, ex));
        } catch (Exception ex) {
            log.error("Gemini embedding failed", ex);
            throw new GeminiException("Unable to create embeddings: " + ex.getMessage());
        }
    }

    private String resolveChatModel() {
        return normalizeModel(properties.chatModel(), DEFAULT_CHAT_MODEL, LEGACY_CHAT_MODEL_ALIASES, "chat");
    }

    private String resolveEmbeddingModel() {
        return normalizeModel(properties.embeddingModel(), DEFAULT_EMBEDDING_MODEL, LEGACY_EMBEDDING_MODEL_ALIASES, "embedding");
    }

    private String normalizeModel(String configuredModel,
                                  String fallbackModel,
                                  Map<String, String> legacyAliases,
                                  String usage) {
        String candidate = configuredModel == null || configuredModel.isBlank() ? fallbackModel : configuredModel.trim();
        String normalized = legacyAliases.getOrDefault(candidate, candidate);
        if (!normalized.equals(candidate)) {
            log.warn("Configured Gemini {} model '{}' is retired. Falling back to '{}'.", usage, candidate, normalized);
        }
        return normalized;
    }

    private String buildServiceErrorMessage(String operation, String model, HttpStatusCodeException ex) {
        if (ex.getStatusCode().value() == 404) {
            return "Gemini " + operation + " model '" + model + "' was not found. Check your model configuration and API access.";
        }
        return "Gemini " + operation + " service error: " + ex.getStatusCode();
    }

    private HttpHeaders buildHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    @SuppressWarnings("unchecked")
    private String extractMessage(Map body) {
        if (body == null) {
            return "I could not generate a response at this time.";
        }

        Object candidates = body.get("candidates");
        if (candidates instanceof List<?> candidateList && !candidateList.isEmpty()) {
            Object first = candidateList.get(0);
            if (first instanceof Map<?, ?> candidate) {
                Object content = candidate.get("content");
                if (content instanceof Map<?, ?> contentMap) {
                    Object parts = contentMap.get("parts");
                    if (parts instanceof List<?> partsList && !partsList.isEmpty()) {
                        Object firstPart = partsList.get(0);
                        if (firstPart instanceof Map<?, ?> part) {
                            Object text = part.get("text");
                            if (text instanceof String) {
                                return (String) text;
                            }
                        }
                    }
                }
            }
        }

        Object responseText = body.get("output");
        return responseText == null ? "I could not generate a response at this time." : responseText.toString();
    }

    @SuppressWarnings("unchecked")
    private List<Double> extractEmbedding(Map body) {
        if (body == null) {
            throw new GeminiException("Embedding response from Gemini was empty.");
        }

        Object embedding = body.get("embedding");
        if (embedding instanceof Map<?, ?> embeddingMap) {
            Object values = embeddingMap.get("values");
            if (values instanceof List<?> rawVector) {
                return rawVector.stream()
                        .filter(Number.class::isInstance)
                        .map(Number.class::cast)
                        .map(Number::doubleValue)
                        .toList();
            }
        }

        throw new GeminiException("Could not parse embedding from Gemini response.");
    }

    public static class GeminiException extends RuntimeException {
        public GeminiException(String message) {
            super(message);
        }
    }
}
