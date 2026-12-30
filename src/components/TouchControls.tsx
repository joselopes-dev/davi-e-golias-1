import React, { useRef, useState } from 'react';
import { ArrowUp, CircleDot, Shield, Sword } from 'lucide-react';
import type { GameEngine } from '../game/engine';

interface TouchControlsProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
  slingCharging: boolean;
  slingSweetSpot: boolean;
  stones: number;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  engineRef,
  slingCharging,
  slingSweetSpot,
  stones,
}) => {
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });

  const [slingKnob, setSlingKnob] = useState({ x: 0, y: 0 });
  const slingPointerId = useRef<number | null>(null);
  const slingOrigin = useRef({ x: 0, y: 0 });

  const maxJoyDist = 42;
  const maxSlingDrag = 46;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyPointerId.current = e.pointerId;
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyOrigin.current.x;
    const dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxJoyDist, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setJoyKnob({ x: kx, y: ky * 0.45 });
    if (engineRef.current) {
      engineRef.current.input.touchMoveX = Math.max(-1, Math.min(1, dx / (maxJoyDist * 0.72)));
    }
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    if (engineRef.current) {
      engineRef.current.input.touchMoveX = 0;
    }
  };

  const handleSlingDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (stones <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    slingPointerId.current = e.pointerId;
    slingOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    setSlingKnob({ x: 0, y: 0 });
    if (engineRef.current) {
      engineRef.current.input.slingHeldTouch = true;
      engineRef.current.input.touchAimActive = false;
    }
  };

  const handleSlingMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (slingPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - slingOrigin.current.x;
    const dy = e.clientY - slingOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxSlingDrag, dist);
    const ang = Math.atan2(dy, dx);
    setSlingKnob({ x: Math.cos(ang) * clamped, y: Math.sin(ang) * clamped });
    if (engineRef.current && dist > 6) {
      // Intuitive direct drag aiming: drag finger toward target, release to fire!
      engineRef.current.input.touchAimActive = true;
      engineRef.current.input.touchAimVecX = dx;
      engineRef.current.input.touchAimVecY = dy;
    }
  };

  const handleSlingUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (slingPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    slingPointerId.current = null;
    setSlingKnob({ x: 0, y: 0 });
    if (engineRef.current) {
      engineRef.current.input.slingHeldTouch = false;
      engineRef.current.input.touchAimActive = false;
    }
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (engineRef.current) {
      engineRef.current.input.jump = true;
      engineRef.current.input.jumpJustPressed = true;
    }
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (engineRef.current) {
      engineRef.current.input.jump = false;
    }
  };

  const handleRollDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (engineRef.current) {
      engineRef.current.input.rollJustPressed = true;
    }
  };

  const handleStaffDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (engineRef.current) {
      engineRef.current.input.staffJustPressed = true;
    }
  };

  const dragDist = Math.hypot(slingKnob.x, slingKnob.y);
  const dragAngleDeg = (Math.atan2(slingKnob.y, slingKnob.x) * 180) / Math.PI;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-4 sm:px-8 sm:pb-6">
      {/* Left Virtual Analog Joystick */}
      <div
        className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-white/25 bg-[#1a1310]/45 backdrop-blur-sm sm:h-32 sm:w-32"
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        aria-label="Controle de movimento"
      >
        <div className="h-20 w-20 rounded-full border border-white/10" />
        <div
          className="absolute h-12 w-12 rounded-full border border-[#f5d08a]/60 bg-[#f5e6c8]/30 shadow-lg transition-transform duration-75"
          style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
        />
      </div>

      {/* Right Ergonomic Action Buttons */}
      <div className="pointer-events-auto relative h-36 w-48 touch-none sm:h-40 sm:w-56">
        {/* Staff (Cajado) */}
        <button
          type="button"
          onPointerDown={handleStaffDown}
          aria-label="Golpe de cajado"
          className="absolute bottom-2 left-0 flex h-14 w-14 flex-col items-center justify-center rounded-full border border-[#e6c48a]/45 bg-[#261b14]/70 text-[#f5e6c8] active:scale-95 active:bg-[#a86a32]/80 sm:h-16 sm:w-16"
        >
          <Sword className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-semibold">Cajado</span>
        </button>

        {/* Dodge Roll (Esquiva) */}
        <button
          type="button"
          onPointerDown={handleRollDown}
          aria-label="Esquiva"
          className="absolute bottom-14 left-12 flex h-14 w-14 flex-col items-center justify-center rounded-full border border-[#8fd8f0]/45 bg-[#14222b]/70 text-[#d8f3fc] active:scale-95 active:bg-[#2f7b96]/80 sm:bottom-16 sm:left-14 sm:h-15 sm:w-15"
        >
          <Shield className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-semibold">Rolar</span>
        </button>

        {/* Jump (Pulo) */}
        <button
          type="button"
          onPointerDown={handleJumpDown}
          onPointerUp={handleJumpUp}
          onPointerCancel={handleJumpUp}
          aria-label="Pular"
          className="absolute right-0 bottom-20 flex h-14 w-14 flex-col items-center justify-center rounded-full border border-white/35 bg-[#261d18]/70 text-[#f5efe6] active:scale-95 active:bg-white/30 sm:bottom-22 sm:h-15 sm:w-15"
        >
          <ArrowUp className="h-5 w-5" />
          <span className="mt-0.5 text-[10px] font-semibold">Pular</span>
        </button>

        {/* Radial Aim Guide Ring while dragging Sling */}
        {slingCharging && (
          <div
            className="pointer-events-none absolute right-2 bottom-0 flex h-18 w-18 items-center justify-center sm:h-20 sm:w-20"
            aria-hidden="true"
          >
            <div className="h-28 w-28 shrink-0 rounded-full border border-dashed border-[#ffe066]/45" />
            {dragDist > 6 && (
              <div
                className="absolute h-0.5 w-14 origin-left rounded-full bg-gradient-to-r from-[#ffe066]/90 to-transparent"
                style={{ left: '50%', transform: `rotate(${dragAngleDeg}deg)` }}
              />
            )}
          </div>
        )}

        {/* Sling Aim & Charge (Hold & Drag) */}
        <button
          type="button"
          onPointerDown={handleSlingDown}
          onPointerMove={handleSlingMove}
          onPointerUp={handleSlingUp}
          onPointerCancel={handleSlingUp}
          aria-label="Segurar e arrastar para mirar a funda"
          className={`absolute right-2 bottom-0 flex h-18 w-18 flex-col items-center justify-center rounded-full border-2 transition-colors sm:h-20 sm:w-20 ${
            slingCharging && slingSweetSpot
              ? 'border-[#ffe066] bg-[#e6a622]/75 text-[#fff9d6] shadow-[0_0_24px_rgba(255,224,102,0.7)]'
              : slingCharging
                ? 'border-[#f0c878] bg-[#8f5d24]/75 text-[#fff2d6]'
                : stones <= 0
                  ? 'border-white/15 bg-[#1c1614]/50 text-white/35'
                  : 'border-[#f2c97d]/60 bg-[#3a2514]/75 text-[#fae3b4]'
          }`}
          style={{ transform: `translate(${slingKnob.x * 0.28}px, ${slingKnob.y * 0.28}px)` }}
        >
          <CircleDot className="h-6 w-6" />
          <span className="mt-0.5 text-[10px] font-semibold">
            {slingCharging ? (dragDist > 6 ? 'Soltar' : 'Arraste') : 'Funda'}
          </span>
        </button>
      </div>
    </div>
  );
};
