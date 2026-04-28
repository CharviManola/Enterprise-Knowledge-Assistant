import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Copy,
  FileText,
  FolderOpen,
  Library,
  Loader2,
  MessageSquare,
  RefreshCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import './styles.css';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';

const DEPARTMENTS = ['Security', 'HR', 'Finance', 'Engineering'];
const DOCUMENT_TYPES = ['Policy', 'SOP', 'Guidelines'];
const PROCESS_STEPS = ['Uploading', 'Extracting', 'Indexing'];
const SIDEBAR_ITEMS = [
  { id: 'chat', label: 'Chat Assistant', icon: MessageSquare },
  { id: 'suggestions', label: 'Quick Suggestions', icon: Sparkles },
  { id: 'document', label: 'Active Document', icon: FileText },
  { id: 'knowledge', label: 'Company Knowledge', icon: Library },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'about', 'into', 'what', 'when', 'where',
  'which', 'will', 'would', 'could', 'should', 'have', 'has', 'had', 'there', 'their', 'them', 'then',
  'than', 'does', 'doesnt', 'cant', 'into', 'across', 'document', 'documents', 'internal',
]);

const EMPTY_MANUAL_DRAFT = {
  title: '',
  content: '',
  department: 'Security',
  type: 'Policy',
};

function createId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sleep(duration) {
  return new Promise((resolve) => setTimeout(resolve, duration));
}

function readJsonSafely(text) {
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const text = await response.text();
  const data = readJsonSafely(text);

  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status})`);
  }

  return data;
}

function formatDateTime(value) {
  if (!value) {
    return 'Just now';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatDate(value) {
  if (!value) {
    return 'Just now';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

function formatTime(value) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function normalizeTopic(question) {
  const clean = question.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').trim();
  if (!clean) {
    return 'General Questions';
  }

  const phraseRules = [
    { label: 'Password Policy', terms: ['password', 'credential', 'mfa'] },
    { label: 'Incident Response', terms: ['incident', 'response', 'breach'] },
    { label: 'Data Access', terms: ['data access', 'permission', 'entitlement', 'access'] },
    { label: 'Data Classification', terms: ['classification', 'confidential', 'sensitive'] },
    { label: 'SOP Guidance', terms: ['sop', 'process', 'workflow'] },
    { label: 'Policy Review', terms: ['policy', 'rule', 'guideline'] },
  ];

  const match = phraseRules.find((rule) => rule.terms.some((term) => clean.includes(term)));
  if (match) {
    return match.label;
  }

  return clean
    .split(/\s+/)
    .slice(0, 3)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function extractKeywords(text) {
  const clean = text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ');
  return Array.from(new Set(
    clean
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
      .slice(0, 8),
  ));
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function groupSourcesByDocument(sources) {
  const groups = new Map();

  sources.forEach((source) => {
    const existing = groups.get(source.title);
    if (existing) {
      if (!existing.snippets.includes(source.snippet)) {
        existing.snippets.push(source.snippet);
      }
    } else {
      groups.set(source.title, {
        title: source.title,
        snippets: [source.snippet],
        items: [source],
      });
    }
  });

  return Array.from(groups.values());
}

function getConfidenceLevel(groups) {
  if (groups.length >= 2) {
    return 'High';
  }

  if (groups.length === 1 && groups[0].snippets.length >= 2) {
    return 'Medium';
  }

  return groups.length === 0 ? 'Low' : 'Low';
}

function compareByIndexedAt(left, right) {
  return new Date(right.indexedAt || 0).getTime() - new Date(left.indexedAt || 0).getTime();
}

function LogoMark() {
  return (
    <div className="relative grid h-12 w-12 place-items-center rounded-2xl border border-white/18 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]">
      <FileText className="h-5 w-5 text-white" />
      <Sparkles className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-[#117462] p-0.5 text-white shadow-lg" />
    </div>
  );
}

function truncateTitle(value) {
  if (!value) {
    return 'Conversation';
  }

  return value.length > 38 ? `${value.slice(0, 38)}...` : value;
}

function SidebarNav({ activeSection, onSelect, onNewChat, historyItems, activeHistoryId, onSelectHistory }) {
  return (
    <aside className="flex flex-col gap-4 rounded-[30px] border border-[#d6e8df] bg-white/92 p-5 shadow-[0_25px_70px_rgba(15,23,42,0.08)] backdrop-blur-xl">
      <button
        type="button"
        onClick={onNewChat}
        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0d5d4f] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0a4f43]"
      >
        <MessageSquare className="h-4 w-4" />
        New Chat
      </button>

      <div>
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#81928a]">
          Assistant Workspace
        </p>
        <div className="space-y-1.5">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-sm transition ${
                  isActive
                    ? 'bg-[#eef7f2] text-[#0e4f42] shadow-[inset_0_0_0_1px_rgba(13,93,79,0.08)]'
                    : 'text-[#4d6359] hover:bg-[#f4faf7] hover:text-[#173c33]'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-[#0d5d4f]' : 'text-[#83958b]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#81928a]">
          Chat History
        </p>
        {historyItems.length > 0 ? (
          <div className="space-y-1.5">
            {historyItems.map((item) => {
              const isActive = activeHistoryId === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectHistory(item.id)}
                  className={`w-full rounded-2xl px-3.5 py-3 text-left transition ${
                    isActive
                      ? 'bg-[#eef7f2] text-[#0e4f42] shadow-[inset_0_0_0_1px_rgba(13,93,79,0.08)]'
                      : 'text-[#4d6359] hover:bg-[#f4faf7] hover:text-[#173c33]'
                  }`}
                >
                  <p className="text-sm font-medium">{truncateTitle(item.title)}</p>
                  <p className="mt-1 text-xs text-[#81928a]">{formatDateTime(item.updatedAt)}</p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#d7e5de] bg-[#fafdfb] px-4 py-4 text-sm text-[#768a81]">
            No previous chats yet.
          </div>
        )}
      </div>

      <div className="mt-auto rounded-[24px] border border-[#dce9e2] bg-[#f7fbf9] p-4">
        <div className="text-sm font-semibold text-[#0f473b]">KnowVerse AI</div>
        <p className="mt-2 text-sm leading-6 text-[#688176]">
          Internal knowledge demo workspace. Upload documents, query the active document, or search across all indexed material.
        </p>
      </div>
    </aside>
  );
}

function AppHeader({ searchQuery, onSearchChange, onOpenSettings }) {
  return (
    <header className="rounded-[28px] border border-white/10 bg-[linear-gradient(135deg,#09483f_0%,#0d5d4f_46%,#073a33_100%)] px-5 py-4 text-white shadow-[0_24px_80px_rgba(7,58,51,0.35)]">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-4">
          <LogoMark />
          <div>
            <p className="text-2xl font-semibold tracking-tight">KnowVerse AI</p>
            <p className="text-sm text-white/80">Internal Knowledge Assistant</p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3 xl:max-w-[760px] xl:flex-row xl:items-center xl:justify-end">
          <div className="flex flex-1 items-center gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur">
            <Search className="h-4 w-4 text-white/70" />
            <input
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search across documents..."
              className="w-full border-none bg-transparent p-0 text-sm text-white placeholder:text-white/55 focus:ring-0"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-white/20 bg-white/8 px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span className="h-2.5 w-2.5 rounded-full bg-[#7ee787]" />
                Demo Mode
              </div>
              <p className="text-sm text-white/78">Open for all</p>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/8 px-4 py-3 text-sm font-medium text-white transition hover:bg-white/12"
            >
              <Settings className="h-4 w-4" />
              Settings
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

function MetadataPicker({ department, type, onDepartmentChange, onTypeChange }) {
  return (
    <div className="grid gap-4">
      <div className="rounded-[24px] border border-[#dce8e2] bg-white p-4">
        <p className="text-sm font-semibold text-[#23453d]">Select Department</p>
        <div className="mt-4 grid gap-2">
          {DEPARTMENTS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onDepartmentChange(item)}
              className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm transition ${
                department === item
                  ? 'border-[#0d5d4f] bg-[#edf8f2] text-[#0f473b]'
                  : 'border-[#dce8e2] bg-[#fbfdfc] text-[#667d72] hover:bg-[#f6fbf8]'
              }`}
            >
              <span className={`h-3 w-3 rounded-full ${department === item ? 'bg-[#0d5d4f]' : 'bg-[#d7e4dd]'}`} />
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-[24px] border border-[#dce8e2] bg-white p-4">
        <p className="text-sm font-semibold text-[#23453d]">Select Type</p>
        <div className="mt-4 grid gap-2">
          {DOCUMENT_TYPES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onTypeChange(item)}
              className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm transition ${
                type === item
                  ? 'border-[#0d5d4f] bg-[#edf8f2] text-[#0f473b]'
                  : 'border-[#dce8e2] bg-[#fbfdfc] text-[#667d72] hover:bg-[#f6fbf8]'
              }`}
            >
              <span className={`h-3 w-3 rounded-full ${type === item ? 'bg-[#0d5d4f]' : 'bg-[#d7e4dd]'}`} />
              {item}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProcessingCard({ currentStep }) {
  return (
    <div className="rounded-[26px] border border-[#d9e8e1] bg-white p-5 shadow-[0_12px_35px_rgba(15,23,42,0.04)]">
      <div className="flex items-center gap-2 text-sm font-semibold text-[#0f473b]">
        <Loader2 className="h-4 w-4 animate-spin text-[#0d5d4f]" />
        Processing your document...
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {PROCESS_STEPS.map((step, index) => {
          const isDone = index < currentStep;
          const isCurrent = index === currentStep;
          return (
            <div key={step} className="relative">
              <div className="flex items-center gap-3">
                <span
                  className={`grid h-9 w-9 place-items-center rounded-full border text-sm font-semibold ${
                    isDone || isCurrent
                      ? 'border-[#0d5d4f] bg-[#0d5d4f] text-white'
                      : 'border-[#d7e5df] bg-[#f7fbf9] text-[#6c8479]'
                  }`}
                >
                  {isDone ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
                </span>
                <span className={`text-sm font-medium ${isCurrent || isDone ? 'text-[#0f473b]' : 'text-[#74887f]'}`}>
                  {step}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ActiveDocumentCard({ activeDocument, onUpload, onManual }) {
  return (
    <section className="rounded-[28px] border border-[#dbe8e2] bg-white p-5 shadow-[0_20px_60px_rgba(15,23,42,0.06)]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#edf8f2] text-[#0d5d4f]">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#23453d]">Active Document</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#133b33]">
              {activeDocument ? activeDocument.title : 'No active document selected'}
            </h2>
            {activeDocument ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Department: {activeDocument.department}
                </span>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
                  Type: {activeDocument.type}
                </span>
                <span className="rounded-full border border-[#dbe8e2] bg-white px-3 py-1 text-xs font-semibold text-[#5f746a]">
                  Status: Indexed
                </span>
              </div>
            ) : (
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6a8177]">
                Upload your first document to activate guided chat and build your company knowledge library.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onManual}
            className="rounded-2xl border border-[#d4e3dc] bg-[#f7fbf9] px-4 py-2.5 text-sm font-semibold text-[#0d5d4f] transition hover:bg-[#eef7f2]"
          >
            Add Manual Entry
          </button>
          <button
            type="button"
            onClick={onUpload}
            className="rounded-2xl border border-[#d4e3dc] bg-white px-4 py-2.5 text-sm font-semibold text-[#0f473b] transition hover:bg-[#f7fbf9]"
          >
            {activeDocument ? 'Upload Another Document' : 'Upload Document'}
          </button>
        </div>
      </div>
    </section>
  );
}

function IntakeCard({
  mode,
  onModeChange,
  manualDraft,
  onManualDraftChange,
  pendingDocument,
  onSelectFile,
  onDepartmentChange,
  onTypeChange,
  onProcess,
  isProcessing,
  processingStep,
}) {
  const selectedDepartment = pendingDocument ? pendingDocument.department : manualDraft.department;
  const selectedType = pendingDocument ? pendingDocument.type : manualDraft.type;
  const readyToProcess = pendingDocument || (mode === 'manual' && manualDraft.title.trim() && manualDraft.content.trim());

  return (
    <div className="rounded-[28px] border border-[#dbe8e2] bg-white p-5 shadow-[0_20px_50px_rgba(15,23,42,0.05)]">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div>
          <p className="text-sm font-semibold text-[#23453d]">Document Intake</p>
          <h3 className="mt-1 text-2xl font-semibold tracking-tight text-[#143b33]">
            Add company knowledge to KnowVerse AI
          </h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#70857b]">
            Choose a file or paste a handbook excerpt. Department and type are required before processing.
          </p>
        </div>
        <div className="inline-flex rounded-2xl border border-[#d7e5df] bg-[#f7fbf9] p-1">
          <button
            type="button"
            onClick={() => onModeChange('upload')}
            className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
              mode === 'upload' ? 'bg-white text-[#0d5d4f] shadow-sm' : 'text-[#70857b]'
            }`}
          >
            Upload File
          </button>
          <button
            type="button"
            onClick={() => onModeChange('manual')}
            className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
              mode === 'manual' ? 'bg-white text-[#0d5d4f] shadow-sm' : 'text-[#70857b]'
            }`}
          >
            Paste Text
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div className="mt-5 grid gap-4 xl:grid-cols-[1.2fr_1fr]">
          <div className="rounded-[24px] border border-dashed border-[#cfe0d8] bg-[#f8fbf9] p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[#0f473b]">Upload a source document</p>
                <p className="mt-2 text-sm leading-6 text-[#71867d]">
                  Supported file types: `.txt`, `.md`, `.csv`, `.json`, `.xml`, `.yaml`, `.docx`.
                </p>
              </div>
              <button
                type="button"
                onClick={onSelectFile}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#0d5d4f] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#094a3f]"
              >
                <UploadCloud className="h-4 w-4" />
                {pendingDocument ? 'Replace file' : 'Choose file'}
              </button>
            </div>

            {pendingDocument ? (
              <div className="mt-5 rounded-[22px] border border-[#d6e7df] bg-white p-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#eef7f2] text-[#0d5d4f]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#12392f]">{pendingDocument.title}</p>
                    <p className="text-sm text-[#74897f]">Ready for indexing once metadata is confirmed.</p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <MetadataPicker
            department={selectedDepartment}
            type={selectedType}
            onDepartmentChange={onDepartmentChange}
            onTypeChange={onTypeChange}
          />
        </div>
      ) : (
        <div className="mt-5 grid gap-4 xl:grid-cols-[1.25fr_1fr]">
          <div className="rounded-[24px] border border-[#dce8e2] bg-[#f8fbf9] p-5">
            <div className="grid gap-4">
              <div>
                <label className="text-sm font-semibold text-[#23453d]">Document Name</label>
                <input
                  value={manualDraft.title}
                  onChange={(event) => onManualDraftChange('title', event.target.value)}
                  placeholder="Security Handbook"
                  className="mt-2 w-full rounded-2xl border border-[#d5e5dd] bg-white px-4 py-3 text-sm text-[#153a31] placeholder:text-[#8ea098] focus:border-[#0d5d4f] focus:ring-[#0d5d4f]"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-[#23453d]">Document Content</label>
                <textarea
                  value={manualDraft.content}
                  onChange={(event) => onManualDraftChange('content', event.target.value)}
                  rows="6"
                  placeholder="Paste a policy, SOP, or guidelines excerpt..."
                  className="mt-2 w-full rounded-2xl border border-[#d5e5dd] bg-white px-4 py-3 text-sm leading-6 text-[#153a31] placeholder:text-[#8ea098] focus:border-[#0d5d4f] focus:ring-[#0d5d4f]"
                />
              </div>
            </div>
          </div>

          <MetadataPicker
            department={selectedDepartment}
            type={selectedType}
            onDepartmentChange={onDepartmentChange}
            onTypeChange={onTypeChange}
          />
        </div>
      )}

      <div className="mt-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="rounded-[24px] border border-[#dce8e2] bg-[#f8fbf9] px-4 py-3 text-sm leading-6 text-[#60786d]">
          This document will be stored in the <span className="font-semibold text-[#0d5d4f]">Company Knowledge Library</span> and set as the active document.
        </div>
        <button
          type="button"
          onClick={onProcess}
          disabled={!readyToProcess || isProcessing}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0d5d4f] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#094a3f] disabled:cursor-not-allowed disabled:opacity-55"
        >
          {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          Confirm &amp; Process
        </button>
      </div>

      {isProcessing ? <div className="mt-5"><ProcessingCard currentStep={processingStep} /></div> : null}
    </div>
  );
}

function ChatBubble({ message }) {
  const isAssistant = message.role === 'assistant';

  return (
    <div className={`flex ${isAssistant ? 'justify-start' : 'justify-end'}`}>
      <div className={`max-w-[88%] rounded-[26px] px-4 py-3 shadow-[0_10px_30px_rgba(15,23,42,0.04)] ${
        isAssistant
          ? 'border border-[#dce8e2] bg-[#f8fbf9] text-[#21453c]'
          : 'border border-[#b7d7cb] bg-[#eef7f3] text-[#0f473b]'
      }`}>
        {message.title ? (
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
            {isAssistant ? <Bot className="h-4 w-4 text-[#0d5d4f]" /> : <FileText className="h-4 w-4 text-[#0d5d4f]" />}
            {message.title}
          </div>
        ) : null}
        <p className="whitespace-pre-wrap text-sm leading-7">{message.text}</p>
        <p className="mt-2 text-right text-[11px] text-[#7f9189]">{formatTime(message.timestamp)}</p>
      </div>
    </div>
  );
}

function SuggestionsRow({ disabled, loading, suggestions, onSelect }) {
  return (
    <div>
      <p className="mb-3 text-sm font-semibold text-[#27483f]">Quick Suggestions</p>
      {loading ? (
        <div className="inline-flex items-center gap-2 rounded-2xl border border-[#dce8e2] bg-white px-4 py-3 text-sm text-[#537067]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0d5d4f]" />
          Reading document and generating suggestions...
        </div>
      ) : suggestions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSelect(suggestion)}
              disabled={disabled}
              className="rounded-full border border-[#d9e6df] bg-[#f7fbf9] px-4 py-2 text-sm text-[#3d5a51] transition hover:border-[#b9d5c8] hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[#768a81]">
          Upload and index a document to get document-aware question suggestions.
        </p>
      )}
    </div>
  );
}

function KnowledgeLibraryPanel({
  documents,
  searchQuery,
  onSearchChange,
  departmentFilter,
  typeFilter,
  onDepartmentFilterChange,
  onTypeFilterChange,
  onUploadFirstDocument,
  onSelectDocument,
  activeDocumentId,
}) {
  return (
    <section className="rounded-[28px] border border-[#dbe8e2] bg-white p-5 shadow-[0_18px_45px_rgba(15,23,42,0.05)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-[#173c33]">Company Knowledge Library</h3>
          <p className="mt-1 text-sm text-[#6d8279]">Search, filter, and review indexed company documents.</p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-[#d9e6df] bg-[#f8fbf9] px-4 py-3">
        <div className="flex items-center gap-3">
          <Search className="h-4 w-4 text-[#7a8f85]" />
          <input
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search documents..."
            className="w-full border-none bg-transparent p-0 text-sm text-[#143b33] placeholder:text-[#8ca096] focus:ring-0"
          />
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <select
          value={departmentFilter}
          onChange={(event) => onDepartmentFilterChange(event.target.value)}
          className="rounded-2xl border border-[#d8e5de] bg-white px-4 py-3 text-sm text-[#27483f] focus:border-[#0d5d4f] focus:ring-[#0d5d4f]"
        >
          <option value="All">Department: All</option>
          {DEPARTMENTS.map((department) => (
            <option key={department} value={department}>{department}</option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(event) => onTypeFilterChange(event.target.value)}
          className="rounded-2xl border border-[#d8e5de] bg-white px-4 py-3 text-sm text-[#27483f] focus:border-[#0d5d4f] focus:ring-[#0d5d4f]"
        >
          <option value="All">Type: All</option>
          {DOCUMENT_TYPES.map((type) => (
            <option key={type} value={type}>{type}</option>
          ))}
        </select>
      </div>

      {documents.length === 0 ? (
        <div className="mt-5 rounded-[24px] border border-dashed border-[#d7e5de] bg-[#fafdfb] p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#edf8f2] text-[#0d5d4f]">
            <FolderOpen className="h-5 w-5" />
          </div>
          <p className="mt-4 text-base font-semibold text-[#173c33]">No documents uploaded yet</p>
          <p className="mt-2 text-sm leading-6 text-[#768a81]">
            Upload your first document to populate the company knowledge library and unlock chat.
          </p>
          <button
            type="button"
            onClick={onUploadFirstDocument}
            className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#0d5d4f] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#094a3f]"
          >
            <UploadCloud className="h-4 w-4" />
            Upload your first document
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {documents.map((document) => {
            const isActive = document.id === activeDocumentId;
            return (
              <button
                key={document.id}
                type="button"
                onClick={() => onSelectDocument(document.id)}
                className={`w-full rounded-[22px] border p-4 text-left transition ${
                  isActive
                    ? 'border-[#0d5d4f] bg-[#edf8f2] shadow-[0_10px_30px_rgba(13,93,79,0.08)]'
                    : 'border-[#dde8e3] bg-[#fbfdfc] hover:bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-1 grid h-10 w-10 place-items-center rounded-2xl bg-white text-[#0d5d4f]">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#143a32]">{document.title}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                          {document.department}
                        </span>
                        <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-700">
                          {document.type}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-[#7f9289]">{formatDate(document.indexedAt)}</p>
                    <p className="mt-2 text-xs font-semibold text-[#61766d]">{document.chunkCount} chunk(s)</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function MetricCard({ label, value }) {
  return (
    <div className="rounded-[22px] border border-[#dce8e2] bg-[#fbfdfc] p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a9b92]">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-[#123a31]">{value}</p>
    </div>
  );
}

function InsightsPanel({ totalDocuments, questionsAsked, topics }) {
  const maxCount = topics[0]?.count || 1;

  return (
    <section className="rounded-[28px] border border-[#dbe8e2] bg-white p-5 shadow-[0_18px_45px_rgba(15,23,42,0.05)]">
      <div>
        <h3 className="text-xl font-semibold text-[#173c33]">Insights</h3>
        <p className="mt-1 text-sm text-[#6d8279]">Dynamic analytics based on the current indexed workspace.</p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard label="Documents Indexed" value={totalDocuments} />
        <MetricCard label="Questions Asked" value={questionsAsked} />
        <MetricCard label="Topics" value={topics.length} />
      </div>

      <div className="mt-5">
        <p className="text-sm font-semibold text-[#23453d]">Most Asked Topics</p>
        {topics.length === 0 ? (
          <div className="mt-3 rounded-[22px] border border-dashed border-[#d7e5de] bg-[#fafdfb] p-5 text-center text-sm text-[#768a81]">
            No topics yet
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {topics.slice(0, 5).map((topic, index) => (
              <div key={topic.topic} className="grid grid-cols-[24px_minmax(0,1fr)_40px] items-center gap-3 text-sm">
                <span className="font-semibold text-[#789087]">{index + 1}</span>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-[#26483f]">{topic.topic}</span>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-[#edf4f0]">
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,#0d5d4f_0%,#117462_100%)]"
                      style={{ width: `${(topic.count / maxCount) * 100}%` }}
                    />
                  </div>
                </div>
                <span className="text-right font-semibold text-[#4c6359]">{topic.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function HighlightedText({ text, keywords }) {
  if (!text) {
    return null;
  }

  if (!keywords.length) {
    return <>{text}</>;
  }

  const pattern = new RegExp(`(${keywords.map(escapeRegExp).join('|')})`, 'ig');
  const parts = text.split(pattern);

  return (
    <>
      {parts.map((part, index) => {
        const lower = part.toLowerCase();
        const isMatch = keywords.some((keyword) => keyword.toLowerCase() === lower);
        return isMatch ? (
          <mark key={`${part}-${index}`} className="rounded bg-[#fff5c2] px-1 text-[#7b5b00]">
            {part}
          </mark>
        ) : (
          <React.Fragment key={`${part}-${index}`}>{part}</React.Fragment>
        );
      })}
    </>
  );
}

function TransparencyPanel({
  groupedSources,
  expandedSourceTitle,
  onToggleSource,
  latestQuestion,
  onUseSourceDocument,
}) {
  const keywords = extractKeywords(latestQuestion || '');
  const confidence = getConfidenceLevel(groupedSources);

  return (
    <section className="rounded-[28px] border border-[#dbe8e2] bg-white p-5 shadow-[0_18px_45px_rgba(15,23,42,0.05)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold text-[#173c33]">Answer Transparency</h3>
          <p className="mt-1 text-sm text-[#6d8279]">Real sources used for the most recent response, with semantic highlighting.</p>
        </div>
        <div className="rounded-full border border-[#dbe8e2] bg-[#f8fbf9] px-3 py-1 text-xs font-semibold text-[#0d5d4f]">
          Confidence: {confidence}
        </div>
      </div>

      {groupedSources.length === 0 ? (
        <div className="mt-4 rounded-[22px] border border-dashed border-[#d7e5de] bg-[#fafdfb] p-6 text-center text-sm text-[#768a81]">
          Ask a question to see real source documents and extracted snippets here.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {groupedSources.map((group) => {
            const isExpanded = expandedSourceTitle === group.title;
            const previewSnippet = group.snippets[0];
            return (
              <div key={group.title} className="rounded-[22px] border border-[#dde8e2] bg-[#fbfdfc] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#143a32]">{group.title}</p>
                    <p className="mt-1 text-xs uppercase tracking-[0.15em] text-[#80928a]">
                      {group.snippets.length} snippet(s) used
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onUseSourceDocument(group.title)}
                      className="rounded-2xl border border-[#d7e4dd] bg-white px-3 py-2 text-xs font-semibold text-[#0d5d4f]"
                    >
                      Use as active doc
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSource(group.title)}
                      className="inline-flex items-center gap-1 rounded-2xl border border-[#d7e4dd] bg-white px-3 py-2 text-xs font-semibold text-[#0d5d4f]"
                    >
                      {isExpanded ? 'Hide preview' : 'View preview'}
                      <ChevronDown className={`h-3.5 w-3.5 transition ${isExpanded ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-6 text-[#3c5a51]">
                  “<HighlightedText text={previewSnippet} keywords={keywords} />”
                </p>

                {isExpanded ? (
                  <div className="mt-4 space-y-3 rounded-[18px] border border-[#e1ebe6] bg-white p-4">
                    {group.snippets.map((snippet, index) => (
                      <div key={`${group.title}-${index}`} className="rounded-2xl bg-[#f8fbf9] p-3 text-sm leading-6 text-[#36534a]">
                        <HighlightedText text={snippet} keywords={keywords} />
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function SettingsPanel({ onClearChat, onResetDemoData, queryScope, onQueryScopeChange, hasMultipleDocuments }) {
  return (
    <section className="rounded-[28px] border border-[#dbe8e2] bg-white p-5 shadow-[0_18px_45px_rgba(15,23,42,0.05)]">
      <div>
        <h3 className="text-xl font-semibold text-[#173c33]">Settings</h3>
        <p className="mt-1 text-sm text-[#6d8279]">Functional controls for chat context and demo state.</p>
      </div>

      <div className="mt-4 space-y-3">
        <div className="rounded-[22px] border border-[#dce8e2] bg-[#fbfdfc] px-4 py-4">
          <p className="text-sm font-semibold text-[#173c33]">Retrieval Scope</p>
          <div className="mt-3 inline-flex rounded-2xl border border-[#d7e5df] bg-[#f7fbf9] p-1">
            <button
              type="button"
              onClick={() => onQueryScopeChange('active')}
              className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                queryScope === 'active' ? 'bg-white text-[#0d5d4f] shadow-sm' : 'text-[#70857b]'
              }`}
            >
              Use active document
            </button>
            <button
              type="button"
              onClick={() => onQueryScopeChange('all')}
              disabled={!hasMultipleDocuments}
              className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                queryScope === 'all' ? 'bg-white text-[#0d5d4f] shadow-sm' : 'text-[#70857b]'
              } disabled:cursor-not-allowed disabled:opacity-55`}
            >
              Use all documents
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClearChat}
          className="inline-flex w-full items-center justify-between rounded-[22px] border border-[#dce8e2] bg-[#fbfdfc] px-4 py-3 text-left transition hover:bg-[#f6fbf8]"
        >
          <span>
            <span className="block text-sm font-semibold text-[#173c33]">Clear chat</span>
            <span className="block text-sm text-[#70867c]">Remove all chat history but keep indexed documents.</span>
          </span>
          <RefreshCcw className="h-4 w-4 text-[#0d5d4f]" />
        </button>

        <button
          type="button"
          onClick={onResetDemoData}
          className="inline-flex w-full items-center justify-between rounded-[22px] border border-[#dce8e2] bg-[#fbfdfc] px-4 py-3 text-left transition hover:bg-[#f6fbf8]"
        >
          <span>
            <span className="block text-sm font-semibold text-[#173c33]">Reset demo</span>
            <span className="block text-sm text-[#70867c]">Clear documents, queries, active document, and live analytics.</span>
          </span>
          <RefreshCcw className="h-4 w-4 text-[#0d5d4f]" />
        </button>
      </div>
    </section>
  );
}

function buildWelcomeMessages(hasDocuments, activeDocument) {
  return hasDocuments
    ? [
        {
          id: createId('msg'),
          role: 'assistant',
          title: 'KnowVerse AI Assistant',
          text: activeDocument
            ? `Your active document is ${activeDocument.title}. Ask a grounded question or switch to "Use all documents" to query across the full library.`
            : 'Your knowledge library is ready. Select an active document or query across all indexed documents.',
          timestamp: new Date().toISOString(),
        },
      ]
    : [
        {
          id: createId('msg'),
          role: 'assistant',
          title: 'KnowVerse AI Assistant',
          text: 'Upload a document to start asking questions.',
          timestamp: new Date().toISOString(),
        },
      ];
}

function buildChatRecord({ id, messages, sessionId, answerSources }) {
  const firstUserMessage = messages.find((message) => message.role === 'user')?.text?.trim();

  return {
    id,
    title: firstUserMessage || 'Conversation',
    messages,
    sessionId,
    answerSources,
    updatedAt: new Date().toISOString(),
  };
}

function hasMeaningfulChat(messages) {
  return messages.some((message) => message.role === 'user');
}

function App() {
  const [activeSection, setActiveSection] = useState('chat');
  const [documents, setDocuments] = useState([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [activeDocumentId, setActiveDocumentId] = useState(null);
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryDepartmentFilter, setLibraryDepartmentFilter] = useState('All');
  const [libraryTypeFilter, setLibraryTypeFilter] = useState('All');
  const [intakeMode, setIntakeMode] = useState('upload');
  const [pendingDocument, setPendingDocument] = useState(null);
  const [manualDraft, setManualDraft] = useState(EMPTY_MANUAL_DRAFT);
  const [processing, setProcessing] = useState({ active: false, step: -1 });
  const [chatMessages, setChatMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [answerSources, setAnswerSources] = useState([]);
  const [questionHistory, setQuestionHistory] = useState([]);
  const [chatHistory, setChatHistory] = useState([]);
  const [activeHistoryId, setActiveHistoryId] = useState(null);
  const [queryScope, setQueryScope] = useState('active');
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [expandedSourceTitle, setExpandedSourceTitle] = useState(null);
  const [loadingAnswer, setLoadingAnswer] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const fileInputRef = useRef(null);
  const chatEndRef = useRef(null);
  const sectionRefs = {
    chat: useRef(null),
    suggestions: useRef(null),
    document: useRef(null),
    knowledge: useRef(null),
    insights: useRef(null),
    settings: useRef(null),
  };

  const activeDocument = useMemo(
    () => documents.find((document) => document.id === activeDocumentId) || null,
    [activeDocumentId, documents],
  );
  const hasDocuments = documents.length > 0;
  const latestQuestion = questionHistory[questionHistory.length - 1]?.question || '';
  const groupedSources = useMemo(() => groupSourcesByDocument(answerSources), [answerSources]);
  const historyItems = useMemo(
    () => [...chatHistory].sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()),
    [chatHistory],
  );
  const latestAssistantMessage = useMemo(
    () => [...chatMessages].reverse().find((message) => message.role === 'assistant'),
    [chatMessages],
  );
  const filteredDocuments = useMemo(() => {
    return documents
      .filter((document) => {
        const matchesSearch = !librarySearch.trim()
          || document.title.toLowerCase().includes(librarySearch.toLowerCase())
          || document.department.toLowerCase().includes(librarySearch.toLowerCase())
          || document.type.toLowerCase().includes(librarySearch.toLowerCase());
        const matchesDepartment = libraryDepartmentFilter === 'All' || document.department === libraryDepartmentFilter;
        const matchesType = libraryTypeFilter === 'All' || document.type === libraryTypeFilter;
        return matchesSearch && matchesDepartment && matchesType;
      })
      .sort(compareByIndexedAt);
  }, [documents, libraryDepartmentFilter, librarySearch, libraryTypeFilter]);
  const topics = useMemo(() => {
    const counts = new Map();

    questionHistory.forEach((entry) => {
      const topic = normalizeTopic(entry.question);
      counts.set(topic, (counts.get(topic) || 0) + 1);
    });

    return Array.from(counts.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((left, right) => right.count - left.count);
  }, [questionHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chatMessages, loadingAnswer]);

  useEffect(() => {
    if (!activeHistoryId) {
      return;
    }

    const record = buildChatRecord({
      id: activeHistoryId,
      messages: chatMessages,
      sessionId,
      answerSources,
    });

    setChatHistory((current) => current.map((item) => (item.id === activeHistoryId ? record : item)));
  }, [activeHistoryId, answerSources, chatMessages, sessionId]);

  useEffect(() => {
    void refreshDocuments();
  }, []);

  useEffect(() => {
    if (!documentsLoading) {
      if (!hasDocuments) {
        setActiveDocumentId(null);
        setQueryScope('active');
        setChatMessages(buildWelcomeMessages(false, null));
        return;
      }

      const activeStillExists = documents.some((document) => document.id === activeDocumentId);
      if (!activeStillExists) {
        setActiveDocumentId(documents[0].id);
      }
    }
  }, [documents, documentsLoading, activeDocumentId, hasDocuments]);

  useEffect(() => {
    if (!documentsLoading) {
      setChatMessages((current) => (
        current.length === 0 ? buildWelcomeMessages(hasDocuments, activeDocument) : current
      ));
    }
  }, [documentsLoading, hasDocuments, activeDocument]);

  useEffect(() => {
    if (!hasDocuments) {
      setSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }

    void refreshSuggestions();
  }, [hasDocuments, activeDocumentId, queryScope]);

  async function refreshDocuments(preferred) {
    setDocumentsLoading(true);
    try {
      const data = await requestJson(`${API_BASE_URL}/api/documents`);
      const nextDocuments = Array.isArray(data)
        ? data.map((item) => ({
            ...item,
            indexedAt: item.indexedAt,
          }))
        : [];
      nextDocuments.sort(compareByIndexedAt);
      setDocuments(nextDocuments);

      if (preferred) {
        const match = nextDocuments.find((document) => (
          document.title === preferred.title
          && document.department === preferred.department
          && document.type === preferred.type
        ));
        setActiveDocumentId(match?.id || nextDocuments[0]?.id || null);
      }
    } catch (error) {
      setErrorMessage(error.message || 'Failed to load indexed documents.');
    } finally {
      setDocumentsLoading(false);
    }
  }

  async function refreshSuggestions() {
    setSuggestionsLoading(true);
    try {
      const documentTitles = queryScope === 'active' && activeDocument ? [activeDocument.title] : null;
      const data = await requestJson(`${API_BASE_URL}/api/documents/suggestions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentTitles,
          limit: 3,
        }),
      });

      setSuggestions(Array.isArray(data) ? data : []);
    } catch {
      setSuggestions([]);
    } finally {
      setSuggestionsLoading(false);
    }
  }

  function scrollToSection(sectionId) {
    const targetRef = sectionRefs[sectionId];
    if (targetRef?.current) {
      targetRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleSidebarSelect(sectionId) {
    setActiveSection(sectionId);
    scrollToSection(sectionId);
  }

  function resetStatuses() {
    setErrorMessage('');
    setSuccessMessage('');
  }

  function resetChatState(nextMessages) {
    setChatMessages(nextMessages);
    setQuestion('');
    setSessionId('');
    setAnswerSources([]);
    setExpandedSourceTitle(null);
  }

  function archiveCurrentChatIfNeeded() {
    if (!hasMeaningfulChat(chatMessages)) {
      return null;
    }

    const id = activeHistoryId || createId('chat');
    const record = buildChatRecord({
      id,
      messages: chatMessages,
      sessionId,
      answerSources,
    });

    setChatHistory((current) => {
      const existing = current.find((item) => item.id === id);
      if (existing) {
        return current.map((item) => (item.id === id ? record : item));
      }
      return [record, ...current];
    });

    return id;
  }

  function openUploadPicker() {
    setIntakeMode('upload');
    setActiveSection('document');
    fileInputRef.current?.click();
  }

  function openManualIntake() {
    setIntakeMode('manual');
    setPendingDocument(null);
    setActiveSection('document');
    scrollToSection('document');
  }

  function handleFileSelection(event) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    resetStatuses();
    setPendingDocument({
      id: createId('pending'),
      file,
      title: file.name,
      department: 'Security',
      type: 'Policy',
    });
    setIntakeMode('upload');
    event.target.value = '';
    scrollToSection('document');
  }

  function handleManualDraftChange(field, value) {
    setManualDraft((current) => ({ ...current, [field]: value }));
  }

  function handleDepartmentChange(value) {
    if (pendingDocument) {
      setPendingDocument((current) => ({ ...current, department: value }));
      return;
    }

    setManualDraft((current) => ({ ...current, department: value }));
  }

  function handleTypeChange(value) {
    if (pendingDocument) {
      setPendingDocument((current) => ({ ...current, type: value }));
      return;
    }

    setManualDraft((current) => ({ ...current, type: value }));
  }

  async function processDocument() {
    resetStatuses();
    const currentDocument = pendingDocument
      ? { ...pendingDocument, mode: 'upload' }
      : {
          mode: 'manual',
          title: manualDraft.title.trim(),
          content: manualDraft.content.trim(),
          department: manualDraft.department,
          type: manualDraft.type,
        };

    if (!currentDocument.title) {
      setErrorMessage('Document name is required.');
      return;
    }

    if (currentDocument.mode === 'manual' && !currentDocument.content) {
      setErrorMessage('Document content is required.');
      return;
    }

    if (!currentDocument.department || !currentDocument.type) {
      setErrorMessage('Department and type are required.');
      return;
    }

    setProcessing({ active: true, step: 0 });
    setActiveSection('document');
    scrollToSection('document');

    try {
      await sleep(250);
      setProcessing({ active: true, step: 1 });

      const requestPromise = currentDocument.mode === 'upload'
        ? (() => {
            const formData = new FormData();
            formData.append('files', currentDocument.file);
            formData.append('department', currentDocument.department);
            formData.append('type', currentDocument.type);
            return requestJson(`${API_BASE_URL}/api/documents/upload`, { method: 'POST', body: formData });
          })()
        : requestJson(`${API_BASE_URL}/api/documents/ingest-text`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: currentDocument.title,
              content: currentDocument.content,
              department: currentDocument.department,
              type: currentDocument.type,
            }),
          });

      await sleep(350);
      setProcessing({ active: true, step: 2 });
      const response = await requestPromise;

      await refreshDocuments({
        title: currentDocument.title,
        department: currentDocument.department,
        type: currentDocument.type,
      });

      const nextActiveDocument = {
        title: currentDocument.title,
        department: currentDocument.department,
        type: currentDocument.type,
      };

      resetChatState([
        ...buildWelcomeMessages(true, nextActiveDocument),
        {
          id: createId('msg'),
          role: 'assistant',
          text: `${currentDocument.title} was processed successfully. ${response.chunksIndexed || 0} chunk(s) were indexed and the document is now active.`,
          timestamp: new Date().toISOString(),
        },
      ]);
      setPendingDocument(null);
      setManualDraft(EMPTY_MANUAL_DRAFT);
      setSuccessMessage(`${currentDocument.title} was added to the Company Knowledge Library.`);
      setQueryScope('active');
    } catch (error) {
      setErrorMessage(error.message || 'Failed to process the document.');
    } finally {
      setProcessing({ active: false, step: -1 });
    }
  }

  async function askAssistant(promptText) {
    const normalizedQuestion = promptText.trim();
    if (!normalizedQuestion) {
      return;
    }

    if (!hasDocuments) {
      setErrorMessage('Upload a document to start asking questions.');
      return;
    }

    const selectedTitles = queryScope === 'active' && activeDocument ? [activeDocument.title] : null;
    resetStatuses();
    setLoadingAnswer(true);
    setExpandedSourceTitle(null);
    setActiveSection('chat');

    const userMessage = {
      id: createId('msg'),
      role: 'user',
      text: normalizedQuestion,
      timestamp: new Date().toISOString(),
    };

    setChatMessages((current) => [...current, userMessage]);
    setQuestionHistory((current) => [...current, { id: createId('query'), question: normalizedQuestion }]);

    try {
      const data = await requestJson(`${API_BASE_URL}/api/assistant/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: normalizedQuestion,
          sessionId,
          topK: 6,
          documentTitles: selectedTitles,
        }),
      });

      setSessionId(data.sessionId || '');
      setAnswerSources(Array.isArray(data.sources) ? data.sources : []);
      setChatMessages((current) => [
        ...current,
        {
          id: createId('msg'),
          role: 'assistant',
          title: queryScope === 'all' ? 'KnowVerse AI – Multi-Document Response' : 'KnowVerse AI – Active Document Response',
          text: data.answer || 'Gemini returned an empty response.',
          timestamp: new Date().toISOString(),
        },
      ]);
      setSuccessMessage('Answer generated successfully.');
    } catch (error) {
      setErrorMessage(error.message || 'Unable to connect to the assistant.');
      setChatMessages((current) => [
        ...current,
        {
          id: createId('msg'),
          role: 'assistant',
          title: 'KnowVerse AI Assistant',
          text: 'I could not process that request. Please try again.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setQuestion('');
      setLoadingAnswer(false);
    }
  }

  function handleSuggestionSelect(suggestion) {
    setQuestion(suggestion);
    setActiveSection('suggestions');
    scrollToSection('suggestions');
  }

  function handleNewChat() {
    archiveCurrentChatIfNeeded();
    setActiveHistoryId(null);
    resetStatuses();
    resetChatState(buildWelcomeMessages(hasDocuments, activeDocument));
    setSuccessMessage('Started a new chat.');
    setActiveSection('chat');
    scrollToSection('chat');
  }

  function handleClearChat() {
    resetStatuses();
    resetChatState(buildWelcomeMessages(hasDocuments, activeDocument));
    setSuccessMessage('Chat history cleared.');
    setActiveSection('settings');
  }

  function handleSelectHistory(historyId) {
    if (historyId === activeHistoryId) {
      setActiveSection('chat');
      scrollToSection('chat');
      return;
    }

    archiveCurrentChatIfNeeded();

    const selected = chatHistory.find((item) => item.id === historyId);
    if (!selected) {
      return;
    }

    setActiveHistoryId(historyId);
    setChatMessages(selected.messages);
    setSessionId(selected.sessionId || '');
    setAnswerSources(selected.answerSources || []);
    setExpandedSourceTitle(null);
    setQuestion('');
    setActiveSection('chat');
    scrollToSection('chat');
  }

  async function handleResetDemo() {
    resetStatuses();
    try {
      await requestJson(`${API_BASE_URL}/api/documents/reset`, { method: 'POST' });
      setDocuments([]);
      setActiveDocumentId(null);
      setQuestionHistory([]);
      setChatHistory([]);
      setActiveHistoryId(null);
      setPendingDocument(null);
      setManualDraft(EMPTY_MANUAL_DRAFT);
      setQueryScope('active');
      resetChatState(buildWelcomeMessages(false, null));
      setSuccessMessage('Demo workspace reset successfully.');
    } catch (error) {
      setErrorMessage(error.message || 'Failed to reset demo data.');
    }
  }

  async function copyLatestAnswer() {
    if (!latestAssistantMessage?.text) {
      return;
    }
    await navigator.clipboard.writeText(latestAssistantMessage.text);
    setSuccessMessage('Answer copied to clipboard.');
  }

  function handleSourceToggle(title) {
    setExpandedSourceTitle((current) => (current === title ? null : title));
  }

  function handleUseSourceDocument(title) {
    const nextDocument = documents.find((document) => document.title === title);
    if (!nextDocument) {
      return;
    }
    setActiveDocumentId(nextDocument.id);
    setQueryScope('active');
    setSuccessMessage(`${title} is now the active document.`);
    setActiveSection('document');
    scrollToSection('document');
  }

  function handleQueryScopeChange(scope) {
    setQueryScope(scope);
    setSuccessMessage(scope === 'all'
      ? 'KnowVerse AI will query across all indexed documents.'
      : 'KnowVerse AI will use the active document only.');
  }

  return (
    <div className="min-h-screen bg-[#eef4f1] text-[#17362f]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.markdown,.csv,.json,.log,.xml,.yaml,.yml,.docx"
        className="hidden"
        onChange={handleFileSelection}
      />

      <div className="mx-auto flex min-h-screen max-w-[1700px] flex-col px-4 py-4 sm:px-5 lg:px-6">
        <AppHeader
          searchQuery={librarySearch}
          onSearchChange={setLibrarySearch}
          onOpenSettings={() => handleSidebarSelect('settings')}
        />

        <div className="mt-5 grid flex-1 gap-5 xl:grid-cols-[240px_minmax(0,1fr)_420px]">
          <SidebarNav
            activeSection={activeSection}
            onSelect={handleSidebarSelect}
            onNewChat={handleNewChat}
            historyItems={historyItems}
            activeHistoryId={activeHistoryId}
            onSelectHistory={handleSelectHistory}
          />

          <main className="flex flex-col gap-5">
            <div ref={sectionRefs.document}>
              <ActiveDocumentCard
                activeDocument={activeDocument}
                onUpload={openUploadPicker}
                onManual={openManualIntake}
              />
            </div>

            <section className="flex flex-1 flex-col rounded-[30px] border border-[#dbe8e2] bg-white shadow-[0_24px_70px_rgba(15,23,42,0.07)]">
              <div ref={sectionRefs.chat} className="border-b border-[#e6efeb] px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#edf8f2] text-[#0d5d4f]">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-2xl font-semibold tracking-tight text-[#173b33]">KnowVerse AI Assistant</p>
                    <p className="text-sm text-[#6d8279]">
                      Query the active document or switch to multi-document mode for broader retrieval.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-5 px-5 py-5">
                {(!hasDocuments || pendingDocument || intakeMode === 'manual' || processing.active) ? (
                  <IntakeCard
                    mode={intakeMode}
                    onModeChange={setIntakeMode}
                    manualDraft={manualDraft}
                    onManualDraftChange={handleManualDraftChange}
                    pendingDocument={pendingDocument}
                    onSelectFile={openUploadPicker}
                    onDepartmentChange={handleDepartmentChange}
                    onTypeChange={handleTypeChange}
                    onProcess={processDocument}
                    isProcessing={processing.active}
                    processingStep={processing.step}
                  />
                ) : null}

                <div className="min-h-[280px] flex-1 rounded-[28px] border border-[#dde8e3] bg-[#fbfdfc] p-5">
                  <div className="secure-scroll max-h-[460px] space-y-4 overflow-y-auto pr-1">
                    {chatMessages.map((message) => (
                      <ChatBubble key={message.id} message={message} />
                    ))}
                    {loadingAnswer ? (
                      <div className="flex justify-start">
                        <div className="inline-flex items-center gap-2 rounded-[22px] border border-[#dce8e2] bg-white px-4 py-3 text-sm text-[#537067]">
                          <Loader2 className="h-4 w-4 animate-spin text-[#0d5d4f]" />
                          Generating answer...
                        </div>
                      </div>
                    ) : null}
                    <div ref={chatEndRef} />
                  </div>
                </div>

                <div ref={sectionRefs.suggestions}>
                  <SuggestionsRow
                    disabled={!hasDocuments || loadingAnswer}
                    loading={suggestionsLoading}
                    suggestions={suggestions}
                    onSelect={handleSuggestionSelect}
                  />
                </div>

                <form
                  className="rounded-[28px] border border-[#dde8e3] bg-[#fbfdfc] p-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void askAssistant(question);
                  }}
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="inline-flex rounded-2xl border border-[#d7e5df] bg-[#f7fbf9] p-1">
                        <button
                          type="button"
                          onClick={() => handleQueryScopeChange('active')}
                          className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                            queryScope === 'active' ? 'bg-white text-[#0d5d4f] shadow-sm' : 'text-[#70857b]'
                          }`}
                        >
                          Use active document
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQueryScopeChange('all')}
                          disabled={documents.length < 2}
                          className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${
                            queryScope === 'all' ? 'bg-white text-[#0d5d4f] shadow-sm' : 'text-[#70857b]'
                          } disabled:cursor-not-allowed disabled:opacity-55`}
                        >
                          Use all documents
                        </button>
                      </div>
                      {documents.length >= 2 ? (
                        <span className="text-sm text-[#71867d]">Comparison questions are automatically structured across documents.</span>
                      ) : null}
                    </div>

                    <textarea
                      value={question}
                      onChange={(event) => setQuestion(event.target.value)}
                      rows="4"
                      disabled={!hasDocuments || loadingAnswer}
                      placeholder={hasDocuments ? 'Ask anything about your document...' : 'Upload a document to start asking questions'}
                      className="w-full resize-none rounded-[22px] border border-[#d5e5dd] bg-white px-4 py-4 text-sm leading-6 text-[#173b32] placeholder:text-[#90a29a] focus:border-[#0d5d4f] focus:ring-[#0d5d4f] disabled:cursor-not-allowed disabled:bg-[#f6fbf8]"
                    />

                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex flex-wrap gap-2 text-sm">
                        {errorMessage ? (
                          <span className="rounded-full border border-[#f1c2c2] bg-[#fff1f1] px-3 py-2 text-[#bb3f3f]">
                            {errorMessage}
                          </span>
                        ) : null}
                        {successMessage ? (
                          <span className="rounded-full border border-[#cde3d8] bg-[#eff8f3] px-3 py-2 text-[#0d5d4f]">
                            {successMessage}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={copyLatestAnswer}
                          className="inline-flex items-center gap-2 rounded-2xl border border-[#d6e5de] bg-white px-4 py-3 text-sm font-semibold text-[#173b32] transition hover:bg-[#f7fbf9]"
                        >
                          <Copy className="h-4 w-4" />
                          Copy answer
                        </button>
                        <button
                          type="submit"
                          disabled={!hasDocuments || loadingAnswer || !question.trim()}
                          className="inline-flex items-center gap-2 rounded-2xl bg-[#0d5d4f] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#094a3f] disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          {loadingAnswer ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                          Ask assistant
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              </div>
            </section>
          </main>

          <aside className="flex flex-col gap-5">
            <div ref={sectionRefs.knowledge}>
              <KnowledgeLibraryPanel
                documents={filteredDocuments}
                searchQuery={librarySearch}
                onSearchChange={setLibrarySearch}
                departmentFilter={libraryDepartmentFilter}
                typeFilter={libraryTypeFilter}
                onDepartmentFilterChange={setLibraryDepartmentFilter}
                onTypeFilterChange={setLibraryTypeFilter}
                onUploadFirstDocument={openUploadPicker}
                onSelectDocument={setActiveDocumentId}
                activeDocumentId={activeDocumentId}
              />
            </div>

            <div ref={sectionRefs.insights}>
              <InsightsPanel
                totalDocuments={documents.length}
                questionsAsked={questionHistory.length}
                topics={topics}
              />
            </div>

            <TransparencyPanel
              groupedSources={groupedSources}
              expandedSourceTitle={expandedSourceTitle}
              onToggleSource={handleSourceToggle}
              latestQuestion={latestQuestion}
              onUseSourceDocument={handleUseSourceDocument}
            />

            <div ref={sectionRefs.settings}>
              <SettingsPanel
                onClearChat={handleClearChat}
                onResetDemoData={handleResetDemo}
                queryScope={queryScope}
                onQueryScopeChange={handleQueryScopeChange}
                hasMultipleDocuments={documents.length >= 2}
              />
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default App;
