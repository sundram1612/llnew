import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting seed with Ground Floor (Boys & Girls Compartments)...");

  // Clear existing data in reverse order of relationships
  await prisma.auditLog.deleteMany();
  await prisma.resourceBlock.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.resource.deleteMany();
  await prisma.zone.deleteMany();
  await prisma.location.deleteMany();
  await prisma.user.deleteMany();
  await prisma.appSetting.deleteMany();

  console.log("🧹 Cleared old data");

  // 1. Create Default Settings for Visible Seats
  await prisma.appSetting.createMany({
    data: [
      { key: "visible_seats_boys", value: "45" },
      { key: "visible_seats_girls", value: "45" },
    ],
  });
  console.log("⚙️ Initialized seat settings: 45 active seats for Boys, 45 active seats for Girls (Total 90)");

  // 2. Create Default Users with bcrypt hashed passwords
  const adminPasswordHash = await bcrypt.hash("admin123", 10);
  const studentPasswordHash = await bcrypt.hash("student123", 10);

  const adminUser = await prisma.user.create({
    data: {
      email: "admin@studyspot.internal",
      fullName: "Library Administrator",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      status: "ACTIVE",
    },
  });

  const studentUser = await prisma.user.create({
    data: {
      email: "student@studyspot.internal",
      fullName: "Alex Sharma",
      studentId: "STU-2026-001",
      phone: "+91 9876543210",
      passwordHash: studentPasswordHash,
      role: "STUDENT",
      status: "ACTIVE",
    },
  });

  console.log(`👤 Created users: Admin (${adminUser.email}), Student (${studentUser.email})`);

  // 3. Create 24/7 Ground Floor Location
  const location = await prisma.location.create({
    data: {
      name: "Main 24/7 Library",
      address: "Ground Floor Facility",
      timezone: "Asia/Kolkata",
      isActive: true,
    },
  });

  // 4. Create Two Ground Floor Compartments: Boys and Girls
  const boysZone = await prisma.zone.create({
    data: {
      locationId: location.id,
      name: "Boys Compartment",
      floor: "Ground Floor",
      description: "Dedicated study section for boys with continuous 24/7 access.",
      sortOrder: 1,
    },
  });

  const girlsZone = await prisma.zone.create({
    data: {
      locationId: location.id,
      name: "Girls Compartment",
      floor: "Ground Floor",
      description: "Dedicated study section for girls with continuous 24/7 access.",
      sortOrder: 2,
    },
  });

  console.log("🏢 Created 2 Ground Floor Compartments: Boys Compartment & Girls Compartment");

  // 5. Create 50 Seats for Boys (B-01 to B-50) and 50 Seats for Girls (G-01 to G-50)
  const resourcesToCreate = [];

  // Boys Seats B-01 to B-50
  for (let i = 1; i <= 50; i++) {
    const code = `B-${i < 10 ? "0" + i : i}`;
    resourcesToCreate.push({
      locationId: location.id,
      zoneId: boysZone.id,
      code,
      type: "SEAT",
      capacity: 1,
      seatNumber: i,
      status: i <= 45 ? "ACTIVE" : "ARCHIVED",
      notes: `Boys Section Seat #${i}`,
    });
  }

  // Girls Seats G-01 to G-50
  for (let i = 1; i <= 50; i++) {
    const code = `G-${i < 10 ? "0" + i : i}`;
    resourcesToCreate.push({
      locationId: location.id,
      zoneId: girlsZone.id,
      code,
      type: "SEAT",
      capacity: 1,
      seatNumber: i,
      status: i <= 45 ? "ACTIVE" : "ARCHIVED",
      notes: `Girls Section Seat #${i}`,
    });
  }

  for (const res of resourcesToCreate) {
    await prisma.resource.create({ data: res });
  }

  console.log(`💺 Created ${resourcesToCreate.length} total seats (50 Boys: B-01..B-50, 50 Girls: G-01..G-50)`);

  // 6. Create sample bookings for today so occupied vs vacant shows up dynamically
  const now = new Date();
  const todayMorningStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 0, 0);
  const todayMorningEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0); // 4-hour morning shift

  const todayAfternoonStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 13, 0, 0);
  const todayAfternoonEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0); // 4-hour afternoon shift

  const seatB01 = await prisma.resource.findFirst({ where: { code: "B-01" } });
  const seatG01 = await prisma.resource.findFirst({ where: { code: "G-01" } });

  if (seatB01) {
    await prisma.booking.create({
      data: {
        reference: "BK-B01MORN",
        userId: studentUser.id,
        resourceId: seatB01.id,
        startsAt: todayMorningStart,
        endsAt: todayMorningEnd,
        status: "CONFIRMED",
        source: "WEB",
        notes: "Morning 4-hr study shift",
      },
    });
  }

  if (seatG01) {
    await prisma.booking.create({
      data: {
        reference: "BK-G01AFT",
        userId: studentUser.id,
        resourceId: seatG01.id,
        startsAt: todayAfternoonStart,
        endsAt: todayAfternoonEnd,
        status: "CONFIRMED",
        source: "WEB",
        notes: "Afternoon 4-hr shift",
      },
    });
  }

  console.log("📅 Created sample shifts (Morning B-01, Afternoon G-01)");
  console.log("✅ Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
