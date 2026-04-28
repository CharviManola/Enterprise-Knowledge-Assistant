package com.enterprise.rag.controller;

import com.enterprise.rag.dto.SearchRequestDto;
import com.enterprise.rag.dto.SearchResponse;
import com.enterprise.rag.service.RetrievalService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/search")
public class SearchController {

    private final RetrievalService retrievalService;

    public SearchController(RetrievalService retrievalService) {
        this.retrievalService = retrievalService;
    }

    @PostMapping
    public SearchResponse search(@Valid @RequestBody SearchRequestDto request) {
        return new SearchResponse(request.query(), retrievalService.search(request.query(), request.topK(), request.documentTitles()));
    }
}
