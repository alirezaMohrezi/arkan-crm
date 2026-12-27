export const channels = {website:"سایت",social:"شبکه‌های اجتماعی",marketplace:"مارکت‌پلیس"};
export const statuses = {pending:"در انتظار پرداخت",paid:"پرداخت‌شده",completed:"تکمیل‌شده",cancelled:"لغوشده",refunded:"بازگشت وجه"};
export type Customer = {id:string; full_name:string; email:string|null; phone:string|null; source:string};
export type Order = Origin & {
  id:string; contact_id:string; channel:keyof typeof channels; reference:string;
  ordered_on:string; status:keyof typeof statuses; amount_toman:number; products:string; revision:string;
};
export function today() {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(new Date());
}
export function profiles(contacts:Customer[], orders:Order[], day:string, origins:Origin[]=[]) {
  const known = new Set(origins.map(o=>o.contact_id));
  const groups = new Map<string, Order[]>();
  for (const order of orders) {
    const list = groups.get(order.contact_id) ?? [];
    list.push(order);
    groups.set(order.contact_id,list);
  }
  return contacts.filter(c=>c.source==="website" || known.has(c.id) || groups.has(c.id)).map(customer=>{
    const history = (groups.get(customer.id) ?? []).sort((a,b)=>b.ordered_on.localeCompare(a.ordered_on));
    const purchases = history.filter(o=>o.status==="paid" || o.status==="completed");
    const last = purchases[0]?.ordered_on;
    const days = last ? (Date.parse(day)-Date.parse(last))/86400000 : null;
    return {customer,history,last,days,count:purchases.length,
      total:purchases.reduce((sum,o)=>sum+Number(o.amount_toman),0)};
  }).sort((a,b)=>(b.last ?? "").localeCompare(a.last ?? ""));
}

export type Origin = {contact_id:string;source:string;medium:string;campaign:string};
export function breakdown(rows:ReturnType<typeof profiles>, origins:Origin[]) {
  const first = new Map(origins.map(o=>[o.contact_id,o.source]));
  const report = new Map<string,{contacts:number;buyers:number;orders:number;revenue:number}>();
  function bucket(key:string) {
    const name = key.trim().toLowerCase() || "نامشخص";
    if (!report.has(name)) report.set(name,{contacts:0,buyers:0,orders:0,revenue:0});
    return report.get(name)!;
  }
  for (const row of rows) {
    const origin=bucket(first.get(row.customer.id) || "");
    origin.contacts++;
    if (row.count) origin.buyers++;
    for (const order of row.history) {
      if (order.status!=="paid" && order.status!=="completed") continue;
      const item=bucket(order.source || "");
      item.orders++;
      item.revenue+=Number(order.amount_toman);
    }
  }
  return [...report.entries()].sort((a,b)=>b[1].revenue-a[1].revenue);
}
