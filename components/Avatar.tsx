"use client";

import { useEffect, useState } from "react";

interface AvatarProps {
  src?: string | null;
  name: string;
  className?: string;
  loading?: "lazy" | "eager";
}

/**
 * GitHub avatar with an always-present local monogram underneath. The image
 * fades in on top when it loads, so a slow / blocked CDN never leaves an empty ring.
 */
export function Avatar({ src, name, className = "", loading = "lazy" }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <span className={`avatar-fallback ${className}`} aria-hidden="true">
      <span className="avatar-initial">{(name.trim()[0] ?? "?").toUpperCase()}</span>
      {src && !failed && (
        <img
          className="avatar-photo"
          src={src}
          alt=""
          loading={loading}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
