import nodemailer from "nodemailer";

// Initialize singleton transporter
const smtpHost = process.env.SMTP_HOST || "smtp-relay.brevo.com";
const smtpPort = Number(process.env.SMTP_PORT) || 587;
const smtpUser = process.env.SMTP_USER || "";
const smtpPass = process.env.SMTP_PASS || "";
// All outgoing emails authenticate through verified Brevo senders
// Safe fallback: defaults to BREVO_SENDER (hello@rolefuse.in) to guarantee zero 550 SMTP errors
const senderAddress = process.env.BREVO_SENDER || "hello@rolefuse.in";
const supportSender = process.env.BREVO_SUPPORT_SENDER || senderAddress;
const contactSender = process.env.BREVO_CONTACT_SENDER || senderAddress;

const defaultFrom = `RoleFuse <${senderAddress}>`;
const supportEmail = `RoleFuse Support <${supportSender}>`;
const contactEmail = `RoleFuse Contact <${contactSender}>`;
const adminEmail = process.env.ADMIN_EMAIL || process.env.OWNER_EMAIL || "support@rolefuse.in";

export function getTransporter() {
  if (!smtpUser || !smtpPass) {
    console.warn("[Email] Warning: SMTP_USER or SMTP_PASS is missing in environment variables.");
  }
  return nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });
}

/**
 * Shared responsive HTML wrapper for RoleFuse branded emails
 */
function wrapEmailHtml(content: string, previewText: string = "RoleFuse Notification"): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>RoleFuse</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <div style="display: none; max-height: 0px; overflow: hidden;">${previewText}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; box-shadow: 0 4px 20px rgba(0,0,0,0.04); overflow: hidden;">
          <!-- Header with Logo -->
          <tr>
            <td style="padding: 28px 32px 20px 32px; border-bottom: 1px solid #f1f5f9; background: linear-gradient(180deg, #ffffff 0%, #fbfdfc 100%);">
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="font-size: 22px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
                      <span style="color: #087F6E;">Role</span>Fuse
                    </span>
                  </td>
                  <td align="right">
                    <span style="font-size: 11px; font-weight: 700; color: #087F6E; background: #e6f5f2; padding: 4px 10px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.5px;">
                      ATS Optimizer
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 32px; color: #334155; font-size: 15px; line-height: 1.6;">
              ${content}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 32px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.6;">
              <p style="margin: 0 0 8px 0; font-weight: 600; color: #64748b;">
                RoleFuse — Free AI ATS Resume Optimization & Scanner
              </p>
              <p style="margin: 0 0 12px 0;">
                <a href="https://rolefuse.in" style="color: #087F6E; text-decoration: none; margin: 0 6px;">Website</a> &bull;
                <a href="https://rolefuse.in/dashboard" style="color: #087F6E; text-decoration: none; margin: 0 6px;">Dashboard</a> &bull;
                <a href="https://rolefuse.in/dashboard/pricing" style="color: #087F6E; text-decoration: none; margin: 0 6px;">Pricing</a>
              </p>
              <p style="margin: 0; font-size: 11px;">
                Have questions? Email us directly at <a href="mailto:support@rolefuse.in" style="color: #64748b; text-decoration: underline;">support@rolefuse.in</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

/**
 * 1. Contact Form / Inquiry: Auto-reply to user
 */
export async function sendContactConfirmationEmail({
  to,
  name,
  subject,
  message,
}: {
  to: string;
  name: string;
  subject?: string;
  message: string;
}) {
  const transporter = getTransporter();

  const content = `
    <h2 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 700; color: #0f172a;">
      Thanks for contacting us, ${name || "there"}!
    </h2>
    <p style="margin: 0 0 16px 0;">
      We have received your message and our support team is reviewing it. We typically reply within <strong>2 to 4 hours</strong> during business hours.
    </p>

    <div style="background-color: #f8fafc; border-left: 4px solid #087F6E; border-radius: 8px; padding: 14px 18px; margin: 20px 0;">
      <p style="margin: 0 0 6px 0; font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">
        ${subject ? `Subject: ${subject}` : "Your Message Summary"}
      </p>
      <p style="margin: 0; color: #1e293b; font-size: 14px; white-space: pre-wrap;">${message}</p>
    </div>

    <p style="margin: 20px 0 0 0; font-size: 14px; color: #64748b;">
      In the meantime, feel free to continue exploring your ATS scores on the 
      <a href="https://rolefuse.in/dashboard" style="color: #087F6E; font-weight: 600; text-decoration: none;">RoleFuse Dashboard</a>.
    </p>
  `;

  return transporter.sendMail({
    from: contactEmail,
    to,
    replyTo: "contact@rolefuse.in",
    subject: `We received your message: ${subject || "RoleFuse Contact"}`,
    html: wrapEmailHtml(content, "We received your message and are on it!"),
  });
}

/**
 * 1b. Contact Form / Inquiry: Alert to Admin
 */
export async function sendContactAdminAlertEmail({
  fromName,
  fromEmail,
  subject,
  message,
}: {
  fromName: string;
  fromEmail: string;
  subject?: string;
  message: string;
}) {
  const transporter = getTransporter();

  const content = `
    <div style="background: #e6f5f2; border: 1px solid #bfe7de; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px;">
      <strong style="color: #087F6E;">New Customer Inquiry Received</strong>
    </div>
    <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px;">
      <tr><td style="padding: 6px 0; color: #64748b; width: 100px;"><strong>From:</strong></td><td style="color: #0f172a;">${fromName}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;"><strong>Email:</strong></td><td><a href="mailto:${fromEmail}" style="color: #087F6E;">${fromEmail}</a></td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;"><strong>Subject:</strong></td><td style="color: #0f172a;">${subject || "General Inquiry"}</td></tr>
      <tr><td style="padding: 6px 0; color: #64748b;"><strong>Time:</strong></td><td style="color: #64748b;">${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</td></tr>
    </table>
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px;">
      <strong style="color: #334155; font-size: 13px;">Message Content:</strong>
      <p style="margin: 8px 0 0 0; color: #0f172a; font-size: 14px; white-space: pre-wrap;">${message}</p>
    </div>
  `;

  return transporter.sendMail({
    from: defaultFrom,
    to: adminEmail,
    replyTo: fromEmail,
    subject: `[RoleFuse Contact] ${fromName}: ${subject || "Inquiry"}`,
    html: wrapEmailHtml(content, `New message from ${fromName}`),
  });
}

/**
 * 2. Purchase Receipt & Plan Activation Email
 */
export async function sendPurchaseReceiptEmail({
  userEmail,
  userName,
  planName,
  amount,
  paymentId,
  creditsAdded,
}: {
  userEmail: string;
  userName?: string;
  planName: string;
  amount: number | string;
  paymentId: string;
  creditsAdded: number | string;
}) {
  const transporter = getTransporter();

  const content = `
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #e6f5f2; color: #087F6E; padding: 6px 16px; border-radius: 999px; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">
        Payment Confirmed
      </span>
      <h2 style="margin: 12px 0 4px 0; font-size: 22px; font-weight: 800; color: #0f172a;">
        Payment Successful!
      </h2>
      <p style="margin: 0; color: #64748b; font-size: 14px;">
        Your <strong>${planName}</strong> plan is now active.
      </p>
    </div>

    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Plan:</td>
          <td style="padding: 8px 0; text-align: right; font-weight: 700; color: #0f172a;">${planName}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">AI Optimizations Added:</td>
          <td style="padding: 8px 0; text-align: right; font-weight: 700; color: #087F6E;">+${creditsAdded} Scans</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Amount Paid:</td>
          <td style="padding: 8px 0; text-align: right; font-weight: 700; color: #0f172a;">₹${amount} (incl. 5% GST)</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #64748b;">Payment Reference:</td>
          <td style="padding: 8px 0; text-align: right; font-family: monospace; font-size: 12px; color: #475569;">${paymentId}</td>
        </tr>
      </table>
    </div>

    <div style="text-align: center; margin: 28px 0 16px 0;">
      <a href="https://rolefuse.in/dashboard" style="display: inline-block; background-color: #087F6E; color: #ffffff; padding: 14px 32px; border-radius: 10px; font-weight: 700; text-decoration: none; font-size: 15px; box-shadow: 0 4px 12px rgba(8, 127, 110, 0.25);">
        Start Optimizing Resumes
      </a>
    </div>

    <p style="margin: 20px 0 0 0; text-align: center; font-size: 13px; color: #94a3b8;">
      You can download your official GST tax invoice PDF anytime under 
      <a href="https://rolefuse.in/dashboard/pricing" style="color: #087F6E; text-decoration: none;">Billing & Plans</a>.
    </p>
  `;

  return transporter.sendMail({
    from: supportEmail,
    to: userEmail,
    replyTo: "support@rolefuse.in",
    subject: `Payment Confirmed: Your RoleFuse ${planName} Plan is Active`,
    html: wrapEmailHtml(content, `Payment of ₹${amount} confirmed. ${planName} plan is ready.`),
  });
}

/**
 * 3. Plan Expiration Reminder Email
 */
export async function sendPlanExpirationReminderEmail({
  userEmail,
  userName,
  planName,
  daysRemaining,
  expiresAt,
}: {
  userEmail: string;
  userName?: string;
  planName: string;
  daysRemaining: number;
  expiresAt: string | Date;
}) {
  const transporter = getTransporter();

  const isToday = daysRemaining <= 0;
  const headline = isToday
    ? "Your RoleFuse Plan Expires Today"
    : `Your RoleFuse Plan Expires in ${daysRemaining} Days`;

  const content = `
    <h2 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 800; color: #0f172a;">
      ${headline}
    </h2>
    <p style="margin: 0 0 18px 0; color: #475569; font-size: 15px;">
      Hi ${userName || "there"}, this is a friendly reminder that your <strong>${planName}</strong> plan cycle is ending on 
      <strong>${new Date(expiresAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}</strong>.
    </p>

    <div style="background-color: #fffbeb; border: 1px solid #fef3c7; border-left: 4px solid #f59e0b; border-radius: 8px; padding: 14px 18px; margin: 20px 0;">
      <p style="margin: 0; font-size: 14px; color: #92400e;">
        <strong>Notice:</strong> Renew before expiration to keep your resume scans active and continue passing recruiter ATS filters with a 90+ score.
      </p>
    </div>

    <div style="text-align: center; margin: 28px 0 16px 0;">
      <a href="https://rolefuse.in/dashboard/pricing" style="display: inline-block; background-color: #087F6E; color: #ffffff; padding: 14px 32px; border-radius: 10px; font-weight: 700; text-decoration: none; font-size: 15px; box-shadow: 0 4px 12px rgba(8, 127, 110, 0.25);">
        Renew / Upgrade Plan
      </a>
    </div>

    <p style="margin: 20px 0 0 0; text-align: center; font-size: 12px; color: #94a3b8;">
      If your plan expires, your account will smoothly transition to the Free Tier (includes free monthly scans).
    </p>
  `;

  return transporter.sendMail({
    from: supportEmail,
    to: userEmail,
    replyTo: "support@rolefuse.in",
    subject: `Reminder: ${headline}`,
    html: wrapEmailHtml(content, headline),
  });
}

/**
 * 4. Test Email to verify SMTP configuration
 */
export async function sendTestEmail(recipientEmail: string) {
  const transporter = getTransporter();

  const content = `
    <div style="text-align: center; margin-bottom: 20px;">
      <span style="display: inline-block; background: #e6f5f2; color: #087F6E; padding: 6px 16px; border-radius: 999px; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">
        Automation Active
      </span>
      <h2 style="margin: 12px 0 4px 0; color: #0f172a; font-size: 20px;">
        SMTP Setup Successful!
      </h2>
      <p style="margin: 0; color: #64748b; font-size: 14px;">
        Your custom domain email automation is working perfectly.
      </p>
    </div>

    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; font-size: 13px; color: #334155;">
      <p style="margin: 0 0 6px 0;"><strong>Sender:</strong> ${defaultFrom}</p>
      <p style="margin: 0 0 6px 0;"><strong>Recipient:</strong> ${recipientEmail}</p>
      <p style="margin: 0 0 6px 0;"><strong>SMTP Relay:</strong> ${smtpHost}:${smtpPort}</p>
      <p style="margin: 0;"><strong>DKIM / DMARC:</strong> rolefuse.in Verified</p>
    </div>
  `;

  return transporter.sendMail({
    from: defaultFrom,
    to: recipientEmail,
    replyTo: "support@rolefuse.in",
    subject: "RoleFuse Email Automation: Test Message Successful",
    html: wrapEmailHtml(content, "Test email from RoleFuse via Brevo SMTP"),
  });
}

/**
 * 5. 48-Hour Job Tracker Follow-Up Reminder Email
 * Clean card layout with dark header bar, prompt/template box, primary CTA, and minimal footer.
 */
export async function sendJobTrackerFollowUpEmail({
  userEmail,
  userName,
  company,
  jobTitle,
}: {
  userEmail: string;
  userName?: string;
  company: string;
  jobTitle: string;
}) {
  const transporter = getTransporter();
  const displayName = (userName || userEmail.split("@")[0] || "there").trim();
  const firstName = displayName.split(/\s+/)[0] || displayName;
  const safeCompany = company || "your target company";
  const safeRole = jobTitle || "the open role";
  const encodedEmail = encodeURIComponent(userEmail);

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Follow up on your ${safeCompany} application</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <div style="display: none; max-height: 0px; overflow: hidden;">48 hours ago, you optimized for ${safeCompany}. Ready to follow up?&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f3f4f6; padding: 28px 12px;">
    <tr>
      <td align="center">
        <!-- Main Card -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb; overflow: hidden;">
          <!-- Dark Top Header Bar -->
          <tr>
            <td align="center" style="background-color: #090d16; padding: 16px 24px;">
              <span style="font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.4px;">
                RoleFuse
              </span>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 32px 32px 28px 32px; color: #111827; font-size: 15px; line-height: 1.6;">
              <h1 style="margin: 0 0 18px 0; font-size: 23px; font-weight: 700; color: #111827; letter-spacing: -0.3px; line-height: 1.3;">
                48 hours ago, you optimized for <span style="color: #087F6E;">${safeCompany}</span>.
              </h1>

              <p style="margin: 0 0 14px 0; font-size: 15px; color: #1f2937;">
                Hey <a href="mailto:${userEmail}" style="color: #087F6E; text-decoration: none;">${userEmail}</a>,
              </p>

              <p style="margin: 0 0 22px 0; font-size: 15px; color: #374151; line-height: 1.6;">
                Did you apply? If so, have you followed up? A single follow-up email after 48 hours gets a response 3&times; more often than silence.
              </p>

              <!-- Inner Rounded Template Box -->
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 22px;">
                    <p style="margin: 0 0 14px 0; font-size: 17px; font-weight: 700; color: #111827;">
                      One-click follow-up template:
                    </p>

                    <div style="background-color: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 10px; padding: 16px 18px; margin-bottom: 18px; font-size: 14px; color: #1f2937; line-height: 1.6;">
                      <p style="margin: 0 0 10px 0; font-weight: 600; color: #111827;">
                        Subject: Following up on my application &mdash; ${safeRole}
                      </p>
                      <p style="margin: 0 0 10px 0;">Hi [Hiring Manager&apos;s name],</p>
                      <p style="margin: 0 0 10px 0;">
                        I wanted to follow up on my application for the ${safeRole} position at ${safeCompany}. I remain very excited about this opportunity and believe my background is a strong fit for what you&apos;re looking for.
                      </p>
                      <p style="margin: 0 0 10px 0;">
                        Could you share any updates on the timeline or next steps?
                      </p>
                      <p style="margin: 0 0 10px 0;">Thank you for your time.</p>
                      <p style="margin: 0;">Best,<br/>${firstName}</p>
                    </div>

                    <p style="margin: 0 0 18px 0; font-size: 13px; color: #4b5563;">
                      Copy, personalise the name and any details, and send.
                    </p>

                    <div style="margin: 0 0 14px 0;">
                      <a href="https://rolefuse.in/dashboard/job-tracker" style="display: inline-block; background-color: #087F6E; color: #ffffff; padding: 12px 22px; border-radius: 8px; font-weight: 600; text-decoration: none; font-size: 14px;">
                        Mark as Applied in Tracker &rarr;
                      </a>
                    </div>

                    <p style="margin: 0; font-size: 12px; color: #6b7280; line-height: 1.5;">
                      Your tracker card for ${safeCompany} is waiting &mdash; keep it up to date as your search progresses.
                    </p>
                  </td>
                </tr>
              </table>

              <div style="border-top: 1px solid #e5e7eb; padding-top: 20px;">
                <p style="margin: 0; font-size: 15px; font-weight: 700; color: #111827;">
                  The RoleFuse Team
                </p>
              </div>
            </td>
          </tr>
        </table>

        <!-- Minimal Outside Footer -->
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px;">
          <tr>
            <td align="center" style="padding: 24px 16px 8px 16px;">
              <span style="display: inline-block; background-color: #090d16; color: #ffffff; font-size: 14px; font-weight: 700; padding: 8px 18px; border-radius: 10px; letter-spacing: -0.3px;">
                RoleFuse
              </span>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding: 10px 16px 0 16px; font-size: 12px; color: #6b7280; line-height: 1.6;">
              RoleFuse &middot;
              <a href="https://rolefuse.in/privacy" style="color: #6b7280; text-decoration: underline;">Privacy</a> &middot;
              <a href="mailto:support@rolefuse.in?subject=Unsubscribe%20(${encodedEmail})" style="color: #6b7280; text-decoration: underline;">Unsubscribe</a>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding: 6px 16px 0 16px; font-size: 11px; color: #6b7280; line-height: 1.6;">
              Have questions? Email us directly at <a href="mailto:support@rolefuse.in" style="color: #6b7280; text-decoration: underline;">support@rolefuse.in</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  return transporter.sendMail({
    from: supportEmail,
    to: userEmail,
    replyTo: "support@rolefuse.in",
    subject: `48 hours ago, you optimized for ${safeCompany} — ready to follow up?`,
    html,
  });
}

/**
 * 6. Abandoned Payment Gateway / Checkout Exit Email
 * Sent when a user opens the Razorpay checkout and exits before completing payment.
 */
export async function sendAbandonedCheckoutEmail({
  userEmail,
  userName,
  planName,
  price,
}: {
  userEmail: string;
  userName?: string;
  planName: string;
  price?: string;
  billingCycle?: string;
}) {
  const transporter = getTransporter();
  const displayName = (userName || userEmail.split("@")[0] || "there").trim();
  const priceDisplay = price ? ` (${price})` : "";
  const encodedEmail = encodeURIComponent(userEmail);

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Complete your RoleFuse ${planName} upgrade</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <div style="display: none; max-height: 0px; overflow: hidden;">Finish your RoleFuse ${planName} upgrade${priceDisplay} and unlock full ATS optimization.&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f3f4f6; padding: 28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb; overflow: hidden;">
          <tr>
            <td align="center" style="background-color: #090d16; padding: 16px 24px;">
              <span style="font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.4px;">RoleFuse</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px 32px 28px 32px; color: #111827; font-size: 15px; line-height: 1.6;">
              <h1 style="margin: 0 0 18px 0; font-size: 23px; font-weight: 700; color: #111827; letter-spacing: -0.3px; line-height: 1.3;">
                Finish your <span style="color: #087F6E;">${planName}</span> upgrade
              </h1>
              <p style="margin: 0 0 14px 0; font-size: 15px; color: #1f2937;">
                Hey ${displayName},
              </p>
              <p style="margin: 0 0 22px 0; font-size: 15px; color: #374151; line-height: 1.6;">
                We noticed you started upgrading to <strong>RoleFuse ${planName}</strong>${priceDisplay}, but exited before completing payment. Your resume optimization credits and ATS exports are ready whenever you are.
              </p>
              <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 22px;">
                    <p style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #111827;">
                      What&apos;s included in ${planName}:
                    </p>
                    <div style="background-color: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px 16px; margin-bottom: 18px; font-size: 14px; color: #1f2937; line-height: 1.65;">
                      &bull; AI ATS Resume Scans calibrated for Workday, Taleo &amp; Greenhouse<br/>
                      &bull; Watermark-free ATS-safe PDF &amp; DOCX downloads<br/>
                      &bull; Missing keyword matching &amp; bullet impact rewriting
                    </div>
                    <div style="margin: 0 0 12px 0;">
                      <a href="https://rolefuse.in/dashboard/pricing" style="display: inline-block; background-color: #087F6E; color: #ffffff; padding: 12px 22px; border-radius: 8px; font-weight: 600; text-decoration: none; font-size: 14px;">
                        Complete Your ${planName} Upgrade &rarr;
                      </a>
                    </div>
                    <p style="margin: 0; font-size: 12px; color: #6b7280;">
                      Supports UPI (GPay, PhonePe, Paytm), Cards &amp; NetBanking via Razorpay.
                    </p>
                  </td>
                </tr>
              </table>
              <div style="border-top: 1px solid #e5e7eb; padding-top: 20px;">
                <p style="margin: 0; font-size: 15px; font-weight: 700; color: #111827;">The RoleFuse Team</p>
              </div>
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px;">
          <tr>
            <td align="center" style="padding: 24px 16px 8px 16px;">
              <span style="display: inline-block; background-color: #090d16; color: #ffffff; font-size: 14px; font-weight: 700; padding: 8px 18px; border-radius: 10px;">RoleFuse</span>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding: 10px 16px 0 16px; font-size: 12px; color: #6b7280; line-height: 1.6;">
              RoleFuse &middot;
              <a href="https://rolefuse.in/privacy" style="color: #6b7280; text-decoration: underline;">Privacy</a> &middot;
              <a href="mailto:support@rolefuse.in?subject=Unsubscribe%20(${encodedEmail})" style="color: #6b7280; text-decoration: underline;">Unsubscribe</a>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding: 6px 16px 0 16px; font-size: 11px; color: #6b7280; line-height: 1.6;">
              Have questions? Email us directly at <a href="mailto:support@rolefuse.in" style="color: #6b7280; text-decoration: underline;">support@rolefuse.in</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const text = `Hey ${displayName},\n\nWe noticed you started upgrading to RoleFuse ${planName}${priceDisplay}, but exited before completing payment.\n\nComplete your upgrade here: https://rolefuse.in/dashboard/pricing\n\nHave questions? Email us directly at support@rolefuse.in\n\nThe RoleFuse Team`;

  return transporter.sendMail({
    from: supportEmail,
    to: userEmail,
    replyTo: "support@rolefuse.in",
    subject: `Finish your RoleFuse ${planName} upgrade`,
    text,
    html,
  });
}


