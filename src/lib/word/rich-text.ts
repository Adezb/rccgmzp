import { DEFAULT_SITE_URL } from "@/lib/metadata";

export const RICH_TEXT_MAX_BYTES = 204_800; // 200 KB
export const RICH_TEXT_MAX_DEPTH = 8;
export const RICH_TEXT_MAX_NODES = 2000;

export type TextAlign = "left" | "center" | "right" | "justify";

export type ResolvedRichTextLink =
  | { kind: "internal"; href: string }
  | { kind: "external"; href: string };

export interface RichTextLinkMark {
  type: "link";
  attrs: {
    href: string;
    target?: "_blank" | null;
    rel?: "noopener noreferrer" | null;
  };
}

export type RichTextMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | RichTextLinkMark;

export interface RichTextTextNode {
  type: "text";
  text: string;
  marks?: RichTextMark[];
}

export interface RichTextHardBreakNode {
  type: "hardBreak";
}

export type RichTextInlineNode = RichTextTextNode | RichTextHardBreakNode;

export interface RichTextParagraphNode {
  type: "paragraph";
  attrs?: {
    textAlign?: TextAlign;
  };
  content?: RichTextInlineNode[];
}

export interface RichTextHeadingNode {
  type: "heading";
  attrs: {
    level: 2 | 3;
    textAlign?: TextAlign;
  };
  content?: RichTextInlineNode[];
}

export type RichTextListChildNode =
  | RichTextParagraphNode
  | RichTextHeadingNode
  | RichTextBulletListNode
  | RichTextOrderedListNode
  | RichTextBlockquoteNode;

export interface RichTextListItemNode {
  type: "listItem";
  content: RichTextListChildNode[];
}

export interface RichTextBulletListNode {
  type: "bulletList";
  content: RichTextListItemNode[];
}

export interface RichTextOrderedListNode {
  type: "orderedList";
  attrs?: {
    start?: number;
  };
  content: RichTextListItemNode[];
}

export type RichTextBlockquoteChildNode =
  | RichTextParagraphNode
  | RichTextHeadingNode
  | RichTextBulletListNode
  | RichTextOrderedListNode
  | RichTextBlockquoteNode;

export interface RichTextBlockquoteNode {
  type: "blockquote";
  content: RichTextBlockquoteChildNode[];
}

export type RichTextBlockNode =
  | RichTextParagraphNode
  | RichTextHeadingNode
  | RichTextBlockquoteNode
  | RichTextBulletListNode
  | RichTextOrderedListNode;

export interface RichTextDoc {
  type: "doc";
  content: RichTextBlockNode[];
}

const ALLOWED_TEXT_ALIGNS = new Set<TextAlign>([
  "left",
  "center",
  "right",
  "justify",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const CANONICAL_PARISH_ORIGIN = "https://rccgmzp.com";
const CANONICAL_PARISH_HOSTS = new Set(["rccgmzp.com", "www.rccgmzp.com"]);

/**
 * Resolves a rich-text link into a normalized internal parish path (same-tab Next.js Link)
 * or a safe external URL (new-tab anchor with noopener noreferrer). Returns null if unsafe.
 */
export function resolveRichTextLink(raw: string): ResolvedRichTextLink | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\")) return null;

  if (trimmed.startsWith("/")) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed, CANONICAL_PARISH_ORIGIN);
    } catch {
      return null;
    }
    if (
      parsed.origin !== CANONICAL_PARISH_ORIGIN ||
      !parsed.pathname.startsWith("/") ||
      parsed.pathname.startsWith("//")
    ) {
      return null;
    }
    return {
      kind: "internal",
      href: `${parsed.pathname}${parsed.search}${parsed.hash}`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== "https:" && protocol !== "http:" && protocol !== "mailto:") {
    return null;
  }

  if (
    protocol === "https:" &&
    CANONICAL_PARISH_HOSTS.has(parsed.hostname.toLowerCase()) &&
    !parsed.port &&
    !parsed.username &&
    !parsed.password
  ) {
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return null;
    }
    return {
      kind: "internal",
      href: `${parsed.pathname}${parsed.search}${parsed.hash}`,
    };
  }

  return { kind: "external", href: trimmed };
}

/**
 * Validates that a rich-text link URI is either a safe internal parish path
 * (e.g. /hymns/409) or an allowed https:, http:, or mailto: URL.
 */
export function isSafeRichTextHref(raw: string): boolean {
  return resolveRichTextLink(raw) !== null;
}

function normalizeTextAlign(
  raw: unknown
): { ok: true; value?: TextAlign } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== "string" || !ALLOWED_TEXT_ALIGNS.has(raw as TextAlign)) {
    return { ok: false, error: "Invalid text alignment attribute." };
  }
  const align = raw as TextAlign;
  return { ok: true, value: align === "left" ? undefined : align };
}

function assertEmptyOrOmittedAttrs(
  rawAttrs: unknown,
  nodeLabel: string
): { ok: true } | { ok: false; error: string } {
  if (rawAttrs === undefined || rawAttrs === null) return { ok: true };
  if (!isPlainObject(rawAttrs)) {
    return { ok: false, error: `Invalid attributes on ${nodeLabel}.` };
  }
  const keys = Object.keys(rawAttrs);
  if (keys.length > 0) {
    return { ok: false, error: `Unsupported attributes on ${nodeLabel}.` };
  }
  return { ok: true };
}

function normalizeMarks(
  rawMarks: unknown
): { ok: true; marks?: RichTextMark[] } | { ok: false; error: string } {
  if (rawMarks === undefined || rawMarks === null) {
    return { ok: true, marks: undefined };
  }
  if (!Array.isArray(rawMarks)) {
    return { ok: false, error: "Invalid marks array on text node." };
  }

  const normalized: RichTextMark[] = [];
  for (const item of rawMarks) {
    if (!isPlainObject(item) || typeof item.type !== "string") {
      return { ok: false, error: "Malformed mark entry." };
    }

    if (
      item.type === "bold" ||
      item.type === "italic" ||
      item.type === "underline"
    ) {
      const attrsCheck = assertEmptyOrOmittedAttrs(item.attrs, item.type);
      if (!attrsCheck.ok) return attrsCheck;
      normalized.push({ type: item.type });
      continue;
    }

    if (item.type === "link") {
      if (!isPlainObject(item.attrs)) {
        return { ok: false, error: "Link mark requires attributes." };
      }
      const {
        href,
        target,
        rel,
        class: linkClass,
        title: linkTitle,
        ...rest
      } = item.attrs;
      if (Object.keys(rest).length > 0) {
        return { ok: false, error: "Unsupported link attribute." };
      }
      const resolved =
        typeof href === "string" ? resolveRichTextLink(href) : null;
      if (!resolved) {
        return {
          ok: false,
          error:
            "Link URLs must be a safe internal parish path (e.g. /hymns/409) or a valid https://, http://, or mailto: address.",
        };
      }
      if (
        target !== undefined &&
        target !== null &&
        typeof target !== "string"
      ) {
        return { ok: false, error: "Invalid link target attribute." };
      }
      if (rel !== undefined && rel !== null && typeof rel !== "string") {
        return { ok: false, error: "Invalid link rel attribute." };
      }
      if (
        linkClass !== undefined &&
        linkClass !== null &&
        typeof linkClass !== "string"
      ) {
        return { ok: false, error: "Invalid link class attribute." };
      }
      if (
        linkTitle !== undefined &&
        linkTitle !== null &&
        typeof linkTitle !== "string"
      ) {
        return { ok: false, error: "Invalid link title attribute." };
      }

      if (resolved.kind === "internal") {
        normalized.push({
          type: "link",
          attrs: {
            href: resolved.href,
          },
        });
      } else {
        normalized.push({
          type: "link",
          attrs: {
            href: resolved.href,
            target: "_blank",
            rel: "noopener noreferrer",
          },
        });
      }
      continue;
    }

    return { ok: false, error: `Unsupported rich-text mark: ${item.type}.` };
  }

  return { ok: true, marks: normalized.length > 0 ? normalized : undefined };
}

interface ValidationState {
  nodeCount: number;
}

function trackNode(
  state: ValidationState,
  depth: number
): { ok: true } | { ok: false; error: string } {
  if (depth > RICH_TEXT_MAX_DEPTH) {
    return {
      ok: false,
      error: `Rich-text nesting depth exceeds maximum (${RICH_TEXT_MAX_DEPTH}).`,
    };
  }
  state.nodeCount += 1;
  if (state.nodeCount > RICH_TEXT_MAX_NODES) {
    return {
      ok: false,
      error: `Rich-text content exceeds maximum node limit (${RICH_TEXT_MAX_NODES}).`,
    };
  }
  return { ok: true };
}

function normalizeInlineNodes(
  rawContent: unknown,
  state: ValidationState,
  depth: number
): { ok: true; content?: RichTextInlineNode[] } | { ok: false; error: string } {
  if (rawContent === undefined || rawContent === null) {
    return { ok: true, content: undefined };
  }
  if (!Array.isArray(rawContent)) {
    return { ok: false, error: "Invalid inline content array." };
  }

  const items: RichTextInlineNode[] = [];
  for (const node of rawContent) {
    const budget = trackNode(state, depth);
    if (!budget.ok) return budget;

    if (!isPlainObject(node) || typeof node.type !== "string") {
      return { ok: false, error: "Malformed inline node." };
    }

    if (node.type === "text") {
      if (typeof node.text !== "string") {
        return { ok: false, error: "Text node must contain a string." };
      }
      const marksRes = normalizeMarks(node.marks);
      if (!marksRes.ok) return marksRes;
      items.push({
        type: "text",
        text: node.text,
        ...(marksRes.marks ? { marks: marksRes.marks } : {}),
      });
      continue;
    }

    if (node.type === "hardBreak") {
      const attrsCheck = assertEmptyOrOmittedAttrs(node.attrs, "hardBreak");
      if (!attrsCheck.ok) return attrsCheck;
      items.push({ type: "hardBreak" });
      continue;
    }

    return {
      ok: false,
      error: `Unsupported inline node type: ${node.type}.`,
    };
  }

  return { ok: true, content: items.length > 0 ? items : undefined };
}

function normalizeParagraph(
  node: Record<string, unknown>,
  state: ValidationState,
  depth: number
): { ok: true; node: RichTextParagraphNode } | { ok: false; error: string } {
  let textAlign: TextAlign | undefined;
  if (node.attrs !== undefined && node.attrs !== null) {
    if (!isPlainObject(node.attrs)) {
      return { ok: false, error: "Invalid paragraph attributes." };
    }
    const { textAlign: rawAlign, ...rest } = node.attrs;
    if (Object.keys(rest).length > 0) {
      return { ok: false, error: "Unsupported paragraph attribute." };
    }
    const alignRes = normalizeTextAlign(rawAlign);
    if (!alignRes.ok) return alignRes;
    textAlign = alignRes.value;
  }

  const contentRes = normalizeInlineNodes(node.content, state, depth + 1);
  if (!contentRes.ok) return contentRes;

  return {
    ok: true,
    node: {
      type: "paragraph",
      ...(textAlign ? { attrs: { textAlign } } : {}),
      ...(contentRes.content ? { content: contentRes.content } : {}),
    },
  };
}

function normalizeHeading(
  node: Record<string, unknown>,
  state: ValidationState,
  depth: number
): { ok: true; node: RichTextHeadingNode } | { ok: false; error: string } {
  if (!isPlainObject(node.attrs)) {
    return { ok: false, error: "Heading node requires attributes." };
  }
  const { level, textAlign: rawAlign, ...rest } = node.attrs;
  if (Object.keys(rest).length > 0) {
    return { ok: false, error: "Unsupported heading attribute." };
  }
  if (level !== 2 && level !== 3) {
    return { ok: false, error: "Only H2 and H3 headings are permitted." };
  }
  const alignRes = normalizeTextAlign(rawAlign);
  if (!alignRes.ok) return alignRes;

  const contentRes = normalizeInlineNodes(node.content, state, depth + 1);
  if (!contentRes.ok) return contentRes;

  return {
    ok: true,
    node: {
      type: "heading",
      attrs: {
        level,
        ...(alignRes.value ? { textAlign: alignRes.value } : {}),
      },
      ...(contentRes.content ? { content: contentRes.content } : {}),
    },
  };
}

function normalizeListItem(
  node: unknown,
  state: ValidationState,
  depth: number
): { ok: true; node: RichTextListItemNode } | { ok: false; error: string } {
  const budget = trackNode(state, depth);
  if (!budget.ok) return budget;

  if (!isPlainObject(node) || node.type !== "listItem") {
    return { ok: false, error: "List containers may only hold listItem nodes." };
  }
  const attrsCheck = assertEmptyOrOmittedAttrs(node.attrs, "listItem");
  if (!attrsCheck.ok) return attrsCheck;

  if (!Array.isArray(node.content) || node.content.length === 0) {
    return { ok: false, error: "List item must contain at least one block." };
  }

  if (!isPlainObject(node.content[0]) || node.content[0].type !== "paragraph") {
    return { ok: false, error: "List item must start with a paragraph." };
  }

  const children: RichTextListChildNode[] = [];
  for (const child of node.content) {
    const childBudget = trackNode(state, depth + 1);
    if (!childBudget.ok) return childBudget;

    if (!isPlainObject(child) || typeof child.type !== "string") {
      return { ok: false, error: "Malformed list item child node." };
    }

    if (child.type === "paragraph") {
      const p = normalizeParagraph(child, state, depth + 1);
      if (!p.ok) return p;
      children.push(p.node);
    } else if (child.type === "heading") {
      const h = normalizeHeading(child, state, depth + 1);
      if (!h.ok) return h;
      children.push(h.node);
    } else if (child.type === "bulletList") {
      const bl = normalizeBulletList(child, state, depth + 1);
      if (!bl.ok) return bl;
      children.push(bl.node);
    } else if (child.type === "orderedList") {
      const ol = normalizeOrderedList(child, state, depth + 1);
      if (!ol.ok) return ol;
      children.push(ol.node);
    } else if (child.type === "blockquote") {
      const bq = normalizeBlockquote(child, state, depth + 1);
      if (!bq.ok) return bq;
      children.push(bq.node);
    } else {
      return {
        ok: false,
        error: `Unsupported node inside listItem: ${child.type}.`,
      };
    }
  }

  return { ok: true, node: { type: "listItem", content: children } };
}

function normalizeBulletList(
  node: Record<string, unknown>,
  state: ValidationState,
  depth: number
): { ok: true; node: RichTextBulletListNode } | { ok: false; error: string } {
  const attrsCheck = assertEmptyOrOmittedAttrs(node.attrs, "bulletList");
  if (!attrsCheck.ok) return attrsCheck;

  if (!Array.isArray(node.content) || node.content.length === 0) {
    return { ok: false, error: "Bullet list cannot be empty." };
  }

  const items: RichTextListItemNode[] = [];
  for (const child of node.content) {
    const itemRes = normalizeListItem(child, state, depth + 1);
    if (!itemRes.ok) return itemRes;
    items.push(itemRes.node);
  }

  return { ok: true, node: { type: "bulletList", content: items } };
}

function normalizeOrderedList(
  node: Record<string, unknown>,
  state: ValidationState,
  depth: number
): { ok: true; node: RichTextOrderedListNode } | { ok: false; error: string } {
  let start: number | undefined;
  if (node.attrs !== undefined && node.attrs !== null) {
    if (!isPlainObject(node.attrs)) {
      return { ok: false, error: "Invalid orderedList attributes." };
    }
    const { start: rawStart, type: rawListType, ...rest } = node.attrs;
    if (Object.keys(rest).length > 0) {
      return { ok: false, error: "Unsupported orderedList attribute." };
    }
    if (
      rawListType !== undefined &&
      rawListType !== null &&
      typeof rawListType !== "string"
    ) {
      return { ok: false, error: "Invalid orderedList type attribute." };
    }
    if (rawStart !== undefined && rawStart !== null) {
      if (
        typeof rawStart !== "number" ||
        !Number.isInteger(rawStart) ||
        rawStart < 1 ||
        rawStart > 999
      ) {
        return {
          ok: false,
          error: "Ordered list start must be an integer between 1 and 999.",
        };
      }
      if (rawStart !== 1) {
        start = rawStart;
      }
    }
  }

  if (!Array.isArray(node.content) || node.content.length === 0) {
    return { ok: false, error: "Ordered list cannot be empty." };
  }

  const items: RichTextListItemNode[] = [];
  for (const child of node.content) {
    const itemRes = normalizeListItem(child, state, depth + 1);
    if (!itemRes.ok) return itemRes;
    items.push(itemRes.node);
  }

  return {
    ok: true,
    node: {
      type: "orderedList",
      ...(start !== undefined ? { attrs: { start } } : {}),
      content: items,
    },
  };
}

function normalizeBlockquote(
  node: Record<string, unknown>,
  state: ValidationState,
  depth: number
): { ok: true; node: RichTextBlockquoteNode } | { ok: false; error: string } {
  const attrsCheck = assertEmptyOrOmittedAttrs(node.attrs, "blockquote");
  if (!attrsCheck.ok) return attrsCheck;

  if (!Array.isArray(node.content) || node.content.length === 0) {
    return { ok: false, error: "Blockquote cannot be empty." };
  }

  const children: RichTextBlockquoteChildNode[] = [];
  for (const child of node.content) {
    const childBudget = trackNode(state, depth + 1);
    if (!childBudget.ok) return childBudget;

    if (!isPlainObject(child) || typeof child.type !== "string") {
      return { ok: false, error: "Malformed blockquote child node." };
    }

    if (child.type === "paragraph") {
      const p = normalizeParagraph(child, state, depth + 1);
      if (!p.ok) return p;
      children.push(p.node);
    } else if (child.type === "heading") {
      const h = normalizeHeading(child, state, depth + 1);
      if (!h.ok) return h;
      children.push(h.node);
    } else if (child.type === "bulletList") {
      const bl = normalizeBulletList(child, state, depth + 1);
      if (!bl.ok) return bl;
      children.push(bl.node);
    } else if (child.type === "orderedList") {
      const ol = normalizeOrderedList(child, state, depth + 1);
      if (!ol.ok) return ol;
      children.push(ol.node);
    } else if (child.type === "blockquote") {
      const bq = normalizeBlockquote(child, state, depth + 1);
      if (!bq.ok) return bq;
      children.push(bq.node);
    } else {
      return {
        ok: false,
        error: `Unsupported node inside blockquote: ${child.type}.`,
      };
    }
  }

  return { ok: true, node: { type: "blockquote", content: children } };
}

/**
 * Validates and normalizes an unknown ProseMirror/Tiptap JSON object against
 * the strict allowlisted schema, rejecting disallowed nodes, marks, deep nesting,
 * and unsafe link protocols.
 */
export function validateAndNormalizeRichTextDoc(
  input: unknown
): { ok: true; doc: RichTextDoc } | { ok: false; error: string } {
  if (!isPlainObject(input) || input.type !== "doc") {
    return { ok: false, error: "Rich-text document must have type 'doc'." };
  }
  if (!Array.isArray(input.content) || input.content.length === 0) {
    return {
      ok: false,
      error: "Rich-text document must contain at least one block.",
    };
  }

  const state: ValidationState = { nodeCount: 1 };
  const blocks: RichTextBlockNode[] = [];

  for (const rawBlock of input.content) {
    const budget = trackNode(state, 1);
    if (!budget.ok) return budget;

    if (!isPlainObject(rawBlock) || typeof rawBlock.type !== "string") {
      return { ok: false, error: "Malformed top-level block node." };
    }

    if (rawBlock.type === "paragraph") {
      const p = normalizeParagraph(rawBlock, state, 1);
      if (!p.ok) return p;
      blocks.push(p.node);
    } else if (rawBlock.type === "heading") {
      const h = normalizeHeading(rawBlock, state, 1);
      if (!h.ok) return h;
      blocks.push(h.node);
    } else if (rawBlock.type === "blockquote") {
      const bq = normalizeBlockquote(rawBlock, state, 1);
      if (!bq.ok) return bq;
      blocks.push(bq.node);
    } else if (rawBlock.type === "bulletList") {
      const bl = normalizeBulletList(rawBlock, state, 1);
      if (!bl.ok) return bl;
      blocks.push(bl.node);
    } else if (rawBlock.type === "orderedList") {
      const ol = normalizeOrderedList(rawBlock, state, 1);
      if (!ol.ok) return ol;
      blocks.push(ol.node);
    } else {
      return {
        ok: false,
        error: `Unsupported rich-text block type: ${rawBlock.type}.`,
      };
    }
  }

  return { ok: true, doc: { type: "doc", content: blocks } };
}

/**
 * Parses and validates an unknown `content_json` database value into a typed `RichTextDoc`.
 * Returns `null` when empty or invalid so public pages degrade safely to plain text.
 */
export function parseRichTextDoc(input: unknown): RichTextDoc | null {
  if (input === null || input === undefined) return null;
  const res = validateAndNormalizeRichTextDoc(input);
  return res.ok ? res.doc : null;
}

/**
 * Parses a serialized JSON string from a form field, enforcing the 200 KB payload
 * budget before JSON.parse, validating the AST, and extracting plain text.
 */
export function parseSerializedRichTextJson(
  raw: string
):
  | { ok: true; doc: RichTextDoc; plainText: string }
  | { ok: false; error: string } {
  const byteLength = new TextEncoder().encode(raw).length;
  if (byteLength > RICH_TEXT_MAX_BYTES) {
    return {
      ok: false,
      error: "Rich-text content exceeds the 200 KB maximum size.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Invalid rich-text JSON payload." };
  }

  const normalized = validateAndNormalizeRichTextDoc(parsed);
  if (!normalized.ok) return normalized;

  return {
    ok: true,
    doc: normalized.doc,
    plainText: extractPlainTextFromRichText(normalized.doc),
  };
}

function extractInlineText(
  content: ReadonlyArray<RichTextInlineNode> | undefined
): string {
  if (!content || content.length === 0) return "";
  return content
    .map((node) => (node.type === "hardBreak" ? "\n" : node.text))
    .join("");
}

function extractBlockText(node: RichTextBlockNode | RichTextListChildNode): string {
  switch (node.type) {
    case "paragraph":
    case "heading":
      return extractInlineText(node.content).trim();
    case "blockquote":
      return node.content
        .map((child) => extractBlockText(child))
        .filter((s) => s.length > 0)
        .join("\n\n");
    case "bulletList":
    case "orderedList":
      return node.content
        .map((item) =>
          item.content
            .map((child) => extractBlockText(child))
            .filter((s) => s.length > 0)
            .join("\n")
        )
        .filter((s) => s.length > 0)
        .join("\n");
  }
}

/**
 * Extracts normalized plain text from a validated Tiptap JSON document for
 * backward-compatible search snippets, card previews, and OG metadata.
 */
export function extractPlainTextFromRichText(doc: RichTextDoc): string {
  return doc.content
    .map((block) => extractBlockText(block))
    .filter((s) => s.length > 0)
    .join("\n\n")
    .trim();
}

/**
 * Converts legacy plain-text devotional notes into a valid Tiptap JSON document
 * so existing sermons open cleanly inside the admin rich-text editor.
 */
export function plainTextToRichTextDoc(plainText: string): RichTextDoc {
  const normalized = plainText.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return {
      type: "doc",
      content: [{ type: "paragraph" }],
    };
  }

  const paragraphBlocks = normalized
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  if (paragraphBlocks.length === 0) {
    return {
      type: "doc",
      content: [{ type: "paragraph" }],
    };
  }

  const content: RichTextParagraphNode[] = paragraphBlocks.map((block) => {
    const lines = block.split("\n");
    const inlineContent: RichTextInlineNode[] = [];

    lines.forEach((line, index) => {
      if (index > 0) {
        inlineContent.push({ type: "hardBreak" });
      }
      if (line.length > 0) {
        inlineContent.push({ type: "text", text: line });
      }
    });

    return inlineContent.length > 0
      ? { type: "paragraph", content: inlineContent }
      : { type: "paragraph" };
  });

  return { type: "doc", content };
}

/**
 * Builds a clean WhatsApp share link containing the segment name, title,
 * optional memory verse, scripture reference, linked hymn, and canonical /sermons/[slug] URL.
 */
export function buildWordWhatsAppShareUrl(options: {
  segmentName: string;
  title: string;
  slug: string;
  memoryVerse?: string | null;
  scriptureReference?: string | null;
  linkedHymn?: { number: number; title: string } | null;
  siteUrl?: string;
}): string {
  const baseUrl = (options.siteUrl ?? DEFAULT_SITE_URL).replace(/\/+$/, "");
  const canonicalUrl = `${baseUrl}/sermons/${options.slug}`;
  const lines = [
    `*${options.segmentName.trim()}* — ${options.title.trim()}`,
  ];

  if (options.scriptureReference?.trim()) {
    lines.push(`Scripture: ${options.scriptureReference.trim()}`);
  }
  if (options.memoryVerse?.trim()) {
    lines.push(`Memory Verse: "${options.memoryVerse.trim()}"`);
  }
  if (
    options.linkedHymn &&
    Number.isInteger(options.linkedHymn.number) &&
    options.linkedHymn.number > 0 &&
    options.linkedHymn.title.trim()
  ) {
    lines.push(
      `Hymn: ${options.linkedHymn.number} — ${options.linkedHymn.title.trim()}`
    );
  }

  lines.push("Read on RCCG Mount Zion Parish:");
  lines.push(canonicalUrl);

  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}
