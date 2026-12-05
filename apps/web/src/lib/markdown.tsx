// A small, safe Markdown renderer for blog posts. It builds React elements (no raw HTML),
// so nothing in a post can inject scripts.
//
// Supported:  ## Heading   ### Smaller heading   - bullet   1. numbered   > quote
//             **bold**   *italic*   `code`   [link text](https://…)   ![alt](https://image)
//             Blank line = new paragraph.
import type { ReactNode } from "react";

const SAFE_URL = /^(https?:\/\/|\/|#|mailto:)/i;

function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = pattern.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = `${keyPrefix}-${n++}`;
    if (m[2]) out.push(<strong key={key}>{m[2]}</strong>);
    else if (m[3]) out.push(<em key={key}>{m[3]}</em>);
    else if (m[4]) out.push(<code key={key}>{m[4]}</code>);
    else if (m[5]) {
      const href = m[6];
      if (SAFE_URL.test(href)) {
        const external = /^https?:\/\//i.test(href);
        out.push(<a href={href} key={key} {...(external ? { rel: "noopener noreferrer nofollow", target: "_blank" } : {})}>{m[5]}</a>);
      } else out.push(m[5]);
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = `b${i}`;

    if (!line.trim()) { i++; continue; }

    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    if (heading) {
      blocks.push(heading[1] === "##" ? <h2 key={key}>{inline(heading[2], key)}</h2> : <h3 key={key}>{inline(heading[2], key)}</h3>);
      i++;
      continue;
    }

    const image = line.match(/^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)\s*$/);
    if (image) {
      // eslint-disable-next-line @next/next/no-img-element
      blocks.push(<figure key={key}><img alt={image[1]} loading="lazy" src={image[2]} />{image[1] && <figcaption>{image[1]}</figcaption>}</figure>);
      i++;
      continue;
    }

    if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\.\s+/.test(line);
      const items: ReactNode[] = [];
      while (i < lines.length && (ordered ? /^\d+\.\s+/ : /^[-*]\s+/).test(lines[i])) {
        items.push(<li key={`l${i}`}>{inline(lines[i].replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, ""), `l${i}`)}</li>);
        i++;
      }
      blocks.push(ordered ? <ol key={key}>{items}</ol> : <ul key={key}>{items}</ul>);
      continue;
    }

    if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(<blockquote key={key}>{inline(quote.join(" "), key)}</blockquote>);
      continue;
    }

    // Paragraph: consecutive non-special lines.
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|[-*]\s|\d+\.\s|>|!\[)/.test(lines[i])) para.push(lines[i++]);
    if (para.length === 0) { blocks.push(<p key={key}>{inline(lines[i++], key)}</p>); continue; }
    blocks.push(<p key={key}>{inline(para.join(" "), key)}</p>);
  }

  return <>{blocks}</>;
}
