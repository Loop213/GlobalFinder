'use client';

import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface GlobePoint {
  x: number;
  y: number;
  z: number;
}

const TARGET_POINTS = 1400;
const CANDIDATES = 4500;
const GOLDEN_ANGLE = 2.399963;
const TILT_X = -0.32;
const IDLE_SPIN = 0.0035;

function buildLandPoints(): GlobePoint[] {
  const pts: GlobePoint[] = [];
  for (let i = 0; i < CANDIDATES && pts.length < TARGET_POINTS; i++) {
    const y = 1 - (i / CANDIDATES) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * GOLDEN_ANGLE;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    const lat = Math.asin(y);
    const lon = Math.atan2(z, x);

    const s =
      Math.sin(lat * 3.1) * Math.cos(lon * 2.2) +
      Math.sin(lon * 1.3 + 1.1) * Math.cos(lat * 1.7) +
      0.6 * Math.sin((lat + lon) * 4.3);

    if (s > 0.25) {
      pts.push({ x, y, z });
    }
  }
  return pts;
}

const LAND_POINTS = buildLandPoints();

/**
 * Interactive Canvas 2D Fibonacci-lattice dotted globe background.
 * Supports pointer drag anywhere on non-interactive background surfaces.
 */
export function DottedGlobeBackground({
  className,
  scale = 0.38,
  opacityClass = 'opacity-70 dark:opacity-85',
  interactive = true,
}: {
  className?: string;
  scale?: number;
  opacityClass?: string;
  interactive?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rotation = 0;
    let vel = IDLE_SPIN;
    let dragging = false;
    let lastX = 0;
    let activePointerId: number | null = null;

    const isInteractiveTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest('button, a, input, select, textarea, label, dialog, [role="button"]')
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive || isInteractiveTarget(e.target)) return;
      dragging = true;
      activePointerId = e.pointerId;
      lastX = e.clientX;
      vel = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      const delta = dx * 0.006;
      rotation += delta;
      vel = delta;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      dragging = false;
      activePointerId = null;
    };

    if (interactive) {
      window.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
    }

    const cosTilt = Math.cos(TILT_X);
    const sinTilt = Math.sin(TILT_X);
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      if (!dragging) {
        rotation += reduceMotion ? 0 : vel;
        vel += (IDLE_SPIN - vel) * 0.02;
      }

      const isDark = document.documentElement.classList.contains('dark');
      const cx = width * 0.5;
      const cy = height * 0.5;
      const radius = Math.min(width, height) * scale;
      const baseDot = Math.max(1.2, radius * 0.0072);

      const cosY = Math.cos(rotation);
      const sinY = Math.sin(rotation);

      for (let i = 0; i < LAND_POINTS.length; i++) {
        const p = LAND_POINTS[i];

        // Spin around Y by rotation
        const x1 = p.x * cosY + p.z * sinY;
        const z1 = -p.x * sinY + p.z * cosY;
        const y1 = p.y;

        // Tilt around X by fixed -0.32 rad
        const y2 = y1 * cosTilt - z1 * sinTilt;
        const z2 = y1 * sinTilt + z1 * cosTilt;
        const x2 = x1;

        const depth = (z2 + 1) * 0.5;
        const persp = 0.86 + depth * 0.28;
        const sx = cx + x2 * radius * persp;
        const sy = cy - y2 * radius * persp;
        const dotRadius = baseDot * (0.45 + depth * 0.85);

        if (z2 >= 0) {
          const alpha = 0.18 + depth * 0.72;
          ctx.fillStyle = isDark
            ? `rgba(99, 102, 241, ${alpha.toFixed(3)})`
            : `rgba(79, 70, 229, ${(alpha * 0.65).toFixed(3)})`;
        } else {
          const alpha = 0.06 + depth * 0.30;
          ctx.fillStyle = isDark
            ? `rgba(219, 234, 254, ${alpha.toFixed(3)})`
            : `rgba(100, 116, 139, ${alpha.toFixed(3)})`;
        }

        ctx.beginPath();
        ctx.arc(sx, sy, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (interactive) {
        window.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
      }
    };
  }, [interactive, scale]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-0 z-0 h-full w-full',
        opacityClass,
        className
      )}
    />
  );
}
