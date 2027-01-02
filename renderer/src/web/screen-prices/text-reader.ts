import type { Worker } from "tesseract.js";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import coreUrl from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import trainedDataUrl from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url";
import type { Pixels } from "./pixels";

const MIN_LINE_HEIGHT = 60;

let reader: Promise<Worker> | null = null;

/** Starts the text recognition, whose files are all part of the app. */
async function startReader(): Promise<Worker> {
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng", undefined, {
    workerPath: new URL(workerUrl, location.href).href,
    corePath: new URL(coreUrl, location.href).href,
    // the folder of "eng.traineddata.gz": passing the content of the file
    // instead does not work, its bytes end up as the name of the language
    langPath: new URL(".", new URL(trainedDataUrl, location.href)).href,
    workerBlobURL: false,
    cacheMethod: "none",
  });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
  return worker;
}

let last: Promise<unknown> = Promise.resolve();
let whitelist = "";

/** Reads one line of text. */
export async function readLine(image: Pixels): Promise<string> {
  return (await recognize(image, "")).text.trim();
}

const MIN_CONFIDENCE = 50;

/** Reads a number, or returns null when it is not sure what it is. */
export async function readNumber(image: Pixels): Promise<number | null> {
  const { text, confidence } = await recognize(image, "0123456789");
  const digits = text.trim();
  if (confidence < MIN_CONFIDENCE || !/^[1-9]\d{0,4}$/.test(digits))
    return null;
  return Number(digits);
}

/** One after the other, since the characters are a setting of the reader. */
async function recognize(image: Pixels, characters: string) {
  const work = last.then(async () => await recognizeNow(image, characters));
  last = work.catch(() => {});
  return await work;
}

async function recognizeNow(image: Pixels, characters: string) {
  reader ??= startReader().catch((e: unknown) => {
    reader = null;
    whitelist = "";
    throw e;
  });
  const worker = await reader;
  if (whitelist !== characters) {
    await worker.setParameters({ tessedit_char_whitelist: characters });
    whitelist = characters;
  }
  const { data } = await worker.recognize(enlarge(image));
  return data;
}

/** Thin letters such as the "1" get lost when the text is small. */
function enlarge(image: Pixels): OffscreenCanvas {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const pixels = new ImageData(image.width, image.height);
  pixels.data.set(image.data);
  canvas.getContext("2d")!.putImageData(pixels, 0, 0);
  const scale = Math.ceil(MIN_LINE_HEIGHT / image.height);
  if (scale === 1) return canvas;

  const large = new OffscreenCanvas(image.width * scale, image.height * scale);
  const context = large.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, large.width, large.height);
  return large;
}
