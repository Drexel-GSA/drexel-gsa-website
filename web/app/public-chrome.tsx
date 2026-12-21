"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Public-only navigation, footer and help widget. The board portal owns its own navigation. */
export function PublicChrome({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === "/portal" || path.startsWith("/portal/")) return null;
  return <>{children}</>;
}
