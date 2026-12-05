"use client";

import { useState } from "react";

export function initials(name: string) {
  return name.split(/[\s@.]+/).filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "?";
}

// Profile photo, or the person's initials when there is none or it fails to load.
export function Avatar({ name, image, className }: { name: string; image?: string | null; className: string }) {
  const [broken, setBroken] = useState(false);
  if (image && !broken) {
    // Google photos refuse requests that send a referrer.
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt="" className={`${className} is-photo`} onError={() => setBroken(true)} referrerPolicy="no-referrer" src={image} />;
  }
  return <span aria-hidden="true" className={className}>{initials(name)}</span>;
}
