'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MoveVertical,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';

export interface WalkthroughStep {
  id: string;
  title: string;
  description: string;
  badge?: string;
  tip?: string;
  selector?: string;
  padding?: number;
  durationMs?: number;
  pointerMotion?: 'pulse' | 'drag-vertical' | 'none';
  pointerAnchor?: 'center' | 'bottom' | 'top-right';
  onEnter?: () => void;
  onMidStep?: () => void;
}

interface DemoWalkthroughProps {
  open: boolean;
  steps: WalkthroughStep[];
  autoPlayDefault?: boolean;
  completeLabel?: string;
  onClose: (reason: 'skip' | 'complete') => void;
}

interface BoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const CARD_WIDTH = 368;
const CARD_ESTIMATED_HEIGHT = 315;
const EDGE_MARGIN = 18;

function measureVisibleElement(selector?: string, padding = 10): BoxRect | null {
  if (!selector || typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const top = Math.max(8, rect.top - padding);
  const left = Math.max(8, rect.left - padding);
  const right = Math.min(vw - 8, rect.right + padding);
  const bottom = Math.min(vh - 8, rect.bottom + padding);
  if (right <= left || bottom <= top) return null;

  return {
    top,
    left,
    width: right - left,
    height: bottom - top,
  };
}

export function DemoWalkthrough({
  open,
  steps,
  autoPlayDefault = true,
  completeLabel = 'Finish & Explore',
  onClose,
}: DemoWalkthroughProps) {
  const maskId = `propily-tour-mask-${useId().replace(/:/g, '')}`;
  const [stepIndex, setStepIndex] = useState(0);
  const [paused, setPaused] = useState(!autoPlayDefault);
  const [progressPct, setProgressPct] = useState(0);
  const [targetRect, setTargetRect] = useState<BoxRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1280, h: 800 });

  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const midStepFiredRef = useRef(false);
  const enteredStepKeyRef = useRef<string | null>(null);
  const progressRef = useRef(0);

  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex] ?? null;

  // Reset cleanly whenever walkthrough opens
  useEffect(() => {
    if (!open) {
      enteredStepKeyRef.current = null;
      midStepFiredRef.current = false;
      setTargetRect(null);
      return;
    }
    setStepIndex(0);
    setPaused(!autoPlayDefault);
    progressRef.current = 0;
    setProgressPct(0);
  }, [open, autoPlayDefault]);

  // Keep viewport dimensions fresh
  useEffect(() => {
    if (!open) return;
    const syncViewport = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, [open]);

  // Run step onEnter + smoothly locate and track target element
  useEffect(() => {
    if (!open) return;
    const step = stepsRef.current[safeIndex];
    if (!step) return;

    const stepKey = `${safeIndex}:${step.id}`;
    if (enteredStepKeyRef.current !== stepKey) {
      enteredStepKeyRef.current = stepKey;
      midStepFiredRef.current = false;
      progressRef.current = 0;
      setProgressPct(0);
      step.onEnter?.();
    }

    let cancelled = false;
    let pollCount = 0;

    const updateRect = () => {
      if (cancelled) return;
      const measured = measureVisibleElement(step.selector, step.padding ?? 10);
      setTargetRect(measured);
    };

    // Scroll target into view gently once mounted, and re-measure while drawers/modals animate in
    const poll = window.setInterval(() => {
      pollCount += 1;
      if (step.selector) {
        const el = document.querySelector<HTMLElement>(step.selector);
        if (el && pollCount === 2) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      }
      updateRect();
      if (pollCount >= 12) {
        window.clearInterval(poll);
      }
    }, 85);

    updateRect();
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [open, safeIndex]);

  const goToNext = useCallback(() => {
    const total = stepsRef.current.length;
    if (safeIndex + 1 >= total) {
      onCloseRef.current('complete');
      return;
    }
    setStepIndex(safeIndex + 1);
  }, [safeIndex]);

  const goToPrev = useCallback(() => {
    if (safeIndex > 0) {
      setStepIndex(safeIndex - 1);
    }
  }, [safeIndex]);

  const restartTour = useCallback(() => {
    enteredStepKeyRef.current = null;
    midStepFiredRef.current = false;
    setStepIndex(0);
    setPaused(false);
    setProgressPct(0);
  }, []);

  // Hands-free auto-advance timer (setInterval avoids headless/background rAF throttling)
  useEffect(() => {
    if (!open || paused) return;
    const step = stepsRef.current[safeIndex];
    if (!step) return;

    const totalMs = step.durationMs ?? 4800;
    let elapsedMs = (progressRef.current / 100) * totalMs;
    let lastTs = performance.now();

    const timerId = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(250, Math.max(0, now - lastTs));
      lastTs = now;
      elapsedMs += dt;

      const pct = Math.min(100, (elapsedMs / totalMs) * 100);
      progressRef.current = pct;
      setProgressPct(pct);

      if (!midStepFiredRef.current && pct >= 44) {
        midStepFiredRef.current = true;
        step.onMidStep?.();
      }

      if (elapsedMs >= totalMs) {
        window.clearInterval(timerId);
        const total = stepsRef.current.length;
        if (safeIndex + 1 >= total) {
          onCloseRef.current('complete');
        } else {
          setStepIndex(safeIndex + 1);
        }
      }
    }, 40);

    return () => window.clearInterval(timerId);
  }, [open, safeIndex, paused]);

  // Keyboard navigation (Esc, Left, Right, Space)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current('skip');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, goToNext, goToPrev]);

  const cardStyle = useMemo<React.CSSProperties>(() => {
    const isMobile = viewport.w < 640;
    if (isMobile) {
      return {
        left: 12,
        right: 12,
        bottom: 12,
      };
    }

    const width = Math.min(CARD_WIDTH, viewport.w - EDGE_MARGIN * 2);
    if (!targetRect) {
      return {
        width,
        left: Math.round((viewport.w - width) / 2),
        bottom: 28,
      };
    }

    const coverageRatio = (targetRect.width * targetRect.height) / (viewport.w * viewport.h);
    if (coverageRatio > 0.52) {
      return {
        width,
        right: 24,
        bottom: 24,
      };
    }

    const spaceRight = viewport.w - (targetRect.left + targetRect.width);
    const spaceLeft = targetRect.left;
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    let left = targetRect.left;
    let top = targetRect.top;

    if (spaceRight >= width + EDGE_MARGIN * 2) {
      left = targetRect.left + targetRect.width + 16;
      top = Math.min(
        viewport.h - CARD_ESTIMATED_HEIGHT - EDGE_MARGIN,
        Math.max(EDGE_MARGIN, targetRect.top),
      );
    } else if (spaceLeft >= width + EDGE_MARGIN * 2) {
      left = targetRect.left - width - 16;
      top = Math.min(
        viewport.h - CARD_ESTIMATED_HEIGHT - EDGE_MARGIN,
        Math.max(EDGE_MARGIN, targetRect.top),
      );
    } else if (spaceBelow >= CARD_ESTIMATED_HEIGHT + EDGE_MARGIN) {
      left = Math.min(viewport.w - width - EDGE_MARGIN, Math.max(EDGE_MARGIN, targetRect.left));
      top = targetRect.top + targetRect.height + 16;
    } else if (spaceAbove >= CARD_ESTIMATED_HEIGHT + EDGE_MARGIN) {
      left = Math.min(viewport.w - width - EDGE_MARGIN, Math.max(EDGE_MARGIN, targetRect.left));
      top = Math.max(EDGE_MARGIN, targetRect.top - CARD_ESTIMATED_HEIGHT - 16);
    } else {
      return {
        width,
        right: 24,
        bottom: 24,
      };
    }

    return { width, left: Math.round(left), top: Math.round(top) };
  }, [targetRect, viewport.h, viewport.w]);

  const pointerPos = useMemo<{ x: number; y: number } | null>(() => {
    if (!targetRect || !currentStep || currentStep.pointerMotion === 'none') return null;
    if (currentStep.pointerAnchor === 'bottom') {
      return {
        x: Math.round(targetRect.left + targetRect.width * 0.52),
        y: Math.round(targetRect.top + targetRect.height - 6),
      };
    }
    if (currentStep.pointerAnchor === 'top-right') {
      return {
        x: Math.round(targetRect.left + targetRect.width - 42),
        y: Math.round(targetRect.top + 48),
      };
    }
    return {
      x: Math.round(targetRect.left + Math.min(targetRect.width * 0.62, 240)),
      y: Math.round(targetRect.top + Math.min(targetRect.height * 0.45, 160)),
    };
  }, [currentStep, targetRect]);

  if (!open || !currentStep) return null;

  const isLastStep = safeIndex === steps.length - 1;

  return (
    <div
      className="fixed inset-0 z-[70] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Guided walkthrough step ${safeIndex + 1} of ${steps.length}: ${currentStep.title}`}
    >
      {/* Dimmed Backdrop with Smooth SVG Spotlight Cutout */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx={16}
                ry={16}
                fill="black"
                style={{
                  transition: 'all 360ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(11, 46, 39, 0.56)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Glowing Animated Emerald Spotlight Frame */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-2xl animate-tour-ring"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            transition: 'all 360ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      )}

      {/* Animated Floating Demo Pointer (Glides smoothly + Click Ripple or Vertical Drag Motion) */}
      {pointerPos && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[72]"
          style={{
            left: pointerPos.x,
            top: pointerPos.y,
            transition:
              'left 480ms cubic-bezier(0.22, 1, 0.36, 1), top 480ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {currentStep.pointerMotion === 'drag-vertical' ? (
            <div className="relative flex flex-col items-center -translate-x-1/2">
              <div className="w-0.5 h-12 bg-gradient-to-b from-[#16C784] via-[#16C784]/60 to-transparent rounded-full" />
              <div className="animate-tour-drag-y -mt-11 flex flex-col items-center gap-1.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#16C784] text-[#103F35] shadow-lg ring-4 ring-[#16C784]/30">
                  <MoveVertical className="w-4 h-4" />
                </span>
                <span className="rounded-full bg-[#103F35] border border-[#16C784] px-2.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#9BE9CA] shadow-lg whitespace-nowrap">
                  Drag · 15m snap
                </span>
              </div>
            </div>
          ) : (
            <div className="relative">
              <span className="absolute -left-2 -top-2 h-6 w-6 rounded-full bg-[#16C784]/45 animate-tour-ripple" />
              <svg
                viewBox="0 0 24 24"
                className="relative w-6 h-6 drop-shadow-[0_4px_10px_rgba(11,46,39,0.55)]"
                fill="none"
              >
                <path
                  d="M4 3L19 11.5L12.3 13.4L9.2 20L4 3Z"
                  fill="#16C784"
                  stroke="#103F35"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          )}
        </div>
      )}

      {/* Floating Narrator Coachmark Card */}
      <div
        style={{
          ...cardStyle,
          transition:
            'left 360ms cubic-bezier(0.22, 1, 0.36, 1), top 360ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="fixed z-[75] rounded-2xl bg-[#103F35] text-white border border-[#16C784]/45 shadow-[0_24px_60px_-14px_rgba(7,28,24,0.72)] overflow-hidden animate-pop-in"
      >
        {/* Top Auto-Play Progress Track */}
        <div className="h-1 w-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#9BE9CA] via-[#16C784] to-[#00A96C] transition-[width] duration-75 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#16C784]/20 border border-[#16C784]/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9BE9CA]">
                <Sparkles className="w-3 h-3 text-[#16C784]" />
                {paused ? 'Paused' : 'Hands-Free Tour'}
              </span>
              <span className="font-mono-tabular text-[11px] font-semibold text-white/70">
                {safeIndex + 1} / {steps.length}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onClose('skip')}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white/90 hover:text-white transition-colors cursor-pointer"
            >
              <span>Skip</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Step Narrative */}
          <div>
            {currentStep.badge && (
              <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#16C784] mb-1">
                {currentStep.badge}
              </p>
            )}
            <h3 className="text-base font-bold tracking-tight text-white leading-snug">
              {currentStep.title}
            </h3>
            <p className="mt-1.5 text-xs text-white/80 leading-relaxed">
              {currentStep.description}
            </p>
          </div>

          {currentStep.tip && (
            <div className="rounded-xl bg-white/[0.07] border border-white/10 px-3 py-2 text-[11px] font-mono-tabular text-[#9BE9CA]">
              {currentStep.tip}
            </div>
          )}

          {/* Step Progress Dots */}
          <div className="flex items-center gap-1.5 pt-0.5">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Jump to step ${idx + 1}: ${s.title}`}
                onClick={() => {
                  enteredStepKeyRef.current = null;
                  setStepIndex(idx);
                }}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex
                    ? 'w-5 bg-[#16C784]'
                    : idx < safeIndex
                      ? 'w-2 bg-[#9BE9CA]/70 hover:bg-[#9BE9CA]'
                      : 'w-2 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>

          {/* Playback Controls */}
          <div className="pt-2 border-t border-white/12 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={goToPrev}
                aria-label="Previous walkthrough step"
                className="h-8 w-8 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="h-8 inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 text-xs font-semibold text-white cursor-pointer"
              >
                {paused ? (
                  <>
                    <Play className="w-3.5 h-3.5 text-[#16C784]" /> Resume
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[#9BE9CA]" /> Pause
                  </>
                )}
              </button>

              {isLastStep && (
                <button
                  type="button"
                  onClick={restartTour}
                  aria-label="Replay walkthrough"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={goToNext}
              className="h-8 inline-flex items-center gap-1 rounded-xl bg-[#16C784] hover:bg-[#13b376] px-3.5 text-xs font-bold text-[#103F35] transition-colors cursor-pointer"
            >
              <span>{isLastStep ? completeLabel : 'Next'}</span>
              {!isLastStep && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
