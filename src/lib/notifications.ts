import { prisma } from "./prisma";
import type { UserRole } from "./constants";

export async function notifyUser(
  userId: string,
  input: {
    title: string;
    titleAr: string;
    body: string;
    href?: string;
    category?: string;
  }
) {
  await prisma.notification.create({
    data: {
      userId,
      title: input.title,
      titleAr: input.titleAr,
      body: input.body,
      href: input.href ?? "/",
      category: input.category ?? "GENERAL",
    },
  });
}

export async function notifyRoles(
  roles: readonly UserRole[],
  input: {
    title: string;
    titleAr: string;
    body: string;
    href?: string;
    category?: string;
    excludeUserId?: string;
  }
) {
  const recipients = await prisma.user.findMany({
    where: {
      active: true,
      role: { in: [...roles] },
      ...(input.excludeUserId ? { id: { not: input.excludeUserId } } : {}),
    },
    select: { id: true },
  });

  if (recipients.length === 0) return;

  await prisma.notification.createMany({
    data: recipients.map((r) => ({
      userId: r.id,
      title: input.title,
      titleAr: input.titleAr,
      body: input.body,
      href: input.href ?? "/",
      category: input.category ?? "GENERAL",
    })),
  });
}
