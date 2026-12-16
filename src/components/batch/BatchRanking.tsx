"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  CheckCircle2,
  Crosshair,
  Images,
  MapPin,
  Play,
  RotateCcw,
  ScanLine,
  Sparkles,
  Square,
  TriangleAlert,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import samples from "@/data/samples.json";
import {
  BATCH_GRID,
  MAX_IMAGES,
  type BatchEvent,
  type ImageFinding,
  type Level,
  type Ranking,
} from "@/lib/batch/types";
import styles from "./batch.module.css";

type Screened = Extract<BatchEvent, { type: "screened" }>;

interface Picture {
  name: string;
  url: string;
  blob: Blob;
}

interface Run {
  status: "idle" | "running" | "done" | "error";
  step: string;
  plan: { reason: string; labels: string[] } | null;
  sent: number[];
  screened: Record<number, Screened>;
  ranking: Ranking | null;
  totalMs: number | null;
  error: string | null;
}

const EMPTY: Run = {
  status: "idle",
  step: "",
  plan: null,
  sent: [],
  screened: {},
  ranking: null,
  totalMs: null,
  error: null,
};

const LEVELS: Record<Level, string> = {
  urgent: "Open first",
  check: "Check next",
  low: "Low priority",
  none: "No visible damage",
};

const COLUMNS = "ABCDEFGH";
const CELL = 1 / BATCH_GRID;
const CROP_SPAN = 3 / BATCH_GRID;

const sectorName = (column: number, row: number) => `${COLUMNS[column] ?? "?"}${row + 1}`;
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

function reduce(run: Run, event: BatchEvent): Run {
  switch (event.type) {
    case "connected":
      return { ...run, step: "Connected to Modal" };
    case "thinking":
      return {
        ...run,
        step: event.stage === "planning" ? "Claude is looking at every image" : "Claude is comparing the results",
      };
    case "plan":
      return { ...run, plan: event, step: "Modal is scoring the images in parallel" };
    case "sent":
      return run.sent.includes(event.image) ? run : { ...run, sent: [...run.sent, event.image] };
    case "screened":
      return { ...run, screened: { ...run.screened, [event.image]: event } };
    case "ranking":
      return { ...run, ranking: event.ranking };
    case "done":
      return { ...run, status: "done", step: "", totalMs: event.totalMs };
    case "error":
      return { ...run, status: "error", step: "", error: event.message };
  }
}

/** Shrinks any picture the browser can open to a JPEG of at most 1280 pixels. */
async function toJpeg(source: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#07121a";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not read the image."))), "image/jpeg", 0.86),
  );
}

/** Low scores stay calm; high CLIP scores warm to yellow and red. */
function heatFill(score: number): string {
  const value = Math.max(0, Math.min(1, score));
  const alpha = Math.min(0.38, 0.025 + value * value * 0.36);
  if (value >= 0.74) return `rgba(255, 86, 76, ${alpha.toFixed(3)})`;
  if (value >= 0.48) return `rgba(255, 208, 76, ${alpha.toFixed(3)})`;
  return `rgba(111, 214, 190, ${(alpha * 0.7).toFixed(3)})`;
}

/** A 3 x 3 cell crop around Claude's cell, clamped to stay inside the image. */
function cropGeometry(column: number, row: number) {
  const x0 = Math.min(Math.max((column + 0.5) * CELL - CROP_SPAN / 2, 0), 1 - CROP_SPAN);
  const y0 = Math.min(Math.max((row + 0.5) * CELL - CROP_SPAN / 2, 0), 1 - CROP_SPAN);
  return {
    x0,
    y0,
    span: CROP_SPAN,
    focusLeft: ((column * CELL - x0) / CROP_SPAN) * 100,
    focusTop: ((row * CELL - y0) / CROP_SPAN) * 100,
    focusSize: (CELL / CROP_SPAN) * 100,
  };
}

function ZoomCrop({ picture, finding }: { picture: Picture; finding: ImageFinding }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const geometry = useMemo(() => cropGeometry(finding.column, finding.row), [finding.column, finding.row]);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    const canvas = canvasRef.current;
    if (!canvas) return;

    createImageBitmap(picture.blob)
      .then((bitmap) => {
        if (cancelled) {
          bitmap.close();
          return;
        }
        const width = 720;
        const height = Math.max(1, Math.round((width * bitmap.height) / bitmap.width));
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (context) {
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = "high";
          context.drawImage(
            bitmap,
            geometry.x0 * bitmap.width,
            geometry.y0 * bitmap.height,
            geometry.span * bitmap.width,
            geometry.span * bitmap.height,
            0,
            0,
            width,
            height,
          );
        }
        bitmap.close();
        if (!cancelled) setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      });

    return () => {
      cancelled = true;
    };
  }, [picture.blob, geometry]);

  return (
    <div className={styles.zoomCrop}>
      <canvas
        aria-label={`Enlarged source-image crop of sector ${sectorName(finding.column, finding.row)} for image ${finding.image}`}
        className={ready ? styles.zoomCanvasReady : styles.zoomCanvas}
        ref={canvasRef}
        role="img"
      />
      <span
        className={styles.zoomFocus}
        style={{
          left: `${geometry.focusLeft}%`,
          top: `${geometry.focusTop}%`,
          width: `${geometry.focusSize}%`,
          height: `${geometry.focusSize}%`,
        }}
      />
    </div>
  );
}

function Timeline({ results }: { results: Screened[] }) {
  const start = Math.min(...results.map((item) => item.startedAt));
  const end = Math.max(...results.map((item) => item.finishedAt));
  const span = Math.max(1, end - start);
  const work = results.reduce((sum, item) => sum + item.finishedAt - item.startedAt, 0);
  const containers = [...new Set(results.map((item) => item.worker.containerId))];
  return (
    <section className={styles.timeline}>
      <div className={styles.timelineHead}>
        <h2>
          {results.length} images on {containers.length} {containers.length === 1 ? "GPU" : "GPUs"}
        </h2>
        <p>
          <strong>{seconds(work)}</strong> of work finished in <strong>{seconds(span)}</strong>
        </p>
      </div>
      {containers.map((id, lane) => (
        <div className={styles.lane} key={id}>
          <span title={id}>GPU {lane + 1}</span>
          <div>
            {results
              .filter((item) => item.worker.containerId === id)
              .map((item) => (
                <i
                  key={item.image}
                  style={{
                    left: `${((item.startedAt - start) / span) * 100}%`,
                    width: `${((item.finishedAt - item.startedAt) / span) * 100}%`,
                  }}
                  title={`Image ${item.image}: ${seconds(item.finishedAt - item.startedAt)} on ${item.worker.gpu}`}
                >
                  {item.image}
                </i>
              ))}
          </div>
        </div>
      ))}
      <p className={styles.timelineNote}>Times were recorded inside the Modal containers. Overlapping bars ran at once.</p>
    </section>
  );
}

export function BatchRanking() {
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [run, setRun] = useState<Run>(EMPTY);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const picturesRef = useRef<Picture[]>([]);
  const running = run.status === "running";

  useEffect(() => {
    picturesRef.current = pictures;
  }, [pictures]);

  useEffect(
    () => () => {
      abort.current?.abort();
      picturesRef.current.forEach((picture) => URL.revokeObjectURL(picture.url));
    },
    [],
  );

  async function load(sources: { name: string; blob: Blob }[], replace = false) {
    const room = MAX_IMAGES - (replace ? 0 : pictures.length);
    const accepted = sources.slice(0, Math.max(0, room));
    const added: Picture[] = [];
    const failed: string[] = [];

    for (const { name, blob } of accepted) {
      try {
        const jpeg = await toJpeg(blob);
        added.push({ name, blob: jpeg, url: URL.createObjectURL(jpeg) });
      } catch {
        failed.push(name);
      }
    }

    if (replace) {
      pictures.forEach((picture) => URL.revokeObjectURL(picture.url));
      setRun(EMPTY);
      setPictures(added);
    } else if (added.length) {
      setRun(EMPTY);
      setPictures((current) => [...current, ...added].slice(0, MAX_IMAGES));
    }

    const messages: string[] = [];
    if (failed.length) messages.push(`Could not open ${failed.join(", ")}.`);
    if (sources.length > room) messages.push(`Only ${MAX_IMAGES} images fit in one run, so the rest were left out.`);
    setNotice(messages.length ? messages.join(" ") : null);
  }

  async function loadSamples() {
    setNotice(null);
    try {
      const sources = await Promise.all(
        samples.map(async ({ file, name }) => {
          const response = await fetch(file);
          if (!response.ok) throw new Error("Could not fetch the samples.");
          return { name, blob: await response.blob() };
        }),
      );
      await load(sources, true);
    } catch {
      setNotice("Could not load the NOAA samples. Check your connection and try again.");
    }
  }

  function removePicture(index: number) {
    if (running) return;
    const removed = pictures[index];
    if (!removed) return;
    URL.revokeObjectURL(removed.url);
    setPictures((current) => current.filter((_, i) => i !== index));
    setRun(EMPTY);
    setNotice(null);
  }

  function clearPictures() {
    if (running) return;
    pictures.forEach((picture) => URL.revokeObjectURL(picture.url));
    setPictures([]);
    setRun(EMPTY);
    setNotice(null);
  }

  async function start() {
    if (pictures.length < 2) return;
    const controller = new AbortController();
    abort.current = controller;
    setNotice(null);
    setRun({ ...EMPTY, status: "running", step: "Sending the images" });
    const form = new FormData();
    pictures.forEach((picture, i) => form.append("images", picture.blob, `image-${i + 1}.jpg`));

    try {
      const response = await fetch("/api/batch", { method: "POST", body: form, signal: controller.signal });
      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message ?? `Server returned ${response.status}`);
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as BatchEvent;
          setRun((state) => reduce(state, event));
        }
      }
      setRun((state) =>
        state.status === "running"
          ? { ...state, status: "error", step: "", error: "The connection closed before the run finished." }
          : state,
      );
    } catch (error) {
      if (controller.signal.aborted) {
        setRun(EMPTY);
      } else {
        setRun((state) => ({ ...state, status: "error", step: "", error: (error as Error).message }));
      }
    } finally {
      if (abort.current === controller) abort.current = null;
    }
  }

  const results = Object.values(run.screened);
  const allScored = pictures.length > 0 && results.length === pictures.length;
  const findings = new Map(run.ranking?.images.map((item, i) => [item.image, { ...item, rank: i + 1 }]) ?? []);
  const order = pictures.map((_, i) => i + 1);
  if (run.ranking) order.sort((a, b) => (findings.get(a)?.rank ?? 999) - (findings.get(b)?.rank ?? 999));
  const closeups = run.ranking?.images.filter((item) => item.level === "urgent" || item.level === "check") ?? [];
  const urgentCount = run.ranking?.images.filter((item) => item.level === "urgent").length ?? 0;
  const checkCount = run.ranking?.images.filter((item) => item.level === "check").length ?? 0;
  const progress = pictures.length ? Math.round((results.length / pictures.length) * 100) : 0;
  const statusText =
    run.error ??
    notice ??
    (run.step ||
      (run.totalMs !== null
        ? `Finished in ${seconds(run.totalMs)}, including Claude's thinking`
        : pictures.length >= 2
          ? `${pictures.length} images selected. Ready to rank.`
          : pictures.length
            ? "Add at least 2 images to rank."
            : ""));

  return (
    <div className={styles.shell}>
      <div className={styles.glow} aria-hidden="true" />

      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link className={styles.brand} href="/">
            <BrandMark size={28} />
            <span className={styles.brandCopy}>
              <strong>FIRSTLIGHT</strong>
              <small>Disaster intelligence</small>
            </span>
          </Link>
          <nav aria-label="Other FIRSTLIGHT views" className={styles.nav}>
            <Link href="/">
              <Images aria-hidden="true" size={14} />
              One image in detail
            </Link>
            <Link href="/story">Story</Link>
          </nav>
        </div>
      </header>

      <main className={styles.page}>
        <section className={styles.hero}>
          <span className={styles.eyebrow}>
            <ScanLine aria-hidden="true" size={14} />
            Multi-image triage
          </span>
          <h1>Which image should we open first?</h1>
          <p>
            Add 2 to 8 aerial images. Modal scores them side by side, Claude ranks the wreckage candidates, and you get
            red and yellow areas to check with enlarged crops from the source image.
          </p>
        </section>

        <section aria-label="Image selection and run controls" className={styles.workbench}>
          <div
            className={`${styles.picker} ${dragging ? styles.dragging : ""}`}
            onDragLeave={() => setDragging(false)}
            onDragOver={(event) => {
              event.preventDefault();
              if (!running) setDragging(true);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              if (!running) void load([...event.dataTransfer.files].map((blob) => ({ name: blob.name, blob })));
            }}
          >
            <div className={styles.pickerActions}>
              <label className={running ? styles.disabled : undefined}>
                <Upload aria-hidden="true" size={15} />
                Add images
                <input
                  accept="image/jpeg,image/png,image/webp"
                  disabled={running}
                  multiple
                  onChange={(event) => {
                    void load([...(event.target.files ?? [])].map((blob) => ({ name: blob.name, blob })));
                    event.target.value = "";
                  }}
                  type="file"
                />
              </label>
              <button disabled={running} onClick={() => void loadSamples()} type="button">
                <Images aria-hidden="true" size={15} />
                Use 8 NOAA images
              </button>
              {pictures.length ? (
                <button disabled={running} onClick={clearPictures} type="button">
                  <RotateCcw aria-hidden="true" size={14} />
                  Clear
                </button>
              ) : (
                <span className={styles.dropHint}>or drop JPEG, PNG or WebP files here</span>
              )}
            </div>
            <button
              className={`${styles.primary} ${running ? styles.stop : ""}`}
              disabled={!running && pictures.length < 2}
              onClick={running ? () => abort.current?.abort() : () => void start()}
              type="button"
            >
              {running ? (
                <>
                  <Square aria-hidden="true" fill="currentColor" size={13} />
                  Stop run
                </>
              ) : (
                <>
                  <Play aria-hidden="true" fill="currentColor" size={14} />
                  {`Rank ${pictures.length || ""} images`}
                </>
              )}
            </button>
          </div>

          {pictures.length ? (
            <div aria-label="Selected images" className={styles.filmstrip}>
              {pictures.map((picture, i) => (
                <figure className={styles.thumb} key={picture.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt={`Selected image ${i + 1}: ${picture.name}`} src={picture.url} />
                  <figcaption>
                    <span>{i + 1}</span>
                    <span title={picture.name}>{picture.name}</span>
                  </figcaption>
                  {!running ? (
                    <button aria-label={`Remove ${picture.name}`} onClick={() => removePicture(i)} type="button">
                      <X aria-hidden="true" size={13} />
                    </button>
                  ) : null}
                </figure>
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <div>
                <ScanLine aria-hidden="true" size={20} />
              </div>
              <p>
                <strong>No images yet.</strong> Load the eight NOAA samples to see the full multi-image flow.
              </p>
            </div>
          )}
        </section>

        <div className={styles.runBar}>
          <p aria-live="polite" className={run.error || notice ? styles.warning : styles.status}>
            {run.error ? <TriangleAlert aria-hidden="true" size={15} /> : null}
            {statusText}
          </p>
          {running ? (
            <div
              aria-label={`Screening ${results.length} of ${pictures.length} images`}
              aria-valuemax={pictures.length}
              aria-valuemin={0}
              aria-valuenow={results.length}
              className={styles.progress}
              role="progressbar"
            >
              <i style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </div>

        {run.plan ? (
          <p className={styles.plan}>
            <strong>Claude&apos;s search plan</strong> {run.plan.reason}
            <span>Looking for: {run.plan.labels.join(", ")}.</span>
          </p>
        ) : null}

        {run.ranking ? (
          <section className={styles.summary}>
            <span>
              <Sparkles aria-hidden="true" size={14} />
              Claude&apos;s ranking
            </span>
            <p>{run.ranking.summary}</p>
            <div className={styles.counts}>
              {urgentCount ? (
                <span className={styles.countUrgent}>{urgentCount} red · open first</span>
              ) : null}
              {checkCount ? <span className={styles.countCheck}>{checkCount} yellow · check next</span> : null}
              <span>{run.ranking.images.length - urgentCount - checkCount} lower priority</span>
            </div>
          </section>
        ) : null}

        {pictures.length > 0 && run.status !== "idle" ? (
          <section className={styles.report} id="affected-areas">
            <div className={styles.sectionHead}>
              <span className={styles.sectionNumber}>01</span>
              <div className={styles.sectionTitle}>
                <h2>{run.ranking ? "Areas affected" : "Screening the images"}</h2>
                <p>
                  {run.ranking
                    ? "Ranked for human review. Red areas open first; yellow areas are next."
                    : "Heatmaps fill in as each Modal GPU returns. A red or yellow outline marks the area Claude points to."}
                </p>
              </div>
              {run.ranking ? (
                <div className={styles.legend}>
                  <span className={styles.legendUrgent}>Red · open first</span>
                  <span className={styles.legendCheck}>Yellow · check next</span>
                </div>
              ) : null}
            </div>

            {allScored ? <Timeline results={results} /> : null}

            <ol className={styles.cards}>
              {order.map((image) => {
                const picture = pictures[image - 1];
                const result = run.screened[image];
                const finding = findings.get(image);
                const waiting = running && !result && run.sent.includes(image);
                const notProcessed = run.status === "error" && !result;
                return (
                  <li className={`${styles.card} ${finding ? styles[finding.level] : ""}`} key={picture.url}>
                    <div className={styles.picture}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img alt={`Image ${image}: ${picture.name}`} src={picture.url} />
                      {result ? (
                        <div
                          className={styles.heat}
                          style={{ gridTemplate: `repeat(${BATCH_GRID}, 1fr) / repeat(${BATCH_GRID}, 1fr)` }}
                        >
                          {result.scores.map((score, i) => (
                            <span key={i} style={{ background: heatFill(score) }} />
                          ))}
                        </div>
                      ) : null}
                      {finding && finding.level !== "none" ? (
                        <span
                          className={styles.focus}
                          style={{
                            left: `${finding.column * CELL * 100}%`,
                            top: `${finding.row * CELL * 100}%`,
                            width: `${CELL * 100}%`,
                            height: `${CELL * 100}%`,
                          }}
                        >
                          <b>{sectorName(finding.column, finding.row)}</b>
                        </span>
                      ) : null}
                      {waiting ? <span className={styles.scan} /> : null}
                      <span className={styles.number}>Image {image}</span>
                      {finding ? <span className={styles.rank}>#{finding.rank}</span> : null}
                    </div>
                    <div className={styles.finding}>
                      {finding ? (
                        <>
                          <div className={styles.findingTop}>
                            <span className={styles.level}>{LEVELS[finding.level]}</span>
                            {finding.level !== "none" ? (
                              <span className={styles.sector}>
                                <Crosshair aria-hidden="true" size={12} />
                                Sector {sectorName(finding.column, finding.row)}
                              </span>
                            ) : null}
                          </div>
                          <h3>{finding.finding}</h3>
                          <p className={styles.evidence}>{finding.evidence}</p>
                          {finding.level !== "none" ? (
                            <p className={styles.action}>
                              <strong>Check</strong>
                              {finding.action}
                            </p>
                          ) : null}
                          <small>
                            {finding.confidence} confidence · {picture.name}
                          </small>
                        </>
                      ) : (
                        <div className={styles.pending}>
                          <small>
                            {result
                              ? `Scored in ${seconds(result.finishedAt - result.startedAt)}`
                              : waiting
                                ? "On Modal"
                                : picture.name}
                          </small>
                          <p>
                            {result
                              ? `Top CLIP score ${Math.max(...result.scores).toFixed(2)} · waiting for Claude`
                              : waiting
                                ? "A GPU is scoring this image."
                                : notProcessed
                                  ? "Not processed in this run."
                                  : "Waiting to send."}
                          </p>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            {run.ranking && closeups.length ? (
              <a className={styles.scrollCue} href="#closer-look">
                <span>
                  <ZoomIn aria-hidden="true" size={16} />
                  Next scroll: increased resolution
                </span>
                <ArrowDown aria-hidden="true" size={16} />
              </a>
            ) : null}
          </section>
        ) : null}

        {run.ranking ? (
          closeups.length ? (
            <section className={styles.closeupSection} id="closer-look">
              <div className={styles.sectionHead}>
                <span className={styles.sectionNumber}>02</span>
                <div className={styles.sectionTitle}>
                  <h2>Increased resolution</h2>
                  <p>
                    Enlarged directly from each source image around the sector Claude marked. No generated pixels and no
                    pre-storm assumptions.
                  </p>
                </div>
              </div>
              <div className={styles.closeups}>
                {closeups.map((finding) => {
                  const picture = pictures[finding.image - 1];
                  const rank = findings.get(finding.image)?.rank ?? finding.image;
                  return (
                    <article className={`${styles.closeup} ${styles[finding.level]}`} key={`close-${picture.url}`}>
                      <div className={styles.zoomFrame}>
                        <ZoomCrop finding={finding} picture={picture} />
                        <span className={styles.zoomTag}>
                          <ZoomIn aria-hidden="true" size={13} />
                          Source close-up · {sectorName(finding.column, finding.row)}
                        </span>
                        <span className={styles.zoomLevel}>{LEVELS[finding.level]}</span>
                      </div>
                      <div className={styles.closeupCopy}>
                        <p className={styles.closeupKicker}>
                          Image {finding.image} · Rank #{rank} · {picture.name}
                        </p>
                        <h3>{finding.finding}</h3>
                        <p className={styles.closeupEvidence}>{finding.evidence}</p>
                        <div className={styles.closeupAction}>
                          <span>Human check</span>
                          <p>{finding.action}</p>
                        </div>
                        <div className={styles.closeupMeta}>
                          <span>
                            <MapPin aria-hidden="true" size={13} />
                            Sector {sectorName(finding.column, finding.row)} · {finding.confidence} confidence
                          </span>
                          <a href="#affected-areas">Back to overview</a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className={styles.quiet} id="closer-look">
              <CheckCircle2 aria-hidden="true" size={22} />
              <div>
                <h2>No red or yellow areas to enlarge</h2>
                <p>Claude did not mark any image as urgent or for follow-up checking. The overview above shows what was assessed.</p>
              </div>
            </section>
          )
        ) : null}

        <footer className={styles.footer}>
          <strong>FIRSTLIGHT</strong> · Each run spends Modal and Claude credit, and sends your images to both. Scores are
          not damage probabilities, and every finding needs human checking. Sample images: NOAA National Geodetic Survey,
          29 and 30 September 2022.
        </footer>
      </main>
    </div>
  );
}
