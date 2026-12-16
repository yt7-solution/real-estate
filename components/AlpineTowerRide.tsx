/* eslint-disable @next/next/no-img-element */
'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Search,
  User,
  Globe,
  ChevronDown,
  ChevronLeft,
} from 'lucide-react';
import {
  STILL_FILES,
  CLIP_FILES,
  IMG_AR,
  T_END,
  KEYS,
  CLIP_SPANS,
  TAGS,
  imgUrl,
  clipUrl,
  clamp,
  ease,
  evalLayer,
  computeFloorLabel,
  computeRailLabel,
  computeTimelineLabel,
} from '@/lib/ride-data';
import ConciergeDrawer, { ConciergeMode } from './ConciergeDrawer';

const ENCODER_WORKER_SRC = `
self.onmessage = async (e) => {
  const { clip, idx, bitmap, w, h, port } = e.data;
  try {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
    port.postMessage({ type: 'frame', clip, idx, blob });
  } catch (err) {
    try { bitmap.close(); } catch (_) {}
    port.postMessage({ type: 'frame_err', clip, idx });
  }
};
`;

const DECODE_WORKER_SRC = `
importScripts('https://unpkg.com/mp4box@0.5.2/dist/mp4box.all.min.js');

self.onmessage = async (e) => {
  const { clip, url, encW, encH, ports } = e.data;
  try {
    if (typeof VideoDecoder === 'undefined' || typeof MP4Box === 'undefined') {
      self.postMessage({ type: 'unsupported', clip });
      return;
    }

    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const arrayBuffer = await res.arrayBuffer();

    const mp4boxfile = MP4Box.createFile();
    let videoTrack = null;
    let totalFrames = 0;
    const samplesQueue = [];

    const readyPromise = new Promise((resolve, reject) => {
      mp4boxfile.onError = (err) => reject(err);
      mp4boxfile.onReady = (info) => {
        videoTrack = info.videoTracks[0];
        if (!videoTrack) {
          reject(new Error('No video track'));
          return;
        }
        totalFrames = videoTrack.nb_samples || 106;
        self.postMessage({ type: 'meta', clip, totalFrames });
        mp4boxfile.setExtractionOptions(videoTrack.id, null, { nbSamples: 100000 });
        mp4boxfile.start();
        resolve();
      };
      mp4boxfile.onSamples = (id, user, samples) => {
        for (let i = 0; i < samples.length; i++) {
          samplesQueue.push(samples[i]);
        }
      };
    });

    arrayBuffer.fileStart = 0;
    mp4boxfile.appendBuffer(arrayBuffer);
    mp4boxfile.flush();
    await readyPromise;

    const trak = mp4boxfile.getTrackById(videoTrack.id);
    const entry = trak.mdia.minf.stbl.stsd.entries[0];
    const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
    let description;
    if (box) {
      const stream = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
      box.write(stream);
      description = new Uint8Array(stream.buffer, 8);
    }

    let inFlight = 0;
    let outIndex = 0;
    let rr = 0;

    const decoder = new VideoDecoder({
      output: async (frame) => {
        const idx = outIndex++;
        try {
          const bitmap = await createImageBitmap(frame);
          frame.close();
          const port = ports[rr % ports.length];
          rr++;
          port.postMessage({ clip, idx, bitmap, w: encW, h: encH }, [bitmap]);
        } catch (_) {
          try { frame.close(); } catch (__) {}
          inFlight = Math.max(0, inFlight - 1);
        }
      },
      error: () => {
        self.postMessage({ type: 'done', clip });
      },
    });

    // Listen for completion acks via dedicated channel messages if needed
    self.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'ack' && ev.data.clip === clip) {
        inFlight = Math.max(0, inFlight - 1);
      }
    });

    const config = {
      codec: videoTrack.codec,
      codedWidth: videoTrack.video.width,
      codedHeight: videoTrack.video.height,
    };
    if (description) config.description = description;
    decoder.configure(config);

    for (let i = 0; i < samplesQueue.length; i++) {
      while (decoder.decodeQueueSize > 6 || inFlight >= 16) {
        await new Promise((r) => setTimeout(r, 8));
      }
      const s = samplesQueue[i];
      inFlight++;
      decoder.decode(
        new EncodedVideoChunk({
          type: s.is_sync ? 'key' : 'delta',
          timestamp: (1e6 * s.cts) / s.timescale,
          duration: (1e6 * s.duration) / s.timescale,
          data: s.data,
        })
      );
    }

    await decoder.flush();
    decoder.close();
    self.postMessage({ type: 'done', clip });
  } catch (_) {
    self.postMessage({ type: 'done', clip });
  }
};
`;

const LANG_COPY = {
  EN: {
    tagline: 'Luxury Alpine Living',
    nav: ['Chalets', 'Amenities', 'Architecture', 'Location', 'Gallery'],
    book: 'BOOK A VIEWING',
    eyebrow: 'Upper Valley',
    h1: 'LIVE ABOVE THE PINES.',
    explore: 'EXPLORE THE CHALETS',
    finEyebrow: 'Summit Level',
    finH1Line1: 'WAKE ABOVE',
    finH1Line2: 'THE CLOUDS.',
    finP: 'Forty-eight floors of timber, glass and alpine light.',
    finPv: 'BOOK A PRIVATE VIEWING',
    finTour: 'VIRTUAL TOUR',
  },
  DE: {
    tagline: 'Alpines Luxuswohnen',
    nav: ['Chalets', 'Ausstattung', 'Architektur', 'Lage', 'Galerie'],
    book: 'BESICHTIGUNG',
    eyebrow: 'Oberes Tal',
    h1: 'WOHNEN ÜBER DEN WIPFELN.',
    explore: 'CHALETS ENTDECKEN',
    finEyebrow: 'Gipfelebene',
    finH1Line1: 'ERWACHEN ÜBER',
    finH1Line2: 'DEN WOLKEN.',
    finP: 'Achtundvierzig Etagen aus Holz, Glas und alpinem Licht.',
    finPv: 'PRIVATE BESICHTIGUNG',
    finTour: 'VIRTUELLER RUNDGANG',
  },
  FR: {
    tagline: 'Art de Vivre Alpin',
    nav: ['Chalets', 'Services', 'Architecture', 'Situation', 'Galerie'],
    book: 'VISITE PRIVÉE',
    eyebrow: 'Haute Vallée',
    h1: 'VIVRE AU-DESSUS DES PINS.',
    explore: 'DÉCOUVRIR LES CHALETS',
    finEyebrow: 'Niveau Sommet',
    finH1Line1: 'S’ÉVEILLER AU-DESSUS',
    finH1Line2: 'DES NUAGES.',
    finP: 'Quarante-huit étages de bois, de verre et de lumière alpine.',
    finPv: 'RÉSERVER UNE VISITE',
    finTour: 'VISITE VIRTUELLE',
  },
} as const;

type LangKey = keyof typeof LANG_COPY;

export default function AlpineTowerRide() {
  const stageRef = useRef<HTMLDivElement>(null);
  const uiRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const traceRef = useRef<HTMLDivElement>(null);

  const layerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const heroImgRef = useRef<HTMLImageElement>(null);
  const heroElRef = useRef<HTMLDivElement>(null);
  const heroInRef = useRef<HTMLDivElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const exploreRef = useRef<HTMLAnchorElement>(null);
  const utilRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const railLabRef = useRef<HTMLDivElement>(null);
  const statRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLDivElement>(null);
  const cSmRef = useRef<HTMLDivElement>(null);
  const cWordRef = useRef<HTMLSpanElement>(null);
  const cNumRef = useRef<HTMLDivElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const infoTRef = useRef<HTMLSpanElement>(null);
  const dashesRef = useRef<HTMLDivElement>(null);
  const resiRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef<HTMLDivElement>(null);
  const nowRef = useRef<HTMLDivElement>(null);
  const finaleRef = useRef<HTMLDivElement>(null);
  const roundRef = useRef<HTMLAnchorElement>(null);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [drawerMode, setDrawerMode] = useState<ConciergeMode>(null);
  const [lang, setLang] = useState<LangKey>('EN');
  const [activeNav, setActiveNav] = useState<number>(0);
  const [activeDot, setActiveDot] = useState<number>(1);
  const [drawerContextTime, setDrawerContextTime] = useState(0);
  const [drawerContextLevel, setDrawerContextLevel] = useState('Valley Level');

  const curTimeRef = useRef(0);

  const scrollToTime = useCallback((t: number) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const y = (clamp(t, 0, T_END) / T_END) * (maxScroll * 0.96);
    window.scrollTo({ top: y, behavior: 'smooth' });
  }, []);

  const openDrawer = useCallback((mode: ConciergeMode) => {
    const t = curTimeRef.current;
    const fl = computeFloorLabel(t);
    const label = fl.num ? `${fl.word} ${fl.num}` : fl.smallText;
    setDrawerContextTime(t);
    setDrawerContextLevel(label);
    setDrawerMode(mode);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const ui = uiRef.current;
    const canvas = canvasRef.current;
    if (!stage || !ui || !canvas) return;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let W = window.innerWidth;
    let H = window.innerHeight;
    let iw = W;
    let ih = H;

    function updateCoverSize() {
      if (!stage || !canvas) return;
      W = window.innerWidth;
      H = window.innerHeight;
      if (W / H > IMG_AR) {
        iw = Math.ceil(W);
        ih = Math.ceil(W / IMG_AR);
      } else {
        ih = Math.ceil(H);
        iw = Math.ceil(H * IMG_AR);
      }
      stage.style.setProperty('--iw', `${iw}px`);
      stage.style.setProperty('--ih', `${ih}px`);
    }

    updateCoverSize();

    // Load entrance
    let introStarted = false;
    let introAt = reducedMotion ? performance.now() - 2000 : 0;

    function startIntro() {
      if (introStarted) return;
      introStarted = true;
      if (!ui) return;
      ui.classList.add('ready');
      if (reducedMotion) {
        introAt = performance.now() - 2000;
        return;
      }
      introAt = performance.now();

      const anim = (el: HTMLElement | null, delay: number, y: number) => {
        if (!el || typeof el.animate !== 'function') return;
        const from: Keyframe =
          y !== 0
            ? {
                opacity: 0,
                transform: `translateY(${y}px)`,
                ...(Math.abs(y) > 20 ? { filter: 'blur(10px)' } : {}),
              }
            : { opacity: 0 };
        const to: Keyframe =
          y !== 0
            ? {
                opacity: 1,
                transform: 'none',
                ...(Math.abs(y) > 20 ? { filter: 'blur(0px)' } : {}),
              }
            : { opacity: 1 };
        el.animate([from, to], {
          duration: 1000,
          delay,
          easing: 'cubic-bezier(.2,.8,.2,1)',
          fill: 'backwards',
        });
      };

      anim(utilRef.current, 0, -14);
      anim(navRef.current, 50, -14);
      anim(heroInRef.current, 180, 28);
      anim(railRef.current, 350, 0);
      anim(counterRef.current, 550, 16);
      anim(roundRef.current, 600, 16);
    }

    const heroImg = heroImgRef.current;
    if (heroImg && typeof heroImg.decode === 'function') {
      heroImg.decode().catch(() => {}).then(startIntro);
    } else {
      startIntro();
    }
    const t25 = window.setTimeout(startIntro, 2500);
    const t40 = window.setTimeout(startIntro, 4000);

    // Roller slot state
    const slotState = new WeakMap<
      HTMLElement,
      { text: string; small?: boolean; timer?: number }
    >();

    function rollSlot(
      el: HTMLElement | null,
      text: string,
      dir: number,
      small?: boolean
    ) {
      if (!el) return;
      const prev = slotState.get(el);
      if (prev && prev.text === text && Boolean(prev.small) === Boolean(small)) {
        return;
      }

      if (reducedMotion || !prev) {
        el.innerHTML = '';
        const sp = document.createElement('span');
        sp.textContent = text;
        if (small) sp.className = 'small';
        el.appendChild(sp);
        slotState.set(el, { text, small });
        return;
      }

      const oldSpans = Array.from(el.children) as HTMLElement[];
      const sp = document.createElement('span');
      sp.textContent = text;
      if (small) sp.className = 'small';
      const enterY = dir >= 0 ? '100%' : '-100%';
      const exitY = dir >= 0 ? '-100%' : '100%';
      sp.style.transform = `translateY(${enterY})`;
      sp.style.opacity = '0';
      el.appendChild(sp);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          sp.style.transform = 'none';
          sp.style.opacity = '1';
          for (const old of oldSpans) {
            old.style.transform = `translateY(${exitY})`;
            old.style.opacity = '0';
          }
        });
      });

      window.setTimeout(() => {
        for (const old of oldSpans) {
          if (old.parentNode === el) el.removeChild(old);
        }
      }, 320);

      slotState.set(el, { text, small });
    }

    // Initialize initial roller slots
    rollSlot(cSmRef.current, 'VALLEY LEVEL', 1);
    rollSlot(railLabRef.current, '01', 1, false);

    // WebCodecs + MP4Box flight clip cache
    interface ClipStore {
      total: number;
      blobs: (Blob | undefined)[];
      avail: number;
    }
    const clips: ClipStore[] = CLIP_FILES.map(() => ({
      total: 106,
      blobs: [],
      avail: 0,
    }));

    const isSmall = Math.min(window.innerWidth, window.innerHeight) < 820;
    const encW = isSmall ? 1280 : 1600;
    const encH = isSmall ? 720 : 900;
    const LRU_MAX = isSmall ? 40 : 70;

    const lruMap = new Map<string, ImageBitmap>();
    const pendingDecodes = new Set<string>();
    let activeDecodes = 0;
    let lastDrawnBitmap: ImageBitmap | null = null;
    let lastCanvasW = 0;
    let lastCanvasH = 0;
    let lastShownClip = -1;
    let lastShownFrame = -1;

    const createdWorkerUrls: string[] = [];
    const encoderWorkers: Worker[] = [];
    const decodeWorkers: Worker[] = [];
    let cancelled = false;

    const canDecodeClips =
      typeof window !== 'undefined' &&
      'VideoDecoder' in window &&
      'OffscreenCanvas' in window &&
      typeof Worker !== 'undefined';

    if (canDecodeClips) {
      const encBlobUrl = URL.createObjectURL(
        new Blob([ENCODER_WORKER_SRC], { type: 'application/javascript' })
      );
      const decBlobUrl = URL.createObjectURL(
        new Blob([DECODE_WORKER_SRC], { type: 'application/javascript' })
      );
      createdWorkerUrls.push(encBlobUrl, decBlobUrl);

      for (let i = 0; i < 3; i++) {
        const w = new Worker(encBlobUrl);
        w.onerror = () => {};
        encoderWorkers.push(w);
      }

      const startClip = (c: number): Promise<void> => {
        return new Promise((resolve) => {
          if (cancelled) {
            resolve();
            return;
          }
          const dw = new Worker(decBlobUrl);
          decodeWorkers.push(dw);
          const channels: MessageChannel[] = [];
          const transferPorts: MessagePort[] = [];

          for (let i = 0; i < encoderWorkers.length; i++) {
            const ch = new MessageChannel();
            channels.push(ch);
            transferPorts.push(ch.port1);
            ch.port2.onmessage = (ev) => {
              const { type, clip, idx, blob } = ev.data;
              dw.postMessage({ type: 'ack', clip });
              if (type === 'frame' && blob) {
                clips[clip].blobs[idx] = blob;
                while (clips[clip].blobs[clips[clip].avail]) {
                  clips[clip].avail++;
                }
              }
            };
          }

          // Connect encoder workers via MessagePort relay
          // We listen on encoderWorkers[i] for frame output? Wait: encoderWorker uses port.postMessage,
          // so port is ch.port2 if we transfer port2 to encoderWorker or pass port1 to decoderWorker!
          // Let's wire each encoderWorker to reply on the transferred port from dw:
          // Actually, transferPorts go to dw, and encoderWorker receives { ..., port } from main!
          // Wait: dw cannot post directly to encoderWorker without port, so let's wire:
          // ch.port1 -> dw (dw calls port1.postMessage), ch.port2.onmessage on main -> forwards to encoderWorkers[i] with [bitmap]!
          for (let i = 0; i < channels.length; i++) {
            const enc = encoderWorkers[i];
            const replyChannel = new MessageChannel();
            replyChannel.port1.onmessage = (rev) => {
              const { type, clip, idx, blob } = rev.data;
              dw.postMessage({ type: 'ack', clip });
              if (type === 'frame' && blob) {
                clips[clip].blobs[idx] = blob;
                while (clips[clip].blobs[clips[clip].avail]) {
                  clips[clip].avail++;
                }
              }
            };
            channels[i].port2.onmessage = (dev) => {
              const { clip, idx, bitmap, w, h } = dev.data;
              enc.postMessage(
                { clip, idx, bitmap, w, h, port: replyChannel.port2 },
                [bitmap]
              );
              // Note: replyChannel.port2 can only be transferred once, so send it on first or use enc.onmessage!
            };
          }
          resolve();
        });
      };

      // Clean single-port setup: encoderWorkers post back directly on self,
      // and main routes decodeWorker -> encoderWorker -> main!
      // Let's re-create clean wiring without MessageChannel transfer conflicts:
      decodeWorkers.length = 0;
      for (const ew of encoderWorkers) ew.terminate();
      encoderWorkers.length = 0;

      const simpleEncSrc = `
        self.onmessage = async (e) => {
          const { clip, idx, bitmap, w, h } = e.data;
          try {
            const canvas = new OffscreenCanvas(w, h);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(bitmap, 0, 0, w, h);
            bitmap.close();
            const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
            self.postMessage({ type: 'frame', clip, idx, blob });
          } catch (_) {
            try { bitmap.close(); } catch (__) {}
            self.postMessage({ type: 'frame_err', clip, idx });
          }
        };
      `;
      const simpleDecSrc = `
        importScripts('https://unpkg.com/mp4box@0.5.2/dist/mp4box.all.min.js');
        self.onmessage = async (e) => {
          const { clip, url } = e.data;
          try {
            if (typeof VideoDecoder === 'undefined' || typeof MP4Box === 'undefined') {
              self.postMessage({ type: 'done', clip });
              return;
            }
            const res = await fetch(url, { mode: 'cors' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const buf = await res.arrayBuffer();
            const mp4 = MP4Box.createFile();
            let track = null;
            const samples = [];
            await new Promise((resolve, reject) => {
              mp4.onError = reject;
              mp4.onReady = (info) => {
                track = info.videoTracks[0];
                if (!track) return reject(new Error('No video track'));
                self.postMessage({ type: 'meta', clip, totalFrames: track.nb_samples || 106 });
                mp4.setExtractionOptions(track.id, null, { nbSamples: 100000 });
                mp4.start();
                resolve();
              };
              mp4.onSamples = (_id, _u, list) => {
                for (let i = 0; i < list.length; i++) samples.push(list[i]);
              };
              buf.fileStart = 0;
              mp4.appendBuffer(buf);
              mp4.flush();
            });

            const trak = mp4.getTrackById(track.id);
            const entry = trak.mdia.minf.stbl.stsd.entries[0];
            const box = entry.avcC || entry.hvcC || entry.vpcC || entry.av1C;
            let description;
            if (box) {
              const stream = new DataStream(undefined, 0, DataStream.BIG_ENDIAN);
              box.write(stream);
              description = new Uint8Array(stream.buffer, 8);
            }

            let inFlight = 0;
            let outIdx = 0;
            self.addEventListener('message', (ev) => {
              if (ev.data && ev.data.type === 'ack') {
                inFlight = Math.max(0, inFlight - 1);
              }
            });

            const decoder = new VideoDecoder({
              output: async (frame) => {
                const idx = outIdx++;
                try {
                  const bitmap = await createImageBitmap(frame);
                  frame.close();
                  self.postMessage({ type: 'bitmap', clip, idx, bitmap }, [bitmap]);
                } catch (_) {
                  try { frame.close(); } catch (__) {}
                  inFlight = Math.max(0, inFlight - 1);
                }
              },
              error: () => self.postMessage({ type: 'done', clip }),
            });

            const cfg = {
              codec: track.codec,
              codedWidth: track.video.width,
              codedHeight: track.video.height,
            };
            if (description) cfg.description = description;
            decoder.configure(cfg);

            for (let i = 0; i < samples.length; i++) {
              while (decoder.decodeQueueSize > 6 || inFlight >= 16) {
                await new Promise((r) => setTimeout(r, 8));
              }
              const s = samples[i];
              inFlight++;
              decoder.decode(
                new EncodedVideoChunk({
                  type: s.is_sync ? 'key' : 'delta',
                  timestamp: (1e6 * s.cts) / s.timescale,
                  duration: (1e6 * s.duration) / s.timescale,
                  data: s.data,
                })
              );
            }
            await decoder.flush();
            decoder.close();
            self.postMessage({ type: 'done', clip });
          } catch (_) {
            self.postMessage({ type: 'done', clip });
          }
        };
      `;

      const sEncUrl = URL.createObjectURL(
        new Blob([simpleEncSrc], { type: 'application/javascript' })
      );
      const sDecUrl = URL.createObjectURL(
        new Blob([simpleDecSrc], { type: 'application/javascript' })
      );
      createdWorkerUrls.push(sEncUrl, sDecUrl);

      const decWorkerMap = new Map<number, Worker>();
      let rr = 0;

      for (let i = 0; i < 3; i++) {
        const ew = new Worker(sEncUrl);
        ew.onmessage = (ev) => {
          const { type, clip, idx, blob } = ev.data;
          const dw = decWorkerMap.get(clip);
          if (dw) dw.postMessage({ type: 'ack' });
          if (type === 'frame' && blob) {
            clips[clip].blobs[idx] = blob;
            while (clips[clip].blobs[clips[clip].avail]) {
              clips[clip].avail++;
            }
          }
        };
        ew.onerror = () => {};
        encoderWorkers.push(ew);
      }

      const loadClip = (c: number) =>
        new Promise<void>((resolve) => {
          if (cancelled) return resolve();
          const dw = new Worker(sDecUrl);
          decWorkerMap.set(c, dw);
          decodeWorkers.push(dw);
          dw.onmessage = (ev) => {
            const { type, clip, idx, bitmap, totalFrames } = ev.data;
            if (type === 'meta' && totalFrames) {
              clips[clip].total = totalFrames;
            } else if (type === 'bitmap' && bitmap) {
              const ew = encoderWorkers[rr % encoderWorkers.length];
              rr++;
              ew.postMessage(
                { clip, idx, bitmap, w: encW, h: encH },
                [bitmap]
              );
            } else if (type === 'done') {
              resolve();
            }
          };
          dw.onerror = () => resolve();
          dw.postMessage({ clip: c, url: clipUrl(CLIP_FILES[c]) });
        });

      void (async () => {
        await Promise.all([loadClip(0), loadClip(1)]);
        if (cancelled) return;
        await Promise.all([loadClip(2), loadClip(3)]);
        if (cancelled) return;
        await loadClip(4);
      })();

      void startClip; // unused helper kept out of runtime path
    }

    function requestFrameBitmap(c: number, idx: number) {
      if (c < 0 || c >= clips.length) return;
      const store = clips[c];
      if (idx < 0 || idx >= store.total) return;
      const blob = store.blobs[idx];
      if (!blob) return;
      const key = `${c}:${idx}`;
      if (lruMap.has(key)) {
        const bm = lruMap.get(key)!;
        lruMap.delete(key);
        lruMap.set(key, bm);
        return;
      }
      if (pendingDecodes.has(key) || activeDecodes >= 6) return;
      pendingDecodes.add(key);
      activeDecodes++;
      createImageBitmap(blob)
        .then((bm) => {
          pendingDecodes.delete(key);
          activeDecodes--;
          if (cancelled) {
            bm.close();
            return;
          }
          lruMap.set(key, bm);
          while (lruMap.size > LRU_MAX) {
            const oldest = lruMap.keys().next().value;
            if (!oldest) break;
            const oldBm = lruMap.get(oldest);
            lruMap.delete(oldest);
            if (oldBm && oldBm !== lastDrawnBitmap) {
              try {
                oldBm.close();
              } catch (_) {}
            }
          }
        })
        .catch(() => {
          pendingDecodes.delete(key);
          activeDecodes--;
        });
    }

    function getClipState(t: number): { clip: number; frame: number; opacity: number } {
      if (t < 1.2) return { clip: -1, frame: 0, opacity: 0 };
      const opacity = t <= 9.0 ? 1 : t < 9.3 ? 1 - (t - 9.0) / 0.3 : 0;
      if (opacity <= 0) return { clip: -1, frame: 0, opacity: 0 };

      for (let c = 0; c < CLIP_SPANS.length; c++) {
        const [s, e] = CLIP_SPANS[c];
        const nextS = c < CLIP_SPANS.length - 1 ? CLIP_SPANS[c + 1][0] : 9.3;
        if (t >= s && t <= e) {
          const p = clamp((t - s) / (e - s));
          const n = clips[c].total || 106;
          return { clip: c, frame: Math.round(p * (n - 1)), opacity };
        }
        if (t > e && t < nextS) {
          const n = clips[c].total || 106;
          return { clip: c, frame: n - 1, opacity };
        }
      }
      return { clip: -1, frame: 0, opacity: 0 };
    }

    function drawCoverBitmap(bm: ImageBitmap) {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.round(W * dpr);
      const ch = Math.round(H * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      } else if (bm === lastDrawnBitmap && lastCanvasW === cw && lastCanvasH === ch) {
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const bw = bm.width;
      const bh = bm.height;
      const s = Math.max(cw / bw, ch / bh);
      const dw = bw * s;
      const dh = bh * s;
      const dx = (cw - dw) * 0.5;
      const dy = (ch - dh) * 0.5;
      ctx.clearRect(0, 0, cw, ch);
      ctx.drawImage(bm, dx, dy, dw, dh);
      lastDrawnBitmap = bm;
      lastCanvasW = cw;
      lastCanvasH = ch;
    }

    // Track prev state for discrete updates
    let cur = 0;
    let prevT = 0;
    let prevNumVal = -1;
    let prevNavIdx = 0;
    let prevDotIdx = 1;

    function getTargetTime(): number {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (maxScroll <= 0) return 0;
      return clamp((window.scrollY / (maxScroll * 0.96)) * T_END, 0, T_END);
    }

    function render(t: number, target: number, now: number) {
      curTimeRef.current = t;

      // 1. Evaluate all 7 scene still layers
      const layerState: { op: number; sc: number; px: number; py: number }[] = [];
      for (let k = 0; k < KEYS.length; k++) {
        const el = layerRefs.current[k];
        const st = evalLayer(KEYS[k], t);
        let px = st.px;
        let py = st.py;

        if (k === 6 && (iw * st.sc) / W > 1.3) {
          const f = W / H < 0.6 ? 0.7 : 0.645;
          px += ((0.5 - f) * iw * st.sc) / W;
        }

        const maxPx = Math.max(0, (iw * st.sc - W) / 2 / W);
        const maxPy = Math.max(0, (ih * st.sc - H) / 2 / H);
        px = clamp(px, -maxPx, maxPx);
        py = clamp(py, -maxPy, maxPy);

        layerState[k] = { op: st.op, sc: st.sc, px, py };

        if (el) {
          el.style.opacity = String(st.op);
          el.style.visibility = st.op <= 0.001 ? 'hidden' : 'visible';
          el.style.transform = `translate(${px * W}px, ${py * H}px) scale(${st.sc})`;
        }
      }

      // 2. Flight clip canvas
      const cs = getClipState(t);
      const ts = getClipState(target);
      let flightOn = false;

      if (cs.clip >= 0 && cs.opacity > 0) {
        const shownC = cs.clip;
        const shownF = cs.frame;
        const targetC = ts.clip >= 0 ? ts.clip : shownC;
        const targetF = ts.clip >= 0 ? ts.frame : shownF;

        // Prefetch frames between shown and target + 12 ahead
        if (shownC === targetC) {
          const lo = Math.min(shownF, targetF);
          const hi = Math.max(shownF, targetF);
          const dir = targetF >= shownF ? 1 : -1;
          for (let f = lo; f <= hi; f++) requestFrameBitmap(shownC, f);
          for (let step = 1; step <= 12; step++) {
            requestFrameBitmap(shownC, targetF + dir * step);
          }
        } else {
          requestFrameBitmap(shownC, shownF);
          const nNext = clips[targetC]?.total || 106;
          if (targetC > shownC) {
            for (let f = 0; f < 8; f++) requestFrameBitmap(targetC, f);
          } else {
            for (let f = Math.max(0, nNext - 8); f < nNext; f++) {
              requestFrameBitmap(targetC, f);
            }
          }
        }

        // Find exact or nearest decoded bitmap within 5 frames
        let chosen: ImageBitmap | null = lruMap.get(`${shownC}:${shownF}`) || null;
        if (!chosen) {
          for (let d = 1; d <= 5; d++) {
            chosen =
              lruMap.get(`${shownC}:${shownF - d}`) ||
              lruMap.get(`${shownC}:${shownF + d}`) ||
              null;
            if (chosen) break;
          }
        }
        if (chosen) {
          drawCoverBitmap(chosen);
          lastShownClip = shownC;
          lastShownFrame = shownF;
        } else if (lastDrawnBitmap && lastShownClip >= 0) {
          drawCoverBitmap(lastDrawnBitmap);
        }

        if (lastDrawnBitmap && cs.opacity > 0.001) {
          if (canvas) canvas.style.opacity = String(cs.opacity);
          flightOn = cs.opacity >= 0.999;
        } else {
          if (canvas) canvas.style.opacity = '0';
        }
      } else {
        if (canvas) canvas.style.opacity = '0';
        void lastShownFrame;
      }

      // 3. Hero copy, dots, explore
      const hk = clamp((t - 1.2) / 0.45);
      const ik = introAt > 0 ? clamp((now - introAt - 450) / 900) : 0;
      const ie = reducedMotion ? 1 : 1 - Math.pow(1 - ik, 3);

      const heroEl = heroElRef.current;
      if (heroEl) {
        heroEl.style.opacity = String(1 - hk);
        heroEl.style.filter = hk > 0.005 ? `blur(${8 * hk}px)` : 'none';
        heroEl.style.transform = `translateY(${-30 * hk}px)`;
        heroEl.style.pointerEvents = hk > 0.5 ? 'none' : 'auto';
      }

      const dotsEl = dotsRef.current;
      const exploreEl = exploreRef.current;
      const combOp = (1 - hk) * ie;
      const combBlur = hk > 0.005 ? `blur(${8 * hk}px)` : 'none';
      const combTr = `translateY(${-30 * hk + (1 - ie) * 16}px)`;
      const combPe = hk > 0.5 ? 'none' : 'auto';

      if (dotsEl) {
        dotsEl.style.opacity = String(combOp);
        dotsEl.style.filter = combBlur;
        dotsEl.style.transform = combTr;
        dotsEl.style.pointerEvents = combPe;
      }
      if (exploreEl) {
        exploreEl.style.opacity = String(combOp);
        exploreEl.style.filter = combBlur;
        exploreEl.style.transform = combTr;
        exploreEl.style.pointerEvents = combPe;
      }

      // Update active nav & dot discreetly
      const navIdx = t < 3.0 ? 0 : t < 4.5 ? 1 : t < 7.0 ? 2 : t < 9.0 ? 4 : 3;
      if (navIdx !== prevNavIdx) {
        prevNavIdx = navIdx;
        setActiveNav(navIdx);
      }
      const dotIdx = t < 3.0 ? 1 : t < 8.5 ? 0 : 2;
      if (dotIdx !== prevDotIdx) {
        prevDotIdx = dotIdx;
        setActiveDot(dotIdx);
      }

      // 4. Floor counter
      const dir = t >= prevT ? 1 : -1;
      const fl = computeFloorLabel(t);
      rollSlot(cSmRef.current, fl.smallText, dir);
      if (counterRef.current) {
        counterRef.current.classList.toggle('big-on', fl.bigOn);
      }
      if (cWordRef.current) {
        cWordRef.current.textContent = fl.word;
      }
      if (cNumRef.current) {
        if (fl.num === null) {
          cNumRef.current.style.display = 'none';
          prevNumVal = -1;
        } else {
          cNumRef.current.style.display = 'block';
          const numVal = parseInt(fl.num, 10);
          const numDir = prevNumVal === -1 ? 1 : numVal >= prevNumVal ? 1 : -1;
          if (numVal !== prevNumVal) {
            rollSlot(cNumRef.current, fl.num, numDir);
            prevNumVal = numVal;
          }
        }
      }

      // 5. Info caption
      if (infoRef.current && infoTRef.current) {
        infoRef.current.classList.toggle('show', t >= 1.7 && t < 9.25);
        infoTRef.current.textContent =
          t < 5.5 ? '24/7 SKI VALET' : '245 m² · 3 BEDROOMS';
      }

      // 6. Dashes
      if (dashesRef.current) {
        dashesRef.current.classList.toggle('show', t >= 1.7 && t < 5.55);
        const dIdx =
          t < 3.3 ? 0 : t < 4.35 ? 1 : t < 6.6 ? 2 : t < 8.1 ? 3 : 4;
        const bars = dashesRef.current.children;
        for (let i = 0; i < bars.length; i++) {
          bars[i].classList.toggle('on', i === dIdx);
        }
      }

      // 7. Rail label & stat
      const rl = computeRailLabel(t);
      rollSlot(railLabRef.current, rl.text, dir, rl.small);
      if (statRef.current) {
        statRef.current.classList.toggle('show', t >= 4.75 && t < 5.6);
      }

      // 8. Residence caption & timeline
      if (resiRef.current) {
        resiRef.current.classList.toggle('show', t >= 5.6 && t < 8.1);
      }
      if (tlRef.current && scrubRef.current && nowRef.current) {
        tlRef.current.classList.toggle('show', t >= 5.6 && t < 9.25);
        const tlData = computeTimelineLabel(t);
        const pct = `${tlData.f * 100}%`;
        scrubRef.current.style.left = pct;
        nowRef.current.style.left = pct;
        nowRef.current.textContent = tlData.label;
      }

      // 9. Scene tags
      for (let i = 0; i < TAGS.length; i++) {
        const tg = TAGS[i];
        const el = tagRefs.current[i];
        if (!el) continue;
        const ls = layerState[tg.k];
        const useUnzoomed = flightOn && tg.k >= 1 && tg.k <= 5;
        const sc = useUnzoomed ? 1 : ls.sc;
        const px = useUnzoomed ? 0 : ls.px;
        const py = useUnzoomed ? 0 : ls.py;

        const x0 = (W - iw) / 2 + tg.u * iw;
        const y0 = (H - ih) / 2 + tg.v * ih;
        const rawX = W / 2 + (x0 - W / 2) * sc + px * W;
        const y = H / 2 + (y0 - H / 2) * sc + py * H;
        const tagW = el.offsetWidth || 120;
        const clampedX = clamp(rawX, tagW / 2 + 8, W - tagW / 2 - 8);

        el.style.left = `${clampedX}px`;
        el.style.top = `${y}px`;
        const show =
          t >= tg.inTime && t <= tg.outTime && (flightOn || ls.op > 0.4);
        el.classList.toggle('show', show);
      }

      // 10. Finale
      if (finaleRef.current) {
        finaleRef.current.classList.toggle('fin-on', t >= 9.25);
      }

      // 11. Night trace
      if (traceRef.current) {
        const ls6 = layerState[6];
        if (ls6.op > 0.01) {
          const x0 = (W - iw) / 2 + 0.7715 * iw;
          const y0Top = (H - ih) / 2 + 0.17 * ih;
          const y0Bot = (H - ih) / 2 + 0.875 * ih;
          const x = W / 2 + (x0 - W / 2) * ls6.sc + ls6.px * W;
          const yTop = H / 2 + (y0Top - H / 2) * ls6.sc + ls6.py * H;
          const yBot = H / 2 + (y0Bot - H / 2) * ls6.sc + ls6.py * H;
          const tk = clamp((t - 9.5) / 0.5);

          traceRef.current.style.left = `${x}px`;
          traceRef.current.style.top = `${yTop}px`;
          traceRef.current.style.height = `${Math.max(0, yBot - yTop)}px`;
          traceRef.current.style.transform = `scaleY(${ease(tk)})`;
          traceRef.current.style.opacity = String(Math.min(1, 3 * tk));
        } else {
          traceRef.current.style.opacity = '0';
        }
      }

      prevT = t;
    }

    let rafId = 0;
    const tick = (now: number) => {
      const target = getTargetTime();
      if (reducedMotion) {
        cur = target;
      } else {
        const diff = target - cur;
        cur = Math.abs(diff) < 0.0005 ? target : cur + diff * 0.085;
      }
      render(cur, target, now);
      rafId = requestAnimationFrame(tick);
    };

    const onResize = () => {
      updateCoverSize();
      lastCanvasW = 0;
      lastCanvasH = 0;
    };

    window.addEventListener('resize', onResize);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.clearTimeout(t25);
      window.clearTimeout(t40);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      for (const dw of decodeWorkers) dw.terminate();
      for (const ew of encoderWorkers) ew.terminate();
      for (const u of createdWorkerUrls) URL.revokeObjectURL(u);
      for (const bm of lruMap.values()) {
        try {
          bm.close();
        } catch (_) {}
      }
      lruMap.clear();
    };
  }, []);

  const copy = LANG_COPY[lang];
  const navTargets = [6.0, 3.9, 5.1, 9.75, 8.85];

  return (
    <>
      <div id="stage" ref={stageRef}>
        {STILL_FILES.map((file, k) => (
          <div
            key={file}
            className="layer"
            data-k={k}
            ref={(el) => {
              layerRefs.current[k] = el;
            }}
          >
            <img
              ref={k === 0 ? heroImgRef : undefined}
              src={imgUrl(file)}
              alt=""
              referrerPolicy="no-referrer"
            />
          </div>
        ))}
        <canvas id="flight" ref={canvasRef} />
        <div id="trace" ref={traceRef} />
        <div id="shade" />
      </div>

      <div id="ui" ref={uiRef}>
        {/* Util row */}
        <div className="util ld" ref={utilRef}>
          <span>{copy.tagline}</span>
          <div className="ic">
            <button
              type="button"
              aria-label="Search residences"
              onClick={() => openDrawer('search')}
            >
              <Search className="ic-svg" strokeWidth={1.6} />
            </button>
            <button
              type="button"
              aria-label="Resident account"
              onClick={() => openDrawer('account')}
            >
              <User className="ic-svg" strokeWidth={1.6} />
            </button>
            <button
              type="button"
              className="lang"
              aria-label="Change language"
              onClick={() =>
                setLang((prev) =>
                  prev === 'EN' ? 'DE' : prev === 'DE' ? 'FR' : 'EN'
                )
              }
            >
              <Globe className="ic-svg" strokeWidth={1.6} />
              <span>{lang}</span>
              <ChevronDown className="chev-svg" strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {/* Main navigation */}
        <nav className="main ld" ref={navRef}>
          <a
            href="#top"
            className="brand"
            onClick={(e) => {
              e.preventDefault();
              scrollToTime(0);
            }}
          >
            <b>HALDEN PEAKS</b>
          </a>

          <div className="links">
            {copy.nav.map((label, idx) => (
              <a
                key={label}
                href={`#${label.toLowerCase()}`}
                className={activeNav === idx ? 'on' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setActiveNav(idx);
                  scrollToTime(navTargets[idx]);
                }}
              >
                {label}
              </a>
            ))}
          </div>

          <a
            href="#book"
            className="book"
            onClick={(e) => {
              e.preventDefault();
              openDrawer('viewing');
            }}
          >
            {copy.book}
          </a>

          <button
            type="button"
            className="burger"
            aria-label="Menu"
            onClick={() => openDrawer('menu')}
          >
            <i />
            <i />
            <i />
          </button>
        </nav>

        {/* Hero copy */}
        <div className="hero" ref={heroElRef}>
          <div id="heroIn" className="ld" ref={heroInRef}>
            <div className="eyebrow">{copy.eyebrow}</div>
            <h1 className="h1">{copy.h1}</h1>
          </div>
        </div>

        {/* Left vertical dots */}
        <div className="dots" ref={dotsRef}>
          {[0, 6.0, 9.75].map((tTarget, idx) => (
            <button
              key={tTarget}
              type="button"
              aria-label={`Jump to chapter ${idx + 1}`}
              className={activeDot === idx ? 'on' : undefined}
              onClick={() => scrollToTime(tTarget)}
            />
          ))}
        </div>

        {/* Explore button */}
        <a
          href="#chalets"
          className="explore"
          ref={exploreRef}
          onClick={(e) => {
            e.preventDefault();
            scrollToTime(6.0);
          }}
        >
          {copy.explore}
        </a>

        {/* Altitude rail */}
        <div id="rail" className="rail ld" ref={railRef}>
          <div className="top">02</div>
          <div className="line" />
          <div className="word">ALTITUDE</div>
          <div className="dot" />
          <div id="railLab" className="lab" ref={railLabRef} />
          <div id="stat" className="stat" ref={statRef}>
            245 m²
            <small>INTERIOR</small>
          </div>
        </div>

        {/* Floor counter */}
        <div id="counter" className="counter ld" ref={counterRef}>
          <div id="cSm" className="sm" ref={cSmRef} />
          <div className="big">
            <span id="cWord" className="bigword" ref={cWordRef}>
              GROUND FLOOR
            </span>
            <div id="cNum" className="num" ref={cNumRef} />
          </div>
        </div>

        {/* Info caption */}
        <div id="info" className="info" ref={infoRef}>
          <ChevronLeft className="info-svg" strokeWidth={2} />
          <span id="infoT" ref={infoTRef}>
            24/7 SKI VALET
          </span>
        </div>

        {/* Dashes */}
        <div id="dashes" className="dashes" ref={dashesRef}>
          <i className="on" />
          <i />
          <i />
          <i />
          <i />
        </div>

        {/* Residence caption */}
        <div id="resi" className="resi" ref={resiRef}>
          THREE-BEDROOM RESIDENCE
        </div>

        {/* Golden hour timeline */}
        <div id="tl" className="tl" ref={tlRef}>
          <div className="ln" />
          <div className="tk p0" />
          <div className="tt p0">16:00</div>
          <div className="tk p33" />
          <div className="tt p33">17:30</div>
          <div className="tk p66" />
          <div className="tt p66">19:00</div>
          <div className="tk p100" />
          <div className="tt p100">20:30</div>
          <div id="scrub" ref={scrubRef} />
          <div id="now" ref={nowRef}>
            16:00 · GOLDEN HOUR
          </div>
        </div>

        {/* 9 Scene tags */}
        {TAGS.map((tg, idx) => (
          <div
            key={tg.text}
            className="tag"
            data-k={tg.k}
            data-u={tg.u}
            data-v={tg.v}
            data-in={tg.inTime}
            data-out={tg.outTime}
            ref={(el) => {
              tagRefs.current[idx] = el;
            }}
          >
            <span>{tg.text}</span>
            <i />
            <b />
          </div>
        ))}

        {/* Finale */}
        <div id="finale" ref={finaleRef}>
          <div className="fin">
            <div className="eyebrow fx">{copy.finEyebrow}</div>
            <h2 className="h1 fx">
              {copy.finH1Line1}
              <br />
              {copy.finH1Line2}
            </h2>
            <p className="fx">{copy.finP}</p>
            <a
              href="#private-viewing"
              className="pv fx"
              onClick={(e) => {
                e.preventDefault();
                openDrawer('viewing');
              }}
            >
              {copy.finPv}
            </a>
          </div>

          <div className="fcta fx">
            <a
              href="#chalets"
              className="solid"
              onClick={(e) => {
                e.preventDefault();
                openDrawer('floorplans');
              }}
            >
              {copy.explore}
            </a>
            <a
              href="#virtual-tour"
              className="ghost"
              onClick={(e) => {
                e.preventDefault();
                scrollToTime(0);
              }}
            >
              {copy.finTour}
            </a>
          </div>
        </div>

        {/* Round floor plans button */}
        <a
          href="#floor-plans"
          className="round ld"
          aria-label="Floor plans"
          ref={roundRef}
          onClick={(e) => {
            e.preventDefault();
            openDrawer('floorplans');
          }}
        >
          <i />
          <i />
          <i />
        </a>
      </div>

      <div id="scroller" ref={scrollerRef} />

      <ConciergeDrawer
        mode={drawerMode}
        currentTime={drawerContextTime}
        currentLevelLabel={drawerContextLevel}
        onClose={() => setDrawerMode(null)}
        onJumpToTime={scrollToTime}
      />
    </>
  );
}
