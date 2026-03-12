import { NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";
import { getAppUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

type SeedEntry = {
  category_id: string;
  sub_id?: string | null;
  label?: string | null;
  bullets: string[];
  disclaimer_md?: string | null;
  sort_order?: number;
};

interface ImportRequestBody {
  apply?: boolean;
}

export async function POST(request: Request) {
  const appUser = await getAppUser();
  if (!appUser || appUser.profile.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  let body: ImportRequestBody = {};
  try {
    body = await request.json();
  } catch {
    // ignore
  }
  const apply = Boolean(body.apply);

  const jsonPath = path.join(
    process.cwd(),
    "supabase",
    "scripts",
    "intervention-library-seed.json"
  );
  const raw = await fs.readFile(jsonPath, "utf8");
  const seed: SeedEntry[] = JSON.parse(raw);
  if (!Array.isArray(seed)) {
    return NextResponse.json({ error: "Invalid seed format" }, { status: 500 });
  }

  const supabase = await createClient();

  const { data: subcategories } = await supabase
    .from("intervention_subcategories")
    .select("id, category_id, sub_id");
  const subByCategorySub = new Map<string, string>();
  for (const s of subcategories ?? []) {
    subByCategorySub.set(`${s.category_id}:${s.sub_id}`, s.id);
  }

  const { data: existing } = await supabase
    .from("interventions")
    .select("category_id, subcategory_id")
    .is("partner_id", null);
  const existingKeys = new Set<string>();
  for (const row of existing ?? []) {
    const sub = row.subcategory_id ?? "";
    existingKeys.add(`${row.category_id}:${sub}`);
  }

  type ToCreate = {
    category_id: string;
    subcategory_id: string | null;
    label: string | null;
    bullets: string[];
    disclaimer_md: string | null;
    sort_order: number;
    category_label?: string;
    subcategory_label?: string;
  };
  const toCreate: ToCreate[] = [];

  const { data: categories } = await supabase
    .from("intervention_categories")
    .select("id, label");
  const categoryLabelById = new Map<string, string>();
  for (const c of categories ?? []) {
    categoryLabelById.set(c.id, c.label);
  }
  const { data: subcategoriesWithLabel } = await supabase
    .from("intervention_subcategories")
    .select("id, category_id, sub_id, label");
  const subcategoryLabelByKey = new Map<string, string>();
  for (const s of subcategoriesWithLabel ?? []) {
    subcategoryLabelByKey.set(`${s.category_id}:${s.sub_id}`, s.label);
  }

  for (const entry of seed) {
    const subId = entry.sub_id ?? null;
    const key = subId
      ? `${entry.category_id}:${subId}`
      : `${entry.category_id}:`;
    const subcategoryId = subId
      ? subByCategorySub.get(`${entry.category_id}:${subId}`) ?? null
      : null;
    const existingKey = `${entry.category_id}:${subcategoryId ?? ""}`;
    if (existingKeys.has(existingKey)) continue;

    const categoryLabel = categoryLabelById.get(entry.category_id) ?? entry.category_id;
    const subcategoryLabel = subId
      ? subcategoryLabelByKey.get(`${entry.category_id}:${subId}`) ?? subId
      : undefined;

    toCreate.push({
      category_id: entry.category_id,
      subcategory_id: subcategoryId,
      label: entry.label ?? null,
      bullets: Array.isArray(entry.bullets) ? entry.bullets.filter((x) => typeof x === "string") : [],
      disclaimer_md: entry.disclaimer_md ?? null,
      sort_order: typeof entry.sort_order === "number" ? entry.sort_order : 0,
      category_label: categoryLabel,
      subcategory_label: subcategoryLabel,
    });
  }

  if (!apply) {
    return NextResponse.json({
      interventionsToCreate: toCreate.map((t) => ({
        category_id: t.category_id,
        category_label: t.category_label,
        subcategory_label: t.subcategory_label,
        bullet_count: t.bullets.length,
        label: t.label,
      })),
      totalExisting: existing?.length ?? 0,
    });
  }

  if (toCreate.length === 0) {
    return NextResponse.json({
      created: 0,
      message: "No new interventions to import; all seed items already exist.",
    });
  }

  // Determine next sort_order for global interventions and assign incrementally
  const { data: existingForSort } = await supabase
    .from("interventions")
    .select("sort_order")
    .is("partner_id", null);
  let maxSort = 0;
  for (const row of existingForSort ?? []) {
    if (typeof row.sort_order === "number" && row.sort_order > maxSort) {
      maxSort = row.sort_order;
    }
  }

  const rows = toCreate.map((t, idx) => ({
    partner_id: null,
    category_id: t.category_id,
    subcategory_id: t.subcategory_id,
    label: t.label,
    bullets: t.bullets,
    disclaimer_md: t.disclaimer_md,
    is_active: true,
    sort_order: maxSort + idx + 1,
  }));

  const { error: insertError } = await supabase.from("interventions").insert(rows);
  if (insertError) {
    return NextResponse.json(
      { error: insertError.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    created: rows.length,
  });
}
