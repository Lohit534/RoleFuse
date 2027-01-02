import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";
import { generateUUID } from "@/lib/utils";
import { isOwnerEmail } from "@/types";
import { serializeResumeJSONToText } from "@/lib/ai/router";

// Helper to resolve active user record ID in public.User by authenticated email, creating it if missing
async function getActiveUserId(user: any): Promise<string> {
  let activeUserId = user.id;
  if (user.email) {
    try {
      const admin = getAdminClient() as any;
      const { data: existingUser } = await admin
        .from("User")
        .select("id")
        .eq("email", user.email.toLowerCase().trim())
        .maybeSingle();

      if (existingUser) {
        activeUserId = existingUser.id;
        logger.info(`[api/resumes] Resolved user email ${user.email} to DB ID ${activeUserId}`);
      } else {
        logger.info(`[api/resumes] User record missing for ${user.email}. Creating it now with ID ${user.id}`);
        const { error: insertUserErr } = await admin
          .from("User")
          .insert({
            id: user.id,
            email: user.email.toLowerCase().trim(),
            name: user.user_metadata?.full_name || null,
            createdAt: new Date().toISOString(),
          });
        if (insertUserErr) {
          logger.error("[api/resumes] Failed to insert missing User record:", insertUserErr.message);
        }
      }
    } catch (e: any) {
      logger.error(`[api/resumes] User resolution/creation query crashed: ${e.message}`);
    }
  }
  return activeUserId;
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const activeUserId = await getActiveUserId(user);
    const admin = getAdminClient() as any;

    const userIds = Array.from(
      new Set(
        [
          activeUserId,
          user.id,
          user.email,
          user.email ? user.email.toLowerCase().trim() : null,
        ].filter(Boolean)
      )
    );

    let allResumes: any[] = [];
    for (const uid of userIds) {
      try {
        const { data, error } = await admin
          .from("Resume")
          .select("*")
          .eq("userId", uid)
          .order("createdAt", { ascending: false });

        if (!error && Array.isArray(data)) {
          for (const r of data) {
            if (!allResumes.some((item) => item.id === r.id)) {
              if (
                r.jobTitle !== "SUPPORT_TICKET" &&
                r.jobTitle !== "USER_FEEDBACK" &&
                r.jobTitle !== "ADMIN_BROADCAST" &&
                r.jobTitle !== "OFFER_CLAIM" &&
                r.jobTitle !== "__APPLY_PROFILE__" &&
                r.jobTitle !== "__APPLY_JOBS__" &&
                !r.jobTitle?.startsWith("ADMIN_BROADCAST") &&
                (!r.id || !String(r.id).startsWith("bc_"))
              ) {
                // Ensure text content is available
                if (!r.originalText && !r.optimizedText && r.optimizedJson) {
                  try {
                    const parsedJson = JSON.parse(r.optimizedJson);
                    r.optimizedText = serializeResumeJSONToText(parsedJson);
                  } catch (_e) {}
                }
                r.content = r.optimizedText || r.originalText || "";
                allResumes.push(r);
              }
            }
          }
        } else if (error) {
          logger.warn(`[api/resumes] GET fetch failed for uid=${uid}:`, error.message);
        }
      } catch (loopErr: any) {
        logger.warn(`[api/resumes] Query exception for uid=${uid}:`, loopErr.message);
      }
    }

    // Fallback: also query via authenticated supabase client if admin returned nothing
    if (allResumes.length === 0) {
      try {
        const { data: userClientData } = await supabase
          .from("Resume")
          .select("*")
          .order("createdAt", { ascending: false });
        if (Array.isArray(userClientData)) {
          for (const r of userClientData) {
            if (!allResumes.some((item) => item.id === r.id)) {
              if (
                r.jobTitle !== "SUPPORT_TICKET" &&
                r.jobTitle !== "USER_FEEDBACK" &&
                r.jobTitle !== "ADMIN_BROADCAST" &&
                r.jobTitle !== "OFFER_CLAIM" &&
                r.jobTitle !== "__APPLY_PROFILE__" &&
                r.jobTitle !== "__APPLY_JOBS__" &&
                !r.jobTitle?.startsWith("ADMIN_BROADCAST") &&
                (!r.id || !String(r.id).startsWith("bc_"))
              ) {
                if (!r.originalText && !r.optimizedText && r.optimizedJson) {
                  try {
                    const parsedJson = JSON.parse(r.optimizedJson);
                    r.optimizedText = serializeResumeJSONToText(parsedJson);
                  } catch (_e) {}
                }
                r.content = r.optimizedText || r.originalText || "";
                allResumes.push(r);
              }
            }
          }
        }
      } catch (_e) {}
    }

    // Filter resumes: return ONLY user resumes (manually created in builder or explicitly saved from optimization).
    // NEVER fallback to optimization history scans (which have a non-empty jobDescription).
    const returnedResumes = allResumes.filter(
      (r: any) =>
        (!r.jobDescription || r.jobDescription.trim() === "") &&
        r.jobTitle !== "SUPPORT_TICKET" &&
        r.jobTitle !== "USER_FEEDBACK" &&
        r.jobTitle !== "OFFER_CLAIM" &&
        r.jobTitle !== "__APPLY_PROFILE__" &&
        r.jobTitle !== "__APPLY_JOBS__" &&
        !r.jobTitle?.startsWith("ADMIN_BROADCAST")
    );

    returnedResumes.sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    return NextResponse.json(returnedResumes);
  } catch (error: any) {
    logger.error("[api/resumes] GET unhandled error:", error.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const activeUserId = await getActiveUserId(user);

    const admin = getAdminClient() as any;

    // Enforce resumes built from scratch limit (empty jobDescription)
    const { resolveUserPlan } = await import("@/lib/server-plan");
    const plan = await resolveUserPlan(user);
    if (!plan.isOwner && (!body.jobDescription || body.jobDescription.trim() === "")) {
      const maxResumes = plan.limits.maxSavedResumes;

      const { data: existingResumes } = await admin
        .from("Resume")
        .select("id, jobDescription")
        .eq("userId", activeUserId);

      const builderCount = (existingResumes || []).filter(
        (r: any) => !r.jobDescription || r.jobDescription.trim() === ""
      ).length;

      if (builderCount >= maxResumes) {
        return NextResponse.json(
          { error: `Resume limit reached. Your ${plan.limits.label} plan allows building up to ${maxResumes} resumes from scratch.` },
          { status: 403 }
        );
      }
    }

    const resumeId = body.id || generateUUID();
    const resumePayload = {
      id: resumeId,
      userId: activeUserId,
      originalText: body.originalText || "",
      optimizedText: body.optimizedText || "",
      jobDescription: body.jobDescription || "",
      jobTitle: body.jobTitle || "Untitled Resume",
      company: body.company || "General Application",
      scoreBefore: body.scoreBefore ?? 45,
      scoreAfter: body.scoreAfter ?? 45,
      keywordsBefore: body.keywordsBefore ?? 0,
      keywordsAfter: body.keywordsAfter ?? 0,
      impactBefore: body.impactBefore ?? 0,
      impactAfter: body.impactAfter ?? 0,
      keywordsAdded: body.keywordsAdded || [],
      createdAt: new Date().toISOString()
    };

    let resultData = null;
    try {
      const { data, error } = await admin
        .from("Resume")
        .insert(resumePayload)
        .select()
        .maybeSingle();
      if (!error && data) {
        resultData = data;
      }
    } catch (_e) {}

    if (!resultData) {
      try {
        const { data: userClientData } = await supabase
          .from("Resume")
          .insert({ ...resumePayload, userId: user.id })
          .select()
          .maybeSingle();
        if (userClientData) {
          resultData = userClientData;
        }
      } catch (_e) {}
    }

    return NextResponse.json(resultData || resumePayload);
  } catch (error: any) {
    logger.error("[api/resumes] POST unhandled error:", error.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    if (!body.id) {
      return NextResponse.json({ error: "Missing resume ID" }, { status: 400 });
    }

    const activeUserId = await getActiveUserId(user);
    const admin = getAdminClient() as any;

    // Check ownership before updating (prevent IDOR)
    const { data: existingResume, error: checkError } = await admin
      .from("Resume")
      .select("userId")
      .eq("id", body.id)
      .maybeSingle();

    if (checkError) {
      logger.error("[api/resumes] PUT ownership check failed:", checkError.message);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    if (!existingResume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    const isOwner =
      existingResume.userId === activeUserId ||
      existingResume.userId === user.id ||
      existingResume.userId === user.email ||
      (user.email && existingResume.userId === user.email.toLowerCase().trim());

    if (!isOwner) {
      logger.warn(`User ${user.email} attempted to update unauthorized resume ${body.id}`);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const updateData: any = {};
    if (body.optimizedText !== undefined) updateData.optimizedText = body.optimizedText;
    if (body.originalText !== undefined) updateData.originalText = body.originalText;
    if (body.jobTitle !== undefined) updateData.jobTitle = body.jobTitle;
    if (body.company !== undefined) updateData.company = body.company;
    if (body.jobDescription !== undefined) updateData.jobDescription = body.jobDescription;
    if (body.scoreBefore !== undefined) updateData.scoreBefore = body.scoreBefore;
    if (body.scoreAfter !== undefined) updateData.scoreAfter = body.scoreAfter;
    if (body.keywordsBefore !== undefined) updateData.keywordsBefore = body.keywordsBefore;
    if (body.keywordsAfter !== undefined) updateData.keywordsAfter = body.keywordsAfter;
    if (body.impactBefore !== undefined) updateData.impactBefore = body.impactBefore;
    if (body.impactAfter !== undefined) updateData.impactAfter = body.impactAfter;
    if (body.keywordsAdded !== undefined) updateData.keywordsAdded = body.keywordsAdded;

    let updatedRecord = null;
    try {
      const { data, error } = await admin
        .from("Resume")
        .update(updateData)
        .eq("id", body.id)
        .select()
        .maybeSingle();
      if (!error && data) {
        updatedRecord = data;
      }
    } catch (_e) {}

    if (!updatedRecord) {
      try {
        const { data: userClientData } = await supabase
          .from("Resume")
          .update(updateData)
          .eq("id", body.id)
          .select()
          .maybeSingle();
        if (userClientData) {
          updatedRecord = userClientData;
        }
      } catch (_e) {}
    }

    return NextResponse.json(updatedRecord || { id: body.id, ...updateData });
  } catch (error: any) {
    logger.error("[api/resumes] PUT unhandled error:", error.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Missing resume ID" }, { status: 400 });
    }

    const activeUserId = await getActiveUserId(user);
    const admin = getAdminClient() as any;

    const { data: existingResume, error: checkError } = await admin
      .from("Resume")
      .select("userId")
      .eq("id", id)
      .maybeSingle();

    if (checkError) {
      logger.error("[api/resumes] DELETE ownership check failed:", checkError.message);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    if (!existingResume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    const isOwner =
      existingResume.userId === activeUserId ||
      existingResume.userId === user.id ||
      existingResume.userId === user.email ||
      (user.email && existingResume.userId === user.email.toLowerCase().trim());

    if (!isOwner) {
      logger.warn(`User ${user.email} attempted to delete unauthorized resume ${id}`);
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { error } = await admin
      .from("Resume")
      .delete()
      .eq("id", id);

    if (error) {
      logger.error("[api/resumes] DELETE query failed:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    logger.error("[api/resumes] DELETE unhandled error:", error.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
