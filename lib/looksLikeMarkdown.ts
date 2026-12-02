// Does pasted plain text use markdown the topic editor understands? Used by
// components/settings/RichTextEditor.tsx to turn a pasted "## Título" or
// "- item" into formatting instead of literal symbols. Client-safe.

const BLOCK = /^(#{2,3} \S|[-*] \S|\d+\. \S)/m;
const BOLD = /\*\*[^*\n]+\*\*/;
const LINK = /\[[^\]\n]+\]\((https?:\/\/|\/)[^)\s]*\)/;

export function looksLikeMarkdown(text: string): boolean {
  if (!text.trim()) return false;
  return BLOCK.test(text) || BOLD.test(text) || LINK.test(text);
}
