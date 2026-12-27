export function capture(href:string,referrer:string) {
  const page=new URL(href);
  const get=(key:string,n:number)=>(page.searchParams.get("utm_"+key)||"").trim().slice(0,n);
  const ref=referrer ? new URL(referrer) : null;
  const domain=ref && /^https?:$/.test(ref.protocol) && ref.hostname!==page.hostname ? ref.hostname : "";
  return {source:(get("source",100)||domain.slice(0,100)).toLowerCase(),
    medium:get("medium",100),campaign:get("campaign",150)};
}

export function parseEntry(raw?:string) {
  try {
    const v=JSON.parse(decodeURIComponent(raw || ""));
    if (typeof v?.source!=="string" || !v.source.trim() ||
        typeof v.medium!=="string" || typeof v.campaign!=="string") return {};
    return {online_origin:{source:v.source.trim().toLowerCase().slice(0,100),
      medium:v.medium.slice(0,100),campaign:v.campaign.slice(0,150)}};
  } catch { return {}; }
}
