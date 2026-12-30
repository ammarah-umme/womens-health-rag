"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { ChatResponse, ChatTurn, SourceCard } from "@/lib/types";

const STARTERS = [
  "What are common symptoms of PCOS?",
  "When should I start cervical cancer screening?",
  "What can help with menopause symptoms?",
  "What are urgent warning signs after giving birth?",
  "How does endometriosis differ from period pain?",
  "What should I know about folic acid before pregnancy?",
];

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  response?: ChatResponse;
}

export function ChatApp({
  documentCount,
  chunkCount,
  builtAt,
  generation,
}: {
  documentCount: number;
  chunkCount: number;
  builtAt: string;
  generation: "llm" | "extractive";
}) {
  const privacyNote =
    generation === "llm"
      ? "Willow does not store questions. Generated answers send the question to the configured model provider."
      : "Not saved on the server. Questions stay in this browser tab.";
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSources, setActiveSources] = useState<SourceCard[]>([]);
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const latestRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    latestRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [messages, pending]);

  const history: ChatTurn[] = useMemo(
    () => messages.map((message) => ({ role: message.role, content: message.content })),
    [messages],
  );

  async function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || pending) return;
    setError(null);
    setPending(true);
    setInput("");
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };
    setMessages((current) => [...current, userMessage]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: trimmed, history }),
      });
      const data = (await response.json()) as ChatResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Willow could not answer just now.");
      }
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.answer,
          response: data,
        },
      ]);
      const cited = citedSources(data);
      setActiveSources(cited);
      setHighlighted(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void ask(input);
  }

  return (
    <div className="min-h-screen pb-32">
      <a className="skip-link" href="#composer">
        Skip to question box
      </a>
      <header className="border-b border-[var(--line)] bg-[var(--paper-2)]/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f3e4dc] text-lg">
              ❦
            </span>
            <div>
              <p className="display text-2xl leading-none">Willow</p>
              <p className="text-sm text-[var(--muted)]">Women&apos;s health, with sources you can open</p>
            </div>
          </div>
          <nav className="flex items-center gap-3 text-sm">
            <Link href="/about">About & sources</Link>
          </nav>
        </div>
      </header>

      <div className="border-b border-[#efd2d2] bg-[#fff6f4] px-4 py-2 text-sm leading-5 text-[#6d3030]">
        <div className="mx-auto max-w-6xl">
          <strong>Not medical advice.</strong> Willow does not diagnose or prescribe. Emergencies:
          call your local emergency number. In the U.S., call or text 988.
        </div>
      </div>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0">
          {messages.length === 0 ? (
            <Welcome
              documentCount={documentCount}
              chunkCount={chunkCount}
              builtAt={builtAt}
              generation={generation}
              onPick={(question) => void ask(question)}
            />
          ) : (
            <div className="space-y-4" aria-live="polite">
              {messages.map((message, index) => (
                <article
                  key={message.id}
                  ref={index === messages.length - 1 ? latestRef : undefined}
                  className={
                    message.role === "user"
                      ? "ml-8 scroll-mt-4 rounded-3xl bg-[var(--rose)] px-4 py-3 text-white"
                      : "mr-2 scroll-mt-4 rounded-3xl border border-[var(--line)] bg-[var(--paper-2)] px-4 py-4"
                  }
                >
                  {message.role === "assistant" && message.response?.kind === "emergency" ? (
                    <EmergencyCard response={message.response} />
                  ) : (
                    <AnswerBody
                      message={message}
                      onCite={(n) => {
                        setHighlighted(n);
                        focusSource(n);
                      }}
                    />
                  )}
                  {message.response && citedSources(message.response).length > 0 ? (
                    <div className="mt-4 lg:hidden">
                      <SourceList
                        sources={citedSources(message.response)}
                        highlighted={highlighted}
                        idPrefix={`inline-${message.id}`}
                      />
                    </div>
                  ) : null}
                  {message.response?.followUps?.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {message.response.followUps.map((followUp) => (
                        <button
                          key={followUp}
                          type="button"
                          className="rounded-full border border-[var(--line)] bg-white px-3 py-1 text-left text-sm"
                          onClick={() => void ask(followUp)}
                        >
                          {followUp}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {message.response ? <Trace response={message.response} /> : null}
                </article>
              ))}
              {pending ? (
                <p className="text-sm text-[var(--muted)]">Checking safety, then searching the library…</p>
              ) : null}
              {pending ? <div ref={latestRef} /> : null}
            </div>
          )}

          {error ? (
            <p className="mt-4 rounded-2xl bg-[var(--alert-bg)] px-4 py-3 text-[var(--alert)]" role="alert">
              {error}
            </p>
          ) : null}

          <form
            id="composer"
            onSubmit={onSubmit}
            className="fixed inset-x-0 bottom-0 z-10 border-t border-[var(--line)] bg-[var(--paper)]/95 px-4 py-3 backdrop-blur"
          >
            <div className="mx-auto max-w-6xl">
              <label htmlFor="question" className="sr-only">
                Ask a women&apos;s health question
              </label>
              <div className="flex gap-2 rounded-3xl border border-[var(--line)] bg-white p-2 shadow-sm">
                <textarea
                  id="question"
                rows={1}
                maxLength={1000}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Ask a women's health question"
                  className="min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2 outline-none"
                />
                <button
                  type="submit"
                  disabled={pending || input.trim().length < 2}
                  className="self-end rounded-2xl bg-[var(--sage)] px-4 py-2 text-white disabled:bg-[#8aa39b] disabled:text-white"
                >
                  Ask
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--muted)]">
                {privacyNote}
              </p>
            </div>
          </form>
        </section>

        <aside className="space-y-4">
          <section className="hidden rounded-3xl border border-[var(--line)] bg-[var(--paper-2)] p-4 lg:block">
            <h2 className="text-xl">Sources for this answer</h2>
            {activeSources.length === 0 ? (
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                After Willow answers, the passages it cited appear here with links to the original pages.
              </p>
            ) : (
              <SourceList sources={activeSources} highlighted={highlighted} idPrefix="source" />
            )}
          </section>
          <ToolsPanel />
        </aside>
      </main>
    </div>
  );
}

function Welcome({
  documentCount,
  chunkCount,
  builtAt,
  generation,
  onPick,
}: {
  documentCount: number;
  chunkCount: number;
  builtAt: string;
  generation: "llm" | "extractive";
  onPick: (question: string) => void;
}) {
  return (
    <div className="rounded-[2rem] border border-[var(--line)] bg-[var(--paper-2)] p-5 md:p-8">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[var(--rose)]">
        Grounded women&apos;s health
      </p>
      <h1 className="mt-2 max-w-xl text-[1.7rem] leading-tight md:text-5xl">
        Clear answers, tied to the passage they came from.
      </h1>
      <div className="mt-5 flex flex-wrap gap-2">
        {STARTERS.map((question) => (
          <button
            key={question}
            type="button"
            onClick={() => onPick(question)}
            className="rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-left text-sm hover:border-[var(--rose)]"
          >
            {question}
          </button>
        ))}
      </div>
      <p className="mt-4 hidden max-w-2xl text-base leading-7 text-[var(--muted)] md:block md:text-lg md:leading-8">
        Ask about menstrual health, PCOS, endometriosis, pregnancy, menopause,
        contraception, screening, bones, mood, or nutrition. Willow rewrites the question,
        searches a public library, and shows the sources beside the answer.
      </p>
      <p className="mt-3 hidden text-sm text-[var(--muted)] md:block">
        {documentCount} documents · {chunkCount} passages · indexed {builtAt.slice(0, 10)} ·{" "}
        {generation === "llm" ? "generated answers with a self-check" : "extractive answers from retrieved passages"}
      </p>
    </div>
  );
}

function AnswerBody({
  message,
  onCite,
}: {
  message: Message;
  onCite: (n: number) => void;
}) {
  if (message.role === "user") return <p className="leading-7">{message.content}</p>;
  const parts = message.content.split(/(\[\d+\])/g);
  return (
    <div className="space-y-3 leading-7">
      {message.response?.kind === "abstain" ? (
        <p className="text-sm font-semibold text-[var(--rose-deep)]">I don&apos;t know from these sources</p>
      ) : null}
      <p className="whitespace-pre-wrap">
        {parts.map((part, index) => {
          const match = part.match(/^\[(\d+)\]$/);
          if (!match) return <span key={index}>{part}</span>;
          const n = Number(match[1]);
          return (
            <button
              key={index}
              type="button"
              className="mx-0.5 rounded-md bg-[var(--sage-soft)] px-1.5 text-sm font-semibold text-[var(--sage)]"
              onClick={() => onCite(n)}
              aria-label={`Show source ${n}`}
            >
              [{n}]
            </button>
          );
        })}
      </p>
    </div>
  );
}

function EmergencyCard({ response }: { response: ChatResponse }) {
  const emergency = response.emergency;
  if (!emergency) return <p>{response.answer}</p>;
  return (
    <div className="rounded-2xl bg-[var(--alert-bg)] p-4 text-[var(--alert)]">
      <h2 className="text-2xl">{emergency.title}</h2>
      <p className="mt-2 leading-7">{emergency.summary}</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 leading-7">
        {emergency.actions.map((action) => (
          <li key={action}>{action}</li>
        ))}
      </ul>
    </div>
  );
}

function Trace({ response }: { response: ChatResponse }) {
  return (
    <details className="mt-3 text-sm text-[var(--muted)]">
      <summary className="cursor-pointer">How this answer was built</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        <li>Safety check: {response.trace.safety}</li>
        <li>Intent: {response.trace.intent}</li>
        {response.trace.queries.length > 0 ? (
          <li>Search queries: {response.trace.queries.join(" · ")}</li>
        ) : null}
        <li>Generator: {response.trace.generator}</li>
        <li>Self-check: {response.trace.selfCheck.note}</li>
      </ul>
    </details>
  );
}

function citedSources(response: ChatResponse): SourceCard[] {
  const cited = new Set(
    [...response.answer.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1])),
  );
  if (cited.size === 0) return response.kind === "tool" ? response.sources : [];
  return response.sources.filter((source) => cited.has(source.n));
}

function SourceList({
  sources,
  highlighted,
  idPrefix,
}: {
  sources: SourceCard[];
  highlighted: number | null;
  idPrefix: string;
}) {
  return (
    <ol className="mt-3 space-y-3">
      {sources.map((source) => (
        <li
          key={`${source.chunkId}-${source.n}`}
          id={idPrefix === "source" ? `source-${source.n}` : `${idPrefix}-${source.n}`}
          data-cite={source.n}
          className={`rounded-2xl border bg-white p-3 ${
            highlighted === source.n
              ? "border-[var(--rose)] ring-2 ring-[var(--rose)]"
              : "border-[var(--line)]"
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--sage)]">
            [{source.n}] {source.source}
          </p>
          <a href={source.url} target="_blank" rel="noreferrer" className="mt-1 block font-semibold">
            {source.title}
          </a>
          <p className="text-sm text-[var(--muted)]">{source.heading}</p>
          <p className="mt-2 text-sm leading-6">{source.excerpt}</p>
        </li>
      ))}
    </ol>
  );
}

function focusSource(n: number) {
  const nodes = [...document.querySelectorAll(`[data-cite="${n}"]`)];
  const visible = nodes.find((node) => (node as HTMLElement).offsetParent !== null) ?? nodes[0];
  visible?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function formatDay(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function ToolsPanel() {
  const [cycleDate, setCycleDate] = useState("");
  const [cycleLength, setCycleLength] = useState("28");
  const [cycleOut, setCycleOut] = useState<string | null>(null);
  const [age, setAge] = useState("");
  const [screeningOut, setScreeningOut] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [questionsOut, setQuestionsOut] = useState<string[] | null>(null);

  async function runCycle(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/tools", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tool: "cycle",
        lastPeriodStart: cycleDate,
        cycleLength: Number(cycleLength),
      }),
    });
    const data = await response.json();
    if (!data.ok) {
      setCycleOut(data.error || "Could not estimate those dates.");
      return;
    }
    setCycleOut(
      `Next period around ${formatDay(data.nextPeriodStart)}. Ovulation around ${formatDay(data.estimatedOvulation)}. Fertile window ${formatDay(data.fertileWindowStart)} to ${formatDay(data.fertileWindowEnd)}. Estimate only, not birth control.`,
    );
  }

  async function runScreening(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/tools", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tool: "screening", age: Number(age) }),
    });
    const data = await response.json();
    if (!data.ok) {
      setScreeningOut(data.error || "Could not look up that age.");
      return;
    }
    setScreeningOut(data.items.map((item: { name: string; recommendation: string }) => `${item.name}: ${item.recommendation}`).join(" "));
  }

  async function runQuestions(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/tools", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tool: "questions", topic }),
    });
    const data = await response.json();
    setQuestionsOut(data.questions ?? [data.error || "Could not build questions."]);
  }

  return (
    <section className="rounded-3xl border border-[var(--line)] bg-[var(--paper-2)] p-4">
      <h2 className="text-xl">Visit tools</h2>
      <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
        These tools run in your session and are not saved.
      </p>

      <form onSubmit={runCycle} className="mt-4 space-y-2">
        <h3 className="font-semibold">Cycle estimate</h3>
        <label className="block text-sm">
          First day of last period
          <input
            type="date"
            required
            value={cycleDate}
            onChange={(event) => setCycleDate(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Average cycle length
          <input
            type="number"
            min={21}
            max={45}
            value={cycleLength}
            onChange={(event) => setCycleLength(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2"
          />
        </label>
        <button type="submit" className="rounded-xl bg-[var(--rose)] px-3 py-2 text-sm text-white">
          Estimate dates
        </button>
        {cycleOut ? <p className="text-sm leading-6">{cycleOut}</p> : null}
      </form>

      <form onSubmit={runScreening} className="mt-5 space-y-2">
        <h3 className="font-semibold">Screening by age</h3>
        <label className="block text-sm">
          Age
          <input
            type="number"
            min={12}
            max={100}
            required
            value={age}
            onChange={(event) => setAge(event.target.value)}
            className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2"
          />
        </label>
        <button type="submit" className="rounded-xl bg-[var(--sage)] px-3 py-2 text-sm text-white">
          Look up screening notes
        </button>
        {screeningOut ? <p className="text-sm leading-6">{screeningOut}</p> : null}
      </form>

      <form onSubmit={runQuestions} className="mt-5 space-y-2">
        <h3 className="font-semibold">Questions for a visit</h3>
        <label className="block text-sm">
          Topic
          <input
            type="text"
            required
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="PCOS, menopause, mammogram…"
            className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2"
          />
        </label>
        <button type="submit" className="rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-sm">
          Make a question list
        </button>
        {questionsOut ? (
          <ol className="list-decimal space-y-1 pl-5 text-sm leading-6">
            {questionsOut.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ol>
        ) : null}
      </form>
    </section>
  );
}
