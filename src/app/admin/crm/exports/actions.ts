"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { canWrite, getSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { amount, currencies, stages } from "./model";

const money = z.string().transform(v => amount(v)).pipe(z.number().finite().nonnegative());
const schema = z.object({
  deal_id: z.string().uuid(),
  revision: z.union([z.literal(""), z.string().uuid()]),
  destination: z.string().trim().min(1).max(120),
  product: z.string().trim().min(1).max(200),
  stage: z.string().refine(v => Object.hasOwn(stages, v)),
  currency: z.string().refine(v => currencies.includes(v)),
  kg: z.string().transform(v => amount(v,true)).pipe(z.number().finite().positive()),
  total: money, paid: money,
  terms: z.string().trim().max(180),
  tracking: z.string().trim().max(180),
  notes: z.string().trim().max(2000),
  follow_up: z.union([z.literal(""), z.string().date()]).transform(v => v || null)
}).refine(v => v.paid <= v.total);

const path = "/admin/crm/exports";
export async function saveCase(form: FormData) {
  const session = getSession();
  if (!session || !canWrite(session)) redirect("/admin/login");
  const db = getSupabaseAdmin();
  if (!db) redirect(path + "?msg=db");
  const result = schema.safeParse(Object.fromEntries(form));
  if (!result.success) redirect(path + "?msg=invalid");
  const { revision, ...values } = result.data;
  const payload = { ...values, updated_by: session.email, updated_at: new Date().toISOString(),
    revision: crypto.randomUUID() };
  const table = db.from("export_cases");
  const query = revision
    ? table.update(payload).eq("deal_id", values.deal_id).eq("revision", revision)
    : table.insert(payload);
  const { data, error } = await query.select("deal_id").maybeSingle();
  if (error && error.code !== "23505") redirect(path + "?msg=db");
  redirect(path + (data ? "?msg=saved" : "?msg=conflict"));
}
