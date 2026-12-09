import type { PresentationVideos } from '@shared/ipc.js';

function clips(root: HTMLElement) {
  return root.querySelectorAll<HTMLVideoElement>('.element-video video');
}

function elementId(video: HTMLVideoElement): string {
  return video.closest<HTMLElement>('[data-element-id]')?.dataset.elementId ?? '';
}

export function readPresentationVideos(root: HTMLElement): PresentationVideos {
  return {
    sampledAt: Date.now(),
    clips: Array.from(clips(root), (video) => ({
      id: elementId(video),
      time: video.currentTime,
      rate: video.playbackRate,
      playing: !video.paused && !video.ended && !video.seeking && video.readyState >= 3,
    })),
  };
}

/** Media events do not bubble. Capture them on the stable player container. */
export function watchPresentationVideos(root: HTMLElement, publish: () => void): () => void {
  const events = ['playing', 'pause', 'waiting', 'seeking', 'seeked', 'ratechange', 'ended', 'timeupdate'];
  let timer: ReturnType<typeof setTimeout> | undefined;
  function changed(event: Event): void {
    if (!(event.target instanceof HTMLVideoElement) || timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      publish();
    }, 16);
  }
  for (const event of events) root.addEventListener(event, changed, true);
  return () => {
    clearTimeout(timer);
    for (const event of events) root.removeEventListener(event, changed, true);
  };
}

export function followPresentationVideos(root: HTMLElement, snapshot?: PresentationVideos): void {
  if (!snapshot) return;
  for (const video of clips(root)) {
    const clip = snapshot.clips.find((item) => item.id === elementId(video));
    if (!clip || !video.readyState) continue;
    const elapsed = clip.playing ? Math.max(0, Date.now() - snapshot.sampledAt) / 1000 : 0;
    const time = Math.min(video.duration || Infinity, clip.time + elapsed * clip.rate);
    if (Math.abs(video.currentTime - time) > (clip.playing ? 0.12 : 0.015)) video.currentTime = time;
    video.playbackRate = clip.rate;
    if (clip.playing && video.paused) void video.play().catch(() => {});
    if (!clip.playing && !video.paused) video.pause();
  }
}
