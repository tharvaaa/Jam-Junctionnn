/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from "react";

interface AmbientOrb {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  color: string;
}

export default function InteractiveBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animationFrameId = 0;
    let orbs: AmbientOrb[] = [];

    const initOrbs = () => {
      const baseRadius = Math.min(canvas.width, canvas.height);
      orbs = [
        {
          x: canvas.width * 0.14,
          y: canvas.height * 0.18,
          radius: baseRadius * 0.42,
          vx: 0.14,
          vy: 0.1,
          color: "rgba(13, 148, 136, 0.055)" // Soft sage-teal wash
        },
        {
          x: canvas.width * 0.86,
          y: canvas.height * 0.16,
          radius: baseRadius * 0.45,
          vx: -0.12,
          vy: 0.12,
          color: "rgba(79, 70, 229, 0.04)" // Subtle soft indigo wash
        },
        {
          x: canvas.width * 0.52,
          y: canvas.height * 0.84,
          radius: baseRadius * 0.48,
          vx: 0.1,
          vy: -0.1,
          color: "rgba(14, 165, 233, 0.035)" // Gentle sky wash
        }
      ];
    };

    const drawFrame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      orbs.forEach((o) => {
        if (!prefersReducedMotion) {
          o.x += o.vx;
          o.y += o.vy;
          if (o.x - o.radius < -120 || o.x + o.radius > canvas.width + 120) o.vx *= -1;
          if (o.y - o.radius < -120 || o.y + o.radius > canvas.height + 120) o.vy *= -1;
        }

        const gradient = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.radius);
        gradient.addColorStop(0, o.color);
        gradient.addColorStop(1, "rgba(248, 250, 252, 0)");

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initOrbs();
      if (prefersReducedMotion) {
        drawFrame();
      }
    };

    window.addEventListener("resize", handleResize);
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    initOrbs();

    if (prefersReducedMotion) {
      drawFrame();
    } else {
      const animate = () => {
        drawFrame();
        animationFrameId = requestAnimationFrame(animate);
      };
      animate();
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
}
