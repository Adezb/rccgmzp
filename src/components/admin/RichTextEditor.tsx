"use client";

import TextAlign from "@tiptap/extension-text-align";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Quote,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  extractPlainTextFromRichText,
  isSafeRichTextHref,
  resolveRichTextLink,
  type RichTextDoc,
} from "@/lib/word/rich-text";

const DEFAULT_EDITOR_PLACEHOLDER =
  "Write devotional reflections, sermon outline, scripture notes, and prayer points...";

interface RichTextEditorProps {
  id: string;
  labelId: string;
  initialDoc: RichTextDoc;
  placeholder?: string;
  describedBy?: string;
  hasError?: boolean;
  onChange: (serializedJson: string, plainText: string) => void;
}

interface ToolbarButtonProps {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function ToolbarButton({
  label,
  pressed,
  disabled = false,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border px-2 text-xs font-bold transition-colors sm:min-h-9 sm:min-w-9 sm:px-1.5 ${
        pressed
          ? "border-[#0b1d3a] bg-[#0b1d3a] text-[#f3e4b2] shadow-2xs"
          : "border-[#0b1d3a]/15 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  id,
  labelId,
  initialDoc,
  placeholder,
  describedBy,
  hasError = false,
  onChange,
}: RichTextEditorProps) {
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [linkUrlError, setLinkUrlError] = useState<string | null>(null);
  const [plainLength, setPlainLength] = useState(
    () => extractPlainTextFromRichText(initialDoc).length
  );
  const placeholderRef = useRef(placeholder ?? DEFAULT_EDITOR_PLACEHOLDER);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        strike: false,
        horizontalRule: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          protocols: ["mailto"],
          isAllowedUri: (url) => isSafeRichTextHref(url),
          HTMLAttributes: {
            target: null,
            rel: null,
          },
        },
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
        alignments: ["left", "center", "right", "justify"],
        defaultAlignment: "left",
      }),
      Placeholder.configure({
        placeholder: () => placeholderRef.current,
      }),
    ],
    content: initialDoc,
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelId,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        ...(hasError ? { "aria-invalid": "true" } : {}),
        class:
          "min-h-full px-4 py-3 text-base leading-[1.75] text-[#0b1d3a] focus:outline-none",
      },
    },
    onUpdate: ({ editor: instance }) => {
      const json = instance.getJSON() as RichTextDoc;
      const serialized = JSON.stringify(json);
      const plain = extractPlainTextFromRichText(json);
      setPlainLength(plain.length);
      onChange(serialized, plain);
    },
  });

  useEffect(() => {
    const nextPlaceholder = placeholder ?? DEFAULT_EDITOR_PLACEHOLDER;
    if (placeholderRef.current === nextPlaceholder) return;
    placeholderRef.current = nextPlaceholder;
    if (editor && !editor.isDestroyed && !editor.view.isDestroyed) {
      editor.view.dispatch(
        editor.state.tr
          .setMeta("addToHistory", false)
          .setMeta("placeholderRefresh", true)
      );
    }
  }, [editor, placeholder]);

  const editorState = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) {
        return {
          isParagraph: true,
          isH2: false,
          isH3: false,
          isBold: false,
          isItalic: false,
          isUnderline: false,
          isBlockquote: false,
          isBulletList: false,
          isOrderedList: false,
          isLink: false,
          linkHref: "",
          align: "left" as const,
          canUndo: false,
          canRedo: false,
        };
      }

      const align = current.isActive({ textAlign: "center" })
        ? ("center" as const)
        : current.isActive({ textAlign: "right" })
          ? ("right" as const)
          : current.isActive({ textAlign: "justify" })
            ? ("justify" as const)
            : ("left" as const);

      return {
        isParagraph: current.isActive("paragraph"),
        isH2: current.isActive("heading", { level: 2 }),
        isH3: current.isActive("heading", { level: 3 }),
        isBold: current.isActive("bold"),
        isItalic: current.isActive("italic"),
        isUnderline: current.isActive("underline"),
        isBlockquote: current.isActive("blockquote"),
        isBulletList: current.isActive("bulletList"),
        isOrderedList: current.isActive("orderedList"),
        isLink: current.isActive("link"),
        linkHref: String(current.getAttributes("link").href ?? ""),
        align,
        canUndo: current.can().chain().focus().undo().run(),
        canRedo: current.can().chain().focus().redo().run(),
      };
    },
  });

  function openLinkDialog() {
    setLinkUrlInput(editorState?.linkHref ?? "");
    setLinkUrlError(null);
    setLinkModalOpen(true);
  }

  function applyLink() {
    if (!editor) return;
    const trimmed = linkUrlInput.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkModalOpen(false);
      return;
    }

    const resolved = resolveRichTextLink(trimmed);
    if (!resolved) {
      setLinkUrlError(
        "Please enter an internal path (e.g. /hymns/409) or a valid https://, http://, or mailto: URL."
      );
      return;
    }

    const linkAttrs =
      resolved.kind === "internal"
        ? {
            href: resolved.href,
            target: null,
            rel: null,
          }
        : {
            href: resolved.href,
            target: "_blank",
            rel: "noopener noreferrer",
          };

    if (editor.state.selection.empty && !editor.isActive("link")) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: trimmed,
          marks: [
            {
              type: "link",
              attrs: linkAttrs,
            },
          ],
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink(linkAttrs)
        .run();
    }
    setLinkModalOpen(false);
  }

  function removeLink() {
    if (!editor) return;
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkModalOpen(false);
  }

  const ready = Boolean(editor);

  return (
    <div
      className={`mzp-richtext-editor flex flex-col overflow-hidden rounded-xl border bg-white transition-colors ${
        hasError
          ? "border-[#8b1e2d] focus-within:border-[#8b1e2d] focus-within:ring-2 focus-within:ring-[#8b1e2d]/30"
          : "border-[#475569] focus-within:border-[#0b1d3a] focus-within:ring-2 focus-within:ring-[#c59b27]/60"
      }`}
    >
      <div
        role="toolbar"
        aria-label="Rich-text formatting"
        className="z-10 flex shrink-0 flex-wrap items-center gap-1 border-b border-[#0b1d3a]/15 bg-[#faf9f6] px-2 py-1.5"
      >
        <ToolbarButton
          label="Paragraph"
          pressed={Boolean(editorState?.isParagraph && !editorState?.isH2 && !editorState?.isH3)}
          disabled={!ready}
          onClick={() => editor?.chain().focus().setParagraph().run()}
        >
          <Pilcrow aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Heading 2"
          pressed={Boolean(editorState?.isH2)}
          disabled={!ready}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 2 }).run()
          }
        >
          <Heading2 aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Heading 3"
          pressed={Boolean(editorState?.isH3)}
          disabled={!ready}
          onClick={() =>
            editor?.chain().focus().toggleHeading({ level: 3 }).run()
          }
        >
          <Heading3 aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[#0b1d3a]/15"
        />

        <ToolbarButton
          label="Bold"
          pressed={Boolean(editorState?.isBold)}
          disabled={!ready}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Italic"
          pressed={Boolean(editorState?.isItalic)}
          disabled={!ready}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Underline"
          pressed={Boolean(editorState?.isUnderline)}
          disabled={!ready}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[#0b1d3a]/15"
        />

        <ToolbarButton
          label="Blockquote"
          pressed={Boolean(editorState?.isBlockquote)}
          disabled={!ready}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
        >
          <Quote aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Bullet list"
          pressed={Boolean(editorState?.isBulletList)}
          disabled={!ready}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
        >
          <List aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Ordered list"
          pressed={Boolean(editorState?.isOrderedList)}
          disabled={!ready}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[#0b1d3a]/15"
        />

        <ToolbarButton
          label="Align left"
          pressed={editorState?.align === "left"}
          disabled={!ready}
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
        >
          <AlignLeft aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Align center"
          pressed={editorState?.align === "center"}
          disabled={!ready}
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
        >
          <AlignCenter aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Align right"
          pressed={editorState?.align === "right"}
          disabled={!ready}
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
        >
          <AlignRight aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Justify"
          pressed={editorState?.align === "justify"}
          disabled={!ready}
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
        >
          <AlignJustify aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[#0b1d3a]/15"
        />

        <ToolbarButton
          label="Insert or edit link"
          pressed={Boolean(editorState?.isLink)}
          disabled={!ready}
          onClick={openLinkDialog}
        >
          <Link2 aria-hidden="true" className="size-4" />
        </ToolbarButton>

        {editorState?.isLink ? (
          <ToolbarButton
            label="Remove link"
            disabled={!ready}
            onClick={removeLink}
          >
            <Unlink aria-hidden="true" className="size-4" />
          </ToolbarButton>
        ) : null}

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[#0b1d3a]/15"
        />

        <ToolbarButton
          label="Undo"
          disabled={!ready || !editorState?.canUndo}
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <Undo2 aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Redo"
          disabled={!ready || !editorState?.canRedo}
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <Redo2 aria-hidden="true" className="size-4" />
        </ToolbarButton>

        <ToolbarButton
          label="Clear formatting"
          disabled={!ready}
          onClick={() =>
            editor?.chain().focus().unsetAllMarks().clearNodes().run()
          }
        >
          <Eraser aria-hidden="true" className="size-4" />
        </ToolbarButton>
      </div>

      <div className="h-[420px] min-h-[280px] max-h-[75vh] overflow-y-auto overscroll-contain resize-y bg-white">
        {editor ? (
          <EditorContent editor={editor} className="h-full" />
        ) : (
          <div className="min-h-full px-4 py-3 text-sm text-[#64748b]">
            Loading editor...
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-[#0b1d3a]/10 bg-[#faf9f6] px-4 py-2 text-xs text-[#475569]">
        <span>
          Minimum 20 characters required · Links allow parish paths (/hymns/409)
          or https://, http://, mailto:
        </span>
        <span className="font-semibold tabular-nums">
          {plainLength} chars
        </span>
      </div>

      <ModalDialog
        open={linkModalOpen}
        onOpenChange={setLinkModalOpen}
        title={editorState?.isLink ? "Edit Link" : "Insert Link"}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="tiptap-link-url"
              className="text-sm font-semibold text-[#0b1d3a]"
            >
              Destination URL or Parish Path
            </label>
            <p id="tiptap-link-hint" className="text-xs text-[#64748b]">
              Internal parish paths (e.g. /hymns/409) open in the same tab.
              External links open in a new tab.
            </p>
            <input
              id="tiptap-link-url"
              type="text"
              inputMode="url"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby={
                linkUrlError
                  ? "tiptap-link-hint tiptap-link-error"
                  : "tiptap-link-hint"
              }
              aria-invalid={linkUrlError ? true : undefined}
              value={linkUrlInput}
              autoFocus
              placeholder="https://... or /hymns/409"
              onChange={(e) => {
                setLinkUrlInput(e.target.value);
                if (linkUrlError) setLinkUrlError(null);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                }
              }}
              className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
            />
            {linkUrlError ? (
              <p
                id="tiptap-link-error"
                role="alert"
                className="text-xs font-medium text-[#8b1e2d]"
              >
                {linkUrlError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div>
              {editorState?.isLink ? (
                <Button
                  variant="danger"
                  size="md"
                  onClick={removeLink}
                >
                  Remove Link
                </Button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setLinkModalOpen(false)}
              >
                Cancel
              </Button>
              <Button variant="primary" size="md" onClick={applyLink}>
                Apply Link
              </Button>
            </div>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
