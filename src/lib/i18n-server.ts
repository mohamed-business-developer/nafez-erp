import { cookies } from "next/headers";
import { LANG_COOKIE_NAME, type Lang } from "./i18n";

export async function getLang(): Promise<Lang> {
  const store = await cookies();
  const raw = store.get(LANG_COOKIE_NAME)?.value;
  return raw === "en" ? "en" : "ar";
}
