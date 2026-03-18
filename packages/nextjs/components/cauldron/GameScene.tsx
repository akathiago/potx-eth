"use client";

import { useEffect, useRef } from "react";

export type GamePhase = "idle" | "walking" | "throwing" | "bubbling" | "result";

type Props = {
  phase: GamePhase;
  charX: number;
  won: boolean | null;
  payout: string;
};

// --- Sprite configs ---
const SOLDIER = { fw: 100, fh: 100 };
const FURNACE = { fw: 64, fh: 64 };
const CAMPFIRE = { fw: 32, fh: 32 };
const W = 768;
const H = 420;

const SOLDIER_ANIMS: Record<string, { src: string; frames: number; speed: number }> = {
  idle: { src: "/assets/soldier/idle.png", frames: 6, speed: 10 },
  walk: { src: "/assets/soldier/walk.png", frames: 8, speed: 6 },
  attack: { src: "/assets/soldier/attack.png", frames: 6, speed: 7 },
};

const BG_PATHS = [
  "/assets/platformer/bg-layers/normal/layer5.png",
  "/assets/platformer/bg-layers/normal/layer4.png",
  "/assets/platformer/bg-layers/normal/castle.png",
  "/assets/platformer/bg-layers/normal/layer3.png",
  "/assets/platformer/bg-layers/normal/layer2.png",
  "/assets/platformer/bg-layers/normal/layer1.png",
];

const CLOUD_PATHS = [1, 2, 3, 4].map(i => `/assets/platformer/cloud${i}.png`);

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

type Imgs = {
  bg: HTMLImageElement[];
  clouds: HTMLImageElement[];
  soldier: Record<string, HTMLImageElement>;
  furnace: HTMLImageElement;
  campfire: HTMLImageElement;
  floor: HTMLImageElement;
  pineTree: HTMLImageElement;
  tree: HTMLImageElement;
};

export default function GameScene({ phase, charX, won, payout }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgsRef = useRef<Imgs | null>(null);
  const frameRef = useRef(0);
  const rafRef = useRef(0);
  const propsRef = useRef({ phase, charX, won, payout });
  propsRef.current = { phase, charX, won, payout };

  // Preload all images once
  useEffect(() => {
    (async () => {
      const [bg, clouds, soldierIdle, soldierWalk, soldierAttack, furnace, campfire, floor, pineTree, tree] =
        await Promise.all([
          Promise.all(BG_PATHS.map(loadImg)),
          Promise.all(CLOUD_PATHS.map(loadImg)),
          loadImg(SOLDIER_ANIMS.idle.src),
          loadImg(SOLDIER_ANIMS.walk.src),
          loadImg(SOLDIER_ANIMS.attack.src),
          loadImg("/assets/platformer/furnace.png"),
          loadImg("/assets/platformer/animated/campfire.png"),
          loadImg("/assets/platformer/copiapiso.png"),
          loadImg("/assets/platformer/Large Pine Tree.png"),
          loadImg("/assets/platformer/Tree1.png"),
        ]);
      const soldier = { idle: soldierIdle, walk: soldierWalk, attack: soldierAttack };
      imgsRef.current = { bg, clouds, soldier, furnace, campfire, floor, pineTree, tree };
    })();
  }, []);

  // Render loop (runs at ~60fps via rAF, sprite anims throttled by frame divisors)
  useEffect(() => {
    const render = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const imgs = imgsRef.current;

      if (!canvas || !ctx || !imgs) {
        rafRef.current = requestAnimationFrame(render);
        return;
      }

      frameRef.current++;
      const f = frameRef.current;
      const { phase, charX, won, payout } = propsRef.current;
      const groundY = H - 96;

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, W, H);

      // ── 0. Sky fill (so clouds don't float on black) ──
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.7);
      skyGrad.addColorStop(0, "#7ec8d9");
      skyGrad.addColorStop(1, "#b8e4ec");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // ── 1. Background layers (back → front, bottom-aligned) ──
      for (const layer of imgs.bg) {
        const aspect = layer.width / layer.height;
        const dh = W / aspect;
        ctx.drawImage(layer, 0, H - dh, W, dh);
      }

      // ── 2. Clouds (smooth float) ──
      const t = f * 0.015;
      imgs.clouds.forEach((cloud, i) => {
        const bx = 30 + i * 185;
        const by = 12 + ((i * 23) % 40);
        const x = bx + Math.sin(t + i * 1.7) * 18;
        const s = 3.5;
        ctx.globalAlpha = 0.5;
        ctx.drawImage(cloud, x, by, cloud.width * s, cloud.height * s);
      });
      ctx.globalAlpha = 1;

      // ── 3. Trees ──
      const ptS = 1.8;
      ctx.drawImage(
        imgs.pineTree,
        12,
        groundY - imgs.pineTree.height * ptS + 12,
        imgs.pineTree.width * ptS,
        imgs.pineTree.height * ptS,
      );
      const tS = 1.2;
      ctx.drawImage(
        imgs.tree,
        W - imgs.tree.width * tS - 20,
        groundY - imgs.tree.height * tS + 12,
        imgs.tree.width * tS,
        imgs.tree.height * tS,
      );

      // ── 4. Ground (copiapiso.png tiled across full width) ──
      const tileW = imgs.floor.width;
      const tileH = imgs.floor.height;
      for (let x = 0; x < W; x += tileW) {
        ctx.drawImage(imgs.floor, x, groundY, tileW, tileH);
      }

      // ── 5. Campfire (5-frame loop) ──
      const cfFrame = Math.floor(f / 7) % 5;
      const cfS = 2.8;
      const cfX = W * 0.46;
      const cfY = groundY - CAMPFIRE.fh * cfS + 6;
      ctx.drawImage(
        imgs.campfire,
        cfFrame * CAMPFIRE.fw,
        0,
        CAMPFIRE.fw,
        CAMPFIRE.fh,
        cfX,
        cfY,
        CAMPFIRE.fw * cfS,
        CAMPFIRE.fh * cfS,
      );

      // ── 6. Furnace ──
      const furnaceOn = phase === "bubbling" || phase === "result";
      const fnFrame = furnaceOn ? Math.floor(f / 9) % 6 : 0;
      const fnS = 2.8;
      const fnX = W * 0.58;
      const fnY = groundY - FURNACE.fh * fnS + 10;

      // Glow when won
      if (won === true) {
        const glow = ctx.createRadialGradient(
          fnX + (FURNACE.fw * fnS) / 2,
          fnY + (FURNACE.fh * fnS) / 2,
          5,
          fnX + (FURNACE.fw * fnS) / 2,
          fnY + (FURNACE.fh * fnS) / 2,
          FURNACE.fw * fnS,
        );
        glow.addColorStop(0, `rgba(251,191,36,${0.3 + Math.sin(f * 0.1) * 0.15})`);
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.fillRect(fnX - 50, fnY - 50, FURNACE.fw * fnS + 100, FURNACE.fh * fnS + 100);
      }

      ctx.drawImage(
        imgs.furnace,
        fnFrame * FURNACE.fw,
        0,
        FURNACE.fw,
        FURNACE.fh,
        fnX,
        fnY,
        FURNACE.fw * fnS,
        FURNACE.fh * fnS,
      );

      // ── 7. Soldier character ──
      const isMoving = phase === "walking" || phase === "throwing";
      const animKey = phase === "walking" ? "walk" : phase === "throwing" ? "attack" : "idle";
      const anim = SOLDIER_ANIMS[animKey];
      const cFrame = isMoving ? Math.floor(f / anim.speed) % anim.frames : 0;
      const cS = 2.8;
      const charW = SOLDIER.fw * cS;
      const charH = SOLDIER.fh * cS;
      const cX = (charX / 100) * W - charW / 2;
      const cY = groundY - charH + 120;
      const sx = cFrame * SOLDIER.fw;
      const sheet = imgs.soldier[animKey];

      // Draw facing left (default sprite direction)
      ctx.drawImage(sheet, sx, 0, SOLDIER.fw, SOLDIER.fh, cX, cY, charW, charH);

      // ── 8. Flying coin ──
      if (phase === "throwing") {
        const coinT = (f % 50) / 50;
        const csX = cX + charW * 0.6;
        const csY = cY + 20;
        const ceX = fnX + (FURNACE.fw * fnS) / 2;
        const ceY = fnY + 20;
        const cx = csX + (ceX - csX) * coinT;
        const cy = csY + (ceY - csY) * coinT - Math.sin(coinT * Math.PI) * 80;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(coinT * Math.PI * 4);
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#fbbf24";
        ctx.fill();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-2, -2, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        ctx.fill();
        ctx.restore();
      }

      // ── 9. Gold rain (win) ──
      if (phase === "result" && won === true) {
        for (let i = 0; i < 20; i++) {
          const px = W * 0.12 + ((i * 37 + f * 2) % (W * 0.76));
          const py = (f * 3 + i * 29) % (H * 0.55);
          const sz = 3 + (i % 4) * 1.5;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - py / (H * 0.55));
          ctx.beginPath();
          ctx.arc(px, py, sz, 0, Math.PI * 2);
          ctx.fillStyle = ["#fde68a", "#f59e0b", "#d97706"][i % 3];
          ctx.fill();
          ctx.strokeStyle = "#92400e";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      // ── 10. Smoke (lose) ──
      if (phase === "result" && won === false) {
        for (let i = 0; i < 5; i++) {
          const p = ((f * 1.5 + i * 15) % 40) / 40;
          const smX = fnX + (FURNACE.fw * fnS) / 2 + (i - 2) * 18;
          const smY = fnY - p * 70;
          const r = 6 + p * 25;
          ctx.save();
          ctx.globalAlpha = 0.35 * (1 - p);
          ctx.beginPath();
          ctx.arc(smX, smY, r, 0, Math.PI * 2);
          ctx.fillStyle = "#6b7280";
          ctx.fill();
          ctx.restore();
        }
      }

      // ── 11. Result text (drawn on canvas for cohesion) ──
      if (phase === "result" && won !== null) {
        const bounce = Math.sin(f * 0.08) * 8;
        ctx.save();
        ctx.textAlign = "center";

        if (won) {
          ctx.font = "bold 36px 'Press Start 2P', monospace";
          ctx.fillStyle = "#78350f";
          ctx.fillText("10x WIN!", W / 2 + 3, 90 + bounce + 3);
          ctx.fillStyle = "#fbbf24";
          ctx.shadowColor = "rgba(251,191,36,0.6)";
          ctx.shadowBlur = 20;
          ctx.fillText("10x WIN!", W / 2, 90 + bounce);

          ctx.shadowBlur = 0;
          ctx.font = "14px 'Press Start 2P', monospace";
          ctx.fillStyle = "#fde68a";
          ctx.fillText(`+${payout} ETH`, W / 2, 120 + bounce);
        } else {
          ctx.font = "bold 20px 'Press Start 2P', monospace";
          ctx.fillStyle = "#111827";
          ctx.fillText("The furnace hungers...", W / 2 + 2, 90 + bounce + 2);
          ctx.fillStyle = "#6b7280";
          ctx.fillText("The furnace hungers...", W / 2, 90 + bounce);
        }
        ctx.restore();
      }

      rafRef.current = requestAnimationFrame(render);
    };

    rafRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className="w-full max-w-3xl rounded-md"
      style={{
        imageRendering: "pixelated",
        border: "3px solid #2e2e5c",
        boxShadow: "0 0 30px rgba(0,0,0,0.6)",
      }}
    />
  );
}
