import Link from "next/link";
import type { ReactNode } from "react";
import {
  parseRichTextDoc,
  resolveRichTextLink,
  type RichTextBlockNode,
  type RichTextInlineNode,
  type RichTextListChildNode,
  type RichTextBlockquoteChildNode,
  type TextAlign,
} from "@/lib/word/rich-text";

const ALIGN_CLASS_MAP: Record<TextAlign, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
  justify: "text-justify",
};

function renderTextWithMarks(
  node: Extract<RichTextInlineNode, { type: "text" }>,
  key: string
): ReactNode {
  const content: ReactNode = node.text;
  if (!node.marks || node.marks.length === 0) {
    return <span key={key}>{content}</span>;
  }

  return node.marks.reduce<ReactNode>((acc, mark, markIndex) => {
    const markKey = `${key}-m${markIndex}`;
    switch (mark.type) {
      case "bold":
        return (
          <strong key={markKey} className="font-bold text-[#0b1d3a]">
            {acc}
          </strong>
        );
      case "italic":
        return (
          <em key={markKey} className="italic">
            {acc}
          </em>
        );
      case "underline":
        return (
          <u
            key={markKey}
            className="decoration-[#9a7209]/70 underline-offset-4"
          >
            {acc}
          </u>
        );
      case "link": {
        const resolved = resolveRichTextLink(mark.attrs.href);
        if (!resolved) {
          return <span key={markKey}>{acc}</span>;
        }
        if (resolved.kind === "internal") {
          return (
            <Link
              key={markKey}
              href={resolved.href}
              className="font-semibold text-[#16325c] underline decoration-[#9a7209] underline-offset-4 hover:text-[#0b1d3a]"
            >
              {acc}
            </Link>
          );
        }
        return (
          <a
            key={markKey}
            href={resolved.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#16325c] underline decoration-[#9a7209] underline-offset-4 hover:text-[#0b1d3a]"
          >
            {acc}
          </a>
        );
      }
    }
  }, content);
}

function renderInlineContent(
  nodes: ReadonlyArray<RichTextInlineNode> | undefined,
  keyPrefix: string
): ReactNode {
  if (!nodes || nodes.length === 0) {
    return <br />;
  }

  return nodes.map((node, index) => {
    const key = `${keyPrefix}-i${index}`;
    if (node.type === "hardBreak") {
      return <br key={key} />;
    }
    return renderTextWithMarks(node, key);
  });
}

function renderBlock(
  node:
    | RichTextBlockNode
    | RichTextListChildNode
    | RichTextBlockquoteChildNode,
  key: string,
  insideCompactContainer = false
): ReactNode {
  switch (node.type) {
    case "paragraph": {
      const alignClass = node.attrs?.textAlign
        ? ALIGN_CLASS_MAP[node.attrs.textAlign]
        : "";
      const marginClass = insideCompactContainer
        ? "mb-2 last:mb-0"
        : "mb-4 last:mb-0";
      return (
        <p
          key={key}
          className={`${marginClass} leading-[1.75] ${alignClass}`.trim()}
        >
          {renderInlineContent(node.content, key)}
        </p>
      );
    }

    case "heading": {
      const alignClass = node.attrs.textAlign
        ? ALIGN_CLASS_MAP[node.attrs.textAlign]
        : "";
      if (node.attrs.level === 2) {
        return (
          <h2
            key={key}
            className={`mt-[1.4em] mb-[0.55em] first:mt-0 font-display text-[1.45em] font-bold leading-[1.2] text-[#0b1d3a] ${alignClass}`.trim()}
          >
            {renderInlineContent(node.content, key)}
          </h2>
        );
      }
      return (
        <h3
          key={key}
          className={`mt-[1.15em] mb-[0.45em] first:mt-0 font-display text-[1.2em] font-bold leading-[1.25] text-[#16325c] ${alignClass}`.trim()}
        >
          {renderInlineContent(node.content, key)}
        </h3>
      );
    }

    case "blockquote":
      return (
        <blockquote
          key={key}
          className="my-5 rounded-r-xl border-s-4 border-[#c59b27] bg-[#faf9f6] px-5 py-3.5 italic text-[#16325c]"
        >
          {node.content.map((child, idx) =>
            renderBlock(child, `${key}-bq${idx}`, true)
          )}
        </blockquote>
      );

    case "bulletList":
      return (
        <ul key={key} className="my-4 list-disc space-y-2 ps-6">
          {node.content.map((item, idx) => (
            <li key={`${key}-li${idx}`} className="leading-[1.75]">
              {item.content.map((child, childIdx) =>
                renderBlock(child, `${key}-li${idx}-c${childIdx}`, true)
              )}
            </li>
          ))}
        </ul>
      );

    case "orderedList":
      return (
        <ol
          key={key}
          start={node.attrs?.start}
          className="my-4 list-decimal space-y-2 ps-6"
        >
          {node.content.map((item, idx) => (
            <li key={`${key}-li${idx}`} className="leading-[1.75]">
              {item.content.map((child, childIdx) =>
                renderBlock(child, `${key}-li${idx}-c${childIdx}`, true)
              )}
            </li>
          ))}
        </ol>
      );
  }
}

interface RichTextRendererProps {
  contentJson: unknown;
  fallbackPlainText: string;
}

/**
 * Pure React Server Component rendering validated Tiptap JSON AST into semantic HTML
 * with zero `dangerouslySetInnerHTML`, degrading gracefully to plain-text paragraphs.
 */
export function RichTextRenderer({
  contentJson,
  fallbackPlainText,
}: RichTextRendererProps) {
  const doc = parseRichTextDoc(contentJson);

  if (doc) {
    return (
      <div>
        {doc.content.map((block, index) => renderBlock(block, `b${index}`))}
      </div>
    );
  }

  const paragraphs = fallbackPlainText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div>
      {paragraphs.map((paragraph, index) => (
        <p
          key={index}
          className="mb-4 last:mb-0 whitespace-pre-line leading-[1.75]"
        >
          {paragraph}
        </p>
      ))}
    </div>
  );
}
