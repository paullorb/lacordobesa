"use client";

import { useEffect, useRef, useState } from "react";
import { type ActionResult, uploadGalleryImage } from "@/app/staff/actions";
import { GALLERY_CATEGORIES, GALLERY_MAX_BYTES, STAFF_GALLERY_LABELS, type GalleryCategory } from "@/lib/gallery";

const MAX_EDGE = 1800;

async function shrink(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob ?? file;
}

type Status = "preparing" | "ready" | "uploading" | "done" | "error";

type Item = {
  key: number;
  name: string;
  file: File;
  blob: Blob | null;
  preview: string | null;
  caption: string;
  status: Status;
  error?: string;
};

const STATUS_TEXT: Record<Status, string> = {
  preparing: "Preparando …",
  ready: "Lista para subir",
  uploading: "Subiendo …",
  done: "Publicada",
  error: "Error",
};

const STATUS_CLASS: Record<Status, string> = {
  preparing: "text-muted",
  ready: "text-muted",
  uploading: "text-muted",
  done: "text-emerald-700",
  error: "text-red-700",
};

/**
 * Uploads any number of photos picked in one go (the phone's gallery picker allows several).
 * Each photo is shrunk in the browser and sent as its own request, one after another: the server
 * action accepts a single image, and the body limit (6 MB) would not fit several at once anyway.
 */
export function GalleryUpload() {
  const [items, setItems] = useState<Item[]>([]);
  const [category, setCategory] = useState<GalleryCategory>("food");
  const [uploading, setUploading] = useState(false);
  const nextKey = useRef(0);
  // Mirrors `items` so the async loops read the current list, not the one from their render.
  const itemsRef = useRef<Item[]>([]);
  // Photos are shrunk one at a time: decoding a dozen 12-megapixel photos at once runs phones out of memory.
  const prepareQueue = useRef<Promise<void>>(Promise.resolve());

  function update(change: (list: Item[]) => Item[]) {
    itemsRef.current = change(itemsRef.current);
    setItems(itemsRef.current);
  }

  function patch(key: number, fields: Partial<Item>) {
    update((list) => list.map((it) => (it.key === key ? { ...it, ...fields } : it)));
  }

  useEffect(
    () => () => {
      for (const it of itemsRef.current) if (it.preview) URL.revokeObjectURL(it.preview);
    },
    [],
  );

  function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const added: Item[] = Array.from(files, (file) => ({
      key: nextKey.current++,
      name: file.name,
      file,
      blob: null,
      preview: null,
      caption: "",
      status: "preparing" as const,
    }));
    update((list) => [...list, ...added]);
    for (const item of added) {
      prepareQueue.current = prepareQueue.current.then(() => prepare(item));
    }
  }

  async function prepare(item: Item) {
    if (!itemsRef.current.some((it) => it.key === item.key)) return; // removed while waiting
    let blob: Blob;
    try {
      blob = await shrink(item.file);
    } catch {
      blob = item.file; // the server checks type and size, and says what is wrong
    }
    if (!itemsRef.current.some((it) => it.key === item.key)) return;
    if (blob.size > GALLERY_MAX_BYTES) {
      patch(item.key, { status: "error", error: "La imagen supera los 5 MB." });
      return;
    }
    patch(item.key, { blob, preview: URL.createObjectURL(blob), status: "ready" });
  }

  function remove(key: number) {
    const it = itemsRef.current.find((i) => i.key === key);
    if (it?.preview) URL.revokeObjectURL(it.preview);
    update((list) => list.filter((i) => i.key !== key));
  }

  function clearDone() {
    for (const it of itemsRef.current) if (it.status === "done" && it.preview) URL.revokeObjectURL(it.preview);
    update((list) => list.filter((i) => i.status !== "done"));
  }

  async function uploadAll() {
    setUploading(true);
    // A press retries the photos that failed before; within one press a failure is not retried.
    update((list) => list.map((it) => (it.status === "error" && it.blob ? { ...it, status: "ready", error: undefined } : it)));
    try {
      for (;;) {
        const next = itemsRef.current.find((it) => it.status === "ready");
        if (!next?.blob) {
          // Photos still being shrunk are uploaded too, once they are ready.
          if (!itemsRef.current.some((it) => it.status === "preparing")) break;
          await prepareQueue.current;
          continue;
        }
        patch(next.key, { status: "uploading" });
        const fd = new FormData();
        fd.set("file", new File([next.blob], "photo.jpg", { type: next.blob.type || "image/jpeg" }));
        fd.set("category", category);
        fd.set("caption", next.caption);
        let result: ActionResult;
        try {
          result = await uploadGalleryImage(null, fd);
        } catch {
          result = { ok: false, error: "Sin conexión. Probá de nuevo." };
        }
        if (result?.ok) patch(next.key, { status: "done" });
        else patch(next.key, { status: "error", error: result?.error ?? "No se pudo subir la imagen." });
      }
    } finally {
      setUploading(false);
    }
  }

  const pending = items.filter((it) => it.status !== "done");
  const uploadable = items.filter((it) => it.status === "ready" || (it.status === "error" && it.blob)).length;
  const preparing = items.some((it) => it.status === "preparing");
  const done = items.length - pending.length;
  const remaining = items.filter((it) => it.status === "ready" || it.status === "uploading" || it.status === "preparing").length;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="g-file">Fotos (JPG, PNG o WebP). Podés elegir varias a la vez.</label>
        <input
          id="g-file"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={uploading}
          onChange={(e) => {
            onFiles(e.target.files);
            e.target.value = ""; // so picking the same photos again still fires
          }}
        />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="g-category">Categoría (para todas las fotos)</label>
        <select
          id="g-category"
          name="category"
          value={category}
          disabled={uploading}
          onChange={(e) => setCategory(e.target.value as GalleryCategory)}
        >
          {GALLERY_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {STAFF_GALLERY_LABELS[c.value]}
            </option>
          ))}
        </select>
      </div>

      {items.length > 0 && (
        <ul className="grid gap-3 sm:col-span-2" aria-label="Fotos elegidas">
          {items.map((it, i) => (
            <li key={it.key} className="flex gap-3 rounded-md border border-black/10 p-2">
              {it.preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local blob preview, nothing to optimise
                <img src={it.preview} alt={`Vista previa ${i + 1}`} className="h-20 w-20 shrink-0 rounded object-cover" />
              ) : (
                <div className="h-20 w-20 shrink-0 rounded bg-black/5" aria-hidden />
              )}
              <div className="grid min-w-0 flex-1 gap-1">
                <label htmlFor={`g-caption-${it.key}`} className="truncate text-xs">
                  Texto de la foto {i + 1}
                </label>
                <input
                  id={`g-caption-${it.key}`}
                  maxLength={160}
                  placeholder="Recién salido del horno"
                  value={it.caption}
                  disabled={it.status === "uploading" || it.status === "done"}
                  onChange={(e) => patch(it.key, { caption: e.target.value })}
                />
                <p className={`text-xs ${STATUS_CLASS[it.status]}`} role={it.status === "error" ? "alert" : undefined}>
                  {it.status === "error" && it.error ? it.error : STATUS_TEXT[it.status]}
                </p>
              </div>
              {it.status !== "uploading" && it.status !== "done" && !uploading && (
                <button
                  type="button"
                  className="self-start text-xs underline"
                  onClick={() => remove(it.key)}
                  aria-label={`Quitar foto ${i + 1}`}
                >
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button
          type="button"
          className="btn-primary"
          disabled={uploading || (uploadable === 0 && !preparing)}
          onClick={uploadAll}
        >
          {uploading
            ? `Subiendo … quedan ${remaining}`
            : uploadable > 1
              ? `Subir ${uploadable} fotos`
              : "Subir foto"}
        </button>
        {done > 0 && !uploading && (
          <>
            <p className="text-sm text-emerald-700" role="status">
              {done === 1 ? "1 foto publicada." : `${done} fotos publicadas.`}
            </p>
            <button type="button" className="text-xs underline" onClick={clearDone}>
              Quitar las publicadas de la lista
            </button>
          </>
        )}
      </div>
    </div>
  );
}
