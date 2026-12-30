export interface TextChunk {
  heading: string;
  text: string;
}

const TARGET = 820;
const OVERLAP = 140;
const MIN_CHARS = 180;

export function chunkDocument(raw: string, fallbackHeading: string): TextChunk[] {
  const sections = splitSections(raw, fallbackHeading);
  const chunks: TextChunk[] = [];

  for (const section of sections) {
    const paragraphs = section.text
      .split(/\n{2,}/)
      .map((part) => part.replace(/\s+/g, " ").trim())
      .filter((part) => part.length > 0);

    let buffer = "";
    for (const paragraph of paragraphs) {
      if (!buffer) {
        buffer = paragraph;
        continue;
      }
      if ((buffer + " " + paragraph).length <= TARGET) {
        buffer = `${buffer} ${paragraph}`;
        continue;
      }
      if (buffer.length >= MIN_CHARS) {
        chunks.push({ heading: section.heading, text: buffer });
      }
      const tail = buffer.slice(Math.max(0, buffer.length - OVERLAP)).trim();
      buffer = tail ? `${tail} ${paragraph}` : paragraph;
    }
    if (buffer.length >= MIN_CHARS) {
      chunks.push({ heading: section.heading, text: buffer });
    } else if (buffer && chunks.length > 0) {
      const last = chunks[chunks.length - 1];
      if (last.heading === section.heading && last.text.length < TARGET + 200) {
        last.text = `${last.text} ${buffer}`;
      } else if (buffer.length >= 80) {
        chunks.push({ heading: section.heading, text: buffer });
      }
    } else if (buffer.length >= 80) {
      chunks.push({ heading: section.heading, text: buffer });
    }
  }

  return dedupeChunks(chunks);
}

function splitSections(raw: string, fallbackHeading: string): TextChunk[] {
  const lines = raw.split(/\n/);
  const sections: TextChunk[] = [];
  let heading = fallbackHeading;
  let body: string[] = [];

  const flush = () => {
    const text = body.join("\n").trim();
    if (text) sections.push({ heading, text });
    body = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("## ")) {
      flush();
      heading = trimmed.replace(/^##\s+/, "").replace(/[:?]+$/, "").trim() || fallbackHeading;
      continue;
    }
    body.push(line);
  }
  flush();
  return sections.length > 0 ? sections : [{ heading: fallbackHeading, text: raw }];
}

function dedupeChunks(chunks: TextChunk[]): TextChunk[] {
  const seen = new Set<string>();
  const kept: TextChunk[] = [];
  for (const chunk of chunks) {
    const key = chunk.text.slice(0, 180);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(chunk);
  }
  return kept;
}
