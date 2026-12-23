'use client';

import { Markdown } from '@tiptap/markdown';
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
} from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import {
  Bold,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  Undo2,
  Unlink,
} from 'lucide-react';
import { useRef } from 'react';
import { looksLikeMarkdown } from '@/lib/looksLikeMarkdown';

/**
 * Visual editor for the public topic texts, for people who don't know
 * markdown: buttons (and a menu on selected text, like Medium) for section
 * titles, bold, italic, lists and links. It still reads and writes MARKDOWN,
 * so storage, sanitizing and the public page stay unchanged.
 *
 * Only what the texts need is enabled: no code, quotes, tables, images or
 * other heading levels, so nothing can be pasted that the page doesn't style.
 */

interface RichTextEditorProps {
  /** Initial markdown. Remount (change `key`) to replace the content. */
  initialMarkdown: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  /** Labels the editing area for screen readers. */
  ariaLabel: string;
  ariaDescribedBy?: string;
}

const BUTTON =
  'inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 dark:text-neutral-200 dark:hover:bg-neutral-800';
const ACTIVE = 'bg-sun-300 text-violet-950 hover:bg-sun-300';

// Same look as the public page (app/atividades/[slug]/page.tsx), so what
// Eliane sees is what visitors get.
const CONTENT_CLASS = [
  'min-h-[18rem] px-4 py-3 text-base leading-relaxed text-neutral-700 dark:text-neutral-200 focus:outline-none',
  '[&>*+*]:mt-4',
  '[&>h2]:mt-8 [&>h2:first-child]:mt-0 [&>h2]:font-display [&>h2]:text-lg [&>h2]:font-bold [&>h2]:text-violet-950 dark:[&>h2]:text-violet-100',
  '[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_li+li]:mt-1.5 [&_li>p]:m-0',
  '[&_strong]:font-semibold [&_strong]:text-neutral-900 dark:[&_strong]:text-white',
  '[&_a]:font-medium [&_a]:text-coral-800 [&_a]:underline [&_a]:underline-offset-4',
  // Placeholder on the empty first paragraph.
  '[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-neutral-400 [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]',
].join(' ');

function askForLink(editor: Editor) {
  const previous = editor.getAttributes('link').href as string | undefined;
  const input = window.prompt(
    'Endereço do link (por exemplo https://www.almanaquedafala.com.br/blog):',
    previous ?? 'https://'
  );
  if (input === null) return;
  const url = input.trim();
  if (!url || url === 'https://') {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    return;
  }
  // Only web and site-relative links; the sanitizer drops anything else.
  if (!/^(https?:\/\/|\/)/i.test(url)) {
    window.alert('Use um endereço que comece com https:// ou /.');
    return;
  }
  editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
}

export default function RichTextEditor({
  initialMarkdown,
  onChange,
  placeholder,
  ariaLabel,
  ariaDescribedBy,
}: RichTextEditorProps) {
  // handlePaste is configured before the editor exists; reach it via a ref.
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    // Admin-only client component; avoid SSR hydration mismatches.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
        code: false,
        codeBlock: false,
        blockquote: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: {
          openOnClick: false,
          autolink: true,
          protocols: ['https', 'http'],
          HTMLAttributes: { rel: 'noopener noreferrer', target: null },
        },
      }),
      Placeholder.configure({ placeholder: placeholder ?? '' }),
      Markdown,
    ],
    content: initialMarkdown,
    contentType: 'markdown',
    editorProps: {
      attributes: {
        class: CONTENT_CLASS,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': ariaLabel,
        ...(ariaDescribedBy ? { 'aria-describedby': ariaDescribedBy } : {}),
      },
      // Pasting raw markdown (e.g. copied from a code block, a doc or a chat)
      // turns into formatting instead of literal "##" and "**".
      handlePaste: (_view, event) => {
        const text = event.clipboardData?.getData('text/plain') ?? '';
        const target = editorRef.current;
        if (!target || !looksLikeMarkdown(text)) return false;
        target.commands.insertContent(text, { contentType: 'markdown' });
        return true;
      },
    },
    onCreate: ({ editor: e }) => {
      editorRef.current = e;
    },
    onUpdate: ({ editor: e }) => onChange(e.getMarkdown()),
  });

  // Re-render the toolbar when the selection or formatting changes.
  const selected = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      return {
        heading: e.isActive('heading', { level: 2 }),
        bold: e.isActive('bold'),
        italic: e.isActive('italic'),
        bullet: e.isActive('bulletList'),
        ordered: e.isActive('orderedList'),
        link: e.isActive('link'),
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
      };
    },
  });
  const state = selected ?? {
    heading: false,
    bold: false,
    italic: false,
    bullet: false,
    ordered: false,
    link: false,
    canUndo: false,
    canRedo: false,
  };

  if (!editor) {
    return (
      <div className="min-h-[21rem] rounded-md border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900" />
    );
  }

  const tool = (
    label: string,
    icon: React.ReactNode,
    active: boolean,
    run: () => void,
    disabled = false,
    text?: string
  ) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      className={`${BUTTON} ${active ? ACTIVE : ''}`}
    >
      {icon}
      {text && <span>{text}</span>}
    </button>
  );

  return (
    <div className="overflow-hidden rounded-md border border-neutral-200 bg-white focus-within:border-coral-700 focus-within:ring-2 focus-within:ring-coral-700/30 dark:border-neutral-700 dark:bg-neutral-900">
      <div
        role="toolbar"
        aria-label="Formatação"
        className="flex flex-wrap items-center gap-1 border-b border-neutral-200 bg-neutral-50 px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-800/60"
      >
        {tool(
          'Título de seção',
          <Heading2 className="h-4 w-4" aria-hidden />,
          state.heading,
          () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
          false,
          'Título'
        )}
        <span
          aria-hidden
          className="mx-1 h-5 w-px bg-neutral-200 dark:bg-neutral-700"
        />
        {tool(
          'Negrito',
          <Bold className="h-4 w-4" aria-hidden />,
          state.bold,
          () => editor.chain().focus().toggleBold().run()
        )}
        {tool(
          'Itálico',
          <Italic className="h-4 w-4" aria-hidden />,
          state.italic,
          () => editor.chain().focus().toggleItalic().run()
        )}
        <span
          aria-hidden
          className="mx-1 h-5 w-px bg-neutral-200 dark:bg-neutral-700"
        />
        {tool(
          'Lista com marcadores',
          <List className="h-4 w-4" aria-hidden />,
          state.bullet,
          () => editor.chain().focus().toggleBulletList().run()
        )}
        {tool(
          'Lista numerada',
          <ListOrdered className="h-4 w-4" aria-hidden />,
          state.ordered,
          () => editor.chain().focus().toggleOrderedList().run()
        )}
        {tool(
          state.link ? 'Editar link' : 'Inserir link',
          <Link2 className="h-4 w-4" aria-hidden />,
          state.link,
          () => askForLink(editor)
        )}
        <span
          aria-hidden
          className="mx-1 h-5 w-px bg-neutral-200 dark:bg-neutral-700"
        />
        {tool(
          'Desfazer',
          <Undo2 className="h-4 w-4" aria-hidden />,
          false,
          () => editor.chain().focus().undo().run(),
          !state.canUndo
        )}
        {tool(
          'Refazer',
          <Redo2 className="h-4 w-4" aria-hidden />,
          false,
          () => editor.chain().focus().redo().run(),
          !state.canRedo
        )}
      </div>

      {/* Medium-style menu on selected text. */}
      <BubbleMenu
        editor={editor}
        className="flex items-center gap-0.5 rounded-lg border border-neutral-200 bg-white p-1 shadow-sm dark:border-neutral-700 dark:bg-neutral-900"
      >
        {tool(
          'Negrito',
          <Bold className="h-4 w-4" aria-hidden />,
          state.bold,
          () => editor.chain().focus().toggleBold().run()
        )}
        {tool(
          'Itálico',
          <Italic className="h-4 w-4" aria-hidden />,
          state.italic,
          () => editor.chain().focus().toggleItalic().run()
        )}
        {tool(
          'Título de seção',
          <Heading2 className="h-4 w-4" aria-hidden />,
          state.heading,
          () => editor.chain().focus().toggleHeading({ level: 2 }).run()
        )}
        {state.link
          ? tool(
              'Remover link',
              <Unlink className="h-4 w-4" aria-hidden />,
              false,
              () =>
                editor.chain().focus().extendMarkRange('link').unsetLink().run()
            )
          : tool(
              'Inserir link',
              <Link2 className="h-4 w-4" aria-hidden />,
              false,
              () => askForLink(editor)
            )}
      </BubbleMenu>

      <EditorContent editor={editor} />
    </div>
  );
}
