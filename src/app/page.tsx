import ReviewApp from "@/components/ReviewApp";
import { buildHomePreview } from "@/lib/home-preview";
import { buildQuoteCheck } from "@/lib/quote-check";
import { SAVED } from "@/lib/saved-results";

// The home page's preview and quote check are made from the saved review of a real run. They are worked
// out here, on the server, so the saved reviews (which are large) are not sent to the browser with the page.
export default function Home() {
  const preview = buildHomePreview(SAVED, "sample-research-paper.pdf", "compute") ?? buildHomePreview(SAVED, "sample-services-agreement.pdf", "renewal");
  const quoteCheck = buildQuoteCheck(SAVED, "sample-research-paper.pdf", "limitations");
  return <ReviewApp preview={preview} quoteCheck={quoteCheck} />;
}
