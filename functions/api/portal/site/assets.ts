/**
 * POST /api/portal/site/assets : the image file as the body. Uploads a photo to the website's image library.
 * The portal re-saves photos in the browser first (which drops camera and GPS data); this checks the real file
 * type and refuses anything that still carries metadata.
 */
import { audit, clientKey, overLimit } from "../../../../server/guard.ts";
import { HttpError, json, portal } from "../../../../server/http.ts";
import { imageType, jpegHasExif, MAX_IMAGE_BYTES, pngHasMetadata, sanityConfig, sanityUploadImage } from "../../../../server/sanity.ts";

export const onRequestPost = portal(async ({ env, request, data }) => {
  if (await overLimit(env.DB, await clientKey(request, env, `upload:${data.member.id}`), 60 * 60, 60)) {
    throw new HttpError(429, "That's a lot of uploads in an hour. Try again later.");
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_IMAGE_BYTES) throw new HttpError(413, "Photos can be up to 5 MB.");
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_IMAGE_BYTES) throw new HttpError(413, "Photos can be up to 5 MB.");
  const bytes = new Uint8Array(buf);
  const type = imageType(bytes);
  if (!type) throw new HttpError(415, "Use a JPG, PNG or WebP photo.");
  if ((type === "image/jpeg" && jpegHasExif(bytes)) || (type === "image/png" && pngHasMetadata(bytes))) {
    throw new HttpError(400, "This photo still has camera data in it. Upload it through the portal's photo button, which removes it.");
  }
  const ext = type.split("/")[1].replace("jpeg", "jpg");
  const assetId = await sanityUploadImage(sanityConfig(env), buf, type, `portal-${Date.now()}.${ext}`);
  await audit(env.DB, data.member.email, "upload_image", "site:asset", null, { assetId, bytes: buf.byteLength }).run();
  return json({ assetId }, 201);
});
