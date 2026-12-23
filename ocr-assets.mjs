import { mkdirSync, copyFileSync } from "node:fs";
mkdirSync("public/ocr", { recursive: true });
for (const asset of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz",
]) {
  copyFileSync("node_modules/" + asset, "public/ocr/" + asset.split("/").pop());
}
