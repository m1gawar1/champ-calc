import { useRef } from 'react';

export const DOUBLE_TAP_MS = 350;

// 同じものを続けて2回押したかどうか。スマホでもPCでも同じように使える
export function useDoubleTap(): (key: string | number, now: number) => boolean {
  const last = useRef<{ key: string | number | null; at: number }>({ key: null, at: 0 });
  return (key, now) => {
    const isDouble = last.current.key === key && now - last.current.at < DOUBLE_TAP_MS;
    last.current = isDouble ? { key: null, at: 0 } : { key, at: now };
    return isDouble;
  };
}
