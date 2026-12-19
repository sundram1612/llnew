import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";

const globalForBootstrap = globalThis as unknown as {
  __studyspotBootstrapped?: boolean;
};

/**
 * Idempotently initializes a brand-new empty production database with:
 * - Default seat visibility settings (45 Boys, 45 Girls)
 * - Demo Admin & Student accounts
 * - Ground Floor Location + Boys & Girls Compartments + 100 Seats (B-01..50, G-01..50)
 *
 * Safe to call on every cold start; exits immediately once initialized.
 */

export async function ensureLibraryBootstrapped(): Promise<void> {
  if (globalForBootstrap.__studyspotBootstrapped) return;

  try {
    const locationCount = await prisma.location.count();
    if (locationCount > 0) {
      globalForBootstrap.__studyspotBootstrapped = true;
      return;
    }

    // 1. Default seat visibility settings
    await prisma.appSetting.createMany({
      data: [
        { key: "visible_seats_boys", value: "45" },
        { key: "visible_seats_girls", value: "45" },
      ],
      skipDuplicates: true,
    });

    // 2. Demo Admin & Student accounts (only if no users exist)
    const userCount = await prisma.user.count();
    if (userCount === 0) {
      const [adminHash, studentHash] = await Promise.all([
        bcrypt.hash("admin123", 10),
        bcrypt.hash("student123", 10),
      ]);

      await prisma.user.createMany({
        data: [
          {
            email: "admin@studyspot.internal",
            fullName: "Library Administrator",
            passwordHash: adminHash,
            role: "ADMIN",
            status: "ACTIVE",
          },
          {
            email: "student@studyspot.internal",
            fullName: "Alex Sharma",
            studentId: "STU-2026-01",
            phone: "+91 9876543210",
            passwordHash: studentHash,
            role: "STUDENT",
            status: "ACTIVE",
          },
        ],
        skipDuplicates: true,
      });
    }

    // 3. Ground Floor Location + Boys & Girls Compartments
    const location = await prisma.location.create({
      data: {
        name: "Main 24/7 Library",
        address: "Ground Floor Facility",
        timezone: "Asia/Kolkata",
        isActive: true,
      },
    });

    const [boysZone, girlsZone] = await Promise.all([
      prisma.zone.create({
        data: {
          locationId: location.id,
          name: "Boys Compartment",
          floor: "Ground Floor",
          description: "Dedicated study section for boys with continuous 24/7 access.",
          sortOrder: 1,
        },
      }),
      prisma.zone.create({
        data: {
          locationId: location.id,
          name: "Girls Compartment",
          floor: "Ground Floor",
          description: "Dedicated study section for girls with continuous 24/7 access.",
          sortOrder: 2,
        },
      }),
    ]);

    // 4. 50 Boys seats (B-01..B-50) + 50 Girls seats (G-01..G-50)
    const seatData = [
      ...Array.from({ length: 50 }, (_, idx) => {
        const num = idx + 1;
        return {
          locationId: location.id,
          zoneId: boysZone.id,
          code: `B-${num.toString().padStart(2, "0")}`,
          type: "SEAT",
          capacity: 1,
          seatNumber: num,
          status: "ACTIVE",
        };
      }),
      ...Array.from({ length: 50 }, (_, idx) => {
        const num = idx + 1;
        return {
          locationId: location.id,
          zoneId: girlsZone.id,
          code: `G-${num.toString().padStart(2, "0")}`,
          type: "SEAT",
          capacity: 1,
          seatNumber: num,
          status: "ACTIVE",
        };
      }),
    ];

    await prisma.resource.createMany({ data: seatData, skipDuplicates: true });

    globalForBootstrap.__studyspotBootstrapped = true;
  } catch (err) {
    console.error("Bootstrap check skipped/failed:", err);
  }
}
