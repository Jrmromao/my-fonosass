import { getFreeSamples } from '@/lib/access';
import { subjectLabel } from '@/lib/activityLabels';
import { getOrCreateDbUser } from '@/lib/auth/dbUser';
import { getEffectiveAccess } from '@/lib/auth/viewAs';
import { logger } from '@/lib/logger';
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// This month's free activities, for the top of the library. Empty for people
// who can already download everything.

const NO_STORE = { 'Cache-Control': 'private, no-store' };

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized' },
      { status: 401, headers: NO_STORE }
    );
  }
  try {
    const user = await getOrCreateDbUser(userId);
    const access = user ? await getEffectiveAccess(user) : null;
    const hasAll = !!access && (access.isAdmin || access.subscribed);
    const samples = hasAll ? [] : await getFreeSamples();
    return NextResponse.json(
      {
        success: true,
        data: samples.map((s) => ({
          id: s.id,
          name: s.name,
          subject: subjectLabel(s.phoneme, s.type),
        })),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    logger.error('library', 'Free activities failed', error);
    return NextResponse.json(
      { success: false, error: 'Não foi possível carregar.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
