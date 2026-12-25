"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

// Android 的页面随安装包分发，开发服务器也不应被生产缓存接管。
export function useOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    if (process.env.NODE_ENV === "production" && !Capacitor.isNativePlatform() && "serviceWorker" in navigator) {
      const base = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
      navigator.serviceWorker.register(`${base}/sw.js`).catch(() => {
        // 浏览器拒绝注册时仍允许使用已打开页面中的数据。
      });
    }
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return offline;
}
