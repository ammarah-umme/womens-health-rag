import { ChatApp } from "@/components/ChatApp";
import { getIndex } from "@/lib/index-store";
import { llmAvailable } from "@/lib/llm";

export default function HomePage() {
  const index = getIndex();
  return (
    <ChatApp
      documentCount={index.documentCount}
      chunkCount={index.chunkCount}
      builtAt={index.builtAt}
      generation={llmAvailable() ? "llm" : "extractive"}
    />
  );
}
