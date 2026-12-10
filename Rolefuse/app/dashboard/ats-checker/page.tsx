"use client";

import React, { useState } from "react";
import ResumeInput from "@/components/ResumeInput";
import JobDescriptionInput from "@/components/JobDescriptionInput";
import { UseSavedResumeModal } from "@/components/UseSavedResumeModal";
import { GeminiIcon } from "@/components/icons/GeminiIcon";
import { AlertCircle, CheckCircle2, Search } from "lucide-react";

export default function DashboardAtsCheckerPage() {
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [isSavedResumesOpen, setIsSavedResumesOpen] = useState(false);

  return (
    <div className="space-y-6 select-none">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-800 tracking-[-0.02em]">
            ATS Resume Checker
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Upload your resume and paste a target job description to inspect ATS parseability and keyword match.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 self-start sm:self-auto">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Scan temporarily disabled</span>
        </span>
      </div>

      {/* Inline Notice */}
      <div className="rounded-2xl border border-slate-200 bg-[#FAFAFA] p-4 flex items-start gap-3">
        <Search className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
        <div className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          <span className="font-semibold text-slate-800">Standalone ATS Checker is in preview.</span>{" "}
          You can prepare your resume and job description below; the scan action is temporarily disabled until enabled.
        </div>
      </div>

      {/* Dual Input Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col">
          <ResumeInput
            value={resumeText}
            onChange={setResumeText}
            disabled={false}
            onOpenSavedResumes={() => setIsSavedResumesOpen(true)}
          />
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col">
          <JobDescriptionInput value={jobDescription} onChange={setJobDescription} disabled={false} />
        </div>
      </div>

      {/* Diagnostic Checklist Preview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            title: "Keyword Match Rate",
            desc: "Compares technical skills and domain terms against the target job description.",
          },
          {
            title: "Section Parseability",
            desc: "Verifies single-column hierarchy, dates, and contact link extraction.",
          },
          {
            title: "Formatting Audit",
            desc: "Checks for ATS-safe typography and clean bullet structure.",
          },
        ].map((item) => (
          <div key={item.title} className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-slate-800">{item.title}</div>
              <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Disabled Scan Button */}
      <div className="flex flex-col items-center justify-center gap-2 pt-1">
        <button
          type="button"
          disabled
          aria-disabled="true"
          title="ATS Scan is temporarily disabled"
          className="h-10 px-7 rounded-md bg-slate-100 text-slate-400 border border-slate-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-not-allowed opacity-75"
        >
          <GeminiIcon className="h-4 w-4 text-slate-400" />
          <span>Run ATS Scan</span>
        </button>
        <p className="text-xs text-slate-600 text-center max-w-md leading-relaxed">
          Users who have completed 1 year on RoleFuse get free access to scan their resume completely free.
        </p>
      </div>
      <UseSavedResumeModal
        isOpen={isSavedResumesOpen}
        onClose={() => setIsSavedResumesOpen(false)}
        onSelectResume={(text) => setResumeText(text)}
      />
    </div>
  );
}
