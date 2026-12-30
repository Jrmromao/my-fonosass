export const dynamic = 'force-dynamic';
import { prisma } from '@/app/db';
import { failFrom, ok } from '@/lib/activities/adminRoute';
import { requireAdmin } from '@/lib/activities/approval';

// File names already uploaded in a batch, so an interrupted upload can be
// picked up again without duplicates. A half-sent draft does not count.
export async function GET() {
  try {
    await requireAdmin();
    const files = await prisma.activityFile.findMany({
      where: { activity: { fromBatch: true, status: { not: 'DRAFT' } } },
      select: { name: true },
    });
    return ok(files.map((f) => f.name));
  } catch (error) {
    return failFrom(error);
  }
}
