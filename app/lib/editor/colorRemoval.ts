export interface SampledColor {
  r: number;
  g: number;
  b: number;
  x?: number;
  y?: number;
}

export function removeSampledColor(
  image: ImageData,
  sample: SampledColor,
  tolerance: number,
  softness: number,
  contiguous = false,
): ImageData {
  const { data, width, height } = image;
  const total = width * height;
  const strong = tolerance * tolerance;
  const threshold = (tolerance + softness) ** 2;

  function apply(pixel: number) {
    const index = pixel * 4;
    if (data[index + 3] === 0) return false;
    const distance = (data[index]! - sample.r) ** 2 +
      (data[index + 1]! - sample.g) ** 2 + (data[index + 2]! - sample.b) ** 2;
    if (distance <= strong) {
      data[index + 3] = 0;
      return true;
    }
    if (distance >= threshold) return false;
    data[index + 3] = Math.round(data[index + 3]! * (Math.sqrt(distance) - tolerance) / softness);
    return true;
  }

  if (!contiguous || sample.x === undefined || sample.y === undefined) {
    for (let pixel = 0; pixel < total; pixel++) apply(pixel);
    return image;
  }

  const seen = new Uint8Array(total);
  const queue = new Uint32Array(total);
  let length = 0;
  function visit(pixel: number) {
    if (seen[pixel]) return;
    seen[pixel] = 1;
    if (apply(pixel)) queue[length++] = pixel;
  }
  const x = Math.min(width - 1, Math.max(0, Math.floor(sample.x * width)));
  const y = Math.min(height - 1, Math.max(0, Math.floor(sample.y * height)));
  visit(y * width + x);
  for (let next = 0; next < length; next++) {
    const pixel = queue[next]!;
    const column = pixel % width;
    if (column > 0) visit(pixel - 1);
    if (column + 1 < width) visit(pixel + 1);
    if (pixel >= width) visit(pixel - width);
    if (pixel + width < total) visit(pixel + width);
  }
  return image;
}
