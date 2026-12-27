import Link from "next/link";
import { redirect } from "next/navigation";
import { canWrite, getSession } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import AdminShell from "@/components/admin/AdminShell";
import { stages, currencies, summary, type Case } from "./model";
import { saveCase } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = {title: "مدیریت صادرات", robots: {index:false, follow:false}};
type Deal = {id:string; title:string; contact:{full_name:string} | null};
const path = "/admin/crm/exports";
const messages: Record<string,string> = {
  saved:"پرونده ذخیره شد.", invalid:"اطلاعات نامعتبر است. مبلغ دریافتی نباید بیشتر از کل باشد.",
  conflict:"پرونده تغییر کرده است. نسخه جدید را بررسی کنید.",
  db:"ذخیره انجام نشد. اتصال و نصب جدول صادرات را بررسی کنید."
};
const field = "block w-full rounded-lg border bg-white p-2 text-gray-900";
const button = "inline-block rounded-lg bg-slate-900 px-4 py-3 text-white";
const card = "rounded-xl border bg-white p-4 text-gray-900 space-y-3";
const fmt = (n:number) => n.toLocaleString("fa-IR");

async function readAll<T>(table:string, select:string, key:string):Promise<T[] | null> {
  const db = getSupabaseAdmin();
  if (!db) return null;
  const rows:T[] = [];
  for (;;) {
    const {data,error} = await db.from(table).select(select).order(key)
      .range(rows.length, rows.length + 499);
    if (error || !data) return null;
    rows.push(...(data as unknown as T[]));
    if (data.length < 500) return rows;
  }
}

export default async function Exports({searchParams:q}:{searchParams:Record<string,string|undefined>}) {
  const session = getSession();
  if (!session) redirect("/admin/login");
  const [rows,deals] = await Promise.all([
    readAll<Case>("export_cases","*","deal_id"),
    readAll<Deal>("deals","id,title,contact:contacts(full_name)","id")
  ]);
  if (!rows || !deals) return <AdminShell active="exports" role={session.role}>
    <p role="alert">دریافت اطلاعات ممکن نشد. اتصال و اجرای supabase/exports.sql را بررسی کنید.</p>
  </AdminShell>;
  const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(new Date());
  const {overdue,balances} = summary(rows,today);
  const names = new Map(deals.map(d => [d.id, d.title + " · " + (d.contact?.full_name ?? "—")]));
  const used = new Set(rows.map(r=>r.deal_id));
  const current = rows.find(r => r.deal_id === q.edit);
  const writable = canWrite(session);
  const available = deals.filter(d => current ? d.id === current.deal_id : !used.has(d.id));
  const search = String(q.search ?? "").trim().toLowerCase();
  const visible = rows.filter(r => (!q.stage || q.stage === r.stage) &&
    [r.destination,r.product,names.get(r.deal_id),r.tracking].join(" ").toLowerCase().includes(search))
    .sort((a,b)=>(a.follow_up || "9999").localeCompare(b.follow_up || "9999"));
  return <AdminShell active="exports" role={session.role}>
    <main dir="rtl" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">مدیریت صادرات</h1>
        {writable && <Link className={button} href={path+"?edit=new"}>ثبت پرونده</Link>}
      </div>
      {q.msg && Object.hasOwn(messages,q.msg) && <p role="status">{messages[q.msg]}</p>}
      <section className={card}>
        <p>کل پرونده‌ها {fmt(rows.length)} · پیگیری عقب‌افتاده {fmt(overdue)}</p>
        <p>مانده سفارش‌های تأییدشده، حمل‌شده و تحویل‌شده</p>
        <div className="flex flex-wrap gap-5">{Array.from(balances,([currency,cents]) =>
          <strong key={currency} dir="ltr">{fmt(cents/100)} {currency}</strong>)}{!balances.size && "—"}</div>
      </section>
      {writable && (current || q.edit === "new") && <section className={card}>
        <h2 className="font-bold">{current ? "ویرایش پرونده" : "پرونده جدید"}</h2>
        {!available.length ? <Link className="underline" href="/admin/crm/deals">ابتدا یک معامله جدید بسازید</Link> :
        <form key={current?.revision ?? "new"} action={saveCase} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="revision" value={current?.revision ?? ""}/>
          <label>معامله و خریدار<select className={field} name="deal_id" required defaultValue={current?.deal_id ?? ""}>
            <option value="" disabled>انتخاب کنید</option>
            {available.map(d=><option key={d.id} value={d.id}>{names.get(d.id)}</option>)}
          </select></label>
          <label>مرحله صادرات<select className={field} name="stage" defaultValue={current?.stage}>
            {Object.entries(stages).map(([k,v])=><option value={k} key={k}>{v}</option>)}
          </select></label>
          <label>کشور مقصد<input className={field} name="destination" required maxLength={120} defaultValue={current?.destination}/></label>
          <label>محصول و گرید<input className={field} name="product" required maxLength={200} defaultValue={current?.product}/></label>
          <label>وزن (کیلوگرم)<input className={field} name="kg" type="number" required min=".001" max="999999999.999" step=".001" defaultValue={current?.kg}/></label>
          <label>ارز<select className={field} name="currency" defaultValue={current?.currency}>
            {currencies.map(c=><option key={c}>{c}</option>)}
          </select></label>
          {(["total","paid"] as const).map(k=><label key={k}>{k==="total"?"مبلغ کل":"مبلغ دریافتی"}
            <input className={field} type="number" name={k} required min="0" max="999999999999.99" step=".01" defaultValue={current?.[k] ?? 0}/></label>)}
          <label>شرایط و محل تحویل<input className={field} name="terms" maxLength={180} defaultValue={current?.terms ?? ""}/></label>
          <label>شماره بارنامه یا رهگیری<input className={field} name="tracking" maxLength={180} defaultValue={current?.tracking ?? ""}/></label>
          <label>پیگیری بعدی (میلادی)<input className={field} type="date" name="follow_up" defaultValue={current?.follow_up ?? ""}/></label>
          <label>یادداشت و اقدام بعدی<textarea className={field} name="notes" maxLength={2000} defaultValue={current?.notes ?? ""}/></label>
          <div><button className={button}>ذخیره</button> <Link href={path}>انصراف</Link></div>
        </form>}
      </section>}
      <form action={path} className="flex flex-wrap gap-3">
        <input aria-label="جست‌وجو" className={field+" sm:w-auto"} name="search" placeholder="مشتری، کشور، محصول یا رهگیری" defaultValue={q.search}/>
        <select className={field+" sm:w-auto"} aria-label="مرحله" name="stage" defaultValue={q.stage}>
          <option value="">همه مراحل</option>
          {Object.entries(stages).map(([k,v])=><option value={k} key={k}>{v}</option>)}
        </select>
        <button className={button}>جست‌وجو</button>
      </form>
      {!visible.length && <p>پرونده‌ای برای نمایش وجود ندارد.</p>}
      <div className="grid gap-4 lg:grid-cols-2">{visible.map(r=>
        <article key={r.deal_id} className={card+" min-w-0 break-words"}>
          <h2 className="font-bold">{names.get(r.deal_id)} · {stages[r.stage]}</h2>
          <p>{r.destination} · {r.product} · {fmt(r.kg)} کیلوگرم</p>
          <p>{r.currency} · کل {fmt(r.total)} · دریافتی {fmt(r.paid)} · مانده {fmt((Math.round(r.total*100)-Math.round(r.paid*100))/100)}</p>
          <p>تحویل {r.terms || "—"} · رهگیری {r.tracking || "—"}</p>
          {r.follow_up && <p>پیگیری <bdi>{r.follow_up}</bdi> {r.stage !== "lost" && r.follow_up < today && <strong className="text-red-800">عقب‌افتاده</strong>}</p>}
          <p className="whitespace-pre-wrap">{r.notes}</p>
          {writable && <Link className="inline-block py-2 underline" href={path+"?edit="+r.deal_id}>ویرایش پرونده</Link>}
        </article>)}</div>
    </main>
  </AdminShell>;
}
