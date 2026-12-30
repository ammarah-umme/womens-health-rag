import Link from "next/link";
import { getIndex } from "@/lib/index-store";

export default function AboutPage() {
  const index = getIndex();
  const sources = [...new Set(index.documents.map((doc) => doc.source))];

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="text-sm">
        <Link href="/">← Back to Willow</Link>
      </p>
      <h1 className="mt-4 text-4xl">About Willow</h1>
      <p className="mt-4 text-lg leading-7 text-[var(--muted)]">
        Willow is an educational assistant for women&apos;s health questions. It retrieves passages
        from a library of public sources, then answers with citations. It does not diagnose, prescribe,
        or store your questions on the server.
      </p>

      <section className="mt-8 rounded-3xl border border-[var(--line)] bg-[var(--paper-2)] p-6">
        <h2 className="text-2xl">Library</h2>
        <p className="mt-2 leading-7">
          This build includes {index.documentCount} documents and {index.chunkCount} passages, indexed
          on {new Date(index.builtAt).toLocaleDateString("en-US")}.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          {sources.map((source) => (
            <li key={source}>
              <a href={sourceHome(source)} target="_blank" rel="noreferrer">
                {source}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 space-y-3 leading-7">
        <h2 className="text-2xl">Attribution</h2>
        <p>
          MedlinePlus summaries are courtesy of MedlinePlus from the National Library of Medicine.
          CDC material was developed by CDC; use of that material does not imply endorsement by CDC,
          HHS, or the U.S. Government, and the material is available at no charge on CDC.gov.
        </p>
        <p>
          Office on Women&apos;s Health pages are cited as U.S. Department of Health and Human
          Services, Office on Women&apos;s Health. NICHD text is courtesy of the Eunice Kennedy
          Shriver National Institute of Child Health and Human Development. NCI text is credited to
          the National Cancer Institute. NIMH text is credited to the National Institute of Mental
          Health. Willow is not affiliated with these agencies.
        </p>
      </section>

      <section className="mt-6 space-y-3 leading-7">
        <h2 className="text-2xl">Safety</h2>
        <p>
          If a message describes emergency symptoms, including suicidal thoughts, Willow stops the
          normal answer and urges immediate care. In the United States, call or text 988 for a mental
          health crisis, or call 911 for an emergency.
        </p>
      </section>
    </main>
  );
}

function sourceHome(source: string): string {
  switch (source) {
    case "MedlinePlus":
      return "https://medlineplus.gov/";
    case "CDC":
      return "https://www.cdc.gov/";
    case "Office on Women's Health":
      return "https://womenshealth.gov/";
    case "NICHD":
      return "https://www.nichd.nih.gov/";
    case "National Cancer Institute":
      return "https://www.cancer.gov/";
    case "NIMH":
      return "https://www.nimh.nih.gov/";
    default:
      return "https://medlineplus.gov/";
  }
}
