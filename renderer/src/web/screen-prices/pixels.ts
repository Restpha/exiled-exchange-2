/** RGBA pixels, row by row. `ImageData` has this shape. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function toGray({ width, height, data }: Pixels): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] =
      data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  }
  return gray;
}

/**
 * Averages the part of an image under `area` into `cols` x `rows` RGB values.
 * Whatever lies outside of the image counts as black.
 */
export function downsample(
  image: Pixels,
  area: Rect,
  cols: number,
  rows: number,
): Float32Array {
  const out = new Float32Array(cols * rows * 3);
  const xs = Array.from({ length: cols + 1 }, (_, i) =>
    Math.round(area.x + (area.width * i) / cols),
  );
  const ys = Array.from({ length: rows + 1 }, (_, i) =>
    Math.round(area.y + (area.height * i) / rows),
  );
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const right = Math.max(xs[col + 1], xs[col] + 1);
      const bottom = Math.max(ys[row + 1], ys[row] + 1);
      let r = 0;
      let g = 0;
      let b = 0;
      for (
        let y = Math.max(0, ys[row]);
        y < Math.min(bottom, image.height);
        y++
      ) {
        for (
          let x = Math.max(0, xs[col]);
          x < Math.min(right, image.width);
          x++
        ) {
          const at = (y * image.width + x) * 4;
          r += image.data[at];
          g += image.data[at + 1];
          b += image.data[at + 2];
        }
      }
      const count = (right - xs[col]) * (bottom - ys[row]);
      const at = (row * cols + col) * 3;
      out[at] = r / count;
      out[at + 1] = g / count;
      out[at + 2] = b / count;
    }
  }
  return out;
}
