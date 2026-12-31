import sharp from "sharp";
import { z } from "zod";
import { base, changed, fail, get } from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
export function createMedia(store) {
  const mutate = createOperations(store);
  return {
    async upload(actor, requestId, productId, bytes) {
      if (actor.role === "clerk")
        fail("Image management requires manager permission.", "FORBIDDEN", 403);
      if (
        !Buffer.isBuffer(bytes) ||
        bytes.length === 0 ||
        bytes.length > 5 * 1024 * 1024
      )
        fail("Select an image up to 5 MB.", "VALIDATION_ERROR", 400);
      let image;
      try {
        const input = sharp(bytes, {
          limitInputPixels: 20_000_000,
          failOn: "error",
        });
        const meta = await input.metadata();
        if (!["jpeg", "png", "webp"].includes(meta.format ?? ""))
          fail("Use JPEG, PNG or WebP.", "VALIDATION_ERROR", 400);
        image = await input
          .rotate()
          .resize({
            width: 1200,
            height: 1200,
            fit: "inside",
            withoutEnlargement: true,
          })
          .webp({ quality: 82 })
          .toBuffer();
      } catch {
        fail(
          "The image could not be decoded. Use JPEG, PNG or WebP.",
          "VALIDATION_ERROR",
          400,
        );
      }
      return mutate(
        {
          actor,
          operation: "image.upload",
          requestId,
          payload: { productId, bytes: image.toString("base64") },
          permission: "manager",
        },
        async (tx) => {
          const p = await get(tx, "products", productId);
          if (p.imageIds.length >= 6) fail("Maximum six images per product.");
          const record = {
            ...base(),
            productId,
            mime: "image/webp",
            alt: p.name,
            bytes: image.toString("base64"),
          };
          await tx.put("images", record);
          await tx.put(
            "products",
            changed({ ...p, imageIds: [...p.imageIds, record.id] }),
          );
          return { id: record.id };
        },
      );
    },
    edit(actor, requestId, productId, imageId, input) {
      const data = z
        .object({
          action: z.enum(["remove", "primary", "alt"]),
          alt: z.string().trim().max(200).optional(),
        })
        .strict()
        .parse(input);
      return mutate(
        {
          actor,
          operation: "image.edit",
          requestId,
          payload: { productId, imageId, data },
          permission: "manager",
        },
        async (tx) => {
          const p = await get(tx, "products", productId);
          const image = await get(tx, "images", imageId);
          if (image.productId !== p.id || !p.imageIds.includes(imageId))
            fail("Image not found.", "NOT_FOUND", 404);
          if (data.action === "remove") {
            await tx.put(
              "products",
              changed({
                ...p,
                imageIds: p.imageIds.filter((i) => i !== imageId),
              }),
            );
            await tx.put("images", changed({ ...image, bytes: "" }));
          }
          if (data.action === "primary")
            await tx.put(
              "products",
              changed({
                ...p,
                imageIds: [imageId, ...p.imageIds.filter((i) => i !== imageId)],
              }),
            );
          if (data.action === "alt")
            await tx.put(
              "images",
              changed({ ...image, alt: data.alt ?? p.name }),
            );
          return { id: imageId };
        },
      );
    },
    read(imageId) {
      return store.transaction(async (tx) => {
        const image = await get(tx, "images", imageId);
        if (!image.bytes) fail("Image not found.", "NOT_FOUND", 404);
        return image;
      });
    },
  };
}
