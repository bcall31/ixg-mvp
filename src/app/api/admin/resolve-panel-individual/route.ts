import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { inviteAuthRedirectUrl } from "@/lib/auth/inviteRedirect";
import { getAppUser } from "@/lib/data";
import { parseDistributionMode, type DistributionMode } from "@/lib/distributionMode";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminIndividualNamesMatch } from "@/lib/adminIndividualNameMatch";
import { ensureUnifiedInflammationSubjectForIndividual } from "@/lib/unifiedInflammation";

function randomUserPassword(): string {
  return randomBytes(32).toString("base64url");
}

/**
 * POST /api/admin/resolve-panel-individual
 * Used after PDF parse: resolve existing patient under a partner or create one.
 * Body: { partner_id, name, email, allow_create: boolean, distribution_mode?: DistributionMode }
 *
 * When `distribution_mode` is `provider_only` and a new user is created, uses Admin `createUser`
 * (no Supabase invite email). Other modes use `inviteUserByEmail` as before.
 */
export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: {
    partner_id?: string;
    name?: string;
    email?: string;
    allow_create?: boolean;
    distribution_mode?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const partner_id = typeof body.partner_id === "string" ? body.partner_id.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const allow_create = body.allow_create === true;

  const distributionMode: DistributionMode = parseDistributionMode(body.distribution_mode);

  if (!partner_id || !name || !email) {
    return NextResponse.json(
      { error: "partner_id, name, and email are required." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();

    const { data: partner, error: partnerErr } = await admin
      .from("partners")
      .select("id")
      .eq("id", partner_id)
      .maybeSingle();
    if (partnerErr || !partner) {
      return NextResponse.json({ error: "Provider organization not found." }, { status: 400 });
    }

    const {
      data: { users },
      error: listError,
    } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (listError) {
      return NextResponse.json({ error: "Could not look up users." }, { status: 500 });
    }

    const authUser = users?.find((u) => u.email?.toLowerCase() === email) ?? null;

    if (authUser?.id) {
      const { data: profile } = await admin
        .from("profiles")
        .select("full_name, role, partner_id")
        .eq("id", authUser.id)
        .maybeSingle();

      if (!profile) {
        return NextResponse.json(
          { error: "Account exists but has no profile. Fix in Supabase before continuing." },
          { status: 400 }
        );
      }

      if (profile.role !== "patient") {
        return NextResponse.json(
          { error: "This email belongs to a non-patient account." },
          { status: 400 }
        );
      }

      if (profile.partner_id === partner_id) {
        const profileName = (profile.full_name ?? "").trim();
        if (!adminIndividualNamesMatch(profileName, name)) {
          return NextResponse.json(
            { error: "Name does not match the individual for this email under this provider." },
            { status: 400 }
          );
        }

        return NextResponse.json({
          ok: true,
          user_id: authUser.id,
          created: false,
        });
      }

      if (profile.partner_id == null) {
        const profileName = (profile.full_name ?? "").trim();
        if (profileName && !adminIndividualNamesMatch(profileName, name)) {
          return NextResponse.json(
            { error: "Name does not match the individual for this email." },
            { status: 400 }
          );
        }

        const nextFullName = profileName ? profile.full_name : name;
        const { error: linkErr } = await admin
          .from("profiles")
          .update({
            partner_id,
            full_name: nextFullName,
          })
          .eq("id", authUser.id);
        if (linkErr) {
          return NextResponse.json(
            { error: "Could not link this account to the provider: " + linkErr.message },
            { status: 500 }
          );
        }

        void ensureUnifiedInflammationSubjectForIndividual(authUser.id, partner_id).then((r) => {
          if (!r.ok && r.error) {
            console.warn("[resolve-panel-individual] unified subject after link:", r.error);
          }
        });

        return NextResponse.json({
          ok: true,
          user_id: authUser.id,
          created: false,
          linked_to_provider: true,
        });
      }

      return NextResponse.json(
        { error: "This email is registered under a different provider organization." },
        { status: 400 }
      );
    }

    if (!allow_create) {
      return NextResponse.json(
        { error: "No user found with this email. Use PDF upload flow or create the patient first." },
        { status: 400 }
      );
    }

    if (distributionMode === "provider_only") {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password: randomUserPassword(),
        email_confirm: false,
        user_metadata: {
          full_name: name,
          role: "patient",
        },
      });
      if (createError) {
        return NextResponse.json({ error: createError.message }, { status: 400 });
      }
      if (!created?.user) {
        return NextResponse.json({ error: "Could not create user account." }, { status: 500 });
      }

      const { error: profileError } = await admin.from("profiles").insert({
        id: created.user.id,
        role: "patient",
        partner_id,
        full_name: name,
      });
      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id);
        return NextResponse.json(
          { error: "User created but profile failed: " + profileError.message },
          { status: 500 }
        );
      }

      void ensureUnifiedInflammationSubjectForIndividual(created.user.id, partner_id).then((r) => {
        if (!r.ok && r.error) {
          console.warn("[resolve-panel-individual] unified subject (provider_only create):", r.error);
        }
      });

      return NextResponse.json({
        ok: true,
        user_id: created.user.id,
        created: true,
        created_without_invite: true,
      });
    }

    const redirectTo = inviteAuthRedirectUrl(request);
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: {
        full_name: name,
        role: "patient",
      },
      redirectTo,
    });
    if (inviteError) {
      return NextResponse.json({ error: inviteError.message }, { status: 400 });
    }
    if (!invited?.user) {
      return NextResponse.json({ error: "Invitation failed" }, { status: 500 });
    }

    const { error: profileError } = await admin.from("profiles").insert({
      id: invited.user.id,
      role: "patient",
      partner_id,
      full_name: name,
    });
    if (profileError) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return NextResponse.json(
        { error: "Invite sent but profile failed: " + profileError.message },
        { status: 500 }
      );
    }

    void ensureUnifiedInflammationSubjectForIndividual(invited.user.id, partner_id).then((r) => {
      if (!r.ok && r.error) {
        console.warn("[resolve-panel-patient] unified subject:", r.error);
      }
    });

    return NextResponse.json({
      ok: true,
      user_id: invited.user.id,
      created: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
