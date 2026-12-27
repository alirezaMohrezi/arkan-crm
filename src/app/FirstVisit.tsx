"use client";

import { useEffect } from "react";
import { capture } from "./attribution";

export default function FirstVisit() {
  useEffect(()=>{
    try {
      if (location.pathname.startsWith("/admin") || document.cookie.split("; ").some(c=>c.startsWith("arkan_entry="))) return;
      const entry=capture(location.href,document.referrer);
      document.cookie="arkan_entry="+encodeURIComponent(JSON.stringify(entry))+
        "; Path=/; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"");
    } catch { /* Browsers may disable cookies. */ }
  },[]);
  return null;
}
