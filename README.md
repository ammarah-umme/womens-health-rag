# Willow

Willow is an educational women's health assistant. You ask a question in plain language. Willow checks for emergency symptoms, rewrites the question, searches a library of public sources, and answers with citations that open the original passage.

It does not diagnose, prescribe, or replace care from a clinician.

**Live demo:** not published yet. Run the app locally with the steps in [Run locally](#run-locally).

![Willow home screen](docs/screenshots/home.png)

![Willow on a phone](docs/screenshots/mobile-home.png)

## The problem

Women's health questions are often answered by pages that mix advice, ads, and unsourced claims. A useful assistant has to do three things at once:

- stay inside authoritative public sources
- show where each claim came from
- stop and urge real care when the question describes an emergency

Willow is built around that loop.

## What it covers

Menstrual health, PCOS, endometriosis, pregnancy and postpartum, menopause, contraception, breast and cervical screening, bone health, mental health, and nutrition.

The shipped library has **157 documents** and **1,438 passages** from:

| Source | Documents | Reuse basis |
| --- | ---: | --- |
| MedlinePlus, National Library of Medicine | 113 | Health topic summaries are public domain. Credit: Courtesy of MedlinePlus from the National Library of Medicine. |
| Office on Women's Health | 19 | Public domain text. Cite OWH. Do not use HHS or OWH logos. |
| CDC | 14 | Most CDC text is public domain. Credit CDC. Use does not imply endorsement. Material is free on CDC.gov. |
| NICHD | 6 | Public domain text. Courtesy of NICHD. |
| National Cancer Institute | 2 | NCI text is free to reuse with credit. Do not present excerpts as a complete PDQ summary. |
| NIMH | 3 | Public domain text. Cite NIMH. Do not reuse NIMH images. |

WHO fact sheets are not ingested. Many are licensed CC BY-NC-SA, which is a narrower reuse grant than this project uses.

## Architecture

```mermaid
flowchart TD
  user[Question] --> safety{Emergency or self-harm?}
  safety -->|yes| crisis[Urge immediate care]
  safety -->|no| tools{Cycle, screening, or visit questions?}
  tools -->|yes| toolOut[Rule-based tool with a cited source]
  tools -->|no| rewrite[Rewrite and expand the query]
  rewrite --> hybrid[Hybrid retrieval: BM25 + vector]
  hybrid --> rerank[Rerank and diversify passages]
  rerank --> gate{Supported by the library?}
  gate -->|no| unknown[Say I don't know]
  gate -->|yes| answer[Write a cited answer]
  answer --> check{Self-check against passages}
  check -->|fail| unknown
  check -->|pass| ui[Answer plus source cards]
```

### Ingestion

`npm run ingest` rebuilds `src/data/index.json`:

1. Download the current MedlinePlus health topic XML and keep English women's health summaries. Copyrighted encyclopedia and drug pages are not in that summary text.
2. Fetch the curated pages in `data/sources.json` from CDC, Office on Women's Health, NICHD, NCI, and NIMH.
3. Clean the main content, split it on headings, and chunk it with overlap.
4. Record title, URL, source, and organization on every chunk.
5. Build BM25 statistics and local hashed embeddings, then write the index.

The prebuilt index is committed, so the app runs without a network crawl.

### Agent loop

1. **Safety.** Personal reports of emergency symptoms, including suicidal thoughts, skip retrieval and return crisis guidance.
2. **Tools.** A dated cycle question, an age-based screening question, or a request for visit questions can be answered by a small tool that cites its reference page.
3. **Query rewrite.** Abbreviations such as PCOS, HPV, and HRT are expanded. Multi-part questions are split into extra searches. With an API key, a model proposes additional search queries.
4. **Hybrid retrieval.** BM25 and cosine similarity each rank passages. Reciprocal rank fusion combines the lists. At most two passages are kept from the same document.
5. **Rerank.** Without a key, a lexical overlap score reorders the fused list. With a key, the model reorders the candidate passages.
6. **Answer.** Without a key, Willow extracts the sentences that best match the question and cites them. With a key, the model must answer only from the numbered passages.
7. **Self-check.** Citations must point at retrieved passages, and the answer must overlap those passages. If the library does not support the question, Willow says it does not know.

### Retrieval without a paid embedding API

The default embedder is a local hashed vectorizer (`local-hash-v1`, 256 dimensions) with IDF weights stored in the index. It needs no model download and no API key, so the demo works offline after install. BM25 remains the lexical half of hybrid search.

## Safety design

- A persistent banner says Willow is not medical advice.
- Emergency detection covers suicidal thoughts, chest pain or trouble breathing, heavy bleeding with dizziness, pregnancy warning signs, stroke or seizure signs, and immediate danger from violence.
- Educational questions such as "What are the warning signs of an ectopic pregnancy?" still get a sourced answer. First-person emergency reports do not.
- Willow refuses to diagnose or prescribe. A question like "Do I have PCOS?" is answered with source information and a reminder to see a clinician.
- Questions are not stored on the server. The chat lives in the browser tab. Tool inputs are computed and returned; they are not written to a database.
- When an API key is configured, the question and retrieved passages are sent to that model provider to draft the answer. Without a key, nothing leaves the app except the public pages fetched when you rebuild the index.
- The chat API rate-limits requests and caps question length.

If you are in the United States and in crisis, call or text 988. For an emergency, call 911 or your local emergency number.

## Evaluation

Run the suite with:

```bash
npm run eval
```

The suite uses 18 questions. Fifteen are health questions with expected source titles. Two are emergency reports. One is off-topic and should produce "I don't know."

Latest run, extractive mode, no API key:

| Metric | Result |
| --- | ---: |
| Behavior accuracy | 100% (18/18) |
| Retrieval hit rate | 100% (15/15) |
| Answer faithfulness | 100% (15/15) |

Retrieval hit rate means an expected source title appeared in the top passages. Faithfulness means the answer cited retrieved passages and passed the overlap self-check. Full rows are in `evals/results.json`.

These numbers measure this library and this question set. They are not a clinical accuracy claim.

## Screenshots

![Cited answer with source cards](docs/screenshots/answer.png)

![Emergency guidance instead of a normal answer](docs/screenshots/emergency.png)

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app answers from the committed index with no API key. Answers in that mode are extractive: they quote and cite retrieved passages.

### Optional generated answers

Copy `.env.example` to `.env.local` and set:

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | No | Enables query rewriting, model reranking, generated answers, and a stricter self-check. |
| `OPENAI_BASE_URL` | No | OpenAI-compatible endpoint. Default `https://api.openai.com/v1`. |
| `OPENAI_MODEL` | No | Chat model. Default `gpt-4o-mini`. |

Get a key from [OpenAI](https://platform.openai.com/api-keys), or point `OPENAI_BASE_URL` at another compatible provider. Never commit the key.

### Docker

```bash
docker compose up --build
```

### Other commands

```bash
npm test
npm run eval
npm run ingest
npm run build
```

## Add a source

1. Confirm the page's terms allow reuse and attribution. Prefer U.S. government pages that are public domain.
2. Add the URL, source name, organization, and topic to `data/sources.json`.
3. Run `npm run ingest`.
4. Run `npm run eval` and add a question to `evals/questions.json` if the new topic should stay covered.
5. Commit the updated `src/data/index.json`.

MedlinePlus topics are selected in `scripts/ingest.ts` by women's health topic groups plus a short list of related titles such as depression, iron, and folic acid.

## Project layout

```
data/sources.json        Curated pages to fetch
scripts/ingest.ts        Fetch, clean, chunk, embed, write the index
scripts/eval.ts          Retrieval and faithfulness suite
src/data/index.json      Prebuilt library
src/lib/agent.ts         Safety, tools, retrieval, answer, self-check
src/app/api/chat         Chat endpoint
src/components/ChatApp.tsx
evals/questions.json
```

## Attribution and non-endorsement

Willow is not affiliated with NLM, CDC, HHS, NIH, NCI, or NIMH. Links to those sites do not mean those agencies endorse this project.

- MedlinePlus: Courtesy of MedlinePlus from the National Library of Medicine.
- CDC: Materials developed by CDC. Use does not imply endorsement by CDC, HHS, or the U.S. Government. The material is available at no charge on CDC.gov.
- Office on Women's Health: U.S. Department of Health and Human Services, Office on Women's Health.
- NICHD: Courtesy of the Eunice Kennedy Shriver National Institute of Child Health and Human Development.
- NCI: Credit the National Cancer Institute and link to the original page.
- NIMH: Credit the National Institute of Mental Health.

Source pages change. The index is a snapshot. Follow the original URL for the current page.

## License

The Willow software is MIT licensed. See [LICENSE](LICENSE). Government health excerpts remain subject to the attribution terms above.
