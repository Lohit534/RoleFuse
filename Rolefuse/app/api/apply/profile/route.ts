import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  buildApplicationProfileFromResume,
  computeProfileCompletion,
  calculateExperienceSummary,
  createEmptyApplicationProfile,
  ApplicationProfile,
} from "@/lib/apply/profile";
import { applyCorsHeaders, handleApplyOptions } from "@/lib/apply/cors";

export async function OPTIONS(request: NextRequest) {
  return handleApplyOptions(request);
}

async function getAuthenticatedUser(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (token && url && anonKey) {
      const tokenClient = createSupabaseClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await tokenClient.auth.getUser(token);
      if (!error && data?.user) return { user: data.user, viaBearer: true };
    }
  }
  const supabase = createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  return { user, viaBearer: false };
}

const APPLY_PROFILE_TITLE = "__APPLY_PROFILE__";
const SYSTEM_EXCLUDE = new Set(["SUPPORT_TICKET", "USER_FEEDBACK", "ADMIN_BROADCAST", "OFFER_CLAIM", "__APPLY_PROFILE__", "__APPLY_JOBS__"]);

async function saveProfileToDb(admin: any, activeUserId: string, userIds: string[], profile: ApplicationProfile) {
  const { data: existingRows, error: findErr } = await admin
    .from("Resume")
    .select("id")
    .in("userId", userIds)
    .eq("jobTitle", APPLY_PROFILE_TITLE);

  if (findErr) {
    throw new Error(findErr.message || "Failed to look up application profile.");
  }

  const serialized = JSON.stringify(profile);
  const nowIso = new Date().toISOString();

  if (Array.isArray(existingRows) && existingRows.length > 0) {
    const ids = existingRows.map((r: any) => r.id);
    const { error: updateErr } = await admin
      .from("Resume")
      .update({ originalText: serialized, optimizedText: serialized, createdAt: nowIso })
      .in("id", ids);
    if (updateErr) {
      throw new Error(updateErr.message || "Failed to update application profile.");
    }
  } else {
    const { error: insertErr } = await admin.from("Resume").insert({
      id: `apply_profile_${activeUserId}`,
      userId: activeUserId,
      jobTitle: APPLY_PROFILE_TITLE,
      company: "SYSTEM",
      originalText: serialized,
      optimizedText: serialized,
      jobDescription: "",
      scoreBefore: 0,
      scoreAfter: 0,
      keywordsBefore: 0,
      keywordsAfter: 0,
      impactBefore: 0,
      impactAfter: 0,
      keywordsAdded: [],
      createdAt: nowIso,
    });
    if (insertErr) {
      throw new Error(insertErr.message || "Failed to save application profile.");
    }
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: applyCorsHeaders(request) });
    }
    const { user, viaBearer } = auth;
    const admin = getAdminClient() as any;

    // Resolve all possible userId values (matches /api/resumes and /api/history for ALL users)
    let activeUserId = user.id;
    const userEmail = (user.email || "").toLowerCase().trim();
    if (userEmail) {
      const { data: existingUser } = await admin
        .from("User")
        .select("id")
        .eq("email", userEmail)
        .maybeSingle();
      if (existingUser?.id) activeUserId = existingUser.id;
    }
    const userIds = Array.from(
      new Set([activeUserId, user.id, user.email, userEmail].filter(Boolean))
    ) as string[];

    // Record real verified Chrome extension connection timestamp only on authenticated extension requests
    let extensionLastConnectedAt = (user.user_metadata?.rolefuse_extension_connected_at as string) || null;
    if (viaBearer && request.headers.get("x-rolefuse-extension") === "1") {
      extensionLastConnectedAt = new Date().toISOString();
      await admin.auth.admin
        .updateUserById(user.id, {
          user_metadata: {
            ...(user.user_metadata || {}),
            rolefuse_extension_connected_at: extensionLastConnectedAt,
          },
        })
        .catch(() => {});
    }

    const limitParam = Number(request.nextUrl.searchParams.get("limit") || 100);
    const queryLimit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : 100;

    const { data: allResumes } = await admin
      .from("Resume")
      .select("id, jobTitle, company, optimizedText, originalText, jobDescription, scoreBefore, scoreAfter, createdAt")
      .in("userId", userIds)
      .order("createdAt", { ascending: false })
      .limit(queryLimit);

    const profileRow = (allResumes || []).find((r: any) => r.jobTitle === APPLY_PROFILE_TITLE);
    const resumes = (allResumes || []).filter(
      (r: any) => !SYSTEM_EXCLUDE.has(r.jobTitle || "") && !String(r.jobTitle || "").startsWith("ADMIN_BROADCAST")
    );

    const requestedResumeId = request.nextUrl.searchParams.get("resumeId");
    if (requestedResumeId) {
      const target = (resumes || []).find((r: any) => r.id === requestedResumeId);
      if (!target) {
        return NextResponse.json({ error: "Saved resume not found." }, { status: 404, headers: applyCorsHeaders(request) });
      }
      if (request.nextUrl.searchParams.get("raw") === "1") {
        return NextResponse.json({
          resume: {
            id: target.id,
            jobTitle: target.jobTitle || "Resume",
            company: target.company || "",
            originalText: target.originalText || "",
            optimizedText: target.optimizedText || "",
            jobDescription: target.jobDescription || "",
            scoreBefore: target.scoreBefore ?? 0,
            scoreAfter: target.scoreAfter ?? 0,
            createdAt: target.createdAt,
          },
        }, { headers: applyCorsHeaders(request) });
      }
      const sourceText = target.optimizedText || target.originalText || "";
      const rawTitle = (target.jobTitle || "Saved Resume").trim();
      const displayName = /\.(pdf|docx?|txt)$/i.test(rawTitle) ? rawTitle : `${rawTitle}.pdf`;
      const extracted = buildApplicationProfileFromResume(
        sourceText,
        user.email || "",
        displayName
      );
      extracted.defaultResumeId = target.id;
      return NextResponse.json({ extracted });
    }

    const savedResumes = (resumes || []).map((r: any) => ({
      id: r.id,
      jobTitle: r.jobTitle || "Resume",
      company: r.company || "",
      scoreBefore: r.scoreBefore ?? null,
      scoreAfter: r.scoreAfter ?? null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt || r.createdAt,
      hasOptimized:
        Boolean(r.optimizedText && String(r.optimizedText).trim().length > 0) &&
        r.company !== "Original Upload" &&
        r.company !== "Uploaded Resume" &&
        String(r.optimizedText || "").trim() !== String(r.originalText || "").trim(),
      hasJobDescription: Boolean(r.jobDescription && String(r.jobDescription).trim() !== ""),
      previewText: String(r.optimizedText || r.originalText || "").slice(0, 600),
    }));

    let existingRaw: Partial<ApplicationProfile> | undefined;
    if (profileRow?.originalText) {
      try {
        existingRaw = JSON.parse(profileRow.originalText);
      } catch {}
    }

    // One-time migration: move any oversized profile out of JWT user_metadata into DB to prevent HTTP 431
    if (user.user_metadata?.rolefuse_apply_profile || user.user_metadata?.rolefuse_jobs) {
      if (!existingRaw && user.user_metadata?.rolefuse_apply_profile) {
        existingRaw = user.user_metadata.rolefuse_apply_profile as Partial<ApplicationProfile>;
        await saveProfileToDb(admin, activeUserId, userIds, existingRaw as ApplicationProfile).catch(() => {});
      }
      const cleanedMeta = { ...(user.user_metadata || {}) };
      delete cleanedMeta.rolefuse_apply_profile;
      delete cleanedMeta.rolefuse_jobs;
      await admin.auth.admin
        .updateUserById(user.id, { user_metadata: cleanedMeta })
        .catch(() => {});
    }
    let profile: ApplicationProfile;
    let source: "saved" | "auto_parsed" | "empty";

    if (existingRaw) {
      const empty = createEmptyApplicationProfile(user.email || "");
      profile = {
        ...empty,
        ...existingRaw,
        address: { ...empty.address, ...(existingRaw.address || {}) },
        workAuthorization: { ...empty.workAuthorization, ...(existingRaw.workAuthorization || {}) },
        jobPreferences: { ...empty.jobPreferences, ...(existingRaw.jobPreferences || {}) },
        fieldSources: existingRaw.fieldSources || {},
        savedAnswers: existingRaw.savedAnswers || {},
      };
      source = "saved";
    } else {
      const latestResume = resumes?.[0];
      const sourceText = latestResume?.optimizedText || latestResume?.originalText || "";
      profile = buildApplicationProfileFromResume(sourceText, user.email || "");
      if (latestResume?.id) profile.defaultResumeId = latestResume.id;
      source = sourceText ? "auto_parsed" : "empty";
    }

    const completion = computeProfileCompletion(profile);
    const experienceSummary = calculateExperienceSummary(profile.experience);

    return NextResponse.json({
      account: {
        id: user.id,
        email: user.email || "",
        name: user.user_metadata?.full_name || user.user_metadata?.name || "",
      },
      profile,
      resumes: savedResumes,
      source,
      completion,
      experienceSummary,
      extensionConnected: Boolean(extensionLastConnectedAt),
      extensionLastConnectedAt,
    }, { headers: applyCorsHeaders(request) });
  } catch (err: any) {
    console.error("[api/apply/profile] GET error:", err?.message);
    return NextResponse.json({ error: "Failed to load application profile." }, { status: 500, headers: applyCorsHeaders(request) });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(request);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: applyCorsHeaders(request) });
    }
    const { user } = auth;

    const body = await request.json();
    const incoming = body?.profile as Partial<ApplicationProfile> | undefined;
    if (!incoming || typeof incoming !== "object") {
      return NextResponse.json({ error: "Missing profile payload." }, { status: 400 });
    }

    const empty = createEmptyApplicationProfile(user.email || "");
    const sanitized: ApplicationProfile = {
      ...empty,
      ...incoming,
      fullName: String(incoming.fullName || "").slice(0, 120),
      firstName: String(incoming.firstName || "").slice(0, 60),
      lastName: String(incoming.lastName || "").slice(0, 60),
      preferredName: String(incoming.preferredName || "").slice(0, 60),
      position: String(incoming.position || "").slice(0, 140),
      headline: String(incoming.headline || "").slice(0, 160),
      email: String(incoming.email || user.email || "").slice(0, 160),
      countryCode: String(incoming.countryCode || "").slice(0, 10),
      phone: String(incoming.phone || "").slice(0, 40),
      phoneExtension: String(incoming.phoneExtension || "").slice(0, 15),
      location: String(incoming.location || "").slice(0, 120),
      address: { ...empty.address, ...(incoming.address || {}) },
      linkedin: String(incoming.linkedin || "").slice(0, 300),
      github: String(incoming.github || "").slice(0, 300),
      portfolio: String(incoming.portfolio || "").slice(0, 300),
      website: String(incoming.website || "").slice(0, 300),
      leetcode: String(incoming.leetcode || "").slice(0, 300),
      otherLinks: String(incoming.otherLinks || "").slice(0, 500),
      summary: String(incoming.summary || "").slice(0, 3000),
      careerObjective: String(incoming.careerObjective || "").slice(0, 1500),
      introduction: String(incoming.introduction || "").slice(0, 2000),
      skills: Array.isArray(incoming.skills)
        ? Array.from(new Set(incoming.skills.map((s) => String(s).trim()).filter(Boolean))).slice(0, 80)
        : [],
      programmingLanguages: Array.isArray(incoming.programmingLanguages) ? incoming.programmingLanguages.slice(0, 40) : [],
      frameworks: Array.isArray(incoming.frameworks) ? incoming.frameworks.slice(0, 40) : [],
      databases: Array.isArray(incoming.databases) ? incoming.databases.slice(0, 30) : [],
      developerTools: Array.isArray(incoming.developerTools) ? incoming.developerTools.slice(0, 40) : [],
      cloudPlatforms: Array.isArray(incoming.cloudPlatforms) ? incoming.cloudPlatforms.slice(0, 30) : [],
      softSkills: Array.isArray(incoming.softSkills) ? incoming.softSkills.slice(0, 30) : [],
      spokenLanguages: Array.isArray(incoming.spokenLanguages) ? incoming.spokenLanguages.slice(0, 20) : [],
      experience: Array.isArray(incoming.experience) ? incoming.experience.slice(0, 20) : [],
      education: Array.isArray(incoming.education) ? incoming.education.slice(0, 10) : [],
      projects: Array.isArray(incoming.projects) ? incoming.projects.slice(0, 20) : [],
      certifications: Array.isArray(incoming.certifications) ? incoming.certifications.slice(0, 30) : [],
      workAuthorization: { ...empty.workAuthorization, ...(incoming.workAuthorization || {}) },
      jobPreferences: { ...empty.jobPreferences, ...(incoming.jobPreferences || {}) },
      // Optional About You is ONLY stored if the user explicitly sends values
      aboutYouOptional: incoming.aboutYouOptional
        ? {
            gender: incoming.aboutYouOptional.gender || undefined,
            raceEthnicity: incoming.aboutYouOptional.raceEthnicity || undefined,
            disabilityStatus: incoming.aboutYouOptional.disabilityStatus || undefined,
            veteranStatus: incoming.aboutYouOptional.veteranStatus || undefined,
          }
        : undefined,
      savedAnswers:
        incoming.savedAnswers && typeof incoming.savedAnswers === "object"
          ? Object.fromEntries(
              Object.entries(incoming.savedAnswers)
                .slice(0, 50)
                .map(([k, v]) => [String(k).slice(0, 160), String(v).slice(0, 1000)])
            )
          : {},
      fieldSources: incoming.fieldSources && typeof incoming.fieldSources === "object" ? incoming.fieldSources : {},
      updatedAt: new Date().toISOString(),
    };

    const admin = getAdminClient() as any;
    let activeUserId = user.id;
    const userEmail = (user.email || "").toLowerCase().trim();
    if (userEmail) {
      const { data: existingUser } = await admin
        .from("User")
        .select("id")
        .eq("email", userEmail)
        .maybeSingle();
      if (existingUser?.id) activeUserId = existingUser.id;
    }
    const userIds = Array.from(
      new Set([activeUserId, user.id, user.email, userEmail].filter(Boolean))
    ) as string[];
    await saveProfileToDb(admin, activeUserId, userIds, sanitized);

    // Ensure bulky profile/jobs never sit inside Supabase JWT user_metadata (prevents HTTP 431)
    if (user.user_metadata?.rolefuse_apply_profile || user.user_metadata?.rolefuse_jobs) {
      const cleanedMeta = { ...(user.user_metadata || {}) };
      delete cleanedMeta.rolefuse_apply_profile;
      delete cleanedMeta.rolefuse_jobs;
      await admin.auth.admin
        .updateUserById(user.id, { user_metadata: cleanedMeta })
        .catch(() => {});
    }

    return NextResponse.json({
      success: true,
      profile: sanitized,
      completion: computeProfileCompletion(sanitized),
      experienceSummary: calculateExperienceSummary(sanitized.experience),
    }, { headers: applyCorsHeaders(request) });
  } catch (err: any) {
    console.error("[api/apply/profile] POST error:", err?.message);
    return NextResponse.json({ error: "Failed to save application profile." }, { status: 500, headers: applyCorsHeaders(request) });
  }
}
