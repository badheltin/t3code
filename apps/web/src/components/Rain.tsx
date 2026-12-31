import { useEffect, useRef, useState } from "react";

// The video is a local file (public/rain1080.mp4, not in git). Without it nothing is drawn.
export function Rain() {
  const ref = useRef<HTMLVideoElement>(null);
  const [missing, setMissing] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pauses the video element while the page is hidden
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const sync = () => {
      if (document.hidden) video.pause();
      else void video.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  if (missing) return null;
  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      disablePictureInPicture
      aria-hidden="true"
      src="/rain1080.mp4"
      onError={() => setMissing(true)}
      className="pointer-events-none absolute inset-0 -z-10 size-full translate-x-1/3 object-cover opacity-90 brightness-75 mask-l-from-60%"
    />
  );
}
