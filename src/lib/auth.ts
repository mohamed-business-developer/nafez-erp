import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import type { SessionViewer } from "./rbac";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "./session-token";

export { SESSION_COOKIE_NAME, signSessionToken, verifySessionToken };

export const getSessionUser = cache(async (): Promise<SessionViewer | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const verified = await verifySessionToken(token);
  if (!verified) return null;

  const user = await prisma.user.findUnique({
    where: { id: verified.sub },
    select: {
      id: true,
      email: true,
      name: true,
      nameAr: true,
      role: true,
      arm: true,
      ventureId: true,
      active: true,
    },
  });

  if (!user || !user.active) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    nameAr: user.nameAr,
    role: user.role,
    arm: user.arm,
    ventureId: user.ventureId,
  };
});

export async function requireSession(): Promise<SessionViewer> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireActionSession(): Promise<SessionViewer> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error("Unauthorized");
  }
  return user;
}
