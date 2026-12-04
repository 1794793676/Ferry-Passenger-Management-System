const columns = 8;
const rows = 5;
const stride = columns + 2;

export function createCaustics(canvas: HTMLCanvasElement, lowPower: boolean) {
  canvas.width = lowPower ? 92 : 150;
  canvas.height = lowPower ? 50 : 82;
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) return null;

  const { width, height } = canvas;
  const image = context.createImageData(width, height);
  const points = new Float32Array(stride * (rows + 2) * 2);

  return (seconds: number) => {
    const phase = seconds * Math.PI * 2 / 29;
    for (let row = -1; row <= rows; row++) {
      for (let column = -1; column <= columns; column++) {
        const index = ((row + 1) * stride + column + 1) * 2;
        const seed = column * 3.19 + row * 7.81;
        points[index] = column + 0.5 + Math.sin(seed + phase) * 0.34;
        points[index + 1] = row + 0.5 + Math.cos(seed * 1.37 - phase * 2) * 0.33;
      }
    }

    for (let y = 0; y < height; y++) {
      const py = y / height * rows;
      const row = Math.floor(py);
      const bend = Math.sin(py * 0.9 + phase) * 0.32;
      for (let x = 0; x < width; x++) {
        const px = x / width * columns;
        const column = Math.floor(px);
        let nearest = Infinity;
        let second = Infinity;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const index = ((row + dy + 1) * stride + column + dx + 1) * 2;
            const a = px + bend - points[index];
            const b = py - points[index + 1];
            const distance = a * a + b * b;
            if (distance < nearest) {
              second = nearest;
              nearest = distance;
            } else if (distance < second) {
              second = distance;
            }
          }
        }

        const ridge = Math.max(0, 1 - (second - nearest) * 3.8);
        const brightness = 0.68 + 0.22 * Math.sin(px * 0.85 - py * 0.52 + phase);
        const pixel = (y * width + x) * 4;
        image.data[pixel] = 224;
        image.data[pixel + 1] = 252;
        image.data[pixel + 2] = 255;
        image.data[pixel + 3] = ridge * ridge * brightness * 220;
      }
    }
    context.putImageData(image, 0, 0);
  };
}
