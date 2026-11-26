import { prisma } from "@/lib/db";

/**
 * Generates the next sequential Student ID in the format STU-YYYY-NN
 * (e.g. STU-2026-01, STU-2026-02, STU-2026-03 -> STU-2026-04).
 */
export async function getNextStudentId(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `STU-${year}-`;

  const users = await prisma.user.findMany({
    where: {
      studentId: {
        startsWith: prefix,
        mode: "insensitive",
      },
    },
    select: {
      studentId: true,
    },
  });

  let maxNum = 0;
  const pattern = new RegExp(`^STU-${year}-(\\d+)$`, "i");

  for (const u of users) {
    if (!u.studentId) continue;
    const match = u.studentId.trim().match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }

  const nextNum = maxNum + 1;
  return `${prefix}${nextNum.toString().padStart(2, "0")}`;
}
