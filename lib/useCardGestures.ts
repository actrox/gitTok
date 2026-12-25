"use client";

import { useEffect, useRef, type PointerEvent } from "react";

interface Point { x: number; y: number; time: number }

/** 浏览器负责纵向滚动。按钮和链接不触发卡片手势，避免误操作账号。 */
export function useCardGestures(save: () => void, feedback: () => void, swipe: (step: number) => void) {
  const start = useRef<Point | null>(null);
  const previous = useRef<Point | null>(null);
  const timer = useRef<number | undefined>(undefined);
  function cancel() {
    window.clearTimeout(timer.current);
    start.current = null;
  }
  useEffect(() => cancel, []);

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    cancel();
    if (!event.isPrimary || event.button !== 0 ||
        (event.target as Element).closest("button, a, input, textarea")) {
      previous.current = null;
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, y: event.clientY, time: performance.now() };
    timer.current = window.setTimeout(() => {
      cancel();
      previous.current = null;
      feedback();
    }, 520);
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const point = start.current;
    if (!point) return;
    if (Math.hypot(event.clientX - point.x, event.clientY - point.y) > 12) {
      window.clearTimeout(timer.current);
      previous.current = null;
    }
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const point = start.current;
    cancel();
    if (!point) return;
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      swipe(dx < 0 ? 1 : -1);
      return;
    }
    if (Math.hypot(dx, dy) > 12 || performance.now() - point.time > 350) return;
    const last = previous.current;
    if (last && point.time - last.time < 360 && Math.hypot(point.x - last.x, point.y - last.y) < 36) {
      previous.current = null;
      save();
    } else previous.current = point;
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: cancel };
}
