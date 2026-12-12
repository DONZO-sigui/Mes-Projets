import { randomUUID } from "node:crypto";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import sharp from "sharp";
import { env } from "../config/env.js";
import { HttpError } from "../errors.js";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const acceptedImageTypes = ["image/jpeg", "image/webp"] as const;
export type AcceptedImageType = (typeof acceptedImageTypes)[number];

export interface OptimizedImage {
  storageKey: string;
  byteSize: number;
  width: number;
  height: number;
  variants: Array<{
    variant: "thumbnail" | "card";
    storageKey: string;
    byteSize: number;
    width: number;
    height: number;
  }>;
}

let client: S3Client | undefined;

function getStorageConfig() {
  if (
    !env.S3_BUCKET
    || !env.S3_REGION
    || !env.S3_ACCESS_KEY_ID
    || !env.S3_SECRET_ACCESS_KEY
    || !env.S3_PUBLIC_BASE_URL
  ) {
    throw new HttpError(503, "MEDIA_STORAGE_NOT_CONFIGURED", "Le stockage des images n'est pas configuré.");
  }

  return {
    bucket: env.S3_BUCKET,
    region: env.S3_REGION,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    publicBaseUrl: env.S3_PUBLIC_BASE_URL,
  };
}

function getClient(): S3Client {
  if (!client) {
    const config = getStorageConfig();
    client = new S3Client({
      region: config.region,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return client;
}

export async function createImageUploadIntent(
  listingId: string,
  mimeType: AcceptedImageType,
): Promise<{ url: string; fields: Record<string, string>; storageKey: string; maxBytes: number }> {
  const config = getStorageConfig();
  const storageKey = `listings/${listingId}/uploads/${randomUUID()}.source`;
  const upload = await createPresignedPost(getClient(), {
    Bucket: config.bucket,
    Key: storageKey,
    Expires: 300,
    Fields: { "Content-Type": mimeType },
    Conditions: [
      ["content-length-range", 1, MAX_IMAGE_BYTES],
      ["eq", "$Content-Type", mimeType],
    ],
  });

  return { url: upload.url, fields: upload.fields, storageKey, maxBytes: MAX_IMAGE_BYTES };
}

export async function optimizeUploadedImage(
  listingId: string,
  sourceKey: string,
): Promise<OptimizedImage> {
  const config = getStorageConfig();
  const head = await getClient().send(new HeadObjectCommand({
    Bucket: config.bucket,
    Key: sourceKey,
  }));
  if (
    !isAcceptedImageType(head.ContentType)
    || head.ContentLength === undefined
    || head.ContentLength < 1
    || head.ContentLength > MAX_IMAGE_BYTES
  ) {
    throw new HttpError(422, "INVALID_IMAGE", "Le fichier ne respecte pas le format ou la taille autorisés.");
  }

  const sourcePattern = new RegExp(`^listings/${listingId}/uploads/([0-9a-f-]{36})\\.source$`);
  const assetId = sourceKey.match(sourcePattern)?.[1];
  if (!assetId) {
    throw new HttpError(400, "INVALID_STORAGE_KEY", "La clé de stockage de l'image est invalide.");
  }

  const downloaded = await getClient().send(new GetObjectCommand({
    Bucket: config.bucket,
    Key: sourceKey,
  }));
  if (!downloaded.Body) {
    throw new HttpError(422, "INVALID_IMAGE", "Le fichier téléversé est vide.");
  }

  const source = Buffer.from(await downloaded.Body.transformToByteArray());
  const expectedFormat = head.ContentType === "image/jpeg" ? "jpeg" : "webp";
  const thumbnailKey = `listings/${listingId}/${assetId}-thumbnail.webp`;
  const cardKey = `listings/${listingId}/${assetId}-card.webp`;
  let variants: Awaited<ReturnType<typeof renderVariant>>[];
  let detail: { data: Buffer; info: { width: number; height: number } };
  try {
    const metadata = await sharp(source, { limitInputPixels: 40_000_000 }).metadata();
    if (metadata.format !== expectedFormat || !metadata.width || !metadata.height) {
      throw new Error("Le contenu réel ne correspond pas au format annoncé.");
    }

    variants = await Promise.all([
      renderVariant(source, thumbnailKey, 320, "thumbnail"),
      renderVariant(source, cardKey, 800, "card"),
    ]);
    detail = await sharp(source, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch (error) {
    try {
      await deleteStoredObjects([sourceKey]);
    } catch (cleanupError) {
      console.error("Échec du nettoyage d'une image source invalide.", cleanupError);
    }
    if (error instanceof Error) {
      throw new HttpError(422, "INVALID_IMAGE", "Le fichier ne peut pas être décodé comme une image valide.");
    }
    throw error;
  }

  const detailKey = `listings/${listingId}/${assetId}.webp`;

  try {
    await getClient().send(new PutObjectCommand({
      Bucket: config.bucket,
      Key: detailKey,
      Body: detail.data,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }));
    await Promise.all(variants.map((variant) => getClient().send(new PutObjectCommand({
      Bucket: config.bucket,
      Key: variant.storageKey,
      Body: variant.data,
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }))));
    await deleteStoredObjects([sourceKey]);
  } catch (error) {
    try {
      await deleteStoredObjects([detailKey, thumbnailKey, cardKey]);
    } catch (cleanupError) {
      console.error("Échec du nettoyage des variantes d'image incomplètes.", cleanupError);
    }
    throw error;
  }

  return {
    storageKey: detailKey,
    byteSize: detail.data.byteLength,
    width: detail.info.width,
    height: detail.info.height,
    variants: variants.map(({ variant, storageKey, data, info }) => ({
      variant,
      storageKey,
      byteSize: data.byteLength,
      width: info.width,
      height: info.height,
    })),
  };
}

async function renderVariant(
  source: Buffer,
  storageKey: string,
  width: number,
  variant: "thumbnail" | "card",
): Promise<{
  variant: "thumbnail" | "card";
  storageKey: string;
  data: Buffer;
  info: { width: number; height: number };
}> {
  const { data, info } = await sharp(source, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
    .webp({ quality: variant === "thumbnail" ? 65 : 75 })
    .toBuffer({ resolveWithObject: true });
  return { variant, storageKey, data, info };
}

export function getPublicMediaUrl(storageKey: string): string {
  const config = getStorageConfig();
  const safeKey = storageKey.split("/").map(encodeURIComponent).join("/");
  return `${config.publicBaseUrl.replace(/\/+$/, "")}/${safeKey}`;
}

export async function deleteStoredObjects(storageKeys: string[]): Promise<void> {
  if (storageKeys.length === 0) {
    return;
  }

  const config = getStorageConfig();
  for (let offset = 0; offset < storageKeys.length; offset += 1000) {
    const keys = storageKeys.slice(offset, offset + 1000);
    const result = await getClient().send(new DeleteObjectsCommand({
      Bucket: config.bucket,
      Delete: {
        Objects: keys.map((Key) => ({ Key })),
        Quiet: true,
      },
    }));

    const errors = result.Errors?.filter((error) =>
      !["NoSuchKey", "NotFound", "404"].includes(error.Code ?? ""),
    );
    if (errors?.length) {
      throw new HttpError(502, "MEDIA_DELETE_FAILED", "La suppression de certaines images a échoué.");
    }
  }
}

export function isAcceptedImageType(value: string | undefined): value is AcceptedImageType {
  return value !== undefined && acceptedImageTypes.some((type) => type === value);
}
