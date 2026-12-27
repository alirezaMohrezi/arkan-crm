"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession, canWrite } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { channels, statuses, today } from "./model";

const attribution = z.object({
  source:z.string().trim().max(100).transform(v=>v.toLowerCase()),
  medium:z.string().trim().max(100),
  campaign:z.string().trim().max(150)
});
const schema = attribution.extend({
  contact_id:z.string().uuid(),
  revision:z.union([z.literal(""),z.string().uuid()]),
  id:z.union([z.literal(""),z.string().uuid()]),
  channel:z.string().refine(k=>Object.hasOwn(channels,k)),
  reference:z.string().trim().min(1).max(100),
  products:z.string().trim().min(1).max(500),
  amount_toman:z.string().regex(/^\d{1,12}$/).transform(Number),
  ordered_on:z.string().date().refine(d=>d<=today()),
  status:z.string().refine(k=>Object.hasOwn(statuses,k))
}).refine(v=>Boolean(v.id)===Boolean(v.revision));

const path="/admin/crm/online";
export async function saveOrder(form:FormData) {
  const session=getSession();
  if (!session || !canWrite(session)) redirect("/admin/login");
  const result=schema.safeParse(Object.fromEntries(form));
  if (!result.success) redirect(path+"?msg=invalid");
  const db=getSupabaseAdmin();
  if (!db) redirect(path+"?msg=failed");
  const {id,revision,...values}=result.data;
  const payload={...values,updated_by:session.email,updated_at:new Date().toISOString(),revision:crypto.randomUUID()};
  const table=db.from("online_orders");
  const query=id ? table.update(payload).eq("id",id).eq("contact_id",values.contact_id).eq("revision",revision)
    : table.insert(payload);
  const {data,error}=await query.select("id").maybeSingle();
  const msg=error?.code==="23505"?"duplicate":error?"failed":data?"saved":"conflict";
  redirect(path+"?msg="+msg+"&customer="+values.contact_id);
}

export async function recordOrigin(form:FormData) {
  const session=getSession();
  if (!session || !canWrite(session)) redirect("/admin/login");
  const db=getSupabaseAdmin();
  if (!db) redirect(path+"?msg=failed");
  const result=attribution.extend({contact_id:z.string().uuid()})
    .refine(v=>v.source.length>0).safeParse(Object.fromEntries(form));
  if (!result.success) redirect(path+"?msg=invalid");
  const {error}=await db.from("online_origins").insert({...result.data,recorded_by:session.email});
  const msg=error?.code==="23505"?"conflict":error?"failed":"saved";
  redirect(path+"?msg="+msg+"&customer="+result.data.contact_id);
}
