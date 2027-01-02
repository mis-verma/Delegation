import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Contrast, Download, ExternalLink, FileText, Loader2, Minus, Plus, RotateCcw, RotateCw, Sun, Undo2, X } from 'lucide-react';
import { useCloseOnBack } from '../../lib/useCloseOnBack';
import { useExitGhost } from '../../lib/useExitGhost';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { SCREEN_FADE, SCREEN_LIFT } from '../ui/fullScreenMotion';
import { withWidth } from '../thumbImage/withWidth';
import { mediaKindFromSrc, type LightboxItem } from './mediaKind';

interface ImageLightboxProps {
  src: string | null;
  onClose: () => void;
  images?: string[];
  onChange?: (src: string) => void;
  items?: LightboxItem[];
  /** Rotate and enhance, for the people who have to judge someone else's photo. */
  tools?: boolean;
  /** Saves a photo turned with the tools, once the viewer moves on from it. */
  onRotate?: (src: string, quarterTurns: number) => void;
}

interface FrameProps {
  item: LightboxItem;
  index: number;
  count: number;
  noun: string;
  go: (step: number) => void;
  onClose: () => void;
  tools?: boolean;
  onTurn?: (quarterTurns: number) => void;
  onShown?: () => void;
}

interface View { scale: number; x: number; y: number }
interface Point { x: number; y: number }
interface Tune { brightness: number; contrast: number }
interface Geometry { w: number; h: number; fit: number; quarter: number }

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const DOUBLE_TAP_SCALE = 2.5;
const DOUBLE_TAP_MS = 280;
const TAP_SLOP_PX = 8;
const CLOSE_DRAG_PX = 96;
const SWIPE_PX = 80;
const BUTTON_STEP = 1.6;
/** Opens on this lighter copy; the full photo loads only when zoom or a large screen would show the difference. */
const PREVIEW_WIDTH = 1280;
const SOFT_BY = 1.2;
const FIT: View = { scale: 1, x: 0, y: 0 };
const ZERO: Point = { x: 0, y: 0 };
const PLAIN: Tune = { brightness: 1, contrast: 1 };
const TUNE_STEP = 0.15;
const TUNE_MIN = 0.4;
const TUNE_MAX = 2.2;
const FLAT_GEOMETRY: Geometry = { w: 0, h: 0, fit: 1, quarter: 0 };

const stepped = (value: number, step: number) => Math.min(TUNE_MAX, Math.max(TUNE_MIN, Number((value + step).toFixed(2))));

const CONTROL_BUTTON =
  'flex size-11 items-center justify-center rounded-full text-white transition-colors duration-150 ease-out hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-white/60 [-webkit-tap-highlight-color:transparent]';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

const KIND_NOUN: Record<LightboxItem['kind'], string> = { image: 'photo', video: 'video', pdf: 'PDF' };

const TopBar = ({ item, index, count, zoom }: { item: LightboxItem; index: number; count: number; zoom?: ReactNode }) => (
  <div
    style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
    className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 px-3"
  >
    {count > 1 ? (
      <span className="pointer-events-auto rounded-full bg-black/60 px-3 py-2 t-meta font-display font-semibold tabular-nums text-white" aria-live="polite" aria-atomic="true">
        {index + 1} of {count}
      </span>
    ) : <span />}
    {zoom}
    <div className="pointer-events-auto flex items-center gap-1">
      {item.kind === 'pdf' && (
        <a
          href={item.src}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open PDF in a new tab"
          title="Open in a new tab"
          className={`bg-black/60 ${CONTROL_BUTTON}`}
        >
          <ExternalLink size={18} aria-hidden="true" />
        </a>
      )}
      <a
        href={item.src}
        download={item.name ?? true}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Download ${KIND_NOUN[item.kind]}`}
        title="Download"
        className={`bg-black/60 ${CONTROL_BUTTON}`}
      >
        <Download size={18} aria-hidden="true" />
      </a>
      <DialogPrimitive.Close aria-label="Close preview" className={`bg-black/60 ${CONTROL_BUTTON}`}>
        <X size={20} aria-hidden="true" />
      </DialogPrimitive.Close>
    </div>
  </div>
);

const NavButtons = ({ count, noun, go }: { count: number; noun: string; go: (step: number) => void }) =>
  count > 1 ? (
    <>
      <button type="button" aria-label={`Previous ${noun}`} onClick={() => go(-1)} className={`absolute left-2 top-1/2 z-10 -translate-y-1/2 bg-black/60 ${CONTROL_BUTTON}`}>
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      <button type="button" aria-label={`Next ${noun}`} onClick={() => go(1)} className={`absolute right-2 top-1/2 z-10 -translate-y-1/2 bg-black/60 ${CONTROL_BUTTON}`}>
        <ChevronRight size={22} aria-hidden="true" />
      </button>
    </>
  ) : null;

const Caption = ({ name }: { name?: string | null }) =>
  name ? (
    <p
      style={{ paddingBottom: 'calc(var(--safe-bottom) + 0.75rem)' }}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center px-16"
    >
      <span className="max-w-full rounded-full bg-black/60 px-3 py-1.5 text-center t-meta font-display font-medium text-white line-clamp-2 break-all">{name}</span>
    </p>
  ) : null;

interface ToolbarProps {
  quarter: number;
  tune: Tune;
  touched: boolean;
  onRotate: (step: number) => void;
  onTune: (patch: Partial<Tune>) => void;
  onReset: () => void;
}

const TuneStepper = ({ icon: Icon, name, value, onStep }: { icon: typeof Sun; name: string; value: number; onStep: (step: number) => void }) => (
  <span className="flex items-center gap-0.5" role="group" aria-label={name}>
    <Icon size={16} className="mx-1 shrink-0 text-white/70" aria-hidden="true" />
    <button type="button" aria-label={`Less ${name.toLowerCase()}`} disabled={value <= TUNE_MIN} onClick={() => onStep(-TUNE_STEP)} className={CONTROL_BUTTON}>
      <Minus size={16} aria-hidden="true" />
    </button>
    <span className="min-w-10 text-center t-meta font-display font-semibold tabular-nums text-white" aria-live="polite">
      {Math.round(value * 100)}%
    </span>
    <button type="button" aria-label={`More ${name.toLowerCase()}`} disabled={value >= TUNE_MAX} onClick={() => onStep(TUNE_STEP)} className={CONTROL_BUTTON}>
      <Plus size={16} aria-hidden="true" />
    </button>
  </span>
);

const Toolbar = ({ quarter, tune, touched, onRotate, onTune, onReset }: ToolbarProps) => (
  <div
    style={{ paddingBottom: 'calc(var(--safe-bottom) + 0.75rem)' }}
    className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-3"
  >
    <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-0.5 overflow-x-auto rounded-full bg-black/70 p-1 backdrop-blur-sm">
      <button type="button" aria-label="Rotate left" title="Rotate left (R)" onClick={() => onRotate(-1)} className={CONTROL_BUTTON}>
        <RotateCcw size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Rotate right" title="Rotate right (R)" onClick={() => onRotate(1)} className={CONTROL_BUTTON}>
        <RotateCw size={18} aria-hidden="true" />
      </button>
      <span className="mx-1 h-6 w-px shrink-0 bg-white/20" aria-hidden="true" />
      <TuneStepper icon={Sun} name="Brightness" value={tune.brightness} onStep={(step) => onTune({ brightness: stepped(tune.brightness, step) })} />
      <TuneStepper icon={Contrast} name="Contrast" value={tune.contrast} onStep={(step) => onTune({ contrast: stepped(tune.contrast, step) })} />
      <button type="button" aria-label="Undo the rotate and enhance changes" title="Reset" disabled={!touched && quarter === 0} onClick={onReset} className={CONTROL_BUTTON}>
        <Undo2 size={16} aria-hidden="true" />
      </button>
    </div>
  </div>
);

const isMediaTarget = (target: EventTarget | null) =>
  target instanceof HTMLMediaElement || target instanceof HTMLIFrameElement || target instanceof HTMLObjectElement;

const MediaFrame = ({ item, index, count, noun, go }: FrameProps) => {
  const coarse = useMediaQuery('(pointer: coarse)');
  const start = useRef<{ x: number; y: number } | null>(null);
  const label = item.name ?? `${KIND_NOUN[item.kind]} ${index + 1} of ${count}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isMediaTarget(e.target)) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    start.current = isMediaTarget(e.target) || e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const from = start.current;
    start.current = null;
    if (!from || count < 2) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  };

  const pdfCard = (
    <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-6 text-center text-white">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-white/15" aria-hidden="true">
        <FileText size={28} />
      </span>
      <span className="flex flex-col gap-1">
        <span className="t-card font-display font-semibold line-clamp-2 break-all">{item.name ?? 'PDF document'}</span>
        <span className="t-meta text-white/75">This file opens best in your phone's PDF viewer.</span>
      </span>
      <span className="flex w-full flex-col gap-2 sm:flex-row">
        <a
          href={item.src}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 t-card font-display font-semibold text-black outline-none transition-[opacity,transform,scale] duration-150 ease-out hover:opacity-90 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <ExternalLink size={16} aria-hidden="true" />
          Open
        </a>
        <a
          href={item.src}
          download={item.name ?? true}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-white/30 px-4 t-card font-display font-semibold text-white outline-none transition-[border-color,transform,scale] duration-150 ease-out hover:border-white/60 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <Download size={16} aria-hidden="true" />
          Download
        </a>
      </span>
    </div>
  );

  return (
    <>
      <div
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        className="absolute inset-0 flex items-center justify-center px-3 pt-[calc(env(safe-area-inset-top)+4.5rem)] pb-[calc(var(--safe-bottom)+4rem)] sm:px-16"
      >
        {item.kind === 'video' ? (
          <video
            src={item.src}
            controls
            playsInline
            preload="metadata"
            aria-label={label}
            className="max-h-full max-w-full rounded-lg bg-black"
          >
            <a href={item.src} className="text-white underline">Download the video</a>
          </video>
        ) : coarse ? (
          pdfCard
        ) : (
          <iframe src={item.src} title={label} className="size-full max-w-5xl rounded-lg border-0 bg-white" />
        )}
      </div>
      <TopBar item={item} index={index} count={count} />
      <NavButtons count={count} noun={noun} go={go} />
      {item.kind === 'video' && <Caption name={item.name} />}
    </>
  );
};

const ImageFrame = ({ item, index, count, noun, go, onClose, tools = false, onTurn, onShown }: FrameProps) => {
  const src = item.src;
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const geometry = useRef<Geometry>(FLAT_GEOMETRY);
  const viewRef = useRef<View>(FIT);
  const dragRef = useRef<Point>(ZERO);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ dist: number; mid: Point; view: View } | null>(null);
  const pan = useRef<{ start: Point; view: View } | null>(null);
  const tap = useRef<{ t: number; moved: boolean; backdrop: boolean } | null>(null);
  const lastTap = useRef<{ at: Point; t: number } | null>(null);
  const [view, setViewState] = useState<View>(FIT);
  const [drag, setDragState] = useState<Point>(ZERO);
  const [smooth, setSmooth] = useState(false);
  const [quarter, setQuarter] = useState(0);
  const [fit, setFit] = useState(1);
  const [tune, setTune] = useState<Tune>(PLAIN);
  const [loaded, setLoaded] = useState(false);
  const [full, setFull] = useState(false);
  const fullAsked = useRef(false);

  const setView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  const setDrag = useCallback((next: Point) => {
    dragRef.current = next;
    setDragState(next);
  }, []);

  // Panning is clamped to the box the picture really covers, which swaps width for height
  // once it is turned a quarter turn, so a rotated photo still stops at its own edges.
  const clampView = useCallback((v: View): View => {
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale));
    const stage = stageRef.current;
    const g = geometry.current;
    if (scale <= MIN_SCALE) return FIT;
    if (!stage || !g.w || !g.h) return { ...v, scale };
    const turned = g.quarter % 2 === 1;
    const boxW = (turned ? g.h : g.w) * g.fit * scale;
    const boxH = (turned ? g.w : g.h) * g.fit * scale;
    const maxX = Math.max(0, (boxW - stage.clientWidth) / 2);
    const maxY = Math.max(0, (boxH - stage.clientHeight) / 2);
    return { scale, x: Math.min(maxX, Math.max(-maxX, v.x)), y: Math.min(maxY, Math.max(-maxY, v.y)) };
  }, []);

  const localPoint = useCallback((clientX: number, clientY: number): Point => {
    const rect = stageRef.current?.getBoundingClientRect();
    return rect ? { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 } : ZERO;
  }, []);

  const zoomTo = useCallback((nextScale: number, at: Point = ZERO, animate = true) => {
    const current = viewRef.current;
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
    const ratio = scale / current.scale;
    setSmooth(animate);
    setView(clampView({ scale, x: at.x - (at.x - current.x) * ratio, y: at.y - (at.y - current.y) * ratio }));
  }, [clampView, setView]);

  const multiple = count > 1;

  useEffect(() => { onTurn?.(quarter); }, [onTurn, quarter]);

  const rotate = useCallback((step: number) => {
    setSmooth(true);
    setQuarter((q) => (q + step + 4) % 4);
    setView(FIT);
  }, [setView]);

  const resetTools = useCallback(() => {
    setSmooth(true);
    setQuarter(0);
    setTune(PLAIN);
    setView(FIT);
  }, [setView]);

  // A quarter turn stands the picture's box on its end, so shrink it back inside the stage.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return undefined;
    const measure = () => {
      const w = img.clientWidth;
      const h = img.clientHeight;
      if (!w || !h) return;
      const next = quarter % 2 === 0 ? 1 : Math.min(stage.clientWidth / h, stage.clientHeight / w, 1);
      geometry.current = { w, h, fit: next, quarter };
      setFit(next);
      setView(clampView(viewRef.current));
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(stage);
    watcher.observe(img);
    return () => watcher.disconnect();
  }, [quarter, src, clampView, setView]);

  useEffect(() => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!loaded || fullAsked.current || !stage || !img || img.naturalWidth < PREVIEW_WIDTH) return;
    const fitted = Math.min(stage.clientWidth, (stage.clientHeight * img.naturalWidth) / img.naturalHeight);
    if (fitted * view.scale * Math.min(window.devicePixelRatio, 2) <= img.naturalWidth * SOFT_BY) return;
    fullAsked.current = true;
    const sharp = new Image();
    sharp.src = src;
    sharp.decode().then(() => setFull(true), () => undefined);
  }, [loaded, view.scale, src]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomTo(viewRef.current.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), localPoint(e.clientX, e.clientY), false);
    };
    const block = (e: Event) => e.preventDefault();
    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('gesturestart', block);
    stage.addEventListener('gesturechange', block);
    return () => {
      stage.removeEventListener('wheel', onWheel);
      stage.removeEventListener('gesturestart', block);
      stage.removeEventListener('gesturechange', block);
    };
  }, [zoomTo, localPoint]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') zoomTo(viewRef.current.scale * BUTTON_STEP);
      else if (e.key === '-') zoomTo(viewRef.current.scale / BUTTON_STEP);
      else if (e.key === '0') zoomTo(1);
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (tools && (e.key === 'r' || e.key === 'R')) rotate(e.shiftKey ? -1 : 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomTo, go, tools, rotate]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setSmooth(false);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.max(1, distance(a!, b!)), mid: localPoint(middle(a!, b!).x, middle(a!, b!).y), view: viewRef.current };
      pan.current = null;
      tap.current = null;
      return;
    }
    pan.current = { start: { x: e.clientX, y: e.clientY }, view: viewRef.current };
    tap.current = { t: Date.now(), moved: false, backdrop: e.target === e.currentTarget };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const p = pinch.current;
      const mid = middle(a!, b!);
      const next = localPoint(mid.x, mid.y);
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, p.view.scale * (distance(a!, b!) / p.dist)));
      const anchorX = (p.mid.x - p.view.x) / p.view.scale;
      const anchorY = (p.mid.y - p.view.y) / p.view.scale;
      setView(clampView({ scale, x: next.x - anchorX * scale, y: next.y - anchorY * scale }));
      return;
    }
    const p = pan.current;
    if (!p) return;
    const dx = e.clientX - p.start.x;
    const dy = e.clientY - p.start.y;
    if (tap.current && Math.hypot(dx, dy) > TAP_SLOP_PX) tap.current.moved = true;
    if (viewRef.current.scale > MIN_SCALE) {
      setView(clampView({ ...viewRef.current, x: p.view.x + dx, y: p.view.y + dy }));
    } else if (e.pointerType !== 'mouse' && tap.current?.moved) {
      setDrag(Math.abs(dx) > Math.abs(dy) && multiple ? { x: dx, y: 0 } : { x: 0, y: Math.max(0, dy) });
    }
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);

    if (pinch.current) {
      if (pointers.current.size < 2) pinch.current = null;
      if (viewRef.current.scale < 1.02) setView(FIT);
      const rest = [...pointers.current.values()][0];
      pan.current = rest ? { start: rest, view: viewRef.current } : null;
      tap.current = null;
      return;
    }

    const started = tap.current;
    const moved = dragRef.current;
    pan.current = null;
    tap.current = null;
    if (moved.x !== 0 || moved.y !== 0) {
      setSmooth(true);
      setDrag(ZERO);
      if (moved.y > CLOSE_DRAG_PX && moved.y > Math.abs(moved.x)) onClose();
      else if (Math.abs(moved.x) > SWIPE_PX) go(moved.x < 0 ? 1 : -1);
      return;
    }
    if (!started || started.moved) return;

    const now = Date.now();
    const at = localPoint(e.clientX, e.clientY);
    const previous = lastTap.current;
    if (previous && now - previous.t < DOUBLE_TAP_MS && distance(previous.at, at) < 32) {
      lastTap.current = null;
      if (viewRef.current.scale > 1.05) zoomTo(1);
      else zoomTo(DOUBLE_TAP_SCALE, at);
      return;
    }
    lastTap.current = { at, t: now };
    if (started.backdrop && viewRef.current.scale === MIN_SCALE) onClose();
  };

  const transform = `translate3d(${view.x + drag.x}px, ${view.y + drag.y}px, 0) scale(${view.scale * fit}) rotate(${quarter * 90}deg)`;
  const percent = Math.round(view.scale * 100);
  const tuned = tune.brightness !== PLAIN.brightness || tune.contrast !== PLAIN.contrast;

  return (
    <>
      <div
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="absolute inset-0 flex touch-none select-none items-center justify-center overflow-hidden overscroll-contain"
      >
        {!loaded && <Loader2 size={28} className="pointer-events-none absolute text-white/70 motion-safe:animate-spin" aria-hidden="true" />}
        <img
          ref={imgRef}
          src={full ? src : withWidth(src, PREVIEW_WIDTH)}
          onLoad={() => { setLoaded(true); onShown?.(); }}
          onError={() => { if (full) setLoaded(true); else setFull(true); }}
          alt={item.name ?? (multiple ? `Photo ${index + 1} of ${count}` : 'Photo')}
          draggable={false}
          style={{
            transform,
            transition: smooth ? 'transform 180ms ease-out' : 'none',
            filter: tuned ? `brightness(${tune.brightness}) contrast(${tune.contrast})` : undefined,
            opacity: drag.y > 0 ? 1 - Math.min(0.5, drag.y / 400) : 1,
            cursor: view.scale > MIN_SCALE ? 'grab' : 'zoom-in',
          }}
          className="max-h-full max-w-full object-contain will-change-transform"
        />
      </div>

      <TopBar
        item={item}
        index={index}
        count={count}
        zoom={
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-black/60 p-0.5 max-sm:pointer-coarse:hidden">
            <button type="button" aria-label="Zoom out" disabled={view.scale <= MIN_SCALE} onClick={() => zoomTo(viewRef.current.scale / BUTTON_STEP)} className={CONTROL_BUTTON}>
              <Minus size={18} aria-hidden="true" />
            </button>
            <span className="min-w-11 text-center t-meta font-display font-semibold tabular-nums text-white" aria-live="polite">{percent}%</span>
            <button type="button" aria-label="Zoom in" disabled={view.scale >= MAX_SCALE} onClick={() => zoomTo(viewRef.current.scale * BUTTON_STEP)} className={CONTROL_BUTTON}>
              <Plus size={18} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Fit to screen" disabled={view.scale <= MIN_SCALE} onClick={() => zoomTo(1)} className={CONTROL_BUTTON}>
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          </div>
        }
      />
      <NavButtons count={count} noun={noun} go={go} />
      {tools ? (
        <Toolbar
          quarter={quarter}
          tune={tune}
          touched={tuned}
          onRotate={rotate}
          onTune={(patch) => setTune((t) => ({ ...t, ...patch }))}
          onReset={resetTools}
        />
      ) : view.scale === MIN_SCALE && <Caption name={item.name} />}
    </>
  );
};

export const ImageLightbox = ({ src, onClose, images, onChange, items, tools = false, onRotate }: ImageLightboxProps) => {
  const open = !!src;
  const turned = useRef(0);
  const gallery = useMemo<LightboxItem[]>(() => {
    if (!src) return [];
    if (items?.some((i) => i.src === src)) return items;
    if (images?.includes(src)) return images.map((s) => ({ src: s, kind: 'image' as const }));
    return [{ src, kind: mediaKindFromSrc(src) }];
  }, [src, items, images]);
  const index = Math.max(0, gallery.findIndex((i) => i.src === src));
  const item = gallery[index];
  const count = onChange ? gallery.length : 1;
  const noun = gallery.every((i) => i.kind === 'image') ? 'photo' : 'file';
  const saveTurn = useCallback(() => {
    const quarterTurns = turned.current;
    turned.current = 0;
    if (quarterTurns !== 0 && item) onRotate?.(item.src, quarterTurns);
  }, [item, onRotate]);
  const close = useCallback(() => { saveTurn(); onClose(); }, [saveTurn, onClose]);
  useCloseOnBack(open, close, { enabled: true });
  const go = useCallback((step: number) => {
    if (!onChange || gallery.length < 2) return;
    const next = gallery[(index + step + gallery.length) % gallery.length];
    if (!next) return;
    saveTurn();
    onChange(next.src);
  }, [onChange, gallery, index, saveTurn]);
  const onTurn = useCallback((quarterTurns: number) => { turned.current = quarterTurns; }, []);
  const preloadBeside = () => {
    if (count < 2) return;
    for (const beside of [gallery[(index + 1) % count], gallery[(index - 1 + count) % count]]) {
      if (beside?.kind === 'image') new Image().src = withWidth(beside.src, PREVIEW_WIDTH);
    }
  };
  const overlayRef = useExitGhost<HTMLDivElement>();
  const contentRef = useExitGhost<HTMLDivElement>();
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    returnFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }, [open]);

  const restoreFocus = (e: Event) => {
    const target = returnFocusRef.current;
    returnFocusRef.current = null;
    if (target && target.isConnected) {
      e.preventDefault();
      target.focus({ preventScroll: true });
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay ref={overlayRef} className={`fixed inset-0 z-[90] bg-black/90 ${SCREEN_FADE}`} />
        <DialogPrimitive.Content ref={contentRef} aria-label="Preview" aria-describedby={undefined} onCloseAutoFocus={restoreFocus} className={`fixed inset-0 z-[90] outline-none ${SCREEN_LIFT}`}>
          <DialogPrimitive.Title className="sr-only">{item?.name ?? 'Preview'}</DialogPrimitive.Title>
          {item && (item.kind === 'image'
            ? <ImageFrame key={item.src} item={item} index={index} count={count} noun={noun} go={go} onClose={close} tools={tools} onTurn={onTurn} onShown={preloadBeside} />
            : <MediaFrame key={item.src} item={item} index={index} count={count} noun={noun} go={go} onClose={close} />)}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
