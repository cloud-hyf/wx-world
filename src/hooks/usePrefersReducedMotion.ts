import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** 用户/system 要求减少动效时，关闭呼吸、自转一类的持续动画，只保留静态画面。 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia(QUERY).matches,
  );

  useEffect(() => {
    const query = window.matchMedia(QUERY);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
