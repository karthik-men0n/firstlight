import type { Metadata } from "next";
import { StarStory } from "@/components/story/StarStory";

export const metadata: Metadata = {
  title: "FIRSTLIGHT: the story",
  description: "Situation, task, action and result, told with real NOAA imagery and one recorded run.",
};

export default function StoryPage() {
  return <StarStory />;
}
