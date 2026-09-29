"use client";

import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent, type ReactNode } from "react";

type BlogRichTextEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onImageUpload: (file: File) => Promise<string>;
  disabled?: boolean;
};

type ToolButtonProps = {
  label: string;
  title: string;
  disabled: boolean;
  onRun: () => void;
  children?: ReactNode;
};

function ToolButton({ label, title, disabled, onRun, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      disabled={disabled}
      className="min-h-9 rounded border border-border bg-surface px-2.5 text-xs font-semibold hover:bg-background disabled:opacity-50"
      onMouseDown={(event: MouseEvent<HTMLButtonElement>) => event.preventDefault()}
      onClick={onRun}
    >
      {children ?? label}
    </button>
  );
}

export function BlogRichTextEditor({ value, onChange, onImageUpload, disabled = false }: BlogRichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.innerHTML !== value) editor.innerHTML = value;
  }, [value]);

  function emitChange() {
    onChange(editorRef.current?.innerHTML ?? "");
  }

  function rememberSelection() {
    const selection = window.getSelection();
    if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
      savedRangeRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    editorRef.current?.focus();
    const selection = window.getSelection();
    if (selection && savedRangeRef.current) {
      selection.removeAllRanges();
      selection.addRange(savedRangeRef.current);
    }
  }

  function run(command: string, argument?: string) {
    restoreSelection();
    document.execCommand(command, false, argument);
    emitChange();
    rememberSelection();
  }

  function addLink() {
    rememberSelection();
    const href = window.prompt("Enter the link URL");
    if (!href?.trim()) return;
    const link = href.trim();
    if (!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(link)) {
      setError("Use an https, mail, phone, relative, or anchor link.");
      return;
    }
    setError(null);
    run("createLink", link);
  }

  async function insertImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const url = await onImageUpload(file);
      restoreSelection();
      const image = document.createElement("img");
      image.src = url;
      image.alt = file.name.replace(/\.[^.]+$/, "");
      document.execCommand("insertHTML", false, image.outerHTML);
      emitChange();
    } catch {
      setError("Unable to upload this article image. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 rounded-t-md border border-b-0 border-border bg-background p-2">
        <ToolButton label="Paragraph" title="Paragraph" disabled={disabled} onRun={() => run("formatBlock", "p")} />
        <ToolButton label="Heading 2" title="Heading 2" disabled={disabled} onRun={() => run("formatBlock", "h2")}>H2</ToolButton>
        <ToolButton label="Heading 3" title="Heading 3" disabled={disabled} onRun={() => run("formatBlock", "h3")}>H3</ToolButton>
        <ToolButton label="Bold" title="Bold" disabled={disabled} onRun={() => run("bold")}><strong>B</strong></ToolButton>
        <ToolButton label="Italic" title="Italic" disabled={disabled} onRun={() => run("italic")}><em>I</em></ToolButton>
        <ToolButton label="Bulleted list" title="Bulleted list" disabled={disabled} onRun={() => run("insertUnorderedList")}>• List</ToolButton>
        <ToolButton label="Numbered list" title="Numbered list" disabled={disabled} onRun={() => run("insertOrderedList")}>1. List</ToolButton>
        <ToolButton label="Blockquote" title="Blockquote" disabled={disabled} onRun={() => run("formatBlock", "blockquote")}>Quote</ToolButton>
        <ToolButton label="Add link" title="Add link" disabled={disabled} onRun={addLink}>Link</ToolButton>
        <ToolButton label="Remove link" title="Remove link" disabled={disabled} onRun={() => run("unlink")}>Unlink</ToolButton>
        <ToolButton
          label="Insert image"
          title="Upload and insert image"
          disabled={disabled || uploading}
          onRun={() => {
            rememberSelection();
            imageInputRef.current?.click();
          }}
        >
          {uploading ? "Uploading..." : "Image"}
        </ToolButton>
        <input ref={imageInputRef} type="file" accept=".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp" className="hidden" onChange={insertImage} />
      </div>
      <div
        ref={editorRef}
        role="textbox"
        aria-label="Blog content"
        aria-multiline="true"
        contentEditable={!disabled}
        suppressContentEditableWarning
        className="min-h-80 rounded-b-md border border-border bg-surface p-4 text-sm leading-7 outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_h2]:my-4 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:my-3 [&_h3]:text-xl [&_h3]:font-semibold [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-md [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
        data-placeholder="Start writing your article..."
        onInput={emitChange}
        onKeyUp={rememberSelection}
        onMouseUp={rememberSelection}
        onBlur={rememberSelection}
      />
      <p className="mt-1.5 text-xs text-muted">Content is saved as HTML. Use headings to keep the article structured and SEO-friendly.</p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
