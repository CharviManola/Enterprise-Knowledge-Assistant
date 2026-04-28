package com.enterprise.rag.service;

import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

@Component
public class DocumentTextExtractor {

    private static final Set<String> TEXT_EXTENSIONS = Set.of(
            "txt", "md", "markdown", "csv", "json", "log", "xml", "yaml", "yml"
    );

    public ExtractedDocument extract(MultipartFile file) throws IOException {
        String filename = file.getOriginalFilename();
        String safeFilename = filename == null || filename.isBlank() ? "Untitled" : filename;
        String extension = getExtension(safeFilename);

        return switch (extension) {
            case "docx" -> new ExtractedDocument(safeFilename, extractDocx(file));
            default -> {
                if (TEXT_EXTENSIONS.contains(extension)) {
                    yield new ExtractedDocument(safeFilename, extractUtf8Text(file, safeFilename));
                }
                throw new IOException("Unsupported file type '" + extension + "' for " + safeFilename +
                        ". Supported types: .txt, .md, .csv, .json, .log, .xml, .yaml, .yml, .docx");
            }
        };
    }

    private String extractDocx(MultipartFile file) throws IOException {
        try (InputStream inputStream = file.getInputStream();
             XWPFDocument document = new XWPFDocument(inputStream);
             XWPFWordExtractor extractor = new XWPFWordExtractor(document)) {
            String text = normalize(extractor.getText());
            if (text.isBlank()) {
                throw new IOException("The DOCX file '" + file.getOriginalFilename() + "' did not contain readable text.");
            }
            return text;
        }
    }

    private String extractUtf8Text(MultipartFile file, String filename) throws IOException {
        String text = new String(file.getBytes(), StandardCharsets.UTF_8);
        if (looksBinary(text)) {
            throw new IOException("The file '" + filename + "' does not look like readable text.");
        }
        return normalize(text);
    }

    private boolean looksBinary(String text) {
        if (text == null || text.isBlank()) {
            return false;
        }

        int suspicious = 0;
        int inspected = Math.min(text.length(), 4000);
        for (int index = 0; index < inspected; index++) {
            char current = text.charAt(index);
            if (Character.isISOControl(current) && !Character.isWhitespace(current)) {
                suspicious++;
            }
        }

        return suspicious > inspected * 0.05;
    }

    private String normalize(String text) {
        return text == null ? "" : text.replace("\r\n", "\n").trim();
    }

    private String getExtension(String filename) {
        int separator = filename.lastIndexOf('.');
        if (separator < 0 || separator == filename.length() - 1) {
            return "";
        }
        return filename.substring(separator + 1).toLowerCase(Locale.ROOT);
    }

    public record ExtractedDocument(String title, String content) {
    }
}
