"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import benchmark from "@/data/benchmark.json";
import run from "@/data/story-run.json";
import { GRID, SECTOR_IDS } from "@/lib/live/grid";
import { heatColor } from "@/lib/visuals";
import { BeforeAfter } from "./BeforeAfter";
import styles from "./story.module.css";

type ChapterId = "situation" | "task" | "action" | "result";

interface Beat {
  id: string;
  chapter: ChapterId;
  top: number;
}

const CHAPTERS: { id: ChapterId; number: string; label: string; short: string }[] = [
  { id: "situation", number: "01", label: "Situation", short: "Before" },
  { id: "task", number: "02", label: "Task", short: "Task" },
  { id: "action", number: "03", label: "Action", short: "Action" },
  { id: "result", number: "04", label: "Result", short: "Result" },
];

const SECTORS = run.sectors as Record<string, { score: number; order: number; gpu: number }>;
const RANK = new Map(
  [...SECTOR_IDS]
    .sort((a, b) => SECTORS[a].score - SECTORS[b].score)
    .map((id, i) => [id, i / (SECTOR_IDS.length - 1)]),
);
const GRID_STYLE = {
  gridTemplate: `repeat(${GRID}, minmax(0, 1fr)) / repeat(${GRID}, minmax(0, 1fr))`,
};
const CROPS = ["p6", "m6", "j16", "p16"] as const;
const seconds = (ms: number) => (ms / 1000).toFixed(1);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Animates from 0 to 1 once a beat becomes active. Resets when it is no longer active. */
function useBeatProgress(active: boolean, duration: number): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!active) {
      setValue(0);
      return;
    }
    if (reducedMotion()) {
      setValue(1);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const progress = clamp((now - started) / duration);
      setValue(1 - Math.pow(1 - progress, 3));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, duration]);

  return value;
}

/**
 * A chapter made of whole-viewport beats. The visual stays pinned while the
 * reader moves one viewport per beat, so a caption never shares the screen
 * with a half-finished animation.
 */
function Scene({
  id,
  beats,
  children,
}: {
  id: ChapterId;
  beats: number;
  children: (beat: number) => ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    let frame = 0;
    const node = ref.current;
    if (!node) return;
    const scroller = node.closest<HTMLElement>("[data-story-scroll]");

    const measure = () => {
      frame = 0;
      const box = node.getBoundingClientRect();
      const containerTop = scroller?.getBoundingClientRect().top ?? 0;
      const viewport = scroller?.clientHeight ?? window.innerHeight;
      const next = Math.min(beats - 1, Math.max(0, Math.round(-(box.top - containerTop) / viewport)));
      setBeat((current) => (current === next ? current : next));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(measure);
    };
    measure();
    const target: HTMLElement | Window = scroller ?? window;
    target.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    const observer = scroller && "ResizeObserver" in window ? new ResizeObserver(onScroll) : null;
    if (observer && scroller) observer.observe(scroller);
    return () => {
      cancelAnimationFrame(frame);
      target.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      observer?.disconnect();
    };
  }, [beats]);

  return (
    <section
      className={styles.scene}
      id={id}
      ref={ref}
      style={{ height: `${beats * 100}svh` }}
    >
      {Array.from({ length: beats }, (_, i) => (
        <span
          aria-hidden="true"
          className={styles.snap}
          data-beat-id={`${id}-${i}`}
          data-chapter={id}
          data-story-beat
          key={i}
          style={{ top: `${i * 100}svh` }}
        />
      ))}
      <div className={styles.pin}>{children(beat)}</div>
    </section>
  );
}

/** Shows one caption per beat. */
function Captions({ current, items }: { current: number; items: ReactNode[] }) {
  return (
    <div aria-live="polite" className={styles.captions}>
      {items.map((item, i) => (
        <div
          aria-hidden={i !== current}
          className={i === current ? styles.captionOn : styles.caption}
          key={i}
        >
          {item}
        </div>
      ))}
    </div>
  );
}

function Situation() {
  return (
    <Scene beats={4} id="situation">
      {(beat) => {
        const after = beat >= 1;
        const zoom = beat >= 3 ? 1.075 : beat >= 2 ? 1.035 : 1;
        return (
          <>
            <div className={styles.beach} style={{ transform: `scale(${zoom})` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="Fort Myers Beach from above in December 2021" src="/story/beach-before.jpg" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="The same place on 30 September 2022, with buildings gone and debris everywhere"
                className={styles.beachAfter}
                src="/story/beach-after.jpg"
                style={{ clipPath: after ? "inset(0 0 0 0%)" : "inset(0 0 0 100%)" }}
              />
              {beat === 1 ? <span className={styles.wipe} /> : null}
            </div>
            <div
              className={styles.shade}
              style={{ opacity: beat >= 3 ? 1 : beat >= 2 ? 0.9 : 0.76 }}
            />
            <Captions
              current={beat}
              items={[
                <div key="0">
                  <h1>Where do you look first?</h1>
                  <p>Fort Myers Beach, Florida. December 2021.</p>
                </div>,
                <div key="1">
                  <h2>Then Hurricane Ian arrived.</h2>
                  <p>The same streets on 30 September 2022, two days after landfall.</p>
                </div>,
                <div key="2">
                  <h2>The pictures come fast. People can&apos;t.</h2>
                  <p>
                    One NOAA flight on 29 September returned <strong>452 large images</strong>. Somebody has to
                    study every one.
                  </p>
                </div>,
                <div key="3">
                  <h2>So the hard part is not seeing.</h2>
                  <p>It is deciding what deserves a person&apos;s attention before the rest.</p>
                </div>,
              ]}
            />
          </>
        );
      }}
    </Scene>
  );
}

function TaskVisual({ beat }: { beat: number }) {
  const sweep = useBeatProgress(beat === 1, 1000);
  const zones = run.assessment.zones.map((zone) => zone.sector);
  const shown = beat === 0 ? 0 : beat === 1 ? Math.round(sweep * SECTOR_IDS.length) : SECTOR_IDS.length;
  return (
    <div className={styles.split}>
            <Captions
              current={beat}
              items={[
                <div key="0">
                  <h2>Take one of those images.</h2>
                  <p>Cape Coral, Florida, the day after landfall. It covers about 1.4 km from top to bottom.</p>
                </div>,
                <div key="1">
                  <h2>Check all of it.</h2>
                  <p className={styles.count}>
                    <strong>{shown}</strong> of 256 sectors
                  </p>
                  <p>No skipping water, trees or empty ground.</p>
                </div>,
                <div key="2">
                  <h2>Give people a short list.</h2>
                  <p>Three places at most, with the evidence, the doubts and what to check. The decision stays with them.</p>
                </div>,
              ]}
            />
            <div className={styles.map}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="NOAA aerial image of Cape Coral after Hurricane Ian" src="/imagery/scene-overview.jpg" />
              <div className={styles.cells} style={GRID_STYLE}>
                {SECTOR_IDS.map((id, i) => {
                  const zone = beat >= 2 ? zones.indexOf(id) : -1;
                  const className =
                    beat === 0
                      ? undefined
                      : beat === 1
                        ? i < shown
                          ? styles.cellLine
                          : undefined
                        : zone >= 0
                          ? styles.cellZone
                          : styles.cellDim;
                  return (
                    <span className={className} key={id}>
                      {zone >= 0 ? zone + 1 : null}
                    </span>
                  );
                })}
              </div>
            </div>
    </div>
  );
}

function Task() {
  return (
    <Scene beats={3} id="task">
      {(beat) => <TaskVisual beat={beat} />}
    </Scene>
  );
}

function ActionVisual({ beat }: { beat: number }) {
  // Hooks stay in the same order for every beat.
  const animatedFill = useBeatProgress(beat === 1, run.screenMs);
  const fill = beat === 1 ? animatedFill : beat >= 2 ? 1 : 0;
  const batches = fill * 8.99;
  const inspecting = beat >= 2;
  const reporting = beat >= 3;
  const [plan, inspect] = run.decisions;
  const zones = run.assessment.zones.map((zone) => zone.sector);
  return (
    <div className={styles.split}>
            <Captions
              current={beat}
              items={[
                <div key="0">
                  <p className={styles.who}>Claude decides</p>
                  <h2>What should we search for?</h2>
                  <blockquote>{plan.reason}</blockquote>
                  <p>It chose: {plan.detail}.</p>
                </div>,
                <div key="1">
                  <p className={styles.who}>Modal runs it</p>
                  <h2>Four GPUs score every sector.</h2>
                  <ul className={styles.gpus}>
                    {[0, 1, 2, 3].map((gpu) => {
                      const done = SECTOR_IDS.filter(
                        (id) => SECTORS[id].gpu === gpu && SECTORS[id].order < batches,
                      );
                      return (
                        <li key={gpu}>
                          GPU {gpu + 1}
                          <span>
                            <i style={{ width: `${(done.length / 64) * 100}%` }} />
                          </span>
                          {done.length}
                        </li>
                      );
                    })}
                  </ul>
                  <p>256 sectors in {seconds(run.screenMs)} seconds.</p>
                </div>,
                <div key="2">
                  <p className={styles.who}>Claude doubts</p>
                  <h2>A high score is not an answer.</h2>
                  <blockquote>{inspect.reason}</blockquote>
                  <p>Modal sends back those four sectors at full resolution.</p>
                </div>,
                <div key="3">
                  <p className={styles.who}>Claude reports</p>
                  <h2>Three to check. One ruled out.</h2>
                  <p>
                    <strong>M6:</strong> {run.assessment.dismissed[0].reason}
                  </p>
                </div>,
              ]}
            />
            <div className={styles.map}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="The same image, coloured by how each sector ranked" src="/imagery/scene-overview.jpg" />
              <div className={styles.cells} style={GRID_STYLE}>
                {SECTOR_IDS.map((id) => {
                  const level = RANK.get(id)!;
                  const scored = SECTORS[id].order < batches;
                  const zone = reporting ? zones.indexOf(id) : -1;
                  const picked = inspecting && run.inspected.includes(id);
                  return (
                    <span
                      className={zone >= 0 ? styles.cellZone : picked ? styles.cellPicked : undefined}
                      key={id}
                      style={
                        scored && zone < 0
                          ? { background: heatColor(level, level ** 3 * (inspecting ? 0.35 : 0.7)) }
                          : undefined
                      }
                    >
                      {zone >= 0 ? zone + 1 : null}
                    </span>
                  );
                })}
              </div>
              {inspecting ? (
                <div className={styles.crops}>
                  {CROPS.map((id, i) => {
                    const upper = id.toUpperCase();
                    const zone = reporting ? zones.indexOf(upper) : -1;
                    const ruledOut = reporting && zone < 0;
                    return (
                      <figure
                        className={ruledOut ? styles.cropRuled : undefined}
                        key={id}
                        style={{ animationDelay: `${i * 75}ms` }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img alt={`Full-resolution view of sector ${upper}`} src={`/story/${id}-after.jpg`} />
                        <figcaption>
                          {ruledOut ? `${upper} · ruled out` : zone >= 0 ? `${zone + 1} · ${upper}` : upper}
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              ) : null}
            </div>
    </div>
  );
}

function Action() {
  return (
    <Scene beats={4} id="action">
      {(beat) => <ActionVisual beat={beat} />}
    </Scene>
  );
}

function Result() {
  const speedup = (benchmark.sequentialMs / benchmark.parallelMs).toFixed(1);
  return (
    <section aria-label="Result" className={styles.result} id="result">
      <div
        className={`${styles.resultBeat} ${styles.resultHead}`}
        data-beat-id="result-head"
        data-chapter="result"
        data-story-beat
      >
        <h2>From a whole neighbourhood to three places, in {seconds(run.totalMs)} seconds.</h2>
        <p>
          Fanning the work out on Modal made the scan {speedup} times faster than sending it one batch at a time:{" "}
          {seconds(benchmark.parallelMs)} seconds instead of {seconds(benchmark.sequentialMs)}, the median of{" "}
          {benchmark.runs} warm runs.
        </p>
      </div>

      <article
        className={`${styles.resultBeat} ${styles.finding}`}
        data-beat-id="result-p6"
        data-chapter="result"
        data-story-beat
      >
        <BeforeAfter alt="Sector P6 in Cape Coral" sector="p6" />
        <div>
          <p className={styles.who}>Its first choice</p>
          <h3>Right place. Wrong story.</h3>
          <p>
            The agent called P6 a &ldquo;candidate destroyed canal-front house&rdquo;, with high confidence. It never
            saw a picture from before the storm.
          </p>
          <p>
            We found one. <strong>Nine months earlier the lot was empty</strong>, so this was probably a house still
            being built. Drag the slider right to see.
          </p>
          <p>The wreckage is real and worth a visit. What it means still took a person.</p>
        </div>
      </article>

      <article
        className={`${styles.resultBeat} ${styles.finding}`}
        data-beat-id="result-m6"
        data-chapter="result"
        data-story-beat
      >
        <BeforeAfter alt="Sector M6 in Cape Coral" sector="m6" />
        <div>
          <p className={styles.who}>What it ruled out</p>
          <h3>Not every ruin is a ruin.</h3>
          <p>From above, M6 looks broken too. The agent looked closer and said it was a house being built.</p>
          <p>The earlier picture shows an empty field, which fits.</p>
        </div>
      </article>

      <div
        className={`${styles.resultBeat} ${styles.closingBeat}`}
        data-beat-id="result-closing"
        data-chapter="result"
        data-story-beat
      >
        <div className={styles.closing}>
          <h2>FIRSTLIGHT does not replace the people who decide.</h2>
          <p>It gets them to the right picture sooner. Next, we would give the agent the &ldquo;before&rdquo; picture too.</p>
          <Link href="/">Run it live</Link>
        </div>
        <footer>
          <p>
            The run shown was recorded on 16 December 2026. Scores rank sectors; they are not damage probabilities, and
            every finding needs human checking.
          </p>
          <p>
            After the storm: NOAA National Geodetic Survey. Before: USDA National Agriculture Imagery Program, December
            2021, from NOAA Digital Coast.
          </p>
        </footer>
      </div>
    </section>
  );
}

export function StarStory() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const beatsRef = useRef<Beat[]>([]);
  const currentRef = useRef(0);
  const targetRef = useRef(0);
  const [beats, setBeats] = useState<Beat[]>([]);
  const [current, setCurrent] = useState(0);
  const [overall, setOverall] = useState(0);

  const refreshBeats = useCallback(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const containerTop = scroller.getBoundingClientRect().top;
    const list = [...scroller.querySelectorAll<HTMLElement>("[data-story-beat]")]
      .map((node) => ({
        id: node.dataset.beatId ?? "",
        chapter: (node.dataset.chapter ?? "situation") as ChapterId,
        top: Math.round(node.getBoundingClientRect().top - containerTop + scroller.scrollTop),
      }))
      .sort((a, b) => a.top - b.top);
    beatsRef.current = list;
    setBeats(list);
  }, []);

  useEffect(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;
    refreshBeats();
    const observer = "ResizeObserver" in window ? new ResizeObserver(refreshBeats) : null;
    observer?.observe(content);
    window.addEventListener("resize", refreshBeats);
    document.fonts?.ready.then(refreshBeats).catch(() => {});
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", refreshBeats);
    };
  }, [refreshBeats]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const list = beatsRef.current;
      const top = scroller.scrollTop;
      const max = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      setOverall(clamp(top / max));
      if (!list.length) return;
      const threshold = scroller.clientHeight * 0.45;
      let index = 0;
      for (let i = 0; i < list.length; i++) {
        if (top + threshold >= list[i].top) index = i;
      }
      if (index !== currentRef.current) {
        currentRef.current = index;
        setCurrent(index);
      }
      if (Math.abs(top - list[index].top) < 6) {
        targetRef.current = index;
      }
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", onScroll);
    };
  }, [beats.length]);

  const goToBeat = useCallback((index: number, instant = false) => {
    const list = beatsRef.current;
    const scroller = scrollRef.current;
    if (!list.length || !scroller) return;
    const next = Math.max(0, Math.min(list.length - 1, index));
    targetRef.current = next;
    if (reducedMotion() || instant) {
      const previous = scroller.style.scrollBehavior;
      scroller.style.scrollBehavior = "auto";
      scroller.scrollTop = list[next].top;
      scroller.style.scrollBehavior = previous;
    } else {
      scroller.scrollTo({ top: list[next].top, behavior: "smooth" });
    }
  }, []);

  const goToChapter = useCallback(
    (chapter: ChapterId) => {
      const list = beatsRef.current;
      const index = list.findIndex((beat) => beat.chapter === chapter);
      if (index < 0) return;
      goToBeat(index, Math.abs(index - targetRef.current) > 2);
    },
    [goToBeat],
  );

  // One wheel/trackpad gesture advances one beat. Without this, a small wheel
  // nudge snaps back to the same beat and feels stuck.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    let accumulated = 0;
    let lastEvent = 0;
    let lockedUntil = 0;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      const now = performance.now();
      if (now < lockedUntil) {
        accumulated = 0;
        return;
      }
      if (now - lastEvent > 180) accumulated = 0;
      lastEvent = now;
      accumulated += event.deltaY;
      if (Math.abs(accumulated) < 35) return;
      const direction = accumulated > 0 ? 1 : -1;
      accumulated = 0;
      const next = targetRef.current + direction;
      if (next < 0 || next >= beatsRef.current.length) return;
      lockedUntil = now + 720;
      goToBeat(next);
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, [goToBeat]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.repeat) return;
      if (event.code === "Space" && target && ["BUTTON", "A"].includes(target.tagName)) return;

      const nextKeys = ["ArrowDown", "ArrowRight", "PageDown", "Space"];
      const prevKeys = ["ArrowUp", "ArrowLeft", "PageUp"];
      if (nextKeys.includes(event.code) || nextKeys.includes(event.key)) {
        event.preventDefault();
        goToBeat(targetRef.current + 1);
      } else if (prevKeys.includes(event.code) || prevKeys.includes(event.key)) {
        event.preventDefault();
        goToBeat(targetRef.current - 1);
      } else if (event.key === "Home") {
        event.preventDefault();
        goToBeat(0);
      } else if (event.key === "End") {
        event.preventDefault();
        goToBeat(beatsRef.current.length - 1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goToBeat]);

  const currentBeat = beats[current];
  const activeChapter = currentBeat?.chapter ?? "situation";
  const total = beats.length || 15;
  const atEnd = current >= total - 1;

  return (
    <main className={styles.story}>
      <div aria-hidden="true" className={styles.progressTrack}>
        <span style={{ width: `${overall * 100}%` }} />
      </div>

      <div className={styles.scroll} data-story-scroll ref={scrollRef}>
        <div ref={contentRef}>
          <Situation />
          <Task />
          <Action />
          <Result />
        </div>
      </div>

      <aside aria-label="Story navigation" className={styles.hud}>
        <span aria-label={`Beat ${current + 1} of ${total}`} className={styles.hudCount}>
          {String(current + 1).padStart(2, "0")}
          <i>/</i>
          {String(total).padStart(2, "0")}
        </span>
        <nav aria-label="Chapters" className={styles.chapters}>
          {CHAPTERS.map((chapter) => (
            <button
              aria-current={activeChapter === chapter.id ? "step" : undefined}
              className={`${styles.chapter} ${activeChapter === chapter.id ? styles.chapterActive : ""}`}
              key={chapter.id}
              onClick={() => goToChapter(chapter.id)}
              title={`${chapter.number} ${chapter.label}`}
              type="button"
            >
              <b>{chapter.number}</b>
              <span className={styles.chapterLong}>{chapter.label}</span>
              <span className={styles.chapterShort}>{chapter.short}</span>
            </button>
          ))}
        </nav>
        <span className={styles.keyHint}>
          <kbd>Space</kbd> next
        </span>
        <span aria-hidden="true" className={styles.hudDivider} />
        <div className={styles.hudControls}>
          <button
            aria-label="Previous beat"
            className={styles.hudIconButton}
            disabled={current <= 0}
            onClick={() => goToBeat(targetRef.current - 1)}
            title="Previous (↑)"
            type="button"
          >
            <ChevronLeft size={17} />
          </button>
          <button
            aria-label={atEnd ? "Replay story from the beginning" : "Next beat"}
            className={styles.hudNext}
            onClick={() => goToBeat(atEnd ? 0 : targetRef.current + 1, atEnd)}
            title={atEnd ? "Replay" : "Next (Space or ↓)"}
            type="button"
          >
            {atEnd ? (
              <>
                <RotateCcw size={13} />
                <span>Replay</span>
              </>
            ) : (
              <>
                <span>Next</span>
                <ChevronRight size={16} />
              </>
            )}
          </button>
        </div>
      </aside>
    </main>
  );
}
