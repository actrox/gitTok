"use client";

import { useEffect, useState } from "react";
import type { Repo } from "@/lib/types";
import { previewBlob } from "@/lib/preview";

/** 预读当前和后两张，快速划过时先取消计时。图片太小或读取失败时保留原渐变。 */
export function ProjectPreview({ repo, distance }: { repo: Repo; distance: number }) {
  const [src, setSrc] = useState("");
  const [offset, setOffset] = useState(0);
  const [next, setNext] = useState(0);
  const nearby = distance >= -1 && distance <= 2;
  useEffect(() => {
    if (!nearby || offset >= 4) return;
    let cancelled = false;
    let objectUrl = "";
    const timer = window.setTimeout(async () => {
      try {
        const result = await previewBlob(repo, offset);
        if (!result || cancelled) return;
        objectUrl = URL.createObjectURL(result.image);
        setNext(result.next);
        setSrc(objectUrl);
      } catch { /* 无网络、无 README 或禁用缓存时使用默认背景 */ }
    }, 300 + 500 * Math.max(0, distance));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setSrc("");
    };
  }, [repo, nearby, offset]);

  return <div className="preview-space">
    {src && <img src={src} draggable={false} alt={repo.name + " 项目预览"}
      onLoad={({ currentTarget: img }) => {
        if (img.naturalWidth < 220 || img.naturalHeight < 125) setOffset(next);
      }}
      onError={() => setOffset(next)} />}
  </div>;
}
