"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireActionSession } from "@/lib/auth";

export async function markNotificationReadAction(id: string) {
  const session = await requireActionSession();
  await prisma.notification.updateMany({
    where: { id, userId: session.id },
    data: { read: true },
  });
  revalidatePath("/", "layout");
}

export async function markAllNotificationsReadAction() {
  const session = await requireActionSession();
  await prisma.notification.updateMany({
    where: { userId: session.id, read: false },
    data: { read: true },
  });
  revalidatePath("/", "layout");
}
