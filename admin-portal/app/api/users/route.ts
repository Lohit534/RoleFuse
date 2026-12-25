import { NextRequest, NextResponse } from "next/server";
import { getAdminClient, getBackendUrl } from "@/lib/supabase";
import { verifyAdmin, isAdminEmail } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

// GET /api/users — list all users with synchronized plan status and accurate pricing credits
export async function GET(request: NextRequest) {
  const auth = await verifyAdmin(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const adminClient = getAdminClient(auth.token) as any;
    const now = new Date();

    // 0. Primary query: fetch from live backend using verified admin token
    const backendUrl = getBackendUrl();
    if (backendUrl) {
      try {
        const remoteRes = await fetch(`${backendUrl}/api/admin/users`, {
          headers: {
            Authorization: `Bearer ${auth.token}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
        });
        if (remoteRes.ok) {
          const remoteData = await remoteRes.json();
          if (Array.isArray(remoteData.users) && remoteData.users.length > 0) {
            return NextResponse.json(
              {
                users: remoteData.users,
                analytics: remoteData.analytics || { totalOptimizations: 0, totalTickets: 0 },
              },
              {
                headers: {
                  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
                },
              }
            );
          }
        }
      } catch (backendErr: any) {
        console.warn("[users/GET] Backend live query notice:", backendErr.message);
      }
    }

    // 1. Direct database fallback: fetch all User table records from database
    let dbUsers: any[] = [];
    const { data: dbUserRows, error: usersErr } = await adminClient
      .from("User")
      .select("id, email, name, createdAt")
      .order("createdAt", { ascending: false });

    if (!usersErr && Array.isArray(dbUserRows)) {
      dbUsers = dbUserRows;
    }

    // Enrich with Supabase Auth admin metadata if available
    const authUsersMap = new Map<string, any>();
    try {
      if (adminClient?.auth?.admin?.listUsers) {
        const { data: authData, error: authErr } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
        if (!authErr && authData?.users) {
          for (const au of authData.users) {
            authUsersMap.set(au.id, au);
            if (au.email) authUsersMap.set(au.email.toLowerCase().trim(), au);
          }
        }
      }
    } catch (_authErr) { }

    let mergedUsers: any[] = dbUsers.map((u: any) => {
      const authMatch = authUsersMap.get(u.id) || (u.email ? authUsersMap.get(u.email.toLowerCase().trim()) : null);
      return {
        id: u.id,
        authId: authMatch?.id || null,
        email: u.email || authMatch?.email || "",
        name: u.name || authMatch?.user_metadata?.full_name || authMatch?.email?.split("@")[0] || null,
        createdAt: u.createdAt || authMatch?.created_at || now.toISOString(),
      };
    });

    // Determine exact First 50 Early Access users (sorted by createdAt ascending, matching /api/credits)
    const sortedBySignup = [...mergedUsers].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const first50IdSet = new Set(sortedBySignup.slice(0, 50).map((u) => u.id));

    // Ensure logged-in owner is always present in users list
    const hasOwner = mergedUsers.some((u: any) => isAdminEmail(u.email));
    if (!hasOwner && auth?.user?.email && isAdminEmail(auth.user.email)) {
      mergedUsers.unshift({
        id: auth.user.id || "owner-lohit",
        email: auth.user.email,
        name: auth.user.user_metadata?.full_name || "Administrator (Owner)",
        createdAt: auth.user.created_at || now.toISOString(),
      });
    }

    // Sort by createdAt descending
    mergedUsers.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // 4. Fetch all credit records from "Credit" table
    let credits: any[] = [];
    const { data: dbCredits, error: creditsErr } = await adminClient
      .from("Credit")
      .select("*");

    if (!creditsErr && Array.isArray(dbCredits)) {
      credits = dbCredits;
    }

    // Map credit records by userId
    const creditMap: Record<string, any> = {};
    for (const c of credits) {
      creditMap[c.userId] = c;
    }

    // 4b. Fetch PaymentLog to cross-reference payment expiration dates and analytics
    const paymentMap: Record<string, any> = {};
    let dbPaymentLogs: any[] = [];
    try {
      const { data: dbPayments } = await adminClient
        .from("PaymentLog")
        .select("*")
        .order("createdAt", { ascending: false });

      if (Array.isArray(dbPayments)) {
        dbPaymentLogs = dbPayments;
        for (const p of dbPayments) {
          if (p.userId && !paymentMap[p.userId]) paymentMap[p.userId] = p;
          if (p.email && !paymentMap[p.email.toLowerCase().trim()]) paymentMap[p.email.toLowerCase().trim()] = p;
        }
      }
    } catch (_pErr) { }

    // 5. Merge user profiles with exact database credits and official pricing plans
    const enriched = mergedUsers.map((u: any) => {
      const emailLower = (u.email || "").toLowerCase().trim();
      const cred = creditMap[u.id] || (u.authId ? creditMap[u.authId] : null) || creditMap[emailLower] || {};
      const rawPaidCredits = cred.paidCredits ?? 0;
      const freeUsed = cred.freeUsed ?? 0;
      const planId = (cred.planId || "").toLowerCase();
      const billingCycle = cred.billingCycle || "monthly";

      const userPayment =
        paymentMap[u.id] ||
        (u.authId ? paymentMap[u.authId] : null) ||
        (u.email ? paymentMap[emailLower] : null);
      let paymentValidUntil: Date | null = null;
      let isActivePaidPayment = false;
      if (userPayment) {
        const payDate = new Date(userPayment.createdAt);
        const isYearly = userPayment.billingCycle === "yearly" && userPayment.amount > 300;
        const days = isYearly ? 365 : 30;
        paymentValidUntil = new Date(payDate.getTime() + days * 24 * 60 * 60 * 1000);
        if (paymentValidUntil > now) {
          isActivePaidPayment = true;
        }
      }

      const isAdminPromax = billingCycle === "admin_promax";
      const isAdminPremium = billingCycle === "admin_premium";
      const isAdminFree = billingCycle === "admin_free" || billingCycle === "free";

      let isExpired = false;
      if (!isAdminPromax && !isAdminPremium) {
        if (cred.expiresAt) {
          const exp = new Date(cred.expiresAt);
          if (now >= exp) isExpired = true;
        } else if (paymentValidUntil && now >= paymentValidUntil) {
          isExpired = true;
        }
      }

      const isRollover = typeof billingCycle === "string" && billingCycle.startsWith("rollover:");
      const rolloverCredits = isRollover ? (parseInt(billingCycle.split(":")[1]) || 0) : 0;
      if (isRollover) isExpired = true;

      // Auto-heal DB if user is expired but still has raw paid credits
      if (isExpired && rawPaidCredits > 0 && !isRollover && !isAdminEmail(u.email)) {
        const leftover = rawPaidCredits;
        const rolloverStr = `rollover:${leftover}`;
        Promise.resolve(
          adminClient.from("Credit").update({ paidCredits: 0, expiresAt: null, billingCycle: rolloverStr }).eq("userId", u.id)
        ).catch(() => { });
      }

      const isFirst50 =
        !isAdminEmail(u.email) &&
        !isAdminFree &&
        !isActivePaidPayment &&
        !isAdminPromax &&
        !isExpired &&
        first50IdSet.has(u.id);

      let plan: "owner" | "promax" | "premium" | "free" = "free";
      let displayPaidCredits = 0;
      let planSource = "Free";

      if (isAdminEmail(u.email)) {
        plan = "owner";
        displayPaidCredits = 999999;
        planSource = "Owner";
      } else if (isExpired || isAdminFree) {
        plan = "free";
        displayPaidCredits = 0;
        planSource = "Free";
      } else if (
        isAdminPromax ||
        (isActivePaidPayment && userPayment?.planId === "promax") ||
        (rawPaidCredits >= 60 && rawPaidCredits < 900000) ||
        planId === "promax"
      ) {
        plan = "promax";
        displayPaidCredits = rawPaidCredits > 0 ? Math.min(rawPaidCredits, 60) : 60;
        if (rawPaidCredits > 60 && rawPaidCredits < 900000) {
          Promise.resolve(
            adminClient.from("Credit").update({ paidCredits: 60 }).eq("userId", u.id)
          ).catch(() => { });
        }
        planSource = isAdminPromax ? "Admin" : isActivePaidPayment ? "Paid" : "Active";
      } else if (
        isAdminPremium ||
        (isActivePaidPayment && userPayment?.planId === "premium") ||
        rawPaidCredits > 0 ||
        planId === "premium" ||
        isFirst50
      ) {
        plan = "premium";
        displayPaidCredits = rawPaidCredits > 0 ? rawPaidCredits : 20;
        planSource = isAdminPremium
          ? "Admin"
          : isActivePaidPayment
          ? "Paid"
          : isFirst50
          ? "Early Access"
          : "Active";
      } else {
        plan = "free";
        displayPaidCredits = 0;
        planSource = "Free";
      }

      return {
        ...u,
        plan,
        isEarlyAccess: isFirst50,
        planSource,
        paidCredits: displayPaidCredits,
        rolloverCredits: isExpired ? rolloverCredits : 0,
        freeUsed,
        billingCycle,
        expiresAt: isExpired ? null : (cred.expiresAt || null),
      };
    });

    // 6. Fetch platform analytics, per-user scans count & offer claims
    let totalOptimizations = 0;
    let totalTickets = 0;
    const scansByUser: Record<string, number> = {};
    let offerClaims: Array<{ id: string; userId: string; email: string; name: string; offerId: string; claimedAt: string }> = [];

    try {
      const { data: optRows, count: optCount } = await adminClient
        .from("Resume")
        .select("userId", { count: "exact" })
        .not("jobTitle", "in", '("SUPPORT_TICKET","USER_FEEDBACK","ADMIN_BROADCAST","OFFER_CLAIM")');
      totalOptimizations = optCount || (Array.isArray(optRows) ? optRows.length : 0);
      if (Array.isArray(optRows)) {
        for (const row of optRows) {
          if (row?.userId) {
            scansByUser[row.userId] = (scansByUser[row.userId] || 0) + 1;
          }
        }
      }
    } catch { }

    try {
      const { count: tickCount } = await adminClient
        .from("Resume")
        .select("id", { count: "exact", head: true })
        .eq("jobTitle", "SUPPORT_TICKET");
      totalTickets = tickCount || 0;
    } catch { }

    try {
      const { data: claimRows } = await adminClient
        .from("Resume")
        .select("id, userId, originalText, jobDescription, createdAt")
        .eq("jobTitle", "OFFER_CLAIM")
        .order("createdAt", { ascending: false });
      if (Array.isArray(claimRows)) {
        offerClaims = claimRows.map((row: any) => {
          let parsed: any = {};
          try {
            parsed = JSON.parse(row.originalText || "{}");
          } catch {}
          const userMatch = mergedUsers.find((mu: any) => mu.id === row.userId || mu.authId === row.userId);
          return {
            id: row.id,
            userId: row.userId,
            email: parsed.email || userMatch?.email || "Unknown",
            name: parsed.name || userMatch?.name || "User",
            offerId: parsed.offerId || row.jobDescription || "christmas-newyear-2026",
            claimedAt: parsed.claimedAt || row.createdAt,
          };
        });
      }
    } catch { }

    const enrichedWithScans = enriched.map((u: any) => ({
      ...u,
      scansUsed: (scansByUser[u.id] || 0) + (u.authId && u.authId !== u.id ? (scansByUser[u.authId] || 0) : 0),
    }));

    // Revenue & Paid Users Analytics (with Razorpay 2% fee + 18% GST on fee = 2.36% deduction, plus 5% plan GST)
    const totalRevenue = dbPaymentLogs.reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0);
    const razorpayFee = Math.round(totalRevenue * 0.02 * 100) / 100;
    const razorpayFeeGst = Math.round(razorpayFee * 0.18 * 100) / 100;
    const totalGatewayDeduction = Math.round((razorpayFee + razorpayFeeGst) * 100) / 100;
    const netReceived = Math.max(0, Math.round((totalRevenue - totalGatewayDeduction) * 100) / 100);
    const customerPlanGst = dbPaymentLogs.reduce((sum: number, p: any) => {
      const amt = Number(p.amount) || 0;
      if (amt <= 10 || p.planId === "daypass") return sum;
      // Plan prices include 5% GST on base (e.g. 99 + 5 = 104, 199 + 10 = 209)
      return sum + (amt - Math.round(amt / 1.05));
    }, 0);
    const netBalance = Math.max(0, Math.round((netReceived - customerPlanGst) * 100) / 100);

    const uniquePayers = new Set(dbPaymentLogs.map((p: any) => p.userId || p.email).filter(Boolean));
    const paidCount = uniquePayers.size;
    const recentPayments = dbPaymentLogs.slice(0, 20).map((p: any) => ({
      id: p.razorpayPaymentId || p.id,
      email: p.email,
      planId: p.planId,
      billingCycle: p.billingCycle,
      amount: p.amount,
      createdAt: p.createdAt,
    }));

    const analytics = {
      totalOptimizations,
      totalTickets,
      totalRevenue,
      razorpayFee,
      razorpayFeeGst,
      totalGatewayDeduction,
      netReceived,
      customerPlanGst,
      netBalance,
      paidCount,
      recentPayments,
      offerClaims,
      offerClaimCount: offerClaims.length,
    };

    return NextResponse.json(
      { users: enrichedWithScans, analytics },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
        },
      }
    );
  } catch (e: any) {
    console.error("[users/GET] Error:", e.message);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST /api/users — modify a user's plan and credits in Supabase "Credit" table
export async function POST(request: NextRequest) {
  const auth = await verifyAdmin(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { targetUserId, planId, customCredits } = await request.json();
    if (!targetUserId || !planId) {
      return NextResponse.json({ error: "targetUserId and planId are required" }, { status: 400 });
    }

    const adminClient = getAdminClient(auth.token) as any;
    const now = new Date();

    // Fetch target user email to verify owner protection
    let targetEmail = "";
    try {
      const { data: dbUser } = await adminClient
        .from("User")
        .select("email")
        .eq("id", targetUserId)
        .maybeSingle();
      targetEmail = dbUser?.email || "";
    } catch { }

    if (!targetEmail) {
      // Try auth admin
      try {
        if (adminClient?.auth?.admin?.getUserById) {
          const { data: authUser } = await adminClient.auth.admin.getUserById(targetUserId);
          targetEmail = authUser?.user?.email || "";
        }
      } catch { }
    }

    if (isAdminEmail(targetEmail)) {
      return NextResponse.json({ error: "Owner account cannot be modified." }, { status: 403 });
    }

    // Map plan to exact pricing credits and cycle tags
    let paidCredits = 0;
    let billingCycle = "monthly";
    let expiresAt: string | null = null;

    if (customCredits !== undefined && Number(customCredits) >= 0) {
      paidCredits = Number(customCredits);
      billingCycle = paidCredits >= 60 ? "admin_promax" : paidCredits > 0 ? "admin_premium" : "admin_free";
      expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    } else if (planId === "free") {
      paidCredits = 0;
      billingCycle = "admin_free";
      expiresAt = null;
    } else if (planId === "premium") {
      paidCredits = 20;
      billingCycle = "admin_premium";
      expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
    } else if (planId === "promax") {
      paidCredits = 60;
      billingCycle = "admin_promax";
      expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    }

    // Ensure target user exists in User table to satisfy foreign key constraint
    const { data: dbUser } = await adminClient
      .from("User")
      .select("id")
      .eq("id", targetUserId)
      .maybeSingle();

    if (!dbUser) {
      try {
        if (adminClient?.auth?.admin?.getUserById) {
          const { data: authUser } = await adminClient.auth.admin.getUserById(targetUserId);
          if (authUser?.user) {
            await Promise.resolve(
              adminClient.from("User").upsert({
                id: targetUserId,
                email: authUser.user.email,
                name: authUser.user.user_metadata?.full_name || authUser.user.email?.split("@")[0] || null,
                createdAt: authUser.user.created_at || now.toISOString(),
              }, { onConflict: "id" })
            ).catch(() => { });
          }
        }
      } catch { }
    }

    const { data: existingCredit } = await adminClient
      .from("Credit")
      .select("id")
      .eq("userId", targetUserId)
      .maybeSingle();

    if (existingCredit?.id) {
      const { error } = await adminClient
        .from("Credit")
        .update({
          paidCredits: paidCredits,
          billingCycle: billingCycle,
          resetAt: now.toISOString(),
          expiresAt: expiresAt,
        })
        .eq("userId", targetUserId);
      if (error) throw error;
    } else {
      const newCreditId = "cred-" + targetUserId.slice(0, 12);
      const { error } = await adminClient
        .from("Credit")
        .insert({
          id: newCreditId,
          userId: targetUserId,
          freeUsed: 0,
          paidCredits: paidCredits,
          billingCycle: billingCycle,
          resetAt: now.toISOString(),
          expiresAt: expiresAt,
        });
      if (error) throw error;
    }

    // Also update Supabase auth user_metadata if available
    try {
      if (adminClient?.auth?.admin?.updateUserById) {
        await adminClient.auth.admin.updateUserById(targetUserId, {
          user_metadata: { plan: planId },
        });
      }
    } catch { }

    return NextResponse.json({ success: true, planId, paidCredits, billingCycle });
  } catch (e: any) {
    console.error("[users/POST] Error:", e.message);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export const PATCH = POST;

export async function DELETE(request: NextRequest) {
  const auth = await verifyAdmin(request);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const targetUserId = searchParams.get("userId") || searchParams.get("id");
    if (!targetUserId) {
      return NextResponse.json({ error: "Missing userId" }, { status: 400 });
    }

    const adminClient = getAdminClient(auth.token) as any;

    // Check if target is admin/owner
    const { data: targetUser } = await adminClient
      .from("User")
      .select("email")
      .eq("id", targetUserId)
      .maybeSingle();

    if (targetUser?.email && isAdminEmail(targetUser.email)) {
      return NextResponse.json({ error: "Owner account cannot be deleted." }, { status: 403 });
    }

    // Delete associated data from DB
    await Promise.resolve(adminClient.from("Credit").delete().eq("userId", targetUserId)).catch(() => { });
    await Promise.resolve(adminClient.from("Resume").delete().eq("userId", targetUserId)).catch(() => { });
    await Promise.resolve(adminClient.from("User").delete().eq("id", targetUserId)).catch(() => { });

    // Delete from auth.users as well so it's completely cleaned up
    try {
      if (adminClient?.auth?.admin?.deleteUser) {
        await adminClient.auth.admin.deleteUser(targetUserId);
      }
    } catch (_e) { }

    return NextResponse.json({ success: true, deletedUserId: targetUserId });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
