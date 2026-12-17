/** Advisors: staff and faculty the board works with (functions/api/portal/advisors). */
import { email, str } from "./validate.ts";

/** Reads an advisor from a request. `handles` is a short comma-separated list, such as "Office access, Room bookings". */
export const readAdvisor = (body: Record<string, unknown>, partial = false) => {
  const out: Record<string, string | null> = {};
  const take = (k: string, max: number, required = false) => {
    if (!partial || k in body) out[k] = str(body, k, { max, required: required && !partial });
  };
  take("name", 100, true);
  take("title", 120);
  take("office", 120);
  if (!partial || "email" in body) out.email = email(body, "email");
  take("phone", 30);
  take("handles", 300);
  take("notes", 1000);
  return out;
};
