import { StreamTarget, Muxer } from "../../../vendor/export/mp4-muxer.mjs";
import { paintVideo } from "../snapshot";
import { draw } from "./playback";
import { timeline, type Take } from "./take";
import { fps, type Projector } from "./film";

const width = 1920, height = 1080;
export const videoConfig: VideoEncoderConfig = {
  codec: "avc1.64002a", width, height, framerate: fps, bitrate: 20_000_000,
};

export async function movie(projector: Projector, take: Take, stop: number, signal: AbortSignal, report: (percent: number) => void) {
  const film = { ...projector.film, images: projector.originals };
  // Keep compressed blocks outside the JS heap. The muxer can seek back
  // to patch the file header without copying the rest of a long talk.
  const chunks: Blob[] = [];
  const chunkSize = 4 * 1024 * 1024;
  const target = new StreamTarget({chunked: true, chunkSize, onData(data, position) {
    const index = Math.floor(position / chunkSize);
    const offset = position % chunkSize;
    const prior = chunks[index];
    const bytes = new Uint8Array(data);
    chunks[index] = prior
      ? new Blob([prior.slice(0, offset), bytes, prior.slice(offset + bytes.length)])
      : new Blob([bytes]);
  }});
  const muxer = new Muxer({
    target, fastStart: false,
    video: {codec: "avc", width, height, frameRate: fps},
  });
  let failure: Error | undefined;
  // Background tabs throttle timers. Resume as soon as the codec accepts
  // more work, or wake the same waiter on cancellation or failure.
  let resume: (() => void) | undefined;
  const wake = () => {
    resume?.();
    resume = undefined;
  };
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try { muxer.addVideoChunk(chunk, meta); }
      catch (error) { failure = error as Error; wake(); }
    },
    error: error => { failure = error; wake(); },
  });
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:100%;top:0;pointer-events:none";
  document.body.append(host);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", {alpha: false})!;
  try {
    encoder.ondequeue = wake;
    signal.addEventListener("abort", wake);
    encoder.configure(videoConfig);
    let prior: number | undefined;
    let painted: number | null | undefined;
    for (const {frame, timestamp, duration, i, count} of timeline(film.clips, take, stop)) {
      signal.throwIfAborted();
      if (failure) throw failure;
      if (frame !== painted) {
        ctx.fillRect(0, 0, width, height);
        if (frame !== null) {
          draw(host, 0, film, frame, prior, "movie-");
          prior = frame;
          await paintVideo(ctx, host.querySelector("svg")!);
          signal.throwIfAborted();
          if (failure) throw failure;
        }
        painted = frame;
      }
      const sample = new VideoFrame(canvas, {timestamp, duration});
      try { encoder.encode(sample, {keyFrame: i % (2 * fps) === 0}); }
      finally { sample.close(); }
      // Bound the queue even when a long static hold costs nothing to draw.
      while (encoder.encodeQueueSize > 6) {
        await new Promise<void>(resolve => { resume = resolve; });
        signal.throwIfAborted();
        if (failure) throw failure;
      }
      report(Math.floor((i + 1) * 100 / count));
    }
    await encoder.flush();
    if (failure) throw failure;
    muxer.finalize();
    return new Blob(chunks, {type: "video/mp4"});
  } finally {
    signal.removeEventListener("abort", wake);
    if (encoder.state !== "closed") encoder.close();
    host.remove();
  }
}
