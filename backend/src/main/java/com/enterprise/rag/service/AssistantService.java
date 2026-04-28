package com.enterprise.rag.service;

import com.enterprise.rag.dto.ChatRequest;
import com.enterprise.rag.dto.ChatResponse;
import com.enterprise.rag.dto.SourceDocument;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class AssistantService {

    private final GoogleGeminiClient geminiClient;
    private final RetrievalService retrievalService;

    public AssistantService(GoogleGeminiClient geminiClient, RetrievalService retrievalService) {
        this.geminiClient = geminiClient;
        this.retrievalService = retrievalService;
    }

    public ChatResponse chat(ChatRequest request) {
        List<SourceDocument> sources = retrievalService.search(request.question(), request.topK(), request.documentTitles());
        String sessionId = request.sessionId() == null || request.sessionId().isBlank()
                ? UUID.randomUUID().toString()
                : request.sessionId();

        if (sources.isEmpty()) {
            String answer = "I could not find relevant information for that question in the documents indexed in this workspace. " +
                    "Please index a document that covers this topic and try again.";
            return new ChatResponse(answer, sessionId, List.of(), Instant.now());
        }

        String context = buildContext(sources);

        String systemPrompt = buildSystemPrompt(request.question(), request.documentTitles());

        String userPrompt = "Question:\n" + request.question() + "\n\nRetrieved context:\n" + context;

        String answer = geminiClient.chat(systemPrompt, userPrompt);

        return new ChatResponse(answer, sessionId, sources, Instant.now());
    }

    private String buildSystemPrompt(String question, List<String> documentTitles) {
        String scopeHint = documentTitles == null || documentTitles.isEmpty()
                ? "Use all relevant indexed documents in the provided context."
                : "Only use the explicitly selected active document context.";
        String comparisonHint = isComparisonQuestion(question)
                ? "The user is asking for a comparison. Respond with a compact comparison structure that calls out similarities, differences, and the document titles supporting each point."
                : "Respond with a direct grounded answer.";

        return "You are an enterprise documentation assistant. " +
                "Answer only from the provided context. If the context is insufficient, say what is missing " +
                "and suggest the next document to index. Cite source titles inline when useful. " +
                "Keep answers concise, practical, and security-aware. " +
                scopeHint + " " + comparisonHint;
    }

    private String buildContext(List<SourceDocument> sources) {
        if (sources == null || sources.isEmpty()) {
            return "No documents were found for this question.";
        }

        StringBuilder context = new StringBuilder();
        for (SourceDocument source : sources) {
            context.append("Title: ").append(source.title()).append("\n");
            context.append(source.snippet()).append("\n");
            context.append("---\n");
        }
        return context.toString().trim();
    }

    private boolean isComparisonQuestion(String question) {
        if (question == null || question.isBlank()) {
            return false;
        }

        String normalized = question.toLowerCase();
        return normalized.contains("compare")
                || normalized.contains("difference")
                || normalized.contains(" vs ")
                || normalized.startsWith("vs ")
                || normalized.endsWith(" vs");
    }
}
