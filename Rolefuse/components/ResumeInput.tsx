"use client";

import React, { useCallback, useState, useEffect } from "react";
import { useDropzone } from "react-dropzone";
import { Textarea } from "@/components/ui/textarea";
import { countWords } from "@/lib/utils";
import { FileText, Loader2, UploadCloud, X, AlertCircle, Check } from "lucide-react";
import { showSiteMessage } from "@/store/useSiteMessageStore";

interface ResumeInputProps {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  onOpenSavedResumes?: () => void;
  errorMessage?: string | null;
  compact?: boolean;
}

const UPLOAD_STEPS = [
  { pct: 25, label: "Reading your resume..." },
  { pct: 55, label: "Extracting links & contacts..." },
  { pct: 82, label: "Parsing skills & experience..." },
  { pct: 100, label: "Resume parsed successfully" },
];

export default function ResumeInput({
  value,
  onChange,
  disabled,
  onOpenSavedResumes,
  errorMessage,
  compact = false,
}: ResumeInputProps) {
  const [activeTab, setActiveTab] = useState<"upload" | "paste">("upload");
  const [loading, setLoading] = useState(false);
  const [uploadStepIdx, setUploadStepIdx] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading) {
      setUploadStepIdx(0);
      return;
    }
    const t = setInterval(() => {
      setUploadStepIdx((prev) => (prev < UPLOAD_STEPS.length - 1 ? prev + 1 : prev));
    }, 450);
    return () => clearInterval(t);
  }, [loading]);

  // Automatically switch to "paste" tab whenever resume text is loaded or changed
  useEffect(() => {
    if (value && value.trim().length > 0) {
      setActiveTab("paste");
    }
  }, [value]);

  const onDrop = useCallback(
    async (acceptedFiles: File[], rejectedFiles: any[]) => {
      setError(null);

      if (rejectedFiles.length > 0) {
        const rejections = rejectedFiles[0];
        const errorType = rejections.errors[0]?.code;
        if (errorType === "file-too-large") {
          setError("File too large. Maximum size is 5MB.");
          showSiteMessage("error", "File is too large (Max 5MB).");
        } else {
          setError("Invalid file type. Only PDF, DOCX, and DOC formats are supported.");
          showSiteMessage("error", "Only PDF, DOCX, and DOC files allowed.");
        }
        return;
      }

      if (acceptedFiles.length === 0) return;
      const file = acceptedFiles[0];
      setFileName(file.name);
      setUploadStepIdx(0);
      setLoading(true);
      const startedAt = Date.now();

      try {
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/parse-pdf", {
          method: "POST",
          body: formData,
        }).catch(() => {
          throw new Error("Network issue during document upload. You can paste your resume text manually.");
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || "Could not read text from document. Try pasting text directly or using a DOCX file.");
        }

        const data = await res.json();
        if (data.text) {
          // Ensure progress bar smoothly reaches 100% before revealing parsed resume
          const elapsed = Date.now() - startedAt;
          const remaining = Math.max(0, 1500 - elapsed);
          if (remaining > 0) {
            await new Promise((resolve) => setTimeout(resolve, remaining));
          }
          setUploadStepIdx(UPLOAD_STEPS.length - 1);
          await new Promise((resolve) => setTimeout(resolve, 350));
          onChange(data.text);
          setActiveTab("paste");
        } else {
          throw new Error("No readable text found in file. Please paste your text below.");
        }
      } catch (err: any) {
        const errMsg = err.message || "Failed to extract text from resume.";
        setError(errMsg);
        showSiteMessage("error", errMsg);
      } finally {
        setLoading(false);
      }
    },
    [onChange]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    disabled: disabled || loading,
    maxSize: 5 * 1024 * 1024,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "application/msword": [".doc"],
    },
    multiple: false,
  });

  const handleClearFile = () => {
    setFileName(null);
    onChange("");
    setError(null);
  };

  const wordCount = countWords(value);
  const charCount = (value || "").length;

  return (
    <div className="flex-1 flex flex-col justify-between space-y-3.5 h-full">
      {/* Header with Title and Segmented Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
        <div>
          <h3 className="font-heading font-bold text-slate-900 text-base tracking-[-0.02em] flex items-center gap-1">
            <span>1 · Your resume</span>
            <span className="text-rose-500" aria-hidden="true">*</span>
          </h3>
          <p className="text-xs text-[#526176] font-normal mt-0.5">
            Paste the text, or upload the PDF you already send out.
          </p>
        </div>

        {/* Segmented Tab Control matching JobDescriptionInput */}
        <div className="bg-[#F1F5F7] p-1 rounded-xl flex items-center gap-1 shrink-0 w-full sm:w-auto overflow-x-auto border border-slate-200/60 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("upload")}
            className={`flex-1 sm:flex-none text-center px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "upload"
                ? "bg-white text-[#087F6E] shadow-xs"
                : "text-[#526176] hover:text-[#087F6E]"
            }`}
          >
            Upload file
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("paste")}
            className={`flex-1 sm:flex-none text-center px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "paste"
                ? "bg-white text-[#087F6E] shadow-xs"
                : "text-[#526176] hover:text-[#087F6E]"
            }`}
          >
            Paste text
          </button>
          {onOpenSavedResumes && (
            <button
              type="button"
              onClick={() => onOpenSavedResumes()}
              className="flex-1 sm:flex-none text-center px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg text-[#526176] hover:text-[#087F6E] transition-all cursor-pointer whitespace-nowrap"
            >
              Saved resumes
            </button>
          )}
        </div>
      </div>

      {/* Error Output (field-level upload or validation error) */}
      {(errorMessage || error) && (
        <div role="alert" className="flex items-center gap-2 px-3 py-2 text-[11px] sm:text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg font-medium">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMessage || error}</span>
        </div>
      )}

      {/* Mode A: Upload File Zone */}
      {activeTab === "upload" && (
        <div className="flex-1 flex flex-col justify-center">
          {loading ? (
            <div className={`border-2 border-dashed border-teal-300 rounded-2xl ${compact ? "p-5 min-h-[115px]" : "p-8 min-h-[290px]"} bg-teal-50/20 flex flex-col items-center justify-center`}>
              <div className="w-full max-w-sm space-y-2.5 text-center">
                <p className="text-xs font-bold text-slate-900">
                  {UPLOAD_STEPS[uploadStepIdx].label}{" "}
                  <span className="font-mono text-[11px] font-bold text-[#087F6E] tabular-nums ml-1">
                    {UPLOAD_STEPS[uploadStepIdx].pct}%
                  </span>
                </p>

                {/* Horizontal Progress Line Only */}
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#087F6E] transition-all duration-300 ease-out"
                    style={{ width: `${UPLOAD_STEPS[uploadStepIdx].pct}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div
              {...getRootProps()}
              className={`upload-jd-outline border-2 border-dashed rounded-2xl ${compact ? "p-4 min-h-[115px]" : "p-8 min-h-[290px]"} text-center cursor-pointer transition-colors duration-200 flex flex-col items-center justify-center bg-transparent ${
                isDragActive
                  ? "border-teal-600 bg-teal-50/30"
                  : "border-teal-500 hover:border-teal-600"
              }`}
            >
              <input {...getInputProps()} />
              <div className={`${compact ? "h-9 w-9 mb-2" : "h-12 w-12 mb-3"} rounded-2xl bg-transparent text-teal-600 border border-teal-300 flex items-center justify-center`}>
                <UploadCloud className={compact ? "h-4 w-4" : "h-6 w-6"} />
              </div>
              <p className={`${compact ? "text-xs" : "text-sm"} font-semibold text-slate-800`}>
                {isDragActive ? "Drop the resume here..." : "Drag & drop your resume file"}
              </p>
              <p className="text-xs text-slate-500 mt-1">Supports PDF, DOCX, or DOC (Max 5MB)</p>
              <button
                type="button"
                className={`${compact ? "mt-2 px-3 py-1" : "mt-4 px-4 py-2"} bg-transparent border border-teal-500 hover:border-teal-600 hover:bg-teal-50 text-teal-700 text-xs font-semibold rounded-xl transition-colors`}
              >
                Browse file
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mode B: Paste Text Editor */}
      {activeTab === "paste" && (
        <div className={`relative flex-1 flex flex-col ${compact ? "min-h-[115px]" : "min-h-[290px]"}`}>
          {/* File Details Tag if previously uploaded */}
          {fileName && !loading && (
            <div className="flex items-center justify-between p-2 px-3 rounded-lg bg-[#E5F8F5] border border-[#D4F3EF] mb-2">
              <div className="flex items-center gap-2 text-xs text-[#111827] min-w-0">
                <FileText className="h-3.5 w-3.5 text-[#087F6E] shrink-0" />
                <span className="truncate font-semibold">{fileName}</span>
                <span className="text-[10px] text-[#087F6E] font-medium bg-white px-2 py-0.5 rounded-full border border-teal-200">
                  Parsed
                </span>
              </div>
              <button
                onClick={handleClearFile}
                className="p-1 rounded-md hover:bg-white text-[#526176] hover:text-rose-600 transition-colors"
                title="Clear file and text"
                type="button"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <Textarea
            placeholder="Paste your resume text here... Include your work experience, education, skills, and any other relevant sections."
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled || loading}
            autoComplete="off"
            spellCheck={false}
            data-lpignore="true"
            className={`flex-1 ${compact ? "min-h-[115px] h-[115px]" : "min-h-[290px] h-full"} overflow-y-auto font-sans text-xs sm:text-sm leading-relaxed border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 rounded-xl resize-y p-3 pr-4 transition-colors`}
          />

          <div className="flex items-center justify-between mt-2 text-[11px] text-[#526176]">
            <span>{charCount} characters</span>
            <span className="font-mono">{wordCount} words</span>
          </div>
        </div>
      )}
    </div>
  );
}
