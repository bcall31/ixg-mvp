import { NextResponse } from "next/server";
import { getAppUser } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/**
 * PATCH: Update a provider organization (admin only).
 * Body: { name?, slug?, logo_url?, primary_color?, accent_color?, cta_consult_url?, cta_retest_url?, enabled_modules?, provider_type_key? }
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ partnerId: string }> }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { partnerId } = await params;
  if (!partnerId) {
    return NextResponse.json({ error: "Missing partner id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: existing, error: selErr } = await admin
    .from("partners")
    .select("id, slug, provider_type_key")
    .eq("id", partnerId)
    .maybeSingle();
  if (selErr || !existing) {
    return NextResponse.json({ error: "Provider not found." }, { status: 404 });
  }

  const updates: Record<string, unknown> = {};

  if ("name" in body) {
    if (typeof body.name !== "string") {
      return NextResponse.json({ error: "name must be a string" }, { status: 400 });
    }
    const name = body.name.trim();
    if (!name) {
      return NextResponse.json({ error: "name cannot be empty" }, { status: 400 });
    }
    updates.name = name;
  }

  if ("slug" in body) {
    if (typeof body.slug !== "string") {
      return NextResponse.json({ error: "slug must be a string" }, { status: 400 });
    }
    let slug = body.slug.trim();
    if (!slug && "name" in body && typeof body.name === "string" && body.name.trim()) {
      slug = slugify(body.name.trim());
    }
    if (!slug) {
      return NextResponse.json({ error: "slug cannot be empty" }, { status: 400 });
    }
    if (slug !== existing.slug) {
      const { data: clash } = await admin.from("partners").select("id").eq("slug", slug).maybeSingle();
      if (clash && clash.id !== partnerId) {
        return NextResponse.json({ error: "That slug is already in use." }, { status: 400 });
      }
    }
    updates.slug = slug;
  }

  if ("logo_url" in body) {
    if (body.logo_url === null) updates.logo_url = null;
    else if (typeof body.logo_url === "string") updates.logo_url = body.logo_url.trim() || null;
    else return NextResponse.json({ error: "logo_url must be string or null" }, { status: 400 });
  }

  if ("primary_color" in body) {
    if (typeof body.primary_color !== "string" || !body.primary_color.trim()) {
      return NextResponse.json({ error: "primary_color must be a non-empty string" }, { status: 400 });
    }
    updates.primary_color = body.primary_color.trim();
  }

  if ("accent_color" in body) {
    if (body.accent_color === null) updates.accent_color = null;
    else if (typeof body.accent_color === "string") updates.accent_color = body.accent_color.trim() || null;
    else return NextResponse.json({ error: "accent_color must be string or null" }, { status: 400 });
  }

  if ("cta_consult_url" in body) {
    if (body.cta_consult_url === null) updates.cta_consult_url = null;
    else if (typeof body.cta_consult_url === "string") updates.cta_consult_url = body.cta_consult_url.trim() || null;
    else return NextResponse.json({ error: "cta_consult_url must be string or null" }, { status: 400 });
  }

  if ("cta_retest_url" in body) {
    if (body.cta_retest_url === null) updates.cta_retest_url = null;
    else if (typeof body.cta_retest_url === "string") updates.cta_retest_url = body.cta_retest_url.trim() || null;
    else return NextResponse.json({ error: "cta_retest_url must be string or null" }, { status: 400 });
  }

  if ("enabled_modules" in body) {
    if (body.enabled_modules === null) {
      updates.enabled_modules = null;
    } else if (Array.isArray(body.enabled_modules)) {
      updates.enabled_modules = body.enabled_modules.filter((m) => typeof m === "string" && m.trim());
    } else if (typeof body.enabled_modules === "string") {
      const modules = body.enabled_modules
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      updates.enabled_modules = modules.length ? modules : null;
    } else {
      return NextResponse.json({ error: "enabled_modules must be array, string, or null" }, { status: 400 });
    }
  }

  if ("provider_type_key" in body) {
    if (body.provider_type_key === null) {
      updates.provider_type_key = null;
    } else if (typeof body.provider_type_key === "string") {
      const key = body.provider_type_key.trim();
      if (!key) {
        return NextResponse.json({ error: "provider_type_key cannot be empty" }, { status: 400 });
      }
      const { data: providerType } = await admin
        .from("provider_types")
        .select("key")
        .eq("key", key)
        .maybeSingle();
      if (!providerType) {
        return NextResponse.json({ error: "Invalid provider_type_key" }, { status: 400 });
      }
      updates.provider_type_key = key;
    } else {
      return NextResponse.json({ error: "provider_type_key must be string or null" }, { status: 400 });
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  updates.updated_at = new Date().toISOString();

  const { error: updErr } = await admin.from("partners").update(updates).eq("id", partnerId);
  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  // partner_intervention_profiles.provider_type_key can drift from partners.provider_type_key.
  // When the org type changes and the profile was mirroring the old org (or unset), copy the new org type onto
  // the profile so Custom interventions UI shows the selected type instead of "unset".
  if ("provider_type_key" in updates) {
    const oldPartnerType = (existing.provider_type_key as string | null) ?? null;
    const newPartnerType = (updates.provider_type_key as string | null) ?? null;
    if (oldPartnerType !== newPartnerType) {
      const { data: prof } = await admin
        .from("partner_intervention_profiles")
        .select("provider_type_key")
        .eq("partner_id", partnerId)
        .maybeSingle();
      const profType = (prof?.provider_type_key as string | null) ?? null;
      const hadExplicitProfileOverride =
        profType != null && oldPartnerType != null && profType !== oldPartnerType;
      if (!hadExplicitProfileOverride) {
        const { error: pipErr } = await admin
          .from("partner_intervention_profiles")
          .update({
            provider_type_key: newPartnerType,
            updated_at: new Date().toISOString(),
          })
          .eq("partner_id", partnerId);
        if (pipErr) {
          console.warn("[admin/partners PATCH] partner_intervention_profiles sync skipped:", pipErr.message);
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}

/**
 * DELETE: Remove a provider organization (admin only).
 * Deletes all provider-portal accounts for the org, then the partner row.
 * Patients linked to the org are unlinked (partner_id → null). Tests and consents
 * tied to this partner_id are removed per DB ON DELETE CASCADE — irreversible.
 *
 * Body: { confirmSlug: string } must exactly match the partner's current slug.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ partnerId: string }> }
) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { partnerId } = await params;
  if (!partnerId) {
    return NextResponse.json({ error: "Missing partner id" }, { status: 400 });
  }

  let body: { confirmSlug?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const confirmSlug = typeof body.confirmSlug === "string" ? body.confirmSlug.trim() : "";
  if (!confirmSlug) {
    return NextResponse.json({ error: "confirmSlug is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: partner, error: selErr } = await admin
    .from("partners")
    .select("id, slug, name")
    .eq("id", partnerId)
    .maybeSingle();

  if (selErr || !partner) {
    return NextResponse.json({ error: "Provider not found." }, { status: 404 });
  }

  if (confirmSlug !== partner.slug) {
    return NextResponse.json(
      { error: "Slug does not match this organization. Type the slug exactly as shown." },
      { status: 400 }
    );
  }

  try {
    const { data: providerProfiles, error: listErr } = await admin
      .from("profiles")
      .select("id")
      .eq("partner_id", partnerId)
      .eq("role", "provider");

    if (listErr) {
      return NextResponse.json({ error: listErr.message }, { status: 500 });
    }

    for (const row of providerProfiles ?? []) {
      const { error: delAuthErr } = await admin.auth.admin.deleteUser(row.id);
      if (delAuthErr) {
        return NextResponse.json(
          { error: `Could not remove provider account: ${delAuthErr.message}` },
          { status: 400 }
        );
      }
    }

    const { error: delPartnerErr } = await admin.from("partners").delete().eq("id", partnerId);
    if (delPartnerErr) {
      return NextResponse.json({ error: delPartnerErr.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, deletedId: partnerId, name: partner.name });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
