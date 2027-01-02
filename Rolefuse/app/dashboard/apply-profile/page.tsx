"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "react-hot-toast";
import {
  ApplicationProfile,
  FieldSource,
  calculateExperienceSummary,
  computeProfileCompletion,
  createEmptyApplicationProfile,
} from "@/lib/apply/profile";
import {
  ArrowDown,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FolderGit2,
  Globe,
  GraduationCap,
  Link2,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  UploadCloud,
  User,
  Wrench,
  X,
} from "lucide-react";

type SectionId =
  | "basics"
  | "address"
  | "links"
  | "about"
  | "experience"
  | "education"
  | "skills"
  | "projects"
  | "work-auth"
  | "preferences"
  | "about-you";

interface ResumeOption {
  id: string;
  jobTitle: string;
  company: string;
  scoreAfter: number | null;
  createdAt: string;
  hasOptimized: boolean;
}

const SECTIONS: Array<{ id: SectionId; label: string; icon: React.ComponentType<any> }> = [
  { id: "basics", label: "Basics", icon: User },
  { id: "address", label: "Address", icon: MapPin },
  { id: "links", label: "Professional Links", icon: Link2 },
  { id: "about", label: "About", icon: FileText },
  { id: "experience", label: "Experience", icon: Briefcase },
  { id: "education", label: "Education", icon: GraduationCap },
  { id: "skills", label: "Skills & Certifications", icon: Wrench },
  { id: "projects", label: "Projects", icon: FolderGit2 },
  { id: "work-auth", label: "Work Authorization", icon: Globe },
  { id: "preferences", label: "Job Preferences", icon: Sliders },
  { id: "about-you", label: "About You (Optional)", icon: ShieldAlert },
];

const COUNTRY_CODES = ["+91", "+1", "+44", "+61", "+49", "+33", "+65", "+971", "+81", "+86"];
const COUNTRIES = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria",
  "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan",
  "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi", "Cabo Verde", "Cambodia",
  "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo", "Costa Rica",
  "Croatia", "Cuba", "Cyprus", "Czech Republic", "Denmark", "Djibouti", "Dominica", "Dominican Republic", "Ecuador", "Egypt",
  "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia", "Fiji", "Finland", "France", "Gabon",
  "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana",
  "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel",
  "Italy", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Kuwait", "Kyrgyzstan", "Laos",
  "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg", "Madagascar", "Malawi",
  "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova",
  "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar", "Namibia", "Nauru", "Nepal", "Netherlands",
  "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Korea", "North Macedonia", "Norway", "Oman", "Pakistan", "Palau",
  "Palestine", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania",
  "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal",
  "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Korea",
  "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria", "Taiwan", "Tajikistan",
  "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu",
  "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela",
  "Vietnam", "Yemen", "Zambia", "Zimbabwe"
];
const GENDER_OPTIONS = ["Female", "Male", "Non-binary", "Self-describe", "Prefer not to say"];
const RACE_OPTIONS = ["Asian", "Black or African", "Hispanic or Latino", "Middle Eastern or North African", "Native American / Indigenous", "Pacific Islander", "White", "Two or more races", "Prefer not to say"];
const DISABILITY_OPTIONS = ["Yes, I have a disability", "No, I do not have a disability", "Prefer not to say"];
const VETERAN_OPTIONS = ["Yes, I am a protected veteran", "No, I am not a veteran", "Prefer not to say"];
const EMPLOYMENT_TYPES = ["Full-time", "Internship", "Contract", "Part-time", "Freelance"];
const WORK_MODES = ["Remote", "Hybrid", "On-site"];
const NOTICE_PERIODS = ["Immediate", "15 days", "30 days", "60 days", "90 days", "Serving notice"];
const CURRENCIES = ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED"];
const GRADING_SCALES = ["CGPA (10)", "GPA (4.0)", "Percentage (%)"];

// Clean labels — status is shown directly via the rectangular input box color itself (no badges!)
function StatusChip({
  required = false,
}: {
  source?: FieldSource;
  hasValue: boolean;
  required?: boolean;
}) {
  if (!required) return null;
  return <span className="ml-0.5 text-amber-600 font-semibold">*</span>;
}

function YesNoToggle({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
      {["Yes", "No"].map((opt) => {
        const active = value === opt;
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className={`px-3.5 py-1.5 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
              active ? "bg-[#087F6E] text-white" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

// Remove teal outline from individual fields; keep clean neutral focus and cream-yellow for missing required.
function fieldBorder(hasValue: boolean, required = false, highlightMissing = false) {
  if (!hasValue && required && highlightMissing) {
    return "!rounded-sm !border !border-[#D99B00] !bg-[#FFF2D6] hover:!border-[#B88200] focus:!outline-none focus:!border-[#B88200] focus:!ring-0 transition-colors";
  }
  if (hasValue) {
    return "!rounded-sm !border !border-slate-300 !bg-[#F1F5F9] hover:!border-slate-400 focus:!outline-none focus:!border-slate-400 focus:!ring-0 transition-colors";
  }
  return "!rounded-sm !border !border-slate-300 !bg-white hover:!border-slate-400 focus:!outline-none focus:!border-slate-400 focus:!ring-0 transition-colors";
}

function RequiredHint({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="mt-1 text-[11px] font-medium text-[#B87D00] flex items-center gap-1">
      <span aria-hidden="true">⚠</span>
      <span>This field is required</span>
    </p>
  );
}

export default function ApplyProfilePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [extractingSaved, setExtractingSaved] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>("basics");
  const [profile, setProfile] = useState<ApplicationProfile>(createEmptyApplicationProfile());
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [resumes, setResumes] = useState<ResumeOption[]>([]);
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [extensionLastAt, setExtensionLastAt] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [newSkill, setNewSkill] = useState("");
  const [newLanguage, setNewLanguage] = useState("");
  const [showFreshCard, setShowFreshCard] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          router.push("/auth/login?redirect=/dashboard/apply-profile");
          return;
        }
        const res = await fetch("/api/apply/profile", { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to load profile");
        const data = await res.json();
        const empty = createEmptyApplicationProfile(user.email || "");
        const incoming = data.profile || {};
        const hydrated: ApplicationProfile = {
          ...empty,
          ...incoming,
          address: { ...empty.address, ...(incoming.address || {}) },
          workAuthorization: { ...empty.workAuthorization, ...(incoming.workAuthorization || {}) },
          jobPreferences: { ...empty.jobPreferences, ...(incoming.jobPreferences || {}) },
          fieldSources: incoming.fieldSources || {},
          savedAnswers: incoming.savedAnswers || {},
        };
        setProfile(hydrated);
        setSavedSnapshot(JSON.stringify(hydrated));
        setResumes(Array.isArray(data.resumes) ? data.resumes : []);
        setExtensionConnected(Boolean(data.extensionConnected));
        setExtensionLastAt(data.extensionLastConnectedAt || null);
      } catch (err: any) {
        toast.error(err?.message || "Could not load application profile.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [router]);

  // Check ?openResumes=1 to jump straight into the My Resumes modal (e.g. from Chrome extension "Change ↗")
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("openResumes") === "1") {
        router.replace("/dashboard/resumes");
      }
    }
  }, []);
  useEffect(() => {
    if (loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id.replace("section-", "") as SectionId);
        }
      },
      { rootMargin: "-15% 0px -65% 0px", threshold: 0.05 }
    );
    for (const s of SECTIONS) {
      const el = document.getElementById(`section-${s.id}`);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [loading]);

  const scrollToSection = (id: SectionId) => {
    setActiveSection(id);
    const el = document.getElementById(`section-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const isDirty = useMemo(
    () => Boolean(savedSnapshot) && JSON.stringify(profile) !== savedSnapshot,
    [profile, savedSnapshot]
  );

  const markManual = (key: string) => {
    setProfile((prev) => ({
      ...prev,
      fieldSources: { ...prev.fieldSources, [key]: "MANUALLY_EDITED" },
    }));
  };

  const mergeExtracted = (extracted: Partial<ApplicationProfile>, filename?: string) => {
    setProfile((prev) => {
      const keep = <T,>(key: string, prevVal: T, nextVal: T): T =>
        prev.fieldSources[key] === "MANUALLY_EDITED" ? prevVal : (nextVal || prevVal);
      return {
        ...prev,
        fullName: keep("fullName", prev.fullName, extracted.fullName || ""),
        firstName: keep("firstName", prev.firstName, extracted.firstName || ""),
        lastName: keep("lastName", prev.lastName, extracted.lastName || ""),
        headline: keep("headline", prev.headline, extracted.headline || ""),
        email: keep("email", prev.email, extracted.email || ""),
        countryCode: keep("countryCode", prev.countryCode, extracted.countryCode || ""),
        phone: keep("phone", prev.phone, extracted.phone || ""),
        linkedin: keep("linkedin", prev.linkedin, extracted.linkedin || ""),
        github: keep("github", prev.github, extracted.github || ""),
        portfolio: keep("portfolio", prev.portfolio, extracted.portfolio || ""),
        summary: keep("summary", prev.summary, extracted.summary || ""),
        skills:
          prev.fieldSources.skills === "MANUALLY_EDITED"
            ? prev.skills
            : Array.from(new Set([...(prev.skills || []), ...(extracted.skills || [])])),
        experience:
          prev.fieldSources.experience === "MANUALLY_EDITED"
            ? prev.experience
            : (extracted.experience && extracted.experience.length > 0 ? extracted.experience : prev.experience),
        education:
          prev.fieldSources.education === "MANUALLY_EDITED"
            ? prev.education
            : (extracted.education && extracted.education.length > 0 ? extracted.education : prev.education),
        projects:
          prev.fieldSources.projects === "MANUALLY_EDITED"
            ? prev.projects
            : (extracted.projects && extracted.projects.length > 0 ? extracted.projects : prev.projects),
        certifications:
          prev.fieldSources.certifications === "MANUALLY_EDITED"
            ? prev.certifications
            : (extracted.certifications && extracted.certifications.length > 0 ? extracted.certifications : prev.certifications),
        fieldSources: { ...(extracted.fieldSources || {}), ...prev.fieldSources },
        defaultResumeId: extracted.defaultResumeId || prev.defaultResumeId,
        baseResumeFilename: filename || extracted.baseResumeFilename || prev.baseResumeFilename,
        lastResumeUploadedAt: new Date().toISOString(),
      };
    });
  };

  const handleUploadResume = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const parseRes = await fetch("/api/parse-pdf", { method: "POST", body: formData });
      const parseData = await parseRes.json();
      if (!parseRes.ok || !parseData?.text) {
        throw new Error(parseData?.error || "Could not parse resume file.");
      }
      const { buildApplicationProfileFromResume } = await import("@/lib/apply/profile");
      const extracted = buildApplicationProfileFromResume(parseData.text, profile.email, file.name);

      // Persist the uploaded original resume so it immediately appears under "Original uploads"
      // and is available to the Chrome extension via /api/apply/resume-file.
      try {
        const newResumeId = `orig_${Date.now()}`;
        const saveRes = await fetch("/api/resumes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: newResumeId,
            jobTitle: file.name,
            company: "Uploaded Resume",
            originalText: parseData.text,
            optimizedText: "",
            jobDescription: "",
            scoreBefore: 0,
            scoreAfter: 0,
            keywordsBefore: 0,
            keywordsAfter: 0,
            impactBefore: 0,
            impactAfter: 0,
            keywordsAdded: [],
          }),
        });
        if (saveRes.ok) {
          extracted.defaultResumeId = newResumeId;
          setResumes((prev) => [
            {
              id: newResumeId,
              jobTitle: file.name,
              company: "Uploaded Resume",
              scoreAfter: null,
              createdAt: new Date().toISOString(),
              hasOptimized: false,
            },
            ...prev,
          ]);
        }
      } catch {}

      mergeExtracted(extracted, file.name);
      toast.success("Resume uploaded & saved to Original uploads!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to import resume.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSelectSavedResume = async (resumeId: string) => {
    if (!resumeId) return;
    setExtractingSaved(true);
    try {
      const res = await fetch(`/api/apply/profile?resumeId=${encodeURIComponent(resumeId)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok || !data?.extracted) throw new Error(data?.error || "Could not read saved resume.");
      const extracted = data.extracted as ApplicationProfile;
      // Compute updated profile & persist immediately so the Chrome extension always syncs the new Base Resume
      let nextProfile: ApplicationProfile | null = null;
      setProfile((prev) => {
        const keep = <T,>(key: string, prevVal: T, nextVal: T): T =>
          prev.fieldSources[key] === "MANUALLY_EDITED" ? prevVal : (nextVal || prevVal);
        nextProfile = {
          ...prev,
          fullName: keep("fullName", prev.fullName, extracted.fullName || ""),
          firstName: keep("firstName", prev.firstName, extracted.firstName || ""),
          lastName: keep("lastName", prev.lastName, extracted.lastName || ""),
          headline: keep("headline", prev.headline, extracted.headline || ""),
          email: keep("email", prev.email, extracted.email || ""),
          countryCode: keep("countryCode", prev.countryCode, extracted.countryCode || ""),
          phone: keep("phone", prev.phone, extracted.phone || ""),
          linkedin: keep("linkedin", prev.linkedin, extracted.linkedin || ""),
          github: keep("github", prev.github, extracted.github || ""),
          portfolio: keep("portfolio", prev.portfolio, extracted.portfolio || ""),
          summary: keep("summary", prev.summary, extracted.summary || ""),
          skills:
            prev.fieldSources.skills === "MANUALLY_EDITED"
              ? prev.skills
              : Array.from(new Set([...(prev.skills || []), ...(extracted.skills || [])])),
          experience:
            prev.fieldSources.experience === "MANUALLY_EDITED"
              ? prev.experience
              : (extracted.experience && extracted.experience.length > 0 ? extracted.experience : prev.experience),
          education:
            prev.fieldSources.education === "MANUALLY_EDITED"
              ? prev.education
              : (extracted.education && extracted.education.length > 0 ? extracted.education : prev.education),
          projects:
            prev.fieldSources.projects === "MANUALLY_EDITED"
              ? prev.projects
              : (extracted.projects && extracted.projects.length > 0 ? extracted.projects : prev.projects),
          certifications:
            prev.fieldSources.certifications === "MANUALLY_EDITED"
              ? prev.certifications
              : (extracted.certifications && extracted.certifications.length > 0 ? extracted.certifications : prev.certifications),
          fieldSources: { ...(extracted.fieldSources || {}), ...prev.fieldSources },
          defaultResumeId: resumeId,
          baseResumeFilename: extracted.baseResumeFilename || prev.baseResumeFilename,
          lastResumeUploadedAt: new Date().toISOString(),
        };
        return nextProfile;
      });
      if (nextProfile) {
        await fetch("/api/apply/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ profile: nextProfile }),
        }).catch(() => {});
        setSavedSnapshot(JSON.stringify(nextProfile));
      }
      toast.success("Base Resume updated & synced with extension!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to extract saved resume.");
    } finally {
      setExtractingSaved(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/apply/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setProfile(data.profile);
      setSavedSnapshot(JSON.stringify(data.profile));
      toast.success("Application profile saved!");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelChanges = () => {
    if (!savedSnapshot) return;
    setProfile(JSON.parse(savedSnapshot));
    toast("Reverted unsaved changes.");
  };

  const handleCopyExtensionSession = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        toast.error("Please sign in first.");
        return;
      }
      await navigator.clipboard.writeText(session.access_token);
      setCopiedToken(true);
      toast.success("Session token copied — paste inside RoleFuse AI Apply extension.");
      setTimeout(() => setCopiedToken(false), 2500);
    } catch {
      toast.error("Could not copy session token.");
    }
  };

  const hasResumeLoaded = Boolean(
    profile.baseResumeFilename || profile.lastResumeUploadedAt || profile.defaultResumeId
  );
  const completion = computeProfileCompletion(profile);
  const expSummary = calculateExperienceSummary(profile.experience);
  const sectionMissingCount = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of completion.missingFields) {
      const target = m.key === "city" || m.key === "country" ? "address" : m.section;
      map[target] = (map[target] || 0) + 1;
    }
    return map;
  }, [completion.missingFields]);

  const initials = (profile.fullName || profile.email || "U")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const jumpToNextMissing = () => {
    if (!completion.nextRecommended) return;
    const sec =
      completion.nextRecommended.key === "city" || completion.nextRecommended.key === "country"
        ? "address"
        : completion.nextRecommended.section;
    scrollToSection(sec as SectionId);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFB] flex flex-col text-slate-900">
        <Navbar />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 pb-28 animate-pulse">
          {/* Header Card Shimmer */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-full bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 shrink-0" />
                <div className="space-y-2">
                  <div className="h-5 w-48 rounded bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200" />
                  <div className="h-3.5 w-64 rounded bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200" />
                  <div className="h-3 w-40 rounded bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200" />
                </div>
              </div>
              <div className="flex gap-2">
                <div className="h-9 w-28 rounded-lg bg-slate-200" />
                <div className="h-9 w-36 rounded-lg bg-slate-200" />
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100 flex justify-between">
              <div className="h-3.5 w-56 rounded bg-slate-200" />
              <div className="h-3.5 w-36 rounded bg-slate-200" />
            </div>
            <div className="h-9 w-full rounded-lg bg-amber-50/70 border border-amber-100" />
          </section>

          {/* Body Grid Shimmer */}
          <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
            {/* Sticky Sidebar Shimmer */}
            <aside className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-1.5">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="h-9 w-full rounded-lg bg-gradient-to-r from-slate-200/80 via-slate-100 to-slate-200/80" />
              ))}
            </aside>

            {/* Section Cards Shimmer */}
            <div className="space-y-5">
              {Array.from({ length: 3 }).map((_, cardIdx) => (
                <section key={cardIdx} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="h-4 w-36 rounded bg-slate-200" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {Array.from({ length: 4 }).map((__, fieldIdx) => (
                      <div key={fieldIdx} className="space-y-1.5">
                        <div className="h-3 w-24 rounded bg-slate-200" />
                        <div className="h-10 w-full rounded-sm bg-gradient-to-r from-slate-200/80 via-slate-100 to-slate-200/80" />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFB] flex flex-col text-slate-900">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 pb-28">
        {/* Profile Overview */}
        <section className="bg-white border border-slate-200 rounded-md p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="h-14 w-14 rounded-md bg-[#087F6E]/10 border border-[#087F6E]/20 flex items-center justify-center text-[#087F6E] font-extrabold text-lg shrink-0">
                {initials || "U"}
              </div>
              <div className="space-y-1.5 min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {profile.fullName || "My Application Profile"}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600">
                  {profile.headline || "Add your target role below"} &bull; Experience:{" "}
                  <strong className="text-slate-800">{expSummary.formattedTotal}</strong>
                  {profile.jobPreferences.preferredWorkMode ? ` • ${profile.jobPreferences.preferredWorkMode}` : ""}
                  {profile.jobPreferences.noticePeriod ? ` • Notice: ${profile.jobPreferences.noticePeriod}` : ""}
                </p>
                {(() => {
                  const toHref = (raw?: string) => {
                    const v = String(raw || "").trim();
                    if (!v) return "";
                    return /^https?:\/\//i.test(v) ? v : `https://${v}`;
                  };
                  const links = [
                    { label: "LinkedIn", url: toHref(profile.linkedin) },
                    { label: "GitHub", url: toHref(profile.github) },
                    { label: "Portfolio", url: toHref(profile.portfolio || profile.website) },
                  ].filter((l) => Boolean(l.url));
                  if (links.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {links.map((l) => (
                        <a
                          key={l.label}
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#087F6E] hover:underline"
                        >
                          <Link2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                          <span>{l.label}</span>
                        </a>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {completion.nextRecommended && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={jumpToNextMissing}
                  className="text-xs font-semibold h-9 border-amber-300 text-amber-800 bg-amber-50/50 hover:bg-amber-50 cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5 mr-1.5" />
                  Complete missing details
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowFreshCard((v) => !v)}
                className="text-xs font-semibold h-9 border-slate-300 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Pencil className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                {showFreshCard ? "Hide resume details" : "Edit profile"}
              </Button>
              {process.env.NODE_ENV !== "production" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyExtensionSession}
                  className="text-xs font-semibold h-9 border-slate-300 cursor-pointer"
                >
                  {copiedToken ? <Check className="h-3.5 w-3.5 mr-1.5 text-[#087F6E]" /> : <Copy className="h-3.5 w-3.5 mr-1.5" />}
                  {copiedToken ? "Token Copied" : "Connect Extension"}
                </Button>
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                Profile completion: <strong className="text-[#087F6E] tabular-nums">{completion.percent}%</strong> ({completion.filledCount}/{completion.totalCount} required fields)
                {completion.missingFields.length > 0 && (
                  <span className="ml-2 text-amber-700 font-medium">
                    &bull; {completion.missingFields.length} missing
                  </span>
                )}
              </span>
              {completion.nextRecommended && (
                <button type="button" onClick={jumpToNextMissing} className="text-amber-800 hover:underline font-medium cursor-pointer">
                  Next missing: {completion.nextRecommended.label}
                </button>
              )}
            </div>
          </div>

        </section>

        {/* Keep Your Profile Latest Card (clickable to show/hide Found & Not in your resume) */}
        <section className="bg-white border border-slate-200 rounded-md p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowFreshCard((v) => !v)}
              className="text-left space-y-0.5 cursor-pointer flex-1 min-w-0 group"
            >
              <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5 group-hover:text-[#087F6E] transition-colors">
                <span>Keep your profile latest</span>
                <span className="text-[11px] font-medium text-slate-400">
                  {showFreshCard ? "▾" : "▸"}
                </span>
              </h2>
              <p className="text-xs text-slate-600">
                Base resume: <strong>{profile.baseResumeFilename || "None selected"}</strong>
                {profile.lastResumeUploadedAt ? ` • read on ${new Date(profile.lastResumeUploadedAt).toLocaleDateString()}` : ""}
                {" • Click to view what was found or missing."}
              </p>
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={extractingSaved}
                onClick={() => router.push("/dashboard/resumes")}
                className="h-9 text-xs font-semibold border-slate-300 text-slate-800 hover:border-teal-300 hover:bg-teal-50/40 cursor-pointer"
              >
                {extractingSaved ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <FileText className="h-3.5 w-3.5 mr-1.5 text-[#087F6E]" />}
                My Resumes
              </Button>
              <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx" onChange={handleUploadResume} className="hidden" />
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="h-9 text-xs font-semibold border-[#087F6E] text-[#087F6E] cursor-pointer"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <UploadCloud className="h-3.5 w-3.5 mr-1.5" />}
                {profile.baseResumeFilename ? "Upload newer resume" : "Upload Resume"}
              </Button>
            </div>
          </div>

          {showFreshCard && (() => {
            const checks = [
              { label: "Name", ok: Boolean(profile.fullName || (profile.firstName && profile.lastName)) },
              { label: "Position", ok: Boolean(profile.position || profile.headline) },
              { label: "Years of experience", ok: Boolean(profile.experience?.length) },
              { label: "Summary", ok: Boolean(profile.summary) },
              { label: "Experience", ok: Boolean(profile.experience?.length) },
              { label: "Education", ok: Boolean(profile.education?.length) },
              { label: "Skills", ok: Boolean(profile.skills?.length) },
              { label: "Certifications", ok: Boolean(profile.certifications?.length) },
              { label: "Phone", ok: Boolean(profile.phone) },
              { label: "City", ok: Boolean(profile.address?.city || profile.location) },
              { label: "Address", ok: Boolean(profile.address?.line1 || profile.address?.city) },
              { label: "LinkedIn", ok: Boolean(profile.linkedin) },
              { label: "GitHub", ok: Boolean(profile.github) },
              { label: "Portfolio", ok: Boolean(profile.portfolio || profile.website) },
              { label: "Current company", ok: Boolean(profile.experience?.[0]?.company) },
            ];
            const found = checks.filter((c) => c.ok);
            const missing = checks.filter((c) => !c.ok);
            return (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Found in your resume ({found.length} of {checks.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {found.map((c) => (
                      <span
                        key={c.label}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold"
                      >
                        <Check className="h-3 w-3 stroke-[2.5]" />
                        {c.label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Not in your resume
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {missing.length > 0 ? missing.map((c) => (
                      <span
                        key={c.label}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-slate-300 text-slate-600 text-[11px] font-medium"
                      >
                        + {c.label}
                      </span>
                    )) : (
                      <span className="text-xs text-emerald-700 font-medium">All key details found!</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
        </section>

        {/* Single Vertically Scrollable Profile with Sticky Left Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-3 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-md p-2.5 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar z-10">
            {SECTIONS.map(({ id, label, icon: Icon }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => scrollToSection(id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    isActive
                      ? "bg-teal-50 text-[#087F6E] border-teal-200"
                      : "bg-white text-slate-600 border-transparent hover:bg-slate-50 hover:border-slate-200 hover:text-slate-900"
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </span>
                </button>
              );
            })}
            <div className="hidden lg:flex items-start gap-2 mt-2 pt-3 px-2.5 border-t border-slate-100 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
              <span>Your profile is private. Only you can see it.</span>
            </div>
          </aside>

          {/* ALL sections rendered continuously on ONE page */}
          <div className="lg:col-span-9 space-y-5">
            {/* BASICS */}
            <section id="section-basics" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Basics</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <FileText className="h-3.5 w-3.5 text-slate-400" />
                    From your resume
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Your answer
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">First Name<StatusChip source={profile.fieldSources.firstName} hasValue={Boolean(profile.firstName)} required /></label>
                  <Input className={fieldBorder(Boolean(profile.firstName), true, hasResumeLoaded)} value={profile.firstName} onChange={(e) => { setProfile({ ...profile, firstName: e.target.value, fullName: `${e.target.value} ${profile.lastName}`.trim() }); markManual("firstName"); }} />
                  <RequiredHint show={hasResumeLoaded && !profile.firstName} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Last Name<StatusChip source={profile.fieldSources.lastName} hasValue={Boolean(profile.lastName)} required /></label>
                  <Input className={fieldBorder(Boolean(profile.lastName), true, hasResumeLoaded)} value={profile.lastName} onChange={(e) => { setProfile({ ...profile, lastName: e.target.value, fullName: `${profile.firstName} ${e.target.value}`.trim() }); markManual("lastName"); }} />
                  <RequiredHint show={hasResumeLoaded && !profile.lastName} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Preferred Name<StatusChip hasValue={Boolean(profile.preferredName)} /></label>
                  <Input className={fieldBorder(Boolean(profile.preferredName))} value={profile.preferredName} onChange={(e) => { setProfile({ ...profile, preferredName: e.target.value }); markManual("preferredName"); }} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Headline / Target Role<StatusChip source={profile.fieldSources.headline} hasValue={Boolean(profile.headline)} required /></label>
                  <Input className={fieldBorder(Boolean(profile.headline), true, hasResumeLoaded)} value={profile.headline} onChange={(e) => { setProfile({ ...profile, headline: e.target.value }); markManual("headline"); }} />
                  <RequiredHint show={hasResumeLoaded && !profile.headline} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Email<StatusChip source={profile.fieldSources.email} hasValue={Boolean(profile.email)} required /></label>
                  <Input type="email" className={fieldBorder(Boolean(profile.email), true, hasResumeLoaded)} value={profile.email} onChange={(e) => { setProfile({ ...profile, email: e.target.value }); markManual("email"); }} />
                  <RequiredHint show={hasResumeLoaded && !profile.email} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs font-medium text-slate-600 block mb-1">Code</label>
                    <select
                      value={profile.countryCode}
                      onChange={(e) => { setProfile({ ...profile, countryCode: e.target.value }); markManual("countryCode"); }}
                      className={`w-full h-10 px-2 text-xs ${fieldBorder(Boolean(profile.countryCode))}`}
                    >
                      <option value="">Code</option>
                      {COUNTRY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-medium text-slate-600 block mb-1">Phone<StatusChip source={profile.fieldSources.phone} hasValue={Boolean(profile.phone)} required /></label>
                    <Input type="tel" className={fieldBorder(Boolean(profile.phone), true, hasResumeLoaded)} value={profile.phone} onChange={(e) => { setProfile({ ...profile, phone: e.target.value }); markManual("phone"); }} />
                    <RequiredHint show={hasResumeLoaded && !profile.phone} />
                  </div>
                </div>
              </div>
            </section>

            {/* ADDRESS */}
            <section id="section-address" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Address</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="text-xs font-medium text-slate-600 block mb-1">Address Line 1</label><Input className={fieldBorder(Boolean(profile.address.line1))} value={profile.address.line1} onChange={(e) => { setProfile({ ...profile, address: { ...profile.address, line1: e.target.value } }); markManual("address"); }} /></div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">Address Line 2</label><Input className={fieldBorder(Boolean(profile.address.line2))} value={profile.address.line2} onChange={(e) => { setProfile({ ...profile, address: { ...profile.address, line2: e.target.value } }); markManual("address"); }} /></div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">City<StatusChip source={profile.fieldSources.city} hasValue={Boolean(profile.address.city)} required /></label>
                  <Input className={fieldBorder(Boolean(profile.address.city), true, hasResumeLoaded)} value={profile.address.city} onChange={(e) => { setProfile({ ...profile, location: e.target.value, address: { ...profile.address, city: e.target.value } }); markManual("city"); }} />
                  <RequiredHint show={hasResumeLoaded && !profile.address.city} />
                </div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">State / Province</label><Input className={fieldBorder(Boolean(profile.address.state))} value={profile.address.state} onChange={(e) => { setProfile({ ...profile, address: { ...profile.address, state: e.target.value } }); markManual("address"); }} /></div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">Postal Code</label><Input className={fieldBorder(Boolean(profile.address.postalCode))} value={profile.address.postalCode} onChange={(e) => { setProfile({ ...profile, address: { ...profile.address, postalCode: e.target.value } }); markManual("address"); }} /></div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Country<StatusChip source={profile.fieldSources.country} hasValue={Boolean(profile.address.country)} required /></label>
                  <select
                    value={COUNTRIES.includes(profile.address.country) ? profile.address.country : (profile.address.country ? "Other" : "")}
                    onChange={(e) => {
                      const val = e.target.value === "Other" ? "" : e.target.value;
                      setProfile({ ...profile, address: { ...profile.address, country: val } });
                      markManual("country");
                    }}
                    className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.address.country), true, hasResumeLoaded)}`}
                  >
                    <option value="">Please select an option</option>
                    {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <RequiredHint show={hasResumeLoaded && !profile.address.country} />
                </div>
              </div>
            </section>

            {/* LINKS */}
            <section id="section-links" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Professional Links</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><label className="text-xs font-medium text-slate-600 block mb-1">LinkedIn URL<StatusChip source={profile.fieldSources.linkedin} hasValue={Boolean(profile.linkedin)} required /></label><Input type="url" className={fieldBorder(Boolean(profile.linkedin), true, hasResumeLoaded)} value={profile.linkedin} onChange={(e) => { setProfile({ ...profile, linkedin: e.target.value }); markManual("linkedin"); }} /><RequiredHint show={hasResumeLoaded && !profile.linkedin} /></div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">GitHub URL<StatusChip source={profile.fieldSources.github} hasValue={Boolean(profile.github)} required /></label><Input type="url" className={fieldBorder(Boolean(profile.github), true, hasResumeLoaded)} value={profile.github} onChange={(e) => { setProfile({ ...profile, github: e.target.value }); markManual("github"); }} /><RequiredHint show={hasResumeLoaded && !profile.github} /></div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">Portfolio URL<StatusChip source={profile.fieldSources.portfolio} hasValue={Boolean(profile.portfolio)} /></label><Input type="url" className={fieldBorder(Boolean(profile.portfolio))} value={profile.portfolio} onChange={(e) => { setProfile({ ...profile, portfolio: e.target.value }); markManual("portfolio"); }} /></div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">Personal Website<StatusChip hasValue={Boolean(profile.website)} /></label><Input type="url" className={fieldBorder(Boolean(profile.website))} value={profile.website} onChange={(e) => { setProfile({ ...profile, website: e.target.value }); markManual("website"); }} /></div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">LeetCode URL<StatusChip hasValue={Boolean(profile.leetcode)} /></label><Input type="url" className={fieldBorder(Boolean(profile.leetcode))} value={profile.leetcode} onChange={(e) => { setProfile({ ...profile, leetcode: e.target.value }); markManual("leetcode"); }} /></div>
                <div><label className="text-xs font-medium text-slate-600 block mb-1">Other Links<StatusChip hasValue={Boolean(profile.otherLinks)} /></label><Input className={fieldBorder(Boolean(profile.otherLinks))} value={profile.otherLinks} onChange={(e) => { setProfile({ ...profile, otherLinks: e.target.value }); markManual("otherLinks"); }} /></div>
              </div>
            </section>

            {/* ABOUT */}
            <section id="section-about" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">About</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
              </div>
              <div><label className="text-xs font-medium text-slate-600 block mb-1">Professional Summary<StatusChip source={profile.fieldSources.summary} hasValue={Boolean(profile.summary)} required /></label><Textarea rows={4} className={fieldBorder(Boolean(profile.summary), true, hasResumeLoaded)} value={profile.summary} onChange={(e) => { setProfile({ ...profile, summary: e.target.value }); markManual("summary"); }} /><RequiredHint show={hasResumeLoaded && !profile.summary} /></div>
              <div><label className="text-xs font-medium text-slate-600 block mb-1">Career Objective<StatusChip hasValue={Boolean(profile.careerObjective)} /></label><Textarea rows={2} className={fieldBorder(Boolean(profile.careerObjective))} value={profile.careerObjective} onChange={(e) => { setProfile({ ...profile, careerObjective: e.target.value }); markManual("careerObjective"); }} /></div>
              <div><label className="text-xs font-medium text-slate-600 block mb-1">Professional Introduction<StatusChip hasValue={Boolean(profile.introduction)} /></label><Textarea rows={2} className={fieldBorder(Boolean(profile.introduction))} value={profile.introduction} onChange={(e) => { setProfile({ ...profile, introduction: e.target.value }); markManual("introduction"); }} /></div>
            </section>

            {/* EXPERIENCE */}
            <section id="section-experience" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">Experience &amp; Internships</h2>
                  <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 mt-0.5">
                    <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                  </div>
                  <p className="text-xs text-slate-500">Calculated total (non-overlapping): <strong>{expSummary.formattedTotal}</strong></p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => { setProfile({ ...profile, experience: [...profile.experience, { id: `exp_${Date.now()}`, title: "", company: "", employmentType: "", location: "", workMode: "", startDate: "", endDate: "", currentlyWorking: false, responsibilities: "", achievements: "", technologies: "" }] }); markManual("experience"); }}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Entry
                </Button>
              </div>
              {profile.experience.length === 0 && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">Missing from resume — add your work experience or internship entry.</p>
              )}
              {profile.experience.map((exp, idx) => (
                <div key={exp.id} className="border border-slate-200 rounded-md p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-700">{exp.title || `Entry ${idx + 1}`}{exp.company ? ` — ${exp.company}` : ""}</span>
                    <button type="button" onClick={() => { setProfile({ ...profile, experience: profile.experience.filter((_, i) => i !== idx) }); markManual("experience"); }} className="text-xs font-semibold text-red-700 hover:text-red-800 hover:underline px-1.5 py-0.5 rounded cursor-pointer">Remove</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input className={fieldBorder(Boolean(exp.title))} placeholder="Job title" value={exp.title} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, title: e.target.value }; setProfile({ ...profile, experience: next }); markManual("experience"); }} />
                    <Input className={fieldBorder(Boolean(exp.company))} placeholder="Company name" value={exp.company} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, company: e.target.value }; setProfile({ ...profile, experience: next }); markManual("experience"); }} />
                    <select value={exp.employmentType} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, employmentType: e.target.value }; setProfile({ ...profile, experience: next }); markManual("experience"); }} className={`h-10 px-3 text-xs ${fieldBorder(Boolean(exp.employmentType))}`}>
                      <option value="">Employment type...</option>
                      {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select value={exp.workMode} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, workMode: e.target.value }; setProfile({ ...profile, experience: next }); markManual("experience"); }} className={`h-10 px-3 text-xs ${fieldBorder(Boolean(exp.workMode))}`}>
                      <option value="">Work mode...</option>
                      {WORK_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                    <Input className={fieldBorder(Boolean(exp.startDate))} type={/^\d{4}-\d{2}$/.test(exp.startDate) || !exp.startDate ? "month" : "text"} placeholder="Start month/year" value={exp.startDate} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, startDate: e.target.value }; setProfile({ ...profile, experience: next }); markManual("experience"); }} />
                    <Input className={fieldBorder(Boolean(exp.endDate))} type={/^\d{4}-\d{2}$/.test(exp.endDate) || !exp.endDate ? "month" : "text"} placeholder="End month/year" disabled={exp.currentlyWorking} value={exp.endDate} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, endDate: e.target.value }; setProfile({ ...profile, experience: next }); markManual("experience"); }} />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={exp.currentlyWorking} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, currentlyWorking: e.target.checked, endDate: e.target.checked ? "" : exp.endDate }; setProfile({ ...profile, experience: next }); markManual("experience"); }} />Currently working here</label>
                  <Textarea className={fieldBorder(Boolean(exp.responsibilities))} rows={3} placeholder="Responsibilities & verified outcomes" value={exp.responsibilities} onChange={(e) => { const next = [...profile.experience]; next[idx] = { ...exp, responsibilities: e.target.value }; setProfile({ ...profile, experience: next }); markManual("experience"); }} />
                </div>
              ))}
            </section>

            {/* EDUCATION */}
            <section id="section-education" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Education</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 mt-0.5">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => { setProfile({ ...profile, education: [...profile.education, { id: `edu_${Date.now()}`, institution: "", degree: "", fieldOfStudy: "", specialization: "", startYear: "", graduationYear: "", currentlyStudying: false, grade: "", gradingScale: "", location: "" }] }); markManual("education"); }}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Education
                </Button>
              </div>
              {profile.education.map((ed, idx) => (
                <div key={ed.id} className="border border-slate-200 rounded-md p-4 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-700">{ed.degree || `Education ${idx + 1}`}</span>
                    <button type="button" onClick={() => { setProfile({ ...profile, education: profile.education.filter((_, i) => i !== idx) }); markManual("education"); }} className="text-xs font-semibold text-red-700 hover:text-red-800 hover:underline px-1.5 py-0.5 rounded cursor-pointer">Remove</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input className={fieldBorder(Boolean(ed.institution))} placeholder="Institution name" value={ed.institution} onChange={(e) => { const next = [...profile.education]; next[idx] = { ...ed, institution: e.target.value }; setProfile({ ...profile, education: next }); markManual("education"); }} />
                    <Input className={fieldBorder(Boolean(ed.degree))} placeholder="Degree" value={ed.degree} onChange={(e) => { const next = [...profile.education]; next[idx] = { ...ed, degree: e.target.value }; setProfile({ ...profile, education: next }); markManual("education"); }} />
                    <Input className={fieldBorder(Boolean(ed.fieldOfStudy))} placeholder="Field of study" value={ed.fieldOfStudy} onChange={(e) => { const next = [...profile.education]; next[idx] = { ...ed, fieldOfStudy: e.target.value }; setProfile({ ...profile, education: next }); markManual("education"); }} />
                    <Input className={fieldBorder(Boolean(ed.graduationYear))} type="number" placeholder="Graduation year" value={ed.graduationYear} onChange={(e) => { const next = [...profile.education]; next[idx] = { ...ed, graduationYear: e.target.value }; setProfile({ ...profile, education: next }); markManual("education"); }} />
                    <Input className={fieldBorder(Boolean(ed.grade))} placeholder="CGPA / GPA / Percentage" value={ed.grade} onChange={(e) => { const next = [...profile.education]; next[idx] = { ...ed, grade: e.target.value }; setProfile({ ...profile, education: next }); markManual("education"); }} />
                    <select value={ed.gradingScale} onChange={(e) => { const next = [...profile.education]; next[idx] = { ...ed, gradingScale: e.target.value }; setProfile({ ...profile, education: next }); markManual("education"); }} className={`h-10 px-3 text-xs ${fieldBorder(Boolean(ed.gradingScale))}`}>
                      <option value="">Grading system...</option>
                      {GRADING_SCALES.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  {idx === 0 && (
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={ed.currentlyStudying} onChange={(e) => { const next = [...profile.education]; next[idx] = { ...ed, currentlyStudying: e.target.checked }; setProfile({ ...profile, education: next }); markManual("education"); }} />Currently studying</label>
                  )}
                </div>
              ))}
            </section>

            {/* SKILLS & CERTIFICATIONS */}
            <section id="section-skills" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Skills &amp; Certifications</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600">Technical Skills<StatusChip source={profile.fieldSources.skills} hasValue={profile.skills.length > 0} required /></label>
                <div className="flex gap-2">
                  <Input className={fieldBorder(Boolean(newSkill))} placeholder="Add skill..." value={newSkill} onChange={(e) => setNewSkill(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && newSkill.trim()) { e.preventDefault(); const s = newSkill.trim(); if (!profile.skills.some((x) => x.toLowerCase() === s.toLowerCase())) { setProfile({ ...profile, skills: [...profile.skills, s] }); markManual("skills"); } setNewSkill(""); } }} />
                  <Button type="button" variant="outline" onClick={() => { const s = newSkill.trim(); if (s && !profile.skills.some((x) => x.toLowerCase() === s.toLowerCase())) { setProfile({ ...profile, skills: [...profile.skills, s] }); markManual("skills"); } setNewSkill(""); }}>Add</Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((skill) => (
                    <span key={skill} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-[#065F53] border border-emerald-200">
                      {skill}
                      <button type="button" onClick={() => { setProfile({ ...profile, skills: profile.skills.filter((s) => s !== skill) }); markManual("skills"); }} className="hover:text-slate-900 cursor-pointer"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="text-xs font-medium text-slate-600">Spoken Languages</label>
                <div className="flex gap-2">
                  <Input className={fieldBorder(Boolean(newLanguage))} placeholder="Add language..." value={newLanguage} onChange={(e) => setNewLanguage(e.target.value)} />
                  <Button type="button" variant="outline" onClick={() => { const l = newLanguage.trim(); if (l && !profile.spokenLanguages.some((x) => x.toLowerCase() === l.toLowerCase())) { setProfile({ ...profile, spokenLanguages: [...profile.spokenLanguages, l] }); markManual("spokenLanguages"); } setNewLanguage(""); }}>Add</Button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.spokenLanguages.map((lang) => (
                    <span key={lang} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                      {lang}
                      <button type="button" onClick={() => { setProfile({ ...profile, spokenLanguages: profile.spokenLanguages.filter((x) => x !== lang) }); markManual("spokenLanguages"); }} className="cursor-pointer"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* PROJECTS */}
            <section id="section-projects" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">Projects</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 mt-0.5">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => { setProfile({ ...profile, projects: [...profile.projects, { id: `proj_${Date.now()}`, name: "", description: "", technologies: "", contribution: "", startDate: "", endDate: "", githubUrl: "", liveUrl: "", achievements: "" }] }); markManual("projects"); }}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add Project
                </Button>
              </div>
              {profile.projects.map((p, idx) => (
                <div key={p.id} className="border border-slate-200 rounded-md p-4 space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-700">{p.name || `Project ${idx + 1}`}</span>
                    <button type="button" onClick={() => { setProfile({ ...profile, projects: profile.projects.filter((_, i) => i !== idx) }); markManual("projects"); }} className="text-xs font-semibold text-red-700 hover:text-red-800 hover:underline px-1.5 py-0.5 rounded cursor-pointer">Remove</button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input className={fieldBorder(Boolean(p.name))} placeholder="Project name" value={p.name} onChange={(e) => { const next = [...profile.projects]; next[idx] = { ...p, name: e.target.value }; setProfile({ ...profile, projects: next }); markManual("projects"); }} />
                    <Input className={fieldBorder(Boolean(p.technologies))} placeholder="Technologies used" value={p.technologies} onChange={(e) => { const next = [...profile.projects]; next[idx] = { ...p, technologies: e.target.value }; setProfile({ ...profile, projects: next }); markManual("projects"); }} />
                    <Input className={fieldBorder(Boolean(p.githubUrl))} type="url" placeholder="GitHub repository URL" value={p.githubUrl} onChange={(e) => { const next = [...profile.projects]; next[idx] = { ...p, githubUrl: e.target.value }; setProfile({ ...profile, projects: next }); markManual("projects"); }} />
                    <Input className={fieldBorder(Boolean(p.liveUrl))} type="url" placeholder="Live project URL" value={p.liveUrl} onChange={(e) => { const next = [...profile.projects]; next[idx] = { ...p, liveUrl: e.target.value }; setProfile({ ...profile, projects: next }); markManual("projects"); }} />
                  </div>
                  <Textarea className={fieldBorder(Boolean(p.description))} rows={3} placeholder="Project description & verified contribution" value={p.description} onChange={(e) => { const next = [...profile.projects]; next[idx] = { ...p, description: e.target.value }; setProfile({ ...profile, projects: next }); markManual("projects"); }} />
                </div>
              ))}
            </section>

            {/* WORK AUTHORIZATION */}
            <section id="section-work-auth" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Work Authorization</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Never inferred from nationality, address, or resume. Requires your explicit confirmation and manual review during applications.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1.5">Country of Authorization</label>
                  <select value={profile.workAuthorization.country} onChange={(e) => { setProfile({ ...profile, workAuthorization: { ...profile.workAuthorization, country: e.target.value } }); markManual("workAuth"); }} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.workAuthorization.country))}`}>
                    <option value="">Please select an option</option>
                    {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1.5">Legally authorized to work?<StatusChip source={profile.fieldSources.workAuth} hasValue={Boolean(profile.workAuthorization.legallyAuthorized)} required /></label>
                  <YesNoToggle value={profile.workAuthorization.legallyAuthorized} onChange={(v) => { setProfile({ ...profile, workAuthorization: { ...profile.workAuthorization, legallyAuthorized: v } }); markManual("workAuth"); }} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1.5">Require visa sponsorship now?</label>
                  <YesNoToggle value={profile.workAuthorization.requiresSponsorshipNow} onChange={(v) => { setProfile({ ...profile, workAuthorization: { ...profile.workAuthorization, requiresSponsorshipNow: v } }); markManual("workAuth"); }} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1.5">Require sponsorship in future?</label>
                  <YesNoToggle value={profile.workAuthorization.requiresSponsorshipFuture} onChange={(v) => { setProfile({ ...profile, workAuthorization: { ...profile.workAuthorization, requiresSponsorshipFuture: v } }); markManual("workAuth"); }} />
                </div>
              </div>
            </section>

            {/* JOB PREFERENCES */}
            <section id="section-preferences" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Job Preferences</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Preferred Employment Type</label>
                  <select value={profile.jobPreferences.preferredEmploymentType} onChange={(e) => { setProfile({ ...profile, jobPreferences: { ...profile.jobPreferences, preferredEmploymentType: e.target.value } }); markManual("preferences"); }} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.jobPreferences.preferredEmploymentType))}`}>
                    <option value="">Please select an option</option>
                    {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Preferred Work Mode<StatusChip source={profile.fieldSources.workMode} hasValue={Boolean(profile.jobPreferences.preferredWorkMode)} required /></label>
                  <select value={profile.jobPreferences.preferredWorkMode} onChange={(e) => { setProfile({ ...profile, jobPreferences: { ...profile.jobPreferences, preferredWorkMode: e.target.value } }); markManual("workMode"); }} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.jobPreferences.preferredWorkMode), true, hasResumeLoaded)}`}>
                    <option value="">Please select an option</option>
                    {WORK_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <RequiredHint show={hasResumeLoaded && !profile.jobPreferences.preferredWorkMode} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Notice Period<StatusChip source={profile.fieldSources.noticePeriod} hasValue={Boolean(profile.jobPreferences.noticePeriod)} required /></label>
                  <select value={profile.jobPreferences.noticePeriod} onChange={(e) => { setProfile({ ...profile, jobPreferences: { ...profile.jobPreferences, noticePeriod: e.target.value } }); markManual("noticePeriod"); }} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.jobPreferences.noticePeriod), true, hasResumeLoaded)}`}>
                    <option value="">Please select an option</option>
                    {NOTICE_PERIODS.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <RequiredHint show={hasResumeLoaded && !profile.jobPreferences.noticePeriod} />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1.5">Willing to relocate?</label>
                  <YesNoToggle value={profile.jobPreferences.willingToRelocate} onChange={(v) => { setProfile({ ...profile, jobPreferences: { ...profile.jobPreferences, willingToRelocate: v } }); markManual("preferences"); }} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs font-medium text-slate-600 block mb-1">Currency</label>
                    <select value={profile.jobPreferences.salaryCurrency} onChange={(e) => { setProfile({ ...profile, jobPreferences: { ...profile.jobPreferences, salaryCurrency: e.target.value } }); markManual("preferences"); }} className={`w-full h-10 px-2 text-xs ${fieldBorder(Boolean(profile.jobPreferences.salaryCurrency))}`}>
                      <option value="">Currency</option>
                      {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-medium text-slate-600 block mb-1">Expected Annual Salary (manual review)</label>
                    <Input className={fieldBorder(Boolean(profile.jobPreferences.expectedAnnualSalary))} type="number" placeholder="Optional" value={profile.jobPreferences.expectedAnnualSalary} onChange={(e) => { setProfile({ ...profile, jobPreferences: { ...profile.jobPreferences, expectedAnnualSalary: e.target.value } }); markManual("preferences"); }} />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Desired Job Roles</label>
                  <Input className={fieldBorder(Boolean(profile.jobPreferences.desiredRoles))} value={profile.jobPreferences.desiredRoles} onChange={(e) => { setProfile({ ...profile, jobPreferences: { ...profile.jobPreferences, desiredRoles: e.target.value } }); markManual("preferences"); }} />
                </div>
              </div>
            </section>

            {/* ABOUT YOU (OPTIONAL) */}
            <section id="section-about-you" className="scroll-mt-24 bg-white border border-slate-200 hover:border-teal-300 hover:shadow-[0_0_0_3px_rgba(20,184,166,0.12)] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.18)] transition-all rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">About You (Optional)</h2>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5 text-slate-400" />From your resume</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700"><Check className="h-3.5 w-3.5 text-emerald-600" />Your answer</span>
                </div>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Completely optional &amp; manual-only. Never extracted by AI, never included in profile completion, ATS scoring, job matching, training datasets, or automatic form filling.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Gender (optional)</label>
                  <select value={profile.aboutYouOptional?.gender || ""} onChange={(e) => setProfile({ ...profile, aboutYouOptional: { ...profile.aboutYouOptional, gender: e.target.value } })} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.aboutYouOptional?.gender))}`}>
                    <option value="">Please select an option</option>
                    {GENDER_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Race / Ethnicity (optional)</label>
                  <select value={profile.aboutYouOptional?.raceEthnicity || ""} onChange={(e) => setProfile({ ...profile, aboutYouOptional: { ...profile.aboutYouOptional, raceEthnicity: e.target.value } })} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.aboutYouOptional?.raceEthnicity))}`}>
                    <option value="">Please select an option</option>
                    {RACE_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Disability status (optional)</label>
                  <select value={profile.aboutYouOptional?.disabilityStatus || ""} onChange={(e) => setProfile({ ...profile, aboutYouOptional: { ...profile.aboutYouOptional, disabilityStatus: e.target.value } })} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.aboutYouOptional?.disabilityStatus))}`}>
                    <option value="">Please select an option</option>
                    {DISABILITY_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Veteran status (optional)</label>
                  <select value={profile.aboutYouOptional?.veteranStatus || ""} onChange={(e) => setProfile({ ...profile, aboutYouOptional: { ...profile.aboutYouOptional, veteranStatus: e.target.value } })} className={`w-full h-10 px-3 text-xs ${fieldBorder(Boolean(profile.aboutYouOptional?.veteranStatus))}`}>
                    <option value="">Please select an option</option>
                    {VETERAN_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
              </div>
            </section>

            {/* Apply Smarter with AI Comparison Box */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
              <div>
                <div className="text-xs font-medium text-slate-500">With RoleFuse</div>
                <h2 className="text-xl font-bold text-[#087F6E] mt-0.5">Apply smarter with AI</h2>
              </div>

              <div className="overflow-hidden">
                <div className="grid grid-cols-[1fr_80px_100px] sm:grid-cols-[1fr_100px_120px] items-stretch text-sm">
                  {/* Header Row */}
                  <div className="py-2.5 font-bold text-slate-900">What you get</div>
                  <div className="py-2.5 text-center text-xs font-semibold text-slate-500">Job sites</div>
                  <div className="py-2.5 text-center text-xs font-bold text-[#087F6E] bg-teal-50/80 rounded-t-xl">
                    RoleFuse
                  </div>

                  {/* Row 1 */}
                  <div className="py-2.5 text-slate-700 flex items-center">AI fit score for every job</div>
                  <div className="py-2.5 text-center text-slate-400 flex items-center justify-center">&mdash;</div>
                  <div className="py-2.5 flex items-center justify-center bg-teal-50/80">
                    <Check className="h-4 w-4 text-emerald-600 stroke-[2.5]" />
                  </div>

                  {/* Row 2 */}
                  <div className="py-2.5 text-slate-700 flex items-center">Resume tailored to each job</div>
                  <div className="py-2.5 text-center text-slate-400 flex items-center justify-center">&mdash;</div>
                  <div className="py-2.5 flex items-center justify-center bg-teal-50/80">
                    <Check className="h-4 w-4 text-emerald-600 stroke-[2.5]" />
                  </div>

                  {/* Row 3 */}
                  <div className="py-2.5 text-slate-700 flex items-center">Autofill on company sites</div>
                  <div className="py-2.5 text-center text-slate-400 flex items-center justify-center">&mdash;</div>
                  <div className="py-2.5 flex items-center justify-center bg-teal-50/80 rounded-b-xl">
                    <Check className="h-4 w-4 text-emerald-600 stroke-[2.5]" />
                  </div>
                </div>
              </div>

              <div className="w-full h-11 rounded-full border border-amber-400 bg-amber-50/70 text-amber-800 text-sm font-semibold inline-flex items-center justify-center gap-2">
                <Check className="h-4 w-4 text-amber-600 stroke-[2.5]" />
                <span>Chrome extension &middot; Coming soon</span>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Sticky Bottom Action Bar — pops up ONLY when user modifies an input */}
      {isDirty && (
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-medium flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-full font-semibold">
              Unsaved changes
            </span>
            {completion.nextRecommended && (
              <button type="button" onClick={jumpToNextMissing} className="hidden sm:inline-flex items-center gap-1 text-amber-800 hover:underline font-medium cursor-pointer">
                Next missing: {completion.nextRecommended.label}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleCancelChanges} className="text-xs font-semibold cursor-pointer">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="bg-[#087F6E] hover:bg-[#065F53] text-white font-bold text-xs h-9 px-5 cursor-pointer"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
              Save Profile
            </Button>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
