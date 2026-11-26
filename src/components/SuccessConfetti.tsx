import React, { useEffect, useRef } from 'react';

interface SuccessConfettiProps {
  burstKey: number;
  onDone?: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  height: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  wobble: number;
  wobbleSpeed: number;
  shape: 'rect' | 'circle';
  alpha: number;
}

const PALETTE = ['#0F766E', '#10B981', '#F59E0B', '#F97316', '#3B82F6', '#EC4899', '#14B8A6'];

export function SuccessConfetti({ burstKey, onDone }: SuccessConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (burstKey <= 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      const id = window.setTimeout(() => onDoneRef.current?.(), 600);
      return () => window.clearTimeout(id);
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Launch balanced dual-cannon burst from upper-left and upper-right + center fan
    const pieces: ConfettiPiece[] = [];
    const total = 110;
    for (let i = 0; i < total; i++) {
      const origin = i % 3;
      const startX = origin === 0 ? width * 0.25 : origin === 1 ? width * 0.75 : width * 0.5;
      const startY = origin === 2 ? height * 0.28 : height * 0.36;
      const angle =
        origin === 0
          ? -Math.PI * 0.35 + (Math.random() - 0.5) * 0.9
          : origin === 1
            ? -Math.PI * 0.65 + (Math.random() - 0.5) * 0.9
            : -Math.PI * 0.5 + (Math.random() - 0.5) * 1.4;
      const speed = 6 + Math.random() * 10;

      pieces.push({
        x: startX + (Math.random() - 0.5) * 40,
        y: startY + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: 6 + Math.random() * 5,
        height: 4 + Math.random() * 6,
        color: PALETTE[i % PALETTE.length],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.22,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.08 + Math.random() * 0.08,
        shape: i % 5 === 0 ? 'circle' : 'rect',
        alpha: 1,
      });
    }

    const startTime = performance.now();
    const durationMs = 2600;
    let rafId = 0;

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of pieces) {
        p.vy += 0.24; // gravity
        p.vx *= 0.985; // air resistance
        p.vy *= 0.99;
        p.wobble += p.wobbleSpeed;
        p.x += p.vx + Math.sin(p.wobble) * 0.9;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;

        if (elapsed > durationMs * 0.6) {
          p.alpha = Math.max(0, 1 - (elapsed - durationMs * 0.6) / (durationMs * 0.4));
        }

        if (p.alpha > 0.02 && p.y < height + 40) {
          alive++;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size / 2, -p.height / 2, p.size, p.height);
          }
          ctx.restore();
        }
      }

      if (elapsed < durationMs && alive > 0) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
        onDoneRef.current?.();
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [burstKey]);

  if (burstKey <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="success-confetti-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] h-full w-full"
    />
  );
}
