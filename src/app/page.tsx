import ReviewApp from "@/components/ReviewApp";
import { buildHomePreview } from "@/lib/home-preview";
import { SAVED } from "@/lib/saved-results";

// The home page's preview is one real answer from a saved review. It is worked out here, on the
// server, so the saved reviews (which are large) are not sent to the browser with the page.
export default function Home() {
  const preview = buildHomePreview(SAVED, "sample-research-paper.pdf", "compute") ?? buildHomePreview(SAVED, "sample-services-agreement.pdf", "renewal");
  return <ReviewApp preview={preview} />;
}
