// Sakura petals drawn in code, so there are no image files to load.

const COLOURS = [
  ["#f46f9f", "#ffc1d6", "#ffe9f1"],
  ["#ee5f95", "#ffadc9", "#ffdce8"],
  ["#f98db3", "#ffd2e1", "#fff3f7"],
];

export function createPetalSprites(): HTMLCanvasElement[] {
  return COLOURS.map(([base, middle, tip]) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const c = canvas.getContext("2d")!;
    c.translate(48, 48);

    // Narrow at the stem, wide and notched at the tip
    c.beginPath();
    c.moveTo(0, 40);
    c.bezierCurveTo(-24, 26, -40, 0, -30, -24);
    c.bezierCurveTo(-24, -38, -11, -43, -7, -38);
    c.quadraticCurveTo(-2, -32, 0, -27);
    c.quadraticCurveTo(2, -32, 7, -38);
    c.bezierCurveTo(11, -43, 24, -38, 30, -24);
    c.bezierCurveTo(40, 0, 24, 26, 0, 40);
    c.closePath();

    const fill = c.createLinearGradient(0, 40, 0, -42);
    fill.addColorStop(0, base);
    fill.addColorStop(0.45, middle);
    fill.addColorStop(1, tip);
    c.fillStyle = fill;
    c.fill();

    c.strokeStyle = "rgba(214, 62, 120, 0.28)";
    c.lineWidth = 1;
    for (const end of [-18, 0, 18]) {
      c.beginPath();
      c.moveTo(0, 36);
      c.quadraticCurveTo(end * 0.4, 8, end, -18);
      c.stroke();
    }
    return canvas;
  });
}

export function drawPetal(
  context: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  size: number,
  angle: number,
  flip: number, // turns the petal over as it falls
  alpha: number,
) {
  context.save();
  context.globalAlpha = alpha;
  context.translate(x, y);
  context.rotate(angle);
  context.scale(0.3 + 0.7 * Math.abs(Math.cos(flip)), 1);
  context.drawImage(sprite, -size / 2, -size / 2, size, size);
  context.restore();
}

export function fitCanvas(canvas: HTMLCanvasElement) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d");
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width, height };
}
