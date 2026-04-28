package com.enterprise.rag.controller;

import com.enterprise.rag.service.GoogleGeminiClient;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.client.HttpClientErrorException;

import java.time.Instant;
import java.util.stream.Collectors;

@ControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex, HttpServletRequest request) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .collect(Collectors.joining("; "));
        return error(HttpStatus.BAD_REQUEST, "Validation failed", message, request.getRequestURI());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleBadRequest(HttpMessageNotReadableException ex, HttpServletRequest request) {
        return error(HttpStatus.BAD_REQUEST, "Malformed request", ex.getMostSpecificCause().getMessage(), request.getRequestURI());
    }

    @ExceptionHandler(HttpClientErrorException.class)
    public ResponseEntity<ErrorResponse> handleClientError(HttpClientErrorException ex, HttpServletRequest request) {
        return error(HttpStatus.valueOf(ex.getRawStatusCode()), "Remote service error", ex.getStatusText(), request.getRequestURI());
    }

    @ExceptionHandler(GoogleGeminiClient.GeminiException.class)
    public ResponseEntity<ErrorResponse> handleGeminiError(GoogleGeminiClient.GeminiException ex, HttpServletRequest request) {
        return error(HttpStatus.BAD_GATEWAY, "Gemini service error", ex.getMessage(), request.getRequestURI());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleGeneric(Exception ex, HttpServletRequest request) {
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "Internal server error", ex.getMessage(), request.getRequestURI());
    }

    private ResponseEntity<ErrorResponse> error(HttpStatus status, String error, String message, String path) {
        ErrorResponse body = new ErrorResponse(status.value(), error, message, path, Instant.now().toString());
        return ResponseEntity.status(status).header(HttpHeaders.CONTENT_TYPE, "application/json").body(body);
    }

    public record ErrorResponse(int status, String error, String message, String path, String timestamp) {
    }
}
