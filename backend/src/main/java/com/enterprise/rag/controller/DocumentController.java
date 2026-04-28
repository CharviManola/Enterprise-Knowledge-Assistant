package com.enterprise.rag.controller;

import com.enterprise.rag.dto.DocumentLibraryItem;
import com.enterprise.rag.dto.IngestTextRequest;
import com.enterprise.rag.dto.IngestionResponse;
import com.enterprise.rag.dto.SuggestionRequestDto;
import com.enterprise.rag.service.DocumentIngestionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {

    private final DocumentIngestionService ingestionService;

    public DocumentController(DocumentIngestionService ingestionService) {
        this.ingestionService = ingestionService;
    }

    @PostMapping("/ingest-text")
    public IngestionResponse ingestText(@Valid @RequestBody IngestTextRequest request) {
        return ingestionService.ingestText(request);
    }

    @GetMapping
    public List<DocumentLibraryItem> listDocuments() {
        return ingestionService.listDocuments();
    }

    @PostMapping("/suggestions")
    public List<String> suggestions(@RequestBody(required = false) SuggestionRequestDto request) {
        return ingestionService.suggestions(
                request == null ? null : request.documentTitles(),
                request == null ? null : request.limit()
        );
    }

    @PostMapping("/upload")
    public IngestionResponse upload(@RequestParam("files") List<MultipartFile> files,
                                    @RequestParam(value = "department", required = false) String department,
                                    @RequestParam(value = "type", required = false) String type) throws IOException {
        return ingestionService.ingestFiles(files, department, type);
    }

    @PostMapping("/reset")
    public IngestionResponse resetDocuments() {
        ingestionService.resetDocuments();
        return new IngestionResponse(0, 0, "Demo data reset successfully");
    }
}
