import type { Pixels, Rect } from "./pixels";

const TIMEOUT_MS = 3000;

/** One picture of the game window, which stays in memory. */
export interface GameFrame {
  /** the game in the picture, without the borders of a window */
  client: Rect;
  read: (area: Rect, scale?: number) => Pixels;
}

/** Takes one picture of the game window. */
export async function captureGame(): Promise<GameFrame> {
  return await watchGame(async (takeFrame) => takeFrame());
}

/**
 * Lets `work` take pictures of the game window until it is done. The main
 * process allows this only once, right after the user pressed the hotkey or
 * did something in the game while the overlay shows something.
 */
export async function watchGame<T>(
  work: (takeFrame: () => GameFrame) => Promise<T>,
): Promise<T> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: false,
  });
  const video = document.createElement("video");
  try {
    video.muted = true;
    video.srcObject = stream;
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => {
          resolve();
        };
        video.play().catch(reject);
      }),
    );
    return await work(() => {
      const { videoWidth: width, videoHeight: height } = video;
      const canvas = new OffscreenCanvas(width, height);
      canvas.getContext("2d")!.drawImage(video, 0, 0);
      return toFrame(canvas);
    });
  } finally {
    video.srcObject = null;
    for (const track of stream.getTracks()) track.stop();
  }
}

function toFrame(canvas: OffscreenCanvas): GameFrame {
  return {
    client: clientArea(canvas, {
      width: window.innerWidth * window.devicePixelRatio,
      height: window.innerHeight * window.devicePixelRatio,
    }),
    read: (area, scale = 1) => {
      const width = Math.max(1, Math.round(area.width * scale));
      const height = Math.max(1, Math.round(area.height * scale));
      const context = new OffscreenCanvas(width, height).getContext("2d", {
        willReadFrequently: true,
      })!;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        canvas,
        area.x,
        area.y,
        area.width,
        area.height,
        0,
        0,
        width,
        height,
      );
      return context.getImageData(0, 0, width, height);
    },
  };
}

/**
 * The overlay covers the client area of the game. The picture of a game in a
 * window also has the borders, which are equal at both sides, and a title bar.
 */
export function clientArea(
  frame: { width: number; height: number },
  overlay: { width: number; height: number },
): Rect {
  const width = Math.min(frame.width, Math.round(overlay.width));
  const height = Math.min(frame.height, Math.round(overlay.height));
  const border = Math.floor((frame.width - width) / 2);
  return {
    x: border,
    y: Math.max(0, frame.height - height - border),
    width,
    height,
  };
}

async function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Got no picture of the game window"));
    }, TIMEOUT_MS);
  });
  return await Promise.race([work, timeout]).finally(() => {
    clearTimeout(timer);
  });
}
