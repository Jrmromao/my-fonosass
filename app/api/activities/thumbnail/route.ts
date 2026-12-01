import { auth } from '@clerk/nextjs/server';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { NextRequest, NextResponse } from 'next/server';
import { createS3Client } from '@/lib/files/s3Client';

const s3 = createS3Client();

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const key = request.nextUrl.searchParams.get('key');
    if (!key) {
      return NextResponse.json({ error: 'Missing key' }, { status: 400 });
    }

    const command = new GetObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET_NAME || 'fonosapp',
      Key: key,
    });

    const url = await getSignedUrl(s3, command, { expiresIn: 600 });

    return NextResponse.json(
      { url },
      {
        headers: { 'Cache-Control': 'private, max-age=300' },
      }
    );
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
