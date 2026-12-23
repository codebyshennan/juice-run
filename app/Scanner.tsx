import { useState } from "react";
import { menuText } from "./domain";
export default function Scanner({
  t,
}: {
  t: (vi: string, en: string) => string;
}) {
  const [busy, set] = useState(false),
    [result, review] = useState(""),
    [error, fail] = useState(false);
  async function scan(file: File) {
    set(true);
    fail(false);
    review("");
    try {
      if (file.size > 15000000) throw Error();
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const ratio = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
      canvas.width = bitmap.width * ratio;
      canvas.height = bitmap.height * ratio;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const { createWorker } = await import("tesseract.js");
      const root = location.origin + "/ocr/";
      const worker = await createWorker("vie", 1, {
        workerPath: root + "worker.min.js",
        corePath: root + "tesseract-core-lstm.wasm.js",
        langPath: root.slice(0, -1),
        errorHandler: () => fail(true),
      });
      try {
        const { data } = await worker.recognize(canvas);
        const lines = menuText(data.text);
        if (!lines) throw Error();
        review(lines);
      } finally {
        await worker.terminate();
      }
    } catch {
      fail(true);
    } finally {
      set(false);
    }
  }
  return (
    <div className="panel">
      <label>
        {t("Quét ảnh thực đơn", "Scan menu photo")}
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void scan(file);
            e.target.value = "";
          }}
        />
      </label>
      <small>
        {t(
          "Ảnh ở trên thiết bị · tối đa 15 MB",
          "Photo stays on device · 15 MB max",
        )}
      </small>
      {busy && <p role="status">{t("Đang đọc thực đơn…", "Reading menu…")}</p>}
      {error && (
        <p role="alert">
          {t(
            "Không đọc được giá. Thử ảnh rõ hơn hoặc nhập tay.",
            "Could not read prices. Try a clearer photo or enter manually.",
          )}
        </p>
      )}
      {result && (
        <>
          <label>
            {t(
              "Kiểm tra món thiếu và giá trước khi thêm",
              "Check for missed items and correct prices before adding",
            )}
            <textarea
              rows={5}
              value={result}
              onChange={(e) => review(e.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={(e) => {
              const box = e.currentTarget.form!.elements.namedItem(
                "menu",
              ) as HTMLTextAreaElement;
              box.value = [box.value.trim(), result.trim()]
                .filter(Boolean)
                .join("\n");
              review("");
              box.focus();
            }}
          >
            {t("Thêm vào thực đơn", "Append to menu")}
          </button>
        </>
      )}
    </div>
  );
}
