/** The colours of a picture drawn small, four bytes for each point. */
export function pixels(picture: CanvasImageSource, size: number): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  pen.drawImage(picture, 0, 0, size, size);
  return pen.getImageData(0, 0, size, size).data;
}
