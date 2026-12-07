"use client";

import { useEffect, useState } from "react";

/** Đếm ngược tới một mốc thời gian, dạng mm:ss. */
export function Countdown({ to, expiredText = "Hết hạn" }: { to: string; expiredText?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (now === null) return <span className="tabular-nums">--:--</span>;
  const left = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  if (left === 0) return <span>{expiredText}</span>;
  const m = Math.floor(left / 60);
  const s = left % 60;
  return (
    <span className="tabular-nums">
      {String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
    </span>
  );
}
