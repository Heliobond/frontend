import DOMPurify from 'isomorphic-dompurify'

/**
 * Explicit HTML tag allowlist for rendered project descriptions (#1200).
 * Restricted to safe text-formatting and structural elements; scripts,
 * iframes, forms, embeds, and SVG are excluded.
 */
export const PROJECT_DESCRIPTION_ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'code',
  'pre',
  'a',
] as const

/**
 * Explicit attribute allowlist for rendered project descriptions (#1200).
 * Event handlers, style attributes, data-* and aria-* attributes are excluded.
 */
export const PROJECT_DESCRIPTION_ALLOWED_ATTR = ['href', 'title', 'target', 'rel'] as const

const SAFE_HREF_REGEXP = /^(?:(?:https?|mailto):|\/(?!\/)|#)/i
const EXTERNAL_HREF_REGEXP = /^https?:\/\//i

function escapeCodeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function formatInlineMarkdown(text: string): string {
  const codeSpans: string[] = []
  let output = text.replace(/`([^`]+)`/g, (_match, code: string) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`
    codeSpans.push(`<code>${escapeCodeText(code)}</code>`)
    return token
  })

  // Markdown links: [label](url)
  output = output.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_match, label: string, url: string) => {
    return `<a href="${escapeAttribute(url)}">${label}</a>`
  })

  // Bold (**text** or __text__)
  output = output.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  output = output.replace(/__([^_]+)__/g, '<strong>$1</strong>')

  // Italic (*text* or _text_)
  output = output.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>')
  output = output.replace(/(^|[^_])_([^_]+)_(?!_)/g, '$1<em>$2</em>')

  // Restore inline code spans
  output = output.replace(/\u0000CODE(\d+)\u0000/g, (_match, index: string) => {
    return codeSpans[Number(index)] ?? ''
  })

  return output
}

/**
 * Converts lightweight Markdown project descriptions to HTML.
 * Output MUST be passed through `sanitizeProjectDescriptionHtml` before rendering.
 */
export function markdownToHtml(markdown: string): string {
  if (!markdown) return ''

  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (!line.trim()) {
      i += 1
      continue
    }

    // Fenced code block
    if (/^```/.test(line.trim())) {
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1
      blocks.push(`<pre><code>${escapeCodeText(codeLines.join('\n'))}</code></pre>`)
      continue
    }

    // ATX headings (# through ######)
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line.trim())
    if (headingMatch) {
      const level = headingMatch[1].length
      blocks.push(`<h${level}>${formatInlineMarkdown(headingMatch[2].trim())}</h${level}>`)
      i += 1
      continue
    }

    // Blockquote
    if (/^>\s?/.test(line.trim())) {
      const quoteLines: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(formatInlineMarkdown(lines[i].trim().replace(/^>\s?/, '')))
        i += 1
      }
      blocks.push(`<blockquote><p>${quoteLines.join('<br />')}</p></blockquote>`)
      continue
    }

    // Unordered list
    if (/^[-*+]\s+/.test(line.trim())) {
      const items: string[] = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`)
        i += 1
      }
      blocks.push(`<ul>${items.join('')}</ul>`)
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line.trim())) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`)
        i += 1
      }
      blocks.push(`<ol>${items.join('')}</ol>`)
      continue
    }

    // Paragraph (consecutive non-empty plain lines)
    const paragraphLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```/.test(lines[i].trim()) &&
      !/^#{1,6}\s+/.test(lines[i].trim()) &&
      !/^>\s?/.test(lines[i].trim()) &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paragraphLines.push(formatInlineMarkdown(lines[i]))
      i += 1
    }
    blocks.push(`<p>${paragraphLines.join('<br />')}</p>`)
  }

  return blocks.join('\n')
}

function enforceSafeLinkAttributes(node: Element): void {
  if (node.tagName !== 'A') return

  const href = node.getAttribute('href')?.trim() ?? ''
  if (!href || !SAFE_HREF_REGEXP.test(href)) {
    node.removeAttribute('href')
    node.removeAttribute('target')
    node.removeAttribute('rel')
    return
  }

  if (EXTERNAL_HREF_REGEXP.test(href)) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  } else {
    node.removeAttribute('target')
    node.removeAttribute('rel')
  }
}

/**
 * Sanitizes HTML for project descriptions with an explicit formatting allowlist
 * using isomorphic DOMPurify so SSR and client hydration produce identical output.
 */
export function sanitizeProjectDescriptionHtml(rawHtml: string): string {
  if (!rawHtml) return ''

  DOMPurify.addHook('afterSanitizeAttributes', enforceSafeLinkAttributes)
  try {
    return DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: [...PROJECT_DESCRIPTION_ALLOWED_TAGS],
      ALLOWED_ATTR: [...PROJECT_DESCRIPTION_ALLOWED_ATTR],
      ALLOWED_URI_REGEXP: SAFE_HREF_REGEXP,
      ALLOW_DATA_ATTR: false,
      ALLOW_ARIA_ATTR: false,
    })
  } finally {
    DOMPurify.removeHook('afterSanitizeAttributes')
  }
}

/**
 * Converts a project description from Markdown to HTML and immediately sanitizes
 * it through the strict allowlist before rendering with dangerouslySetInnerHTML.
 */
export function renderSanitizedProjectDescription(description: string): string {
  return sanitizeProjectDescriptionHtml(markdownToHtml(description))
}
