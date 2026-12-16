import type { Metadata } from "next";
import { BatchRanking } from "@/components/batch/BatchRanking";

export const metadata: Metadata = {
  title: "FIRSTLIGHT: several images at once",
  description:
    "Screen up to eight aerial images in parallel on Modal GPUs, rank red and yellow areas for review, and inspect enlarged source-image crops.",
};

export default function BatchPage() {
  return <BatchRanking />;
}
