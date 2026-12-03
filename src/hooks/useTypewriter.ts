import { useEffect, useRef, useState } from "react";

interface TypewriterOptions {
  /** 每个字的间隔（毫秒） */
  charMs?: number;
  /** 开始打字前的停顿（毫秒） */
  startDelayMs?: number;
  /** 变化时强制重新打字，用于重复播报同一句话 */
  resetKey?: number;
}

/**
 * 逐字打出文本。返回当前应显示的片段与是否已打完。
 */
export function useTypewriter(text: string, options: TypewriterOptions = {}) {
  const { charMs = 68, startDelayMs = 0, resetKey = 0 } = options;
  const [shown, setShown] = useState("");
  const [done, setDone] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    setShown("");
    setDone(false);

    if (!text) {
      setDone(true);
      return;
    }

    let index = 0;

    const step = () => {
      index += 1;
      setShown(text.slice(0, index));
      if (index >= text.length) {
        setDone(true);
        return;
      }
      timersRef.current.push(window.setTimeout(step, charMs));
    };

    timersRef.current.push(window.setTimeout(step, startDelayMs));

    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current = [];
    };
  }, [text, charMs, startDelayMs, resetKey]);

  return { shown, done };
}
