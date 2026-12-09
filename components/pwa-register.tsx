"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const goToOfflineDashboard = () => {
      if (!navigator.onLine && window.location.pathname.startsWith("/dashboard")) {
        // A Next.js dashboard is server-rendered and cannot resume its RSC route offline.
        // Switch to the self-contained, precached local dashboard instead.
        window.location.replace("/offline-dashboard.html");
      }
    };

    window.addEventListener("offline", goToOfflineDashboard);
    goToOfflineDashboard();

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(error => {
        console.error("BadCoder service worker registration failed:", error);
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => {
      window.removeEventListener("offline", goToOfflineDashboard);
      window.removeEventListener("load", register);
    };
  }, []);

  return null;
}
