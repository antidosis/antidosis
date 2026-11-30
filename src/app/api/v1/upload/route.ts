import { type NextRequest, NextResponse } from "next/server";

import { withApiHandler } from "@/lib/api-handler";
import { logger } from "@/lib/logger";
import { requireVerifiedParticipation } from "@/lib/participation";
import { rateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { bucketForPath } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

const MAX_SIZE = 10 * 1024 * 1024; // 10MB

function sanitizeFolder(input: string): string {
  // Only allow alphanumeric, hyphens, underscores
  return input.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 50) || "general";
}

function detectTypeFromBuffer(buffer: Buffer): { type: string; ext: string } | null {
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { type: "image/jpeg", ext: "jpg" };
  }
  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { type: "image/png", ext: "png" };
  }
  // GIF: 47 49 46 38
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38) {
    return { type: "image/gif", ext: "gif" };
  }
  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { type: "image/webp", ext: "webp" };
  }
  // WebM: 1A 45 DF A3 (Matroska/EBML header)
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { type: "audio/webm", ext: "webm" };
  }
  // OGG: 4F 67 67 53 ("OggS")
  if (buffer[0] === 0x4f && buffer[1] === 0x67 && buffer[2] === 0x67 && buffer[3] === 0x53) {
    return { type: "audio/ogg", ext: "ogg" };
  }
  // WAV: RIFF....WAVE (distinguish from WebP by checking bytes 8-11)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x41 &&
    buffer[10] === 0x56 &&
    buffer[11] === 0x45
  ) {
    return { type: "audio/wav", ext: "wav" };
  }
  // MP3: ID3 tag (49 44 33) or MPEG sync word (FF FB / FF F3 / FF F2)
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) ||
    (buffer[0] === 0xff && (buffer[1] === 0xfb || buffer[1] === 0xf3 || buffer[1] === 0xf2))
  ) {
    return { type: "audio/mpeg", ext: "mp3" };
  }
  // M4A/MP4 audio (Safari voice recordings): ISO BMFF "ftyp" box with an
  // audio major brand. HEIC images share the container and are rejected
  // separately in the route.
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    const brand = buffer.toString("ascii", 8, 12).trim();
    if (brand === "M4A" || brand === "M4B") {
      return { type: "audio/mp4", ext: "m4a" };
    }
  }
  return null;
}

function isHeicBuffer(buffer: Buffer): boolean {
  if (buffer.length < 12 || buffer.toString("ascii", 4, 8) !== "ftyp") return false;
  const brand = buffer.toString("ascii", 8, 12);
  return ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand);
}

export const dynamic = "force-dynamic";

export const POST = withApiHandler(async (req: NextRequest) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!user.email_confirmed_at) {
    return NextResponse.json(
      { error: "Email verification required", code: "EMAIL_NOT_VERIFIED" },
      { status: 403 }
    );
  }

  const participation = await requireVerifiedParticipation(user.id);
  if (!participation.ok) return participation.response;

  const limit = await rateLimit(
    getRateLimitIdentifier(req, user.id),
    {
      windowMs: 5 * 60_000,
      maxRequests: 10,
    },
    "upload"
  );
  if (!limit.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded. Try again later." }, { status: 429 });
  }

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const folder = sanitizeFolder((formData.get("folder") as string) || "general");

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "File too large. Max 10MB." }, { status: 400 });
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const detected = detectTypeFromBuffer(buffer);
  if (!detected) {
    if (isHeicBuffer(buffer)) {
      return NextResponse.json(
        {
          error: "HEIC images are not supported. Convert the photo to JPEG or PNG and try again.",
        },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        error:
          "Invalid file type. Only images (JPEG, PNG, WebP, GIF) and audio (WebM, OGG, WAV, MP3, M4A) are allowed.",
      },
      { status: 400 }
    );
  }

  const ext = detected.ext;
  const key = `${folder}/${user.id}/${crypto.randomUUID()}.${ext}`;
  // Identity documents and contract files go to the private bucket; listing
  // images/audio stay in the public one.
  const bucket = bucketForPath(`${folder}/`);

  // Use service role client to bypass RLS on storage bucket
  const serviceClient = createServiceClient();

  const { data, error } = await serviceClient.storage.from(bucket).upload(key, buffer, {
    contentType: detected.type,
    upsert: false, // prevent overwrites
  });

  if (error) {
    logger.error("Upload error:", error instanceof Error ? error : undefined);
    return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
  }

  const {
    data: { publicUrl },
  } = serviceClient.storage.from(bucket).getPublicUrl(data.path);

  return NextResponse.json({ url: publicUrl, path: data.path, contentType: detected.type });
});
