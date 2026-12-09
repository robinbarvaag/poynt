import type { ReactNode } from "react";

/**
 * Viser AI-tekst som er skrevet i enkel markdown (overskrifter, punktlister,
 * **utheving**) som ordentlig tekst i stedet for rå `##` og `**`. Bevisst
 * liten: bare det AI-verktøyene faktisk skriver, bygget som React-elementer
 * (ingen HTML-innsetting), så tekst fra modellen aldri kan bli kjørbar.
 *
 * Kopier-knappene skal fortsatt kopiere den rå markdown-teksten — den limes
 * ofte inn i verktøy som forstår markdown.
 */
export function SimpleMarkdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let paragraph: string[] = [];

  const flushList = () => {
    if (list.length === 0) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="list-disc space-y-1 pl-5">
        {list.map((item, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: statisk liste fra én tekst, endrer aldri rekkefølge
          <li key={i}>{inline(item)}</li>
        ))}
      </ul>
    );
    list = [];
  };
  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push(
      <p key={`p-${blocks.length}`}>{inline(paragraph.join(" "))}</p>
    );
    paragraph = [];
  };

  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const bullet = /^[-*•]\s+(.*)$/.exec(line);

    if (heading) {
      flushList();
      flushParagraph();
      blocks.push(
        <h4
          key={`h-${blocks.length}`}
          className="pt-2 font-semibold text-foreground"
        >
          {inline(heading[2] ?? "")}
        </h4>
      );
    } else if (bullet) {
      flushParagraph();
      list.push(bullet[1] ?? "");
    } else if (line === "" || /^(-{3,}|\*{3,})$/.test(line)) {
      flushList();
      flushParagraph();
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushList();
  flushParagraph();

  return <div className="space-y-3">{blocks}</div>;
}

/** `**fet**` → <strong>. Alt annet er ren tekst. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: deler av én statisk tekst
      <strong key={i} className="font-semibold text-foreground">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}
