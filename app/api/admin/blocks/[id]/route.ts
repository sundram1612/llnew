import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await params;

    const block = await prisma.resourceBlock.findUnique({
      where: { id },
      include: {
        resource: {
          include: { zone: true },
        },
      },
    });

    if (!block) {
      return NextResponse.json(
        { error: { message: "Maintenance block not found." } },
        { status: 404 }
      );
    }

    await prisma.resourceBlock.delete({
      where: { id },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: "DELETE_BLOCK",
        targetType: "RESOURCE",
        targetId: block.resourceId,
        details: `Removed maintenance block on seat ${block.resource.code} (${block.resource.zone.name}). Seat is now open.`,
      },
    });

    return NextResponse.json({ success: true, message: `Maintenance lifted for ${block.resource.code}` });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to remove block";
    return NextResponse.json({ error: { message: msg } }, { status: 400 });
  }
}
