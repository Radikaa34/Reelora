// The portal is made only of petals: painted once, then rotated.
import { drawPetal } from "./petals";

const SIZE = 1280;
const MID = SIZE / 2;
const TURN = Math.PI * 2;

/** Where the middle of the petal ring sits, as a share of half the image. */
export const RING_AT = 0.82;

const random = (min: number, max: number) => min + Math.random() * (max - min);

function layer() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  return { canvas, c: canvas.getContext("2d")! };
}

export function createVortex(sprites: HTMLCanvasElement[]) {
  const place = (
    c: CanvasRenderingContext2D,
    angle: number,
    distance: number,
    size: number,
    turn: number,
    alpha: number,
  ) =>
    drawPetal(
      c,
      sprites[Math.floor(random(0, sprites.length))],
      MID + Math.cos(angle) * distance * MID,
      MID + Math.sin(angle) * distance * MID,
      size,
      angle + turn,
      random(0, 1.2),
      alpha,
    );

  // The wreath that forms the doorway
  const ring = layer();
  for (let i = 0; i < 420; i++) {
    const spread = (Math.random() + Math.random() + Math.random()) / 3 - 0.5; // dense in the middle
    place(
      ring.c,
      (i / 420) * TURN + random(-0.05, 0.05),
      RING_AT + spread * 0.3,
      random(22, 48) * (1 - Math.abs(spread)),
      random(2.4, 3.8),
      random(0.75, 1),
    );
  }

  // Arms of petals being drawn into the dark centre
  const arms = layer();
  for (let arm = 0; arm < 9; arm++) {
    for (let i = 0; i < 46; i++) {
      const t = 0.08 + (i / 46) * 0.7;
      place(
        arms.c,
        (arm / 9) * TURN + t * 4.4 + random(-0.14, 0.14),
        t + random(-0.025, 0.025),
        10 + t * random(30, 52),
        random(2.1, 3),
        Math.min(1, t * 1.6),
      );
    }
  }

  return { ring: ring.canvas, arms: arms.canvas };
}
