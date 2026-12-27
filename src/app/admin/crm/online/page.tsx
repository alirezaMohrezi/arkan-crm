import Link from "next/link";
import { redirect } from "next/navigation";
import AdminShell from "@/components/admin/AdminShell";
import { getSession, canWrite } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import { saveOrder, recordOrigin } from "./actions";
import { channels, statuses, today, profiles, breakdown, type Customer, type Order, type Origin } from "./model";

export const dynamic="force-dynamic";
export const metadata={title:"مشتریان آنلاین",robots:{index:false,follow:false}};
const path="/admin/crm/online";
const field="block w-full rounded-lg border p-2 bg-white text-gray-900";
const card="space-y-4 rounded-xl border bg-white p-4 text-gray-900 min-w-0 break-words";
const btn="inline-block rounded-lg bg-slate-900 px-4 py-3 text-white";
const fmt=(n:number)=>n.toLocaleString("fa-IR");
const messages:Record<string,string>={
  invalid:"مقادیر فرم را بررسی کنید.",failed:"ذخیره انجام نشد. اتصال و جدول‌ها را بررسی کنید.",
  duplicate:"این شماره سفارش در همین کانال ثبت شده است.",conflict:"اطلاعات تغییر کرده است. نسخه تازه را بررسی کنید.",saved:"ذخیره شد."
};
async function read<T>(table:string,columns:string,key="id"):Promise<T[]|null>{
  const db=getSupabaseAdmin();
  if (!db) return null;
  const rows:T[]=[];
  for (;;) {
    const {data,error}=await db.from(table).select(columns).order(key).range(rows.length,rows.length+499);
    if (error || !data) return null;
    if (!data.length) return rows;
    rows.push(...(data as unknown as T[]));
  }
}
function Tags({value,first=false}:{value?:Origin;first?:boolean}){
  return <>
    <label>منبع (utm_source)<input className={field} name="source" required={first} maxLength={100} placeholder="google, instagram, sms" defaultValue={value?.source}/></label>
    <label>رسانه (utm_medium)<input className={field} name="medium" maxLength={100} placeholder="organic, cpc" defaultValue={value?.medium}/></label>
    <label>کمپین (utm_campaign)<input className={field} name="campaign" maxLength={150} defaultValue={value?.campaign}/></label>
  </>;
}
function label(o?:Origin){
  return [o?.source || "نامشخص",o?.medium,o?.campaign].filter(Boolean).join(" · ");
}
export default async function Online({searchParams:q}:{searchParams:Record<string,string|undefined>}){
  const session=getSession();
  if (!session) redirect("/admin/login");
  const write=canWrite(session);
  const [contacts,orders,origins]=await Promise.all([
    read<Customer>("contacts","id,full_name,phone,email,source"),
    read<Order>("online_orders","*"),
    read<Origin>("online_origins","contact_id,source,medium,campaign","contact_id")
  ]);
  if (!contacts || !orders || !origins) return <AdminShell active="online" role={session.role}>
    <p role="alert">اتصال و اجرای فایل supabase/online.sql را بررسی کنید.</p>
  </AdminShell>;
  const day=today();
  const rows=profiles(contacts,orders,day,origins);
  const stats=breakdown(rows,origins);
  const first=new Map(origins.map(o=>[o.contact_id,o]));
  const person=contacts.find(c=>c.id===q.customer);
  const profile=rows.find(r=>r.customer.id===person?.id);
  const origin=person && first.get(person.id);
  const edit=profile?.history.find(o=>o.id===q.edit);
  const term=String(q.search || "").trim().toLowerCase();
  const visible=rows.filter(({customer:c,history})=>{
    const source=first.get(c.id);
    return (!q.origin || (source?.source || "نامشخص")===q.origin) &&
      (!q.order || history.some(o=>(o.source || "نامشخص")===q.order)) &&
      [c.full_name,c.phone,c.email,label(source),...history.map(o=>[o.reference,o.products,label(o)].join(" "))].join(" ").toLowerCase().includes(term);
  });
  return <AdminShell active="online" role={session.role}>
    <main dir="rtl" className="space-y-5">
      <div className="flex flex-wrap justify-between gap-3">
        <h1 className="text-2xl font-bold">مشتریان آنلاین</h1>
        {write && <Link className={btn} href={path+"?add=1"}>افزودن از مخاطبان</Link>}
      </div>
      {q.msg && Object.hasOwn(messages,q.msg) && <p role="status">{messages[q.msg]}</p>}
      {write && q.add && <form action={path} className={card}>
        <label>مخاطب<select name="customer" required className={field}>
          {contacts.map(c=><option key={c.id} value={c.id}>{c.full_name} · {c.phone || c.email || c.id}</option>)}
        </select></label>
        <button className={btn}>باز کردن پرونده</button> <Link className="underline" href="/admin/crm/contacts">ساخت مخاطب جدید</Link>
      </form>}
      {person && <section className={card}>
        <Link href={path} className="underline">بازگشت به فهرست</Link>
        <h2 className="text-xl font-bold">{person.full_name}</h2>
        <p>{person.phone} · {person.email} · مسیر ثبت در CRM {person.source}</p>
        <p>اولین ورودی {label(origin)}</p>
        {write && !origin && <details>
          <summary className="cursor-pointer py-2">ثبت اولین ورودی</summary>
          <p>این اطلاعات فقط یک بار ثبت می‌شوند. اگر منبع را نمی‌دانید، فرم را خالی بگذارید.</p>
          <form action={recordOrigin} className="grid gap-3 sm:grid-cols-2">
            <input name="contact_id" type="hidden" value={person.id}/>
            <Tags first/><button className={btn}>ثبت منبع جذب</button>
          </form>
        </details>}
        <p>خرید موفق {fmt(profile?.count ?? 0)} · مجموع {fmt(profile?.total ?? 0)} تومان · آخرین خرید {profile?.last || "—"}</p>
        {write && <details key={edit?.revision || person.id} open={!!edit}>
          <summary className="cursor-pointer py-2 font-bold">{edit?"ویرایش سفارش":"ثبت سفارش"}</summary>
          <form action={saveOrder} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="contact_id" value={person.id}/>
            <input type="hidden" name="id" value={edit?.id || ""}/>
            <input type="hidden" name="revision" value={edit?.revision || ""}/>
            <label>کانال فروش<select name="channel" className={field} defaultValue={edit?.channel}>
              {Object.entries(channels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select></label>
            <label>شماره سفارش<input name="reference" required maxLength={100} className={field} defaultValue={edit?.reference}/></label>
            <label>محصولات<input name="products" required maxLength={500} className={field} defaultValue={edit?.products}/></label>
            <label>مبلغ نهایی (تومان)<input name="amount_toman" type="number" min="0" max="999999999999" required className={field} defaultValue={edit?.amount_toman}/></label>
            <label>تاریخ سفارش (میلادی)<input name="ordered_on" type="date" max={day} required className={field} defaultValue={edit?.ordered_on || day}/></label>
            <label>وضعیت<select name="status" className={field} defaultValue={edit?.status}>
              {Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select></label>
            <Tags value={edit}/><button className={btn}>ذخیره سفارش</button>
          </form>
        </details>}
        {profile?.history.map(o=><article key={o.id} className="border-t py-3">
          <strong>{channels[o.channel]} · {o.reference} · {statuses[o.status]}</strong>
          <p>{o.ordered_on} · {o.products} · {fmt(o.amount_toman)} تومان</p>
          <p>ورودی سفارش {label(o)}</p>
          {write && <Link className="inline-block py-2 underline" href={path+"?customer="+person.id+"&edit="+o.id}>ویرایش سفارش</Link>}
        </article>)}
      </section>}
      <section className={card}>
        <h2 className="font-bold">منابع جذب و فروش · کل دوره</h2>
        <p>مخاطب و خریدار براساس اولین ورودی شمرده می‌شوند. تعداد سفارش و فروش مربوط به منبع همان خرید موفق است.</p>
        <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-right">
          <thead><tr>{["منبع","مخاطب","خریدار","سفارش موفق","فروش (تومان)"].map(t=><th className="p-2" key={t}>{t}</th>)}</tr></thead>
          <tbody>{stats.map(([name,s])=><tr className="border-t" key={name}>
            <td className="p-2">{name}</td>{[s.contacts,s.buyers,s.orders,s.revenue].map((n,i)=><td key={i} className="p-2">{fmt(n)}</td>)}
          </tr>)}</tbody>
        </table></div>
        {!stats.length && <p>هنوز ورودی ثبت نشده است.</p>}
      </section>
      <form action={path} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input aria-label="جست‌وجو" name="search" className={field} placeholder="نام، تماس، سفارش یا کمپین" defaultValue={q.search}/>
        {(["origin","order"] as const).map(k=><select key={k} className={field} name={k} aria-label={k==="origin"?"منبع جذب":"منبع سفارش"} defaultValue={q[k]}>
          <option value="">{k==="origin"?"همه منابع جذب":"همه منابع سفارش"}</option>
          {Array.from(new Set((k==="origin"?rows.map(r=>first.get(r.customer.id)?.source):orders.map(o=>o.source)).map(v=>v||"نامشخص"))).map(v=><option key={v}>{v}</option>)}
        </select>)}
        <button className={btn}>اعمال فیلتر</button>
      </form>
      <p>{fmt(visible.length)} مخاطب · <Link className="underline" href={path}>حذف فیلترها</Link></p>
      <div className="grid gap-4 lg:grid-cols-2">{visible.map(({customer:c,count,total,days})=>
        <Link key={c.id} href={path+"?customer="+c.id} className={card}>
          <strong>{c.full_name}</strong> · {c.phone || c.email}
          <p>اولین ورودی {label(first.get(c.id))}</p>
          <p>{fmt(count)} خرید · {fmt(total)} تومان · {days===null?"بدون خرید موفق":fmt(days)+" روز از آخرین خرید"}</p>
        </Link>)}</div>
    </main>
  </AdminShell>;
}
