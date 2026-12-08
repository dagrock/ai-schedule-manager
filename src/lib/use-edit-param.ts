"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Reads "?edit=<id>" so other screens can link straight to an item's edit form
 * (e.g. the Readiness card on the Schedule page). `clear` removes the param from the URL.
 */
export function useEditParam(): { editId: string | null; clear: () => void } {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const editId = params.get("edit");
  return { editId, clear: () => editId && router.replace(pathname, { scroll: false }) };
}
