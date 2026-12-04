const columns = 19;
const rows = 9;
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
        const drift = Math.sin(seed + phase);
        points[index] = column + 0.5 + Math.sin(seed * 1.96) * .36 + drift * .12;
        points[index + 1] = row + 0.5 + Math.cos(seed * 2.47) * .31 + Math.cos(seed - phase * 2) * .13;
      }
    }

    for (let y = 0; y < height; y++) {
      const py = (y / height) ** .7 * rows;
      const row = Math.floor(py);
      const bend = Math.sin(py * 1.7 + phase) * .46 + Math.sin(py * .87 - phase) * .22;
      for (let x = 0; x < width; x++) {
        const px = .7 + x / width * (columns - 1.4) + bend;
        const column = Math.floor(px);
        let nearest = Infinity;
        let second = Infinity;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const index = ((row + dy + 1) * stride + column + dx + 1) * 2;
            const a = px - points[index];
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

        const ridge = Math.max(0, 1 - (second - nearest) * 6.8);
        const brightness = .37 + .22 * Math.sin(px * .83 - py * .49 + phase)
          + .12 * Math.sin(px * 1.8 + py * 2.7 - phase * 2);
        const pixel = (y * width + x) * 4;
        image.data[pixel] = 224;
        image.data[pixel + 1] = 252;
        image.data[pixel + 2] = 255;
        image.data[pixel + 3] = ridge * ridge * brightness * 210;
      }
    }
    context.putImageData(image, 0, 0);
  };
}
