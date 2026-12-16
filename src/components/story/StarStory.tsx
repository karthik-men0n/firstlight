"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import benchmark from "@/data/benchmark.json";
import run from "@/data/story-run.json";
import { GRID, SECTOR_IDS } from "@/lib/live/grid";
import { heatColor } from "@/lib/visuals";
import { BeforeAfter } from "./BeforeAfter";
import styles from "./story.module.css";

const SECTORS = run.sectors as Record<string, { score: number; order: number; gpu: number }>;
const RANK = new Map(
  [...SECTOR_IDS]
    .sort((a, b) => SECTORS[a].score - SECTORS[b].score)
    .map((id, i) => [id, i / (SECTOR_IDS.length - 1)]),
);
const GRID_STYLE = {
  gridTemplate: `repeat(${GRID}, minmax(0, 1fr)) / repeat(${GRID}, minmax(0, 1fr))`,
};
const seconds = (ms: number) => (ms / 1000).toFixed(1);
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** A tall section whose content stays pinned while `progress` goes from 0 to 1. */
function Scene({
  id,
  screens,
  children,
}: {
  id: string;
  screens: number;
  children: (progress: number) => ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const box = ref.current?.getBoundingClientRect();
      if (box) setProgress(clamp(-box.top / (box.height - window.innerHeight)));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section className={styles.scene} id={id} ref={ref} style={{ height: `${screens * 100}vh` }}>
      <div className={styles.pin}>{children(progress)}</div>
    </section>
  );
}

/** Shows one caption at a time as the scene progresses. */
function Captions({ progress, items }: { progress: number; items: ReactNode[] }) {
  const current = Math.min(items.length - 1, Math.floor(progress * items.length));
  return (
    <div className={styles.captions}>
      {items.map((item, i) => (
        <div className={i === current ? styles.captionOn : styles.caption} key={i}>
          {item}
        </div>
      ))}
    </div>
  );
}

function Situation() {
  return (
    <Scene id="situation" screens={5}>
      {(p) => {
        const wipe = clamp((p - 0.22) / 0.25);
        return (
          <>
            <div className={styles.beach}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="Fort Myers Beach from above in December 2021" src="/story/beach-before.jpg" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="The same place on 30 September 2022, with buildings gone and debris everywhere"
                src="/story/beach-after.jpg"
                style={{ clipPath: `inset(0 0 0 ${(1 - wipe) * 100}%)` }}
              />
              {wipe > 0 && wipe < 1 ? (
                <span className={styles.wipe} style={{ left: `${(1 - wipe) * 100}%` }} />
              ) : null}
            </div>
            <div className={styles.shade} />
            <Captions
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
              progress={p}
            />
          </>
        );
      }}
    </Scene>
  );
}

function Task() {
  return (
    <Scene id="task" screens={3.5}>
      {(p) => {
        const shown = Math.round(clamp((p - 0.25) / 0.45) * SECTOR_IDS.length);
        return (
          <div className={styles.split}>
            <Captions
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
              progress={p}
            />
            <div className={styles.map}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="NOAA aerial image of Cape Coral after Hurricane Ian" src="/imagery/scene-overview.jpg" />
              <div className={styles.cells} style={GRID_STYLE}>
                {SECTOR_IDS.map((id, i) => (
                  <span className={i < shown ? styles.cellLine : undefined} key={id} />
                ))}
              </div>
            </div>
          </div>
        );
      }}
    </Scene>
  );
}

function Action() {
  const [plan, inspect] = run.decisions;
  const zones = run.assessment.zones.map((zone) => zone.sector);
  return (
    <Scene id="action" screens={6}>
      {(p) => {
        const batches = Math.floor(clamp((p - 0.22) / 0.22) * 8.99);
        const inspecting = p >= 0.5;
        const reporting = p >= 0.75;
        return (
          <div className={styles.split}>
            <Captions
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
                      const done = SECTOR_IDS.filter((id) => SECTORS[id].gpu === gpu && SECTORS[id].order < batches);
                      return (
                        <li key={gpu}>
                          GPU {gpu + 1}
                          <span><i style={{ width: `${(done.length / 64) * 100}%` }} /></span>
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
                  <p><strong>M6:</strong> {run.assessment.dismissed[0].reason}</p>
                </div>,
              ]}
              progress={p}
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
                      style={scored ? { background: heatColor(level, level ** 3 * (inspecting ? 0.35 : 0.7)) } : undefined}
                    >
                      {zone >= 0 ? zone + 1 : null}
                    </span>
                  );
                })}
              </div>
              {inspecting ? (
                <div className={styles.crops}>
                  {["p6", "m6", "j16", "p16"].map((id) => (
                    <figure key={id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img alt={`Full-resolution view of sector ${id.toUpperCase()}`} src={`/story/${id}-after.jpg`} />
                      <figcaption>{id.toUpperCase()}</figcaption>
                    </figure>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        );
      }}
    </Scene>
  );
}

function Result() {
  const speedup = (benchmark.sequentialMs / benchmark.parallelMs).toFixed(1);
  return (
    <section className={styles.result} id="result">
      <div className={styles.resultHead}>
        <h2>From a whole neighbourhood to three places, in {seconds(run.totalMs)} seconds.</h2>
        <p>
          Fanning the work out on Modal made the scan {speedup} times faster than sending it one batch at a time:{" "}
          {seconds(benchmark.parallelMs)} seconds instead of {seconds(benchmark.sequentialMs)}, the median of{" "}
          {benchmark.runs} warm runs.
        </p>
      </div>

      <article className={styles.finding}>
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

      <article className={styles.finding}>
        <BeforeAfter alt="Sector M6 in Cape Coral" sector="m6" />
        <div>
          <p className={styles.who}>What it ruled out</p>
          <h3>Not every ruin is a ruin.</h3>
          <p>From above, M6 looks broken too. The agent looked closer and said it was a house being built.</p>
          <p>The earlier picture shows an empty field, which fits.</p>
        </div>
      </article>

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
    </section>
  );
}

export function StarStory() {
  return (
    <main className={styles.story}>
      <Situation />
      <Task />
      <Action />
      <Result />
    </main>
  );
}
