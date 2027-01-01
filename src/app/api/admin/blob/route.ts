import { NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { isAdminAuthenticated } from '@/lib/auth';

// Hochladen von Bildern und Videos für die Startseite direkt vom Browser in Vercel Blob.
// Diese Route stellt nur das kurzlebige Upload-Token aus, und zwar nur für angemeldete Admins.
// Voraussetzung: In Vercel ist ein öffentlicher Blob-Speicher mit dem Projekt verbunden
// (Umgebungsvariable BLOB_READ_WRITE_TOKEN).
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;

  if (body.type === 'blob.generate-client-token' && !(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: 'Vercel Blob ist noch nicht eingerichtet. Bitte in Vercel unter Storage einen Blob-Speicher anlegen und mit dem Projekt verbinden.' },
      { status: 500 }
    );
  }

  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^startseite\/[a-z0-9._-]+$/i.test(pathname)) throw new Error('Ungültiger Dateiname');
        return {
          allowedContentTypes: ['image/webp', 'image/jpeg', 'image/png', 'video/mp4', 'video/webm'],
          maximumSizeInBytes: 300 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(json);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message || 'Hochladen fehlgeschlagen' }, { status: 400 });
  }
}
