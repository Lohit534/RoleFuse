"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { JobTrackerSkeleton } from "@/components/SkeletonShimmer";
import { MoreVertical } from "lucide-react";

interface Job {
  id: string;
  company: string;
  title: string;
  salary?: string;
  url?: string;
  date: string;
  notes?: string;
  resumeId?: string;
  status: "wishlist" | "applied" | "interviewing" | "offered" | "rejected";
}

interface MiniResume {
  id: string;
  jobTitle?: string | null;
  company?: string | null;
  createdAt: string;
}

const COLUMNS: { id: Job["status"]; label: string; color: string; border: string; dot: string }[] = [
  { id: "wishlist", label: "Wishlist", color: "bg-slate-100 text-slate-700", border: "border-slate-200", dot: "bg-slate-400" },
  { id: "applied", label: "Applied", color: "bg-teal-50 text-[#087F6E]", border: "border-teal-200", dot: "bg-[#087F6E]" },
  { id: "interviewing", label: "Interviewing", color: "bg-amber-50 text-amber-700", border: "border-amber-200", dot: "bg-amber-500" },
  { id: "offered", label: "Offered", color: "bg-emerald-50 text-emerald-700", border: "border-emerald-200", dot: "bg-emerald-500" },
  { id: "rejected", label: "Rejected", color: "bg-rose-50 text-rose-700", border: "border-rose-200", dot: "bg-rose-500" }
];

export default function JobTrackerPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // In-app error messages (replacing toast popups)
  const [pageError, setPageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Data State
  const [jobs, setJobs] = useState<Job[]>([]);
  const [resumes, setResumes] = useState<MiniResume[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  // Drag and Drop State
  const [draggedJobId, setDraggedJobId] = useState<string | null>(null);
  const [dragOverColId, setDragOverColId] = useState<Job["status"] | null>(null);

  // Delete Target for centered confirmation popup modal (Like in History)
  const [deleteTargetJob, setDeleteTargetJob] = useState<Job | null>(null);
  const [openJobMenuId, setOpenJobMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (!openJobMenuId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.("[data-job-menu-root]")) return;
      setOpenJobMenuId(null);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenJobMenuId(null);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [openJobMenuId]);

  // Modals / Editors
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null);

  // Form Inputs
  const [formCompany, setFormCompany] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formSalary, setFormSalary] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formResumeId, setFormResumeId] = useState("");
  const [formStatus, setFormStatus] = useState<Job["status"]>("wishlist");

  // 1. Session check & resumes load
  useEffect(() => {
    async function initPage() {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error || !data?.user) {
          setPageError("Please sign in to view your Job Tracker.");
          router.push("/auth/login");
          return;
        }

        const user = data.user;
        setUserId(user.id);

        // 1. Load cached jobs immediately from localStorage
        let loadedJobs: Job[] = [];
        const storedJobs = localStorage.getItem(`fastHire_jobs_${user.id}`);
        if (storedJobs) {
          try {
            const parsed = JSON.parse(storedJobs);
            if (Array.isArray(parsed)) {
              loadedJobs = parsed.filter(
                (j: any) => j && typeof j === "object" && (String(j.company || "").trim() || String(j.title || "").trim())
              );
            }
          } catch (e) {}
        }

        // 2. Check Supabase user_metadata (restores jobs if user logged out or opened on a new device/browser)
        const cloudJobs = user.user_metadata?.tracked_jobs;
        if (Array.isArray(cloudJobs) && cloudJobs.length > 0) {
          const validCloud = cloudJobs.filter(
            (j: any) => j && typeof j === "object" && (String(j.company || "").trim() || String(j.title || "").trim())
          );
          if (loadedJobs.length === 0) {
            loadedJobs = validCloud;
            localStorage.setItem(`fastHire_jobs_${user.id}`, JSON.stringify(validCloud));
          } else if (validCloud.length > loadedJobs.length) {
            const idMap = new Map<string, Job>();
            for (const j of validCloud) idMap.set(j.id, j);
            for (const j of loadedJobs) idMap.set(j.id, j);
            loadedJobs = Array.from(idMap.values());
            localStorage.setItem(`fastHire_jobs_${user.id}`, JSON.stringify(loadedJobs));
          }
        } else if (loadedJobs.length > 0) {
          // Sync existing local jobs to cloud so they persist on logout & relogin
          supabase.auth.updateUser({ data: { tracked_jobs: loadedJobs } }).catch(() => {});
        }

        // Merge jobs saved from Chrome extension (RoleFuse AI Apply: Mark as applied / Save for later)
        try {
          const extRes = await fetch("/api/apply/jobs", { cache: "no-store" });
          if (extRes.ok) {
            const extData = await extRes.json();
            const extJobs: any[] = Array.isArray(extData?.jobs) ? extData.jobs : [];
            if (extJobs.length > 0) {
              const merged = [...loadedJobs];
              for (const ej of extJobs) {
                const alreadyExists = merged.some(
                  (j) =>
                    j.id === ej.id ||
                    (ej.url && j.url && j.url.trim().toLowerCase() === String(ej.url).trim().toLowerCase())
                );
                if (!alreadyExists) {
                  merged.unshift({
                    id: String(ej.id || `apply_${Date.now()}`),
                    company: String(ej.company || "Company"),
                    title: String(ej.title || ej.role || "Job Application"),
                    url: ej.url || "",
                    date: String(ej.appliedAt || ej.savedAt || new Date().toISOString()).split("T")[0],
                    notes: ej.resumeName ? `Applied via RoleFuse AI Apply (${ej.resumeName})` : "Tracked via RoleFuse AI Apply",
                    resumeId: ej.resumeId || undefined,
                    status: ej.status === "saved" ? "wishlist" : "applied",
                  });
                }
              }
              loadedJobs = merged;
              localStorage.setItem(`fastHire_jobs_${user.id}`, JSON.stringify(merged));
            }
          }
        } catch {}

        setJobs(loadedJobs);

        // Fetch user's saved resumes via history API
        let dbData: any[] = [];
        let dbError: any = null;
        try {
          const historyRes = await fetch("/api/history");
          if (historyRes.ok) {
            const data = await historyRes.json();
            dbData = data.records || [];
          } else {
            dbError = new Error("Failed to load resumes");
          }
        } catch (e) {
          dbError = e;
        }

        if (!dbError) {
          setResumes(dbData as MiniResume[]);
        }
        setAuthLoading(false);
      } catch (err) {
        setPageError("Could not load user details. Please sign in again.");
        setAuthLoading(false);
        router.push("/auth/login");
      }
    }
    initPage();
  }, [router]);

  // Persist jobs state locally and sync to Supabase user account
  const saveJobsToLocalStorage = async (newJobs: Job[]) => {
    if (!userId) return;
    localStorage.setItem(`fastHire_jobs_${userId}`, JSON.stringify(newJobs));
    setJobs(newJobs);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("fastHire_jobs_updated"));
    }

    // Sync to Supabase user_metadata so jobs persist across logout & relogin and across devices
    try {
      await supabase.auth.updateUser({
        data: {
          tracked_jobs: newJobs,
        },
      });
    } catch (e) {
      console.warn("Failed to sync tracked jobs to Supabase account:", e);
    }
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
    setDraggedJobId(id);
  };

  const handleDragEnd = () => {
    setDraggedJobId(null);
    setDragOverColId(null);
  };

  const handleDragOver = (e: React.DragEvent, colId: Job["status"]) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColId !== colId) {
      setDragOverColId(colId);
    }
  };

  const handleDragLeave = (e: React.DragEvent, colId: Job["status"]) => {
    if (e.currentTarget === e.target) {
      setDragOverColId((prev) => (prev === colId ? null : prev));
    }
  };

  const handleMoveJob = (jobId: string, targetStatus: Job["status"]) => {
    const updatedJobs = jobs.map((j) =>
      j.id === jobId ? { ...j, status: targetStatus } : j
    );
    saveJobsToLocalStorage(updatedJobs);
  };

  const handleDrop = (e: React.DragEvent, targetStatus: Job["status"]) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || draggedJobId;
    if (!id) return;

    const updatedJobs = jobs.map((job) => {
      if (job.id === id) {
        return { ...job, status: targetStatus };
      }
      return job;
    });

    saveJobsToLocalStorage(updatedJobs);
    setDraggedJobId(null);
    setDragOverColId(null);
  };

  // Form open for new or edit
  const openForm = (job: Job | null = null) => {
    setFormError(null);
    if (job) {
      setEditingJob(job);
      setFormCompany(job.company);
      setFormTitle(job.title);
      setFormSalary(job.salary || "");
      setFormUrl(job.url || "");
      setFormDate(job.date);
      setFormNotes(job.notes || "");
      setFormResumeId(job.resumeId || "none");
      setFormStatus(job.status);
    } else {
      setEditingJob(null);
      setFormCompany("");
      setFormTitle("");
      setFormSalary("");
      setFormUrl("");
      setFormDate(new Date().toISOString().split("T")[0]);
      setFormNotes("");
      setFormResumeId("none");
      setFormStatus("wishlist");
    }
    setIsFormOpen(true);
  };

  // Submit Job
  const handleSubmitJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCompany.trim() || !formTitle.trim()) {
      setFormError("Company name and role title are required.");
      return;
    }

    if (editingJob) {
      const updated = jobs.map((j) => {
        if (j.id === editingJob.id) {
          return {
            ...j,
            company: formCompany.trim(),
            title: formTitle.trim(),
            salary: formSalary.trim() || undefined,
            url: formUrl.trim() || undefined,
            date: formDate,
            notes: formNotes.trim() || undefined,
            resumeId: formResumeId === "none" ? undefined : formResumeId,
            status: formStatus
          };
        }
        return j;
      });
      saveJobsToLocalStorage(updated);
    } else {
      const newJob: Job = {
        id: Math.random().toString(36).substr(2, 9),
        company: formCompany.trim(),
        title: formTitle.trim(),
        salary: formSalary.trim() || undefined,
        url: formUrl.trim() || undefined,
        date: formDate,
        notes: formNotes.trim() || undefined,
        resumeId: formResumeId === "none" ? undefined : formResumeId,
        status: formStatus
      };
      saveJobsToLocalStorage([newJob, ...jobs]);
    }

    setIsFormOpen(false);
  };

  // Filter jobs by search query
  const filteredJobs = jobs.filter((job) => {
    const q = searchQuery.toLowerCase();
    return (
      job.company.toLowerCase().includes(q) ||
      job.title.toLowerCase().includes(q) ||
      (job.notes && job.notes.toLowerCase().includes(q))
    );
  });

  // Calculate Metrics
  const stats = {
    total: jobs.length,
    wishlist: jobs.filter((j) => j.status === "wishlist").length,
    applied: jobs.filter((j) => j.status === "applied").length,
    interviews: jobs.filter((j) => j.status === "interviewing").length,
    offers: jobs.filter((j) => j.status === "offered").length,
    rejected: jobs.filter((j) => j.status === "rejected").length,
  };

  if (authLoading) {
    return <JobTrackerSkeleton />;
  }

  return (
    <div className="flex flex-col min-h-screen bg-transparent text-slate-800 font-sans antialiased">
      <Navbar />

      <main className="flex-1 mx-auto max-w-7xl w-full px-4 sm:px-6 lg:px-8 pt-4 sm:pt-8 pb-28 sm:pb-8 flex flex-col gap-6">

        {/* In-page Error Banner */}
        {pageError && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center justify-between">
            <span>{pageError}</span>
            <button
              onClick={() => setPageError(null)}
              className="text-rose-600 hover:text-rose-800 font-semibold ml-2 underline text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Title and Controls Header Row (Text-Only, Crisp Rectangular Design) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight font-heading">
              Job Application Tracker
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-normal mt-1">
              Track your applications and never miss an opportunity.
            </p>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto">
            <div className="relative w-60">
              <Input
                placeholder="Search jobs or companies..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="px-3 h-9 text-xs border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-[#087F6E] focus:ring-1 focus:ring-[#087F6E]/30 rounded-md shadow-2xs"
              />
            </div>
            <Button
              onClick={() => openForm(null)}
              className="bg-[#087F6E] hover:bg-[#075E53] text-white font-medium h-9 text-xs rounded-md px-3.5 shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <span>+</span>
              <span>Add Job</span>
            </Button>
          </div>
        </div>

        {/* ── KANBAN PIPELINE BOARD (Rectangle Boxes, Drag & Drop, No Dropdown, Text-Only) ── */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-5 gap-3.5 items-start min-h-[500px] overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
            const colJobs = filteredJobs.filter((j) => j.status === col.id);
            const isColumnTargeted = dragOverColId === col.id;

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleDragOver(e, col.id)}
                onDragLeave={(e) => handleDragLeave(e, col.id)}
                onDrop={(e) => handleDrop(e, col.id)}
                className={`flex flex-col rounded-lg p-2.5 min-w-[210px] space-y-2.5 transition-all duration-200 ${
                  isColumnTargeted
                    ? "ring-2 ring-[#087F6E] bg-teal-50/70 border-2 border-[#087F6E]"
                    : "bg-slate-50/70 border border-slate-200"
                }`}
              >
                {/* Column header title */}
                <div className="flex items-center justify-between px-1 select-none">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-xs text-slate-900 font-heading tracking-tight">
                    <span className={`h-2 w-2 rounded-full ${col.dot} shrink-0`} />
                    {col.label}
                  </span>
                  <Badge className={`text-[10px] font-semibold border rounded-md ${col.color} ${col.border}`}>
                    {colJobs.length}
                  </Badge>
                </div>

                {/* Drop placeholder indicator when dragging over */}
                {isColumnTargeted && draggedJobId && (
                  <div className="border-2 border-dashed border-[#087F6E] rounded-lg p-2.5 text-center text-xs font-semibold text-[#087F6E] bg-white/80 animate-pulse">
                    Drop to move to {col.label}
                  </div>
                )}

                {/* Rectangle Job Cards */}
                <div className="flex flex-col gap-2.5">
                  {colJobs.length === 0 ? (
                    <div className="py-7 px-3 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 rounded-md leading-relaxed">
                      Nothing here yet.
                      <br />
                      Drag a card across when it lands.
                    </div>
                  ) : (
                    colJobs.map((job) => {
                      const associatedResume = resumes.find((r) => r.id === job.resumeId);
                      const isBeingDragged = draggedJobId === job.id;
                      const menuOpen = openJobMenuId === job.id;

                      return (
                        <Card
                          key={job.id}
                          draggable={true}
                          onDragStart={(e) => handleDragStart(e, job.id)}
                          onDragEnd={handleDragEnd}
                          className={`group relative border border-slate-200 bg-white hover:border-[#087F6E]/50 transition-colors duration-150 rounded-md flex flex-col overflow-visible cursor-grab active:cursor-grabbing select-none ${
                            isBeingDragged ? "opacity-30 scale-95 ring-2 ring-[#087F6E]" : ""
                          }`}
                        >
                          <CardContent className="p-4 space-y-2.5">
                            {/* Top Row: Title + 3-dot Menu */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <h4
                                  className="font-semibold text-[13px] text-slate-900 truncate leading-snug tracking-tight"
                                  title={job.title}
                                >
                                  {job.title}
                                </h4>
                                <p
                                  className="text-xs font-medium text-[#087F6E] truncate mt-0.5"
                                  title={job.company}
                                >
                                  {job.company}
                                </p>
                              </div>

                              <div className="relative shrink-0" data-job-menu-root>
                                <button
                                  type="button"
                                  aria-label="Job actions"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenJobMenuId(menuOpen ? null : job.id);
                                  }}
                                  className="h-7 w-7 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <MoreVertical className="h-4 w-4" strokeWidth={1.75} />
                                </button>

                                {menuOpen && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 top-8 z-50 w-44 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs font-medium text-slate-800"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {job.url && (
                                      <a
                                        href={job.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        role="menuitem"
                                        onClick={() => setOpenJobMenuId(null)}
                                        className="block w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer"
                                      >
                                        View Job
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenJobMenuId(null);
                                        openForm(job);
                                      }}
                                      className="w-full text-left px-3 py-2 hover:bg-slate-100 cursor-pointer"
                                    >
                                      Edit details
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenJobMenuId(null);
                                        setDeleteTargetJob(job);
                                      }}
                                      className="w-full text-left px-3 py-2 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                    <div className="my-1 border-t border-slate-100" />
                                    <div className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                      Move to
                                    </div>
                                    {COLUMNS.filter((c) => c.id !== job.status).map((targetCol) => (
                                      <button
                                        key={targetCol.id}
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setOpenJobMenuId(null);
                                          handleMoveJob(job.id, targetCol.id);
                                        }}
                                        className="w-full text-left px-3 py-1.5 hover:bg-slate-100 cursor-pointer flex items-center gap-2 text-slate-700"
                                      >
                                        <span className={`h-2 w-2 rounded-full ${targetCol.dot} shrink-0`} />
                                        <span>{targetCol.label}</span>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Meta row */}
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                              <span className="tabular-nums truncate">{job.date}</span>
                              {job.salary && (
                                <span className="text-[#087F6E] font-medium truncate">{job.salary}</span>
                              )}
                            </div>

                            {associatedResume && (
                              <div className="text-[11px] font-medium text-slate-600 truncate">
                                Resume: {associatedResume.jobTitle || "Custom Resume"}
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Note bar matching reference (RoleFuse neutral colors) */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-600 leading-relaxed">
          Drag cards between columns, or use <span className="font-semibold text-slate-800">Move to</span> inside the <span className="font-semibold text-slate-800">&#8942;</span> menu on any card &mdash; keyboard and touch included. Dragging is never the only way.
        </div>

      </main>

      {/* CENTERED DELETE CONFIRMATION POPUP MODAL (Matching History Style) */}
      {deleteTargetJob && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-lg space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 select-none">
            <div>
              <h3 className="font-semibold text-slate-900 text-sm font-heading">Delete Job Record</h3>
              <p className="text-xs text-slate-500 mt-0.5">Are you sure you want to delete this job application record?</p>
            </div>

            <div className="bg-slate-50 p-3 rounded-md border border-slate-200 text-xs text-slate-700">
              <span className="font-semibold text-slate-900 block truncate">{deleteTargetJob.title}</span>
              <span className="text-xs text-[#087F6E] font-medium">{deleteTargetJob.company}</span>
            </div>

            <p className="text-xs text-rose-600 font-normal">
              This action cannot be undone and will permanently remove this record from your pipeline.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDeleteTargetJob(null)}
                className="text-slate-600 hover:text-slate-900 text-xs font-medium px-4 h-9 rounded-md border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const updated = jobs.filter((j) => j.id !== deleteTargetJob.id);
                  saveJobsToLocalStorage(updated);
                  setDeleteTargetJob(null);
                }}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-4 h-9 rounded-md shadow-xs transition-colors cursor-pointer"
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* JOB CREATION / EDITING FORM DRAWER MODAL (Crisp Rectangle Style) */}
      {isFormOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-slate-200 p-6 rounded-lg space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-semibold text-slate-900 text-base font-heading">
                {editingJob ? "Edit Tracked Job" : "Add Job to Pipeline"}
              </h3>
              <button
                onClick={() => setIsFormOpen(false)}
                className="text-slate-400 hover:text-slate-700 font-medium text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {/* In-Modal Error Notification */}
            {formError && (
              <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmitJob} autoComplete="off" className="space-y-3 text-xs select-none">
              {/* Company input */}
              <div className="space-y-1">
                <label className="text-slate-700 font-medium text-xs">Company Name (Required)</label>
                <Input
                  required
                  placeholder="e.g. Google, Stripe"
                  value={formCompany}
                  onChange={(e) => setFormCompany(e.target.value)}
                  className="h-9 border-slate-200 bg-white text-slate-900 rounded-md focus:border-[#087F6E] focus:ring-1 focus:ring-[#087F6E]/30 text-xs"
                />
              </div>

              {/* Title input */}
              <div className="space-y-1">
                <label className="text-slate-700 font-medium text-xs">Role Title (Required)</label>
                <Input
                  required
                  placeholder="e.g. Senior Frontend Engineer"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="h-9 border-slate-200 bg-white text-slate-900 rounded-md focus:border-[#087F6E] focus:ring-1 focus:ring-[#087F6E]/30 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Salary */}
                <div className="space-y-1">
                  <label className="text-slate-700 font-medium text-xs">Salary Comp</label>
                  <Input
                    placeholder="e.g. $140k - $160k"
                    value={formSalary}
                    onChange={(e) => setFormSalary(e.target.value)}
                    className="h-9 border-slate-200 bg-white text-slate-900 rounded-md focus:border-[#087F6E] focus:ring-1 focus:ring-[#087F6E]/30 text-xs"
                  />
                </div>
                {/* Application Date */}
                <div className="space-y-1">
                  <label className="text-slate-700 font-medium text-xs">Date Tracked</label>
                  <Input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="h-9 border-slate-200 bg-white text-slate-900 rounded-md focus:border-[#087F6E] focus:ring-1 focus:ring-[#087F6E]/30 text-xs"
                  />
                </div>
              </div>

              {/* Job URL */}
              <div className="space-y-1">
                <label className="text-slate-700 font-medium text-xs">Job Listing URL</label>
                <Input
                  type="url"
                  placeholder="https://jobs.lever.co/company/role"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  className="h-9 border-slate-200 bg-white text-slate-900 rounded-md focus:border-[#087F6E] focus:ring-1 focus:ring-[#087F6E]/30 text-xs"
                />
              </div>

              {/* Associate Resume select option */}
              <div className="space-y-1">
                <label className="text-slate-600 font-bold uppercase text-[9px] tracking-wider">Linked Resume Version</label>
                <select
                  value={formResumeId}
                  onChange={(e) => setFormResumeId(e.target.value)}
                  className="w-full h-9 border border-slate-200 bg-white text-slate-900 rounded-lg px-2.5 focus:border-[#087F6E] outline-none focus:ring-1 focus:ring-[#087F6E] text-xs font-semibold"
                >
                  <option value="none">None (Not Linked)</option>
                  {resumes.map((res) => (
                    <option key={res.id} value={res.id}>
                      {res.jobTitle || "Untitled"} ({res.company || "No Company"}) - {new Date(res.createdAt).toLocaleDateString()}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Select dropdown */}
              <div className="space-y-1">
                <label className="text-slate-600 font-bold uppercase text-[9px] tracking-wider">Pipeline Stage</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as Job["status"])}
                  className="w-full h-9 border border-slate-200 bg-white text-slate-900 rounded-lg px-2.5 focus:border-[#087F6E] outline-none focus:ring-1 focus:ring-[#087F6E] text-xs font-semibold"
                >
                  <option value="wishlist">Wishlist</option>
                  <option value="applied">Applied</option>
                  <option value="interviewing">Interviewing</option>
                  <option value="offered">Offered</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              {/* Notes textarea input */}
              <div className="space-y-1">
                <label className="text-slate-600 font-bold uppercase text-[9px] tracking-wider">Notes and Reminders</label>
                <textarea
                  placeholder="Key contacts, interview prep notes, referral names..."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  rows={2}
                  className="w-full p-2.5 border border-slate-200 bg-white text-slate-900 rounded-lg focus:border-[#087F6E] outline-none focus:ring-1 focus:ring-[#087F6E] font-sans text-xs resize-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsFormOpen(false)}
                  className="border-slate-200 text-slate-700 hover:bg-slate-50 h-8 text-xs font-bold rounded-lg px-3 cursor-pointer"
                >
                  Discard
                </Button>
                <Button
                  type="submit"
                  className="bg-[#111827] hover:bg-slate-800 text-white font-bold h-8 text-xs rounded-lg px-4 shadow-sm transition-colors cursor-pointer"
                >
                  {editingJob ? "Save Changes" : "Create Card"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
