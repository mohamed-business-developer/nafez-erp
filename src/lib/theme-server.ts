import { cookies } from "next/headers";
import { THEME_COOKIE_NAME, type Theme } from "./theme";

export async function getTheme(): Promise<Theme> {
  const store = await cookies();
  const raw = store.get(THEME_COOKIE_NAME)?.value;
  return raw === "dark" ? "dark" : "light";
}
