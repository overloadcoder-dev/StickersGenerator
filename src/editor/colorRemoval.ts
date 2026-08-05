export interface SampledColor {
  r: number;
  g: number;
  b: number;
}

export function removeSampledColor(
  image: ImageData,
  sample: SampledColor,
  tolerance: number,
  softness: number,
): ImageData {
  const data = image.data;
  const softRange = Math.max(1, softness);
  for (let index = 0; index < data.length; index += 4) {
    const dr = data[index] - sample.r;
    const dg = data[index + 1] - sample.g;
    const db = data[index + 2] - sample.b;
    const distance = Math.sqrt(dr * dr + dg * dg + db * db);
    if (distance <= tolerance) data[index + 3] = 0;
    else if (distance < tolerance + softRange)
      data[index + 3] = Math.round(data[index + 3] * ((distance - tolerance) / softRange));
  }
  return image;
}
