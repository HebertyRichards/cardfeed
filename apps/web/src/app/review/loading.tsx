import { StoryReviewDeck } from "@/components/features/StoryReviewDeck";

export default function ReviewLoading() {
  return (
    <main className="min-h-dvh bg-background">
      <StoryReviewDeck cards={[]} loading />
    </main>
  );
}
