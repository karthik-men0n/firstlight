"use client";

import { useRef, useState } from "react";
import styles from "./story.module.css";

export function BeforeAfter({ sector, alt }: { sector: "p6" | "m6"; alt: string }) {
  const [split, setSplit] = useState(6);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className={styles.compare} style={{ ["--split" as string]: `${split}%` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt={`${alt}, 29 September 2022`} src={`/story/${sector}-after.jpg`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt={`${alt}, December 2021`} className={styles.compareBefore} src={`/story/${sector}-before.jpg`} />
      <span className={styles.compareLine} aria-hidden="true" />
      <span className={styles.tagLeft}>Dec 2021</span>
      <span className={styles.tagRight}>29 Sep 2022</span>
      <input
        aria-label={`Compare before and after: ${alt}`}
        aria-valuetext={`${split}% before image`}
        max={100}
        min={0}
        onChange={(event) => setSplit(Number(event.target.value))}
        onPointerUp={() => inputRef.current?.blur()}
        ref={inputRef}
        type="range"
        value={split}
      />
    </div>
  );
}
