import "server-only";

import { sendTransactionalEmail } from "@/lib/postmark/index";

/** Strip `v1,whsec_` prefix from the secret shown in Supabase → Auth → Hooks. */
export function webhookSigningKey(): string {
  const raw = process.env.SEND_EMAIL_HOOK_SECRET?.trim();
  if (!raw) {
    throw new Error("SEND_EMAIL_HOOK_SECRET is not set");
  }
  return raw.startsWith("v1,whsec_") ? raw.slice("v1,whsec_".length) : raw;
}

export type SupabaseHookUser = {
  id: string;
  email?: string;
  new_email?: string;
  user_metadata?: Record<string, unknown>;
};

export type SupabaseHookEmailData = {
  token: string;
  token_hash: string;
  redirect_to: string;
  email_action_type: string;
  site_url: string;
  token_new: string;
  token_hash_new: string;
  old_email?: string;
  old_phone?: string;
};

export function buildSupabaseVerifyLink(
  supabaseUrl: string,
  tokenHash: string,
  actionType: string,
  redirectTo: string
): string {
  const base = `${supabaseUrl.replace(/\/$/, "")}/auth/v1/verify`;
  const params = new URLSearchParams();
  params.set("token", tokenHash);
  params.set("type", actionType);
  if (redirectTo) {
    params.set("redirect_to", redirectTo);
  }
  return `${base}?${params.toString()}`;
}

function wrapEmail(title: string, intro: string, linkUrl: string | null, otp: string | null): { html: string; text: string } {
  const linkBlock = linkUrl
    ? `<p><a href="${escapeHtml(linkUrl)}" style="color:#2563eb;">Continue</a></p><p style="color:#64748b;font-size:14px;">Or open:<br/>${escapeHtml(linkUrl)}</p>`
    : "";
  const otpBlock = otp
    ? `<p style="font-size:16px;">Code: <strong>${escapeHtml(otp)}</strong></p>`
    : "";
  const html = `<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#0f172a;">
<h2 style="margin-bottom:0.5rem;">${escapeHtml(title)}</h2>
<p>${escapeHtml(intro)}</p>
${linkBlock}
${otpBlock}
<p style="color:#94a3b8;font-size:12px;margin-top:2rem;">iXG BioSignals Companion</p>
</body></html>`;
  const textParts = [title, "", intro];
  if (linkUrl) textParts.push("", linkUrl);
  if (otp) textParts.push("", `Code: ${otp}`);
  return { html, text: textParts.join("\n") };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type Outgoing = { to: string; subject: string; html: string; text: string };

/**
 * Build one or more Postmark messages from a verified Supabase Send Email hook payload.
 * @see https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook
 */
export function contentForAuthEmail(
  supabaseUrl: string,
  user: SupabaseHookUser,
  emailData: SupabaseHookEmailData
): Outgoing | Outgoing[] {
  const type = emailData.email_action_type;
  const redirect = emailData.redirect_to || "";
  const to = user.email?.trim();
  if (!to) {
    throw new Error("Hook payload missing user.email");
  }

  // Secure email change: two emails. Pairing per Supabase docs (do not swap _new suffix meaning).
  if (
    type === "email_change" &&
    user.new_email &&
    emailData.token &&
    emailData.token_hash_new &&
    emailData.token_new &&
    emailData.token_hash
  ) {
    const linkCurrent = buildSupabaseVerifyLink(supabaseUrl, emailData.token_hash_new, type, redirect);
    const linkNew = buildSupabaseVerifyLink(supabaseUrl, emailData.token_hash, type, redirect);
    const a = wrapEmail(
      "Confirm email change",
      "You requested to change the email on your account. Confirm using the link or code below.",
      linkCurrent,
      emailData.token
    );
    const b = wrapEmail(
      "Confirm your new email",
      `Confirm ${user.new_email} as your new address using the link or code below.`,
      linkNew,
      emailData.token_new
    );
    return [
      { to, subject: "Confirm email address change", ...a },
      { to: user.new_email.trim(), subject: "Confirm your new email address", ...b },
    ];
  }

  let subject = "Account notification";
  let title = "Account notification";
  let intro = "You have a notification from iXG BioSignals Companion.";
  let tokenHashForLink = emailData.token_hash;
  let actionTypeForLink = type;
  let otp: string | null = emailData.token || null;

  switch (type) {
    case "signup":
      subject = "Confirm your email";
      title = "Confirm your email";
      intro = "Thanks for signing up. Use the link or code below to confirm your email.";
      break;
    case "invite":
      subject = "You’re invited";
      title = "You’re invited";
      intro = "You’ve been invited to join. Use the link or code below to continue.";
      break;
    case "recovery":
      subject = "Reset your password";
      title = "Reset your password";
      intro = "Use the link or code below to reset your password.";
      break;
    case "magiclink":
      subject = "Your sign-in link";
      title = "Sign in";
      intro = "Use the link or code below to sign in.";
      break;
    case "email":
      subject = "Confirm your email";
      title = "Confirm your email";
      intro = "Confirm your email address using the link or code below.";
      break;
    case "reauthentication":
      subject = "Verification code";
      title = "Verify it’s you";
      intro = "Enter this code to continue.";
      tokenHashForLink = "";
      break;
    case "email_change":
      subject = "Confirm email change";
      title = "Confirm email change";
      intro = "Use the link or code below to confirm your new email address.";
      break;
    case "password_changed_notification":
      subject = "Your password was changed";
      title = "Password updated";
      intro = "Your account password was changed. If this wasn’t you, contact support immediately.";
      tokenHashForLink = "";
      otp = null;
      break;
    case "email_changed_notification":
      subject = "Your email was changed";
      title = "Email updated";
      intro = "The email address on your account was changed.";
      tokenHashForLink = "";
      otp = null;
      break;
    case "phone_changed_notification":
      subject = "Your phone number was changed";
      title = "Phone updated";
      intro = "The phone number on your account was changed.";
      tokenHashForLink = "";
      otp = null;
      break;
    case "identity_linked_notification":
    case "identity_unlinked_notification":
      subject = "Account sign-in updated";
      title = "Sign-in method updated";
      intro = "A sign-in method on your account was updated.";
      tokenHashForLink = "";
      otp = null;
      break;
    case "mfa_factor_enrolled_notification":
    case "mfa_factor_unenrolled_notification":
      subject = "Two-step verification updated";
      title = "Security settings updated";
      intro = "Multi-factor authentication on your account was updated.";
      tokenHashForLink = "";
      otp = null;
      break;
    default:
      tokenHashForLink = "";
      otp = null;
  }

  const linkUrl =
    tokenHashForLink && actionTypeForLink
      ? buildSupabaseVerifyLink(supabaseUrl, tokenHashForLink, actionTypeForLink, redirect)
      : null;

  const { html, text } = wrapEmail(title, intro, linkUrl, otp);
  return { to, subject, html, text };
}

export async function sendAuthHookEmails(
  supabaseUrl: string,
  user: SupabaseHookUser,
  emailData: SupabaseHookEmailData
): Promise<void> {
  const payload = contentForAuthEmail(supabaseUrl, user, emailData);
  const messages = Array.isArray(payload) ? payload : [payload];

  for (const m of messages) {
    const res = await sendTransactionalEmail({
      to: m.to,
      subject: m.subject,
      htmlBody: m.html,
      textBody: m.text,
      tag: `supabase_auth_${emailData.email_action_type}`,
    });
    const id = (res as { MessageID?: string })?.MessageID;
    console.info("[supabaseAuthHook] Postmark accepted", {
      email_action_type: emailData.email_action_type,
      messageId: id,
      to: m.to.replace(/(^.).*(@.*$)/, "$1***$2"),
    });
  }
}
