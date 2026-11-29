"use client";

import React, { useEffect, useRef } from "react";

interface ConfettiCelebrationProps {
  active: boolean;
  durationMs?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
  shape: "rect" | "circle" | "star" | "ribbon";
  opacity: number;
  decay: number;
  gravity: number;
  drag: number;
}

const PALETTE = [
  "#FFD700", // Oro 24K brillante
  "#F59E0B", // Oro ámbar
  "#10B981", // Verde esmeralda
  "#007AFF", // Azul royal El Ganador
  "#38BDF8", // Celeste eléctrico
  "#EC4899", // Rosa neón festivo
  "#FFFFFF", // Destello blanco
  "#A855F7", // Púrpura triunfo
];

export function ConfettiCelebration({ active, durationMs = 12000 }: ConfettiCelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const isRunningRef = useRef<boolean>(false);
  const spawnTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const resize = () => {
      const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.scale(dpr, dpr);
    };

    resize();
    window.addEventListener("resize", resize);

    const createParticle = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      shape: Particle["shape"] = "rect",
      color?: string
    ): Particle => {
      const chosenColor = color || PALETTE[Math.floor(Math.random() * PALETTE.length)];
      const baseSize = 8 + Math.random() * 8;
      return {
        x,
        y,
        vx,
        vy,
        w: shape === "ribbon" ? baseSize * 0.6 : baseSize,
        h: shape === "ribbon" ? baseSize * 2.2 : baseSize * 0.8,
        color: chosenColor,
        rotation: Math.random() * 360,
        rotationSpeed: (Math.random() - 0.5) * 8,
        tilt: Math.random() * Math.PI,
        tiltSpeed: 0.05 + Math.random() * 0.08,
        shape,
        opacity: 1,
        decay: 0.003 + Math.random() * 0.004,
        gravity: 0.32 + Math.random() * 0.15,
        drag: 0.985,
      };
    };

    // Cañones laterales e impacto de balota
    const fireCannons = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const count = Math.min(100, Math.floor(w / 12));

      // 1. Cañón Izquierdo inferior disparando hacia el centro
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * (0.2 + Math.random() * 0.22); // -36° a -75°
        const speed = 16 + Math.random() * 18;
        particlesRef.current.push(
          createParticle(
            w * 0.06,
            h * 0.92,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            i % 4 === 0 ? "ribbon" : i % 5 === 0 ? "star" : i % 3 === 0 ? "circle" : "rect"
          )
        );
      }

      // 2. Cañón Derecho inferior disparando hacia el centro
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI * (0.58 + Math.random() * 0.22); // -104° a -144°
        const speed = 16 + Math.random() * 18;
        particlesRef.current.push(
          createParticle(
            w * 0.94,
            h * 0.92,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            i % 4 === 0 ? "ribbon" : i % 5 === 0 ? "star" : i % 3 === 0 ? "circle" : "rect"
          )
        );
      }

      // 3. Estallido radial desde el centro de la balota monumental
      const centerBurstCount = 50;
      for (let i = 0; i < centerBurstCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 6 + Math.random() * 14;
        particlesRef.current.push(
          createParticle(
            w * 0.5,
            h * 0.42,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed - 3,
            i % 2 === 0 ? "star" : "ribbon",
            i % 2 === 0 ? "#FFD700" : "#FFFFFF"
          )
        );
      }
    };

    // Lluvia constante de confeti flotante
    const spawnRain = () => {
      const w = window.innerWidth;
      const count = 5 + Math.floor(Math.random() * 6);
      for (let i = 0; i < count; i++) {
        const x = Math.random() * w;
        const y = -15 - Math.random() * 20;
        const vx = (Math.random() - 0.5) * 2;
        const vy = 2.5 + Math.random() * 3.8;
        particlesRef.current.push(
          createParticle(
            x,
            y,
            vx,
            vy,
            Math.random() > 0.65 ? "ribbon" : Math.random() > 0.4 ? "rect" : "circle"
          )
        );
      }
    };

    const drawStar = (cx: number, cy: number, spikes: number, outerRadius: number, innerRadius: number) => {
      let rot = (Math.PI / 2) * 3;
      let x = cx;
      let y = cy;
      const step = Math.PI / spikes;

      ctx.beginPath();
      ctx.moveTo(cx, cy - outerRadius);
      for (let i = 0; i < spikes; i++) {
        x = cx + Math.cos(rot) * outerRadius;
        y = cy + Math.sin(rot) * outerRadius;
        ctx.lineTo(x, y);
        rot += step;

        x = cx + Math.cos(rot) * innerRadius;
        y = cy + Math.sin(rot) * innerRadius;
        ctx.lineTo(x, y);
        rot += step;
      }
      ctx.lineTo(cx, cy - outerRadius);
      ctx.closePath();
      ctx.fill();
    };

    const render = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.rotation += p.rotationSpeed;
        p.tilt += p.tiltSpeed;
        p.opacity -= p.decay;

        // Si se sale de pantalla o se apaga, eliminar
        if (p.y > h + 40 || p.opacity <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rotation * Math.PI) / 180);
        ctx.scale(Math.cos(p.tilt), 1);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.opacity);

        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === "star") {
          drawStar(0, 0, 4, p.w * 0.9, p.w * 0.35);
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }

        ctx.restore();
      }

      if (isRunningRef.current || particles.length > 0) {
        animRef.current = requestAnimationFrame(render);
      }
    };

    if (active) {
      isRunningRef.current = true;
      // Primer estallido inmediato
      fireCannons();

      // Segundo estallido a los 1.8 segundos para mantener la emoción
      const secondaryTimeout = window.setTimeout(fireCannons, 1800);

      // Tercer estallido a los 4.2 segundos
      const thirdTimeout = window.setTimeout(fireCannons, 4200);

      // Lluvia constante de confetis
      spawnTimerRef.current = window.setInterval(spawnRain, 120);

      if (!animRef.current) {
        animRef.current = requestAnimationFrame(render);
      }

      const stopTimeout = window.setTimeout(() => {
        isRunningRef.current = false;
        if (spawnTimerRef.current) {
          clearInterval(spawnTimerRef.current);
          spawnTimerRef.current = null;
        }
      }, durationMs);

      return () => {
        window.removeEventListener("resize", resize);
        clearTimeout(secondaryTimeout);
        clearTimeout(thirdTimeout);
        clearTimeout(stopTimeout);
        if (spawnTimerRef.current) clearInterval(spawnTimerRef.current);
        if (animRef.current) cancelAnimationFrame(animRef.current);
      };
    } else {
      isRunningRef.current = false;
      if (spawnTimerRef.current) {
        clearInterval(spawnTimerRef.current);
        spawnTimerRef.current = null;
      }
      particlesRef.current = [];
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
        animRef.current = null;
      }
    }

    return () => {
      window.removeEventListener("resize", resize);
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [active, durationMs]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100dvh",
        pointerEvents: "none",
        zIndex: 100000,
        display: active ? "block" : "none",
      }}
      aria-hidden="true"
    />
  );
}
