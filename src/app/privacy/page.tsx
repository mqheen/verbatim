import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/site/PageShell";
import { RetentionDays } from "@/components/site/RetentionDays";

export const metadata: Metadata = { title: "Privacy", description: "What Verbatim stores, for how long, and how to delete it." };

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mt-10 border-b border-rule pb-2 font-serif text-xl font-medium">
      {children}
    </h2>
  );
}

// Written to be read, not to look like a contract. If something here stops being true, the
// code is wrong or this page is: fix whichever it is.
export default function PrivacyPage() {
  return (
    <PageShell>
      <p className="label text-ink">Privacy</p>
      <h1 className="mt-2 font-serif text-4xl leading-tight font-medium sm:text-5xl">What Verbatim keeps, and how to get rid of it</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-muted">Short version: your documents are yours, they are kept for a limited time, only you can open them (unless you share a link), and you can delete everything yourself.</p>

      <div className="max-w-2xl space-y-3 leading-relaxed [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">
        <H id="try">Trying it without an account</H>
        <p>
          The home page, the live quote check and the sample documents work without signing in. Nothing you type into the quote check leaves your browser. The sample reviews use two fictional documents that come with the site.
        </p>

        <H id="stored">What is stored when you sign in</H>
        <ul>
          <li>
            <strong>Your account:</strong> the name and email address Google gives us when you sign in with Google. Nothing else from your Google account is requested.
          </li>
          <li>
            <strong>Your reviews:</strong> each PDF you upload, the text taken out of it, the questions you asked, and the answers with their verified quotes and page numbers.
          </li>
          <li>
            <strong>Your saved checklists</strong> and the titles you give reviews.
          </li>
          <li>
            <strong>Share links</strong> you make, and whether each one includes the PDF or your name.
          </li>
          <li>
            <strong>Usage records:</strong> one line for each time a document was reviewed, with the day, the model, the number of tokens, the cost and how long it took. These hold no document text, quotes or file names. They are how the daily limits are counted.
          </li>
          <li>
            <strong>Cookies:</strong> only the ones that keep you signed in. There is no advertising, no tracking and no analytics on this site.
          </li>
        </ul>

        <H id="claude">Your documents are sent to Claude</H>
        <p>
          To answer your questions, the text of your document and your checklist are sent to the Claude API, run by Anthropic. That is the part of Verbatim that reads. Verbatim then checks every quote it gets back against your document in its own code. Check Anthropic&apos;s own terms for how it handles data sent to its API. Nothing is used to advertise to you or to sell to anyone.
        </p>

        <H id="time">How long it is kept</H>
        <p>
          Uploaded PDFs, their text and their answers are deleted automatically after <RetentionDays />. A daily job does it. Where you upload, and on a saved review, the page tells you the date. Usage records are kept as counts, with your identity removed if you delete your account.
        </p>

        <H id="who">Who can see it</H>
        <ul>
          <li>
            <strong>You.</strong> Each account&apos;s data is protected in the database itself, so one account cannot read another&apos;s, even through a bug in the site. Your PDFs are in a private store that only your account can open.
          </li>
          <li>
            <strong>Anyone you share a link with,</strong> until you revoke it or it expires. A link shows the questions, answers and verified quotes with page numbers. It does not include your PDF unless you tick that, and it does not say who you are unless you tick that.
          </li>
          <li>
            <strong>The person who runs this site</strong> can technically read what is in the database, as with any service. The owner&apos;s dashboard only shows totals (users, reviews, documents, cost) and never the content of a document. The intent is not to look at anyone&apos;s documents, and this page will say so if that ever changes.
          </li>
        </ul>

        <H id="delete">Deleting it</H>
        <ul>
          <li>
            <strong>One review:</strong> in <Link href="/history" className="text-verified-ink underline underline-offset-2">History</Link>, press Delete. The review, its answers and its stored PDFs are removed, and any share links stop working.
          </li>
          <li>
            <strong>Everything:</strong> in <Link href="/settings" className="text-verified-ink underline underline-offset-2">Settings</Link>, press &ldquo;Delete my account and all data&rdquo;. It removes your files, your reviews, your checklists, your share links and your sign-in. This cannot be undone.
          </li>
          <li>
            <strong>Before you go:</strong> Settings also has &ldquo;Download all my data&rdquo;, a zip with your answers and your PDFs.
          </li>
        </ul>
        <p>The hosting provider may keep routine backups for a short time after something is deleted. They are not used for anything else.</p>

        <H id="advice">Not legal advice</H>
        <p>Verbatim finds and checks quotes. It does not tell you what a document means for you, and it can miss things. Read the quoted passage yourself, and ask a lawyer when it matters.</p>

        <H id="contact">Questions</H>
        <p>
          Ask in the project&apos;s repository: <a href="https://github.com/mqheen/verbatim/issues" className="text-verified-ink underline underline-offset-2">github.com/mqheen/verbatim/issues</a>.
        </p>
      </div>
    </PageShell>
  );
}
