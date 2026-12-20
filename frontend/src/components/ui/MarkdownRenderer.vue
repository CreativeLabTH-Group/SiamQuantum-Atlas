<script setup lang="ts">
import { t } from '@/composables/useLocale'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { marked, type Tokens } from 'marked'
import DOMPurify from 'dompurify'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { createHeadingSlugger } from '@/lib/markdownText'

const props = withDefaults(
  defineProps<{
    content?: string | null
    headingAnchors?: boolean
    codeCopy?: boolean
    callouts?: boolean
    internalLinkRouter?: boolean
  }>(),
  {
    headingAnchors: true,
    codeCopy: true,
    callouts: true,
    internalLinkRouter: true,
  }
)

const router = useRouter()
const copyTimers = new WeakMap<HTMLElement, number>()

interface MathBlock {
  placeholder: string
  tex: string
  displayMode: boolean
}

const TOKEN_PATTERN =
  /(?:^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n[ \t]*\1[ \t]*(?=\n|$)|$)|(`+)([\s\S]*?)\2|\\\$|\$\$([\s\S]+?)\$\$|\$((?:\\.|[^$\\\n])+?)\$/g

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function decodeBasicEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function stripTags(html: string): string {
  return decodeBasicEntities(html.replace(/<[^>]+>/g, ''))
}

const LINK_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'

function buildRenderer() {
  const renderer = new marked.Renderer()
  const slugFor = createHeadingSlugger()

  renderer.heading = function ({ tokens, depth }: Tokens.Heading): string {
    const innerHtml = this.parser.parseInline(tokens)
    if (depth === 2 || depth === 3) {
      const slug = slugFor(stripTags(innerHtml))
      const anchorBtn = props.headingAnchors
        ? `<button type="button" class="sqa-heading-anchor" data-copy-anchor="${escapeHtml(slug)}" aria-label="${escapeHtml(t('Copy link to section'))}" title="${escapeHtml(t('Copy link'))}">${LINK_ICON_SVG}</button>`
        : ''
      return `<h${depth} id="${escapeHtml(slug)}" class="sqa-heading scroll-mt-24">${innerHtml}${anchorBtn}</h${depth}>\n`
    }
    return `<h${depth}>${innerHtml}</h${depth}>\n`
  }

  renderer.code = function ({ text, lang }: Tokens.Code): string {
    const normalizedLang = (lang ?? '').trim().split(/\s+/)[0] ?? ''
    const langClass = normalizedLang ? ` class="language-${escapeHtml(normalizedLang)}"` : ''
    const escapedCode = escapeHtml(text)

    if (!props.codeCopy) {
      return `<pre class="font-mono overflow-x-auto"><code${langClass}>${escapedCode}</code></pre>\n`
    }

    const langLabel = normalizedLang
      ? `<span class="sqa-code-lang font-mono">${escapeHtml(normalizedLang)}</span>`
      : '<span class="sqa-code-lang"></span>'

    return [
      '<div class="sqa-code-block">',
      '  <div class="sqa-code-header">',
      `    ${langLabel}`,
      `    <button type="button" class="sqa-code-copy rounded-full" data-copy-code aria-label="${escapeHtml(t('Copy code'))}">${escapeHtml(t('Copy'))}</button>`,
      '  </div>',
      `  <pre class="sqa-code-pre font-mono overflow-x-auto"><code${langClass}>${escapedCode}</code></pre>`,
      '</div>\n',
    ].join('\n')
  }

  renderer.blockquote = function ({ tokens }: Tokens.Blockquote): string {
    const bodyHtml = this.parser.parse(tokens)
    if (props.callouts) {
      const calloutMatch = bodyHtml.match(
        /^\s*<p>\s*\[!(NOTE|TIP|WARNING)\]\s*(?:<br\s*\/?>|\n)?([\s\S]*?)<\/p>([\s\S]*)$/i
      )
      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase()
        const firstParagraph = calloutMatch[2].trim()
        const rest = calloutMatch[3]
        const contentHtml = `${firstParagraph ? `<p>${firstParagraph}</p>` : ''}${rest}`
        const label =
          kind === 'note' ? t('Note') : kind === 'tip' ? t('Tip') : t('Warning')

        return `<div class="sqa-callout sqa-callout--${kind}" data-callout="${kind}"><div class="sqa-callout-label">${escapeHtml(label)}</div><div class="sqa-callout-body">${contentHtml}</div></div>\n`
      }
    }
    return `<blockquote>\n${bodyHtml}</blockquote>\n`
  }

  renderer.table = function (token: Tokens.Table): string {
    const tableHtml = marked.Renderer.prototype.table.call(this, token)
    return `<div class="sqa-table-wrap overflow-x-auto">${tableHtml}</div>\n`
  }

  renderer.link = function ({ href, title, tokens }: Tokens.Link): string {
    const textHtml = this.parser.parseInline(tokens)
    const safeHref = (href ?? '').trim()
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''

    if (/^https?:\/\//i.test(safeHref)) {
      return `<a href="${escapeHtml(safeHref)}"${titleAttr} target="_blank" rel="noopener noreferrer">${textHtml}</a>`
    }

    return `<a href="${escapeHtml(safeHref)}"${titleAttr}>${textHtml}</a>`
  }

  return renderer
}

function renderMarkdown(source: string): string {
  if (!source.trim()) return ''

  let prefix = 'SQAMATH'
  while (source.includes(prefix)) {
    prefix += 'X'
  }

  const mathBlocks: MathBlock[] = []

  const protectedSource = source.replace(
    TOKEN_PATTERN,
    (
      match: string,
      _fence: string | undefined,
      _inlineCodeTicks: string | undefined,
      _inlineCodeBody: string | undefined,
      displayTex: string | undefined,
      inlineTex: string | undefined
    ) => {
      if (displayTex !== undefined) {
        const placeholder = `${prefix}${mathBlocks.length}END`
        mathBlocks.push({
          placeholder,
          tex: displayTex.trim(),
          displayMode: true,
        })
        return placeholder
      }

      if (inlineTex !== undefined) {
        if (/^\s|\s$/.test(inlineTex)) {
          return match
        }
        const placeholder = `${prefix}${mathBlocks.length}END`
        mathBlocks.push({
          placeholder,
          tex: inlineTex,
          displayMode: false,
        })
        return placeholder
      }

      // Fenced code blocks, inline code spans, and escaped \$ are left untouched
      return match
    }
  )

  const parsedHtml = marked.parse(protectedSource, {
    async: false,
    gfm: true,
    breaks: false,
    renderer: buildRenderer(),
  }) as string

  let htmlWithMath = parsedHtml
  for (const block of mathBlocks) {
    const renderedKatex = katex.renderToString(block.tex, {
      displayMode: block.displayMode,
      throwOnError: false,
    })
    htmlWithMath = htmlWithMath.replace(block.placeholder, () => renderedKatex)
  }

  return DOMPurify.sanitize(htmlWithMath, {
    ADD_TAGS: ['button', 'svg', 'path'],
    ADD_ATTR: [
      'id',
      'class',
      'target',
      'rel',
      'type',
      'title',
      'aria-label',
      'aria-hidden',
      'data-copy-code',
      'data-copy-anchor',
      'data-callout',
      'viewBox',
      'fill',
      'stroke',
      'stroke-width',
      'stroke-linecap',
      'stroke-linejoin',
      'd',
    ],
  })
}

const renderedHtml = computed(() => {
  if (!props.content) return ''
  return renderMarkdown(props.content)
})

async function copyText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
  }
}

function scheduleReset(el: HTMLElement, reset: () => void, delayMs = 1800) {
  const existing = copyTimers.get(el)
  if (existing !== undefined) {
    window.clearTimeout(existing)
  }
  const timer = window.setTimeout(() => {
    reset()
    copyTimers.delete(el)
  }, delayMs)
  copyTimers.set(el, timer)
}

function handleContainerClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return

  const copyCodeBtn = target.closest<HTMLButtonElement>('[data-copy-code]')
  if (copyCodeBtn) {
    const block = copyCodeBtn.closest('.sqa-code-block')
    const codeText = block?.querySelector('pre code')?.textContent ?? ''
    void copyText(codeText).then(() => {
      copyCodeBtn.textContent = t('Copied')
      copyCodeBtn.dataset.copied = 'true'
      scheduleReset(copyCodeBtn, () => {
        copyCodeBtn.textContent = t('Copy')
        delete copyCodeBtn.dataset.copied
      })
    })
    return
  }

  const copyAnchorBtn = target.closest<HTMLButtonElement>('[data-copy-anchor]')
  if (copyAnchorBtn) {
    const slug = copyAnchorBtn.dataset.copyAnchor
    if (!slug) return
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}#${slug}`
    void copyText(url).then(() => {
      copyAnchorBtn.dataset.copied = 'true'
      copyAnchorBtn.setAttribute('title', t('Copied'))
      scheduleReset(copyAnchorBtn, () => {
        delete copyAnchorBtn.dataset.copied
        copyAnchorBtn.setAttribute('title', t('Copy link'))
      })
    })
    window.history.replaceState(null, '', `#${slug}`)
    return
  }

  if (!props.internalLinkRouter) return

  const anchor = target.closest<HTMLAnchorElement>('a[href]')
  if (!anchor) return
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0
  ) {
    return
  }

  const href = anchor.getAttribute('href')
  if (!href) return

  if (href.startsWith('/') && !href.startsWith('//')) {
    event.preventDefault()
    void router.push(href)
    return
  }

  if (href.startsWith('#')) {
    const id = href.slice(1)
    if (!id) return
    event.preventDefault()
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    window.history.replaceState(null, '', href)
  }
}
</script>

<template>
  <div
    v-if="renderedHtml"
    class="sqa-markdown text-sm leading-relaxed text-secondary"
    @click="handleContainerClick"
    v-html="renderedHtml"
  />
</template>

<style scoped>
.sqa-markdown > :deep(*:first-child) {
  margin-top: 0;
}

.sqa-markdown > :deep(*:last-child) {
  margin-bottom: 0;
}

.sqa-markdown :deep(h1),
.sqa-markdown :deep(h2),
.sqa-markdown :deep(h3),
.sqa-markdown :deep(h4) {
  color: var(--sqa-text-primary);
  font-weight: 500;
  text-transform: none;
  line-height: 1.35;
}

.sqa-markdown :deep(h1) {
  font-size: 1.375rem;
  margin-top: 1.5rem;
  margin-bottom: 0.75rem;
}

.sqa-markdown :deep(h2) {
  font-size: 1.375rem;
  margin-top: 1.5rem;
  margin-bottom: 0.625rem;
}

.sqa-markdown :deep(h3) {
  font-size: 1rem;
  margin-top: 1.25rem;
  margin-bottom: 0.5rem;
}

.sqa-markdown :deep(h4) {
  font-size: 0.875rem;
  margin-top: 1rem;
  margin-bottom: 0.375rem;
}

.sqa-markdown :deep(.sqa-heading) {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.sqa-markdown :deep(.sqa-heading-anchor) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: var(--sqa-radius-sm);
  color: var(--sqa-text-muted);
  opacity: 0;
  transition: opacity 150ms ease, color 150ms ease;
  flex-shrink: 0;
}

.sqa-markdown :deep(.sqa-heading:hover .sqa-heading-anchor),
.sqa-markdown :deep(.sqa-heading-anchor:focus-visible),
.sqa-markdown :deep(.sqa-heading-anchor[data-copied='true']) {
  opacity: 1;
}

.sqa-markdown :deep(.sqa-heading-anchor:hover) {
  color: var(--sqa-blue);
}

.sqa-markdown :deep(.sqa-heading-anchor[data-copied='true']) {
  color: var(--sqa-success);
}

.sqa-markdown :deep(p) {
  margin-top: 0.75rem;
  margin-bottom: 0.75rem;
  color: var(--sqa-text-secondary);
}

.sqa-markdown :deep(strong) {
  color: var(--sqa-text-primary);
  font-weight: 600;
}

.sqa-markdown :deep(ul),
.sqa-markdown :deep(ol) {
  margin-top: 0.75rem;
  margin-bottom: 0.75rem;
  padding-left: 1.5rem;
}

.sqa-markdown :deep(ul) {
  list-style-type: disc;
}

.sqa-markdown :deep(ol) {
  list-style-type: decimal;
}

.sqa-markdown :deep(li) {
  margin-top: 0.25rem;
  margin-bottom: 0.25rem;
}

.sqa-markdown :deep(li > p) {
  margin-top: 0.25rem;
  margin-bottom: 0.25rem;
}

.sqa-markdown :deep(blockquote) {
  @apply border-l-2 border-accent pl-4 text-secondary;
  margin-top: 0.875rem;
  margin-bottom: 0.875rem;
}

.sqa-markdown :deep(.sqa-callout) {
  margin-top: 1rem;
  margin-bottom: 1rem;
  padding: 0.875rem 1rem;
  border: 1px solid var(--sqa-border);
  background-color: var(--sqa-surface-card);
  border-radius: var(--sqa-radius-sm);
}

.sqa-markdown :deep(.sqa-callout-label) {
  font-size: 0.75rem;
  font-weight: 600;
  margin-bottom: 0.25rem;
  color: var(--sqa-text-primary);
}

.sqa-markdown :deep(.sqa-callout-body > :first-child) {
  margin-top: 0;
}

.sqa-markdown :deep(.sqa-callout-body > :last-child) {
  margin-bottom: 0;
}

.sqa-markdown :deep(a) {
  @apply text-accent hover:underline;
}

.sqa-markdown :deep(hr) {
  border: 0;
  border-top: 1px solid var(--sqa-border);
  margin-top: 1.25rem;
  margin-bottom: 1.25rem;
}

.sqa-markdown :deep(.sqa-table-wrap) {
  margin-top: 1rem;
  margin-bottom: 1rem;
  border: 1px solid var(--sqa-border);
  border-radius: var(--sqa-radius-sm);
}

.sqa-markdown :deep(table) {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8125rem;
}

.sqa-markdown :deep(th),
.sqa-markdown :deep(td) {
  border-bottom: 1px solid var(--sqa-border);
  padding: 0.5rem 0.75rem;
  text-align: left;
}

.sqa-markdown :deep(th + th),
.sqa-markdown :deep(td + td) {
  border-left: 1px solid var(--sqa-border);
}

.sqa-markdown :deep(tbody tr:last-child td) {
  border-bottom: 0;
}

.sqa-markdown :deep(th) {
  background-color: var(--sqa-surface-elevated);
  color: var(--sqa-text-primary);
  font-weight: 500;
}

.sqa-markdown :deep(tbody tr:nth-child(odd) td) {
  background-color: var(--sqa-surface);
}

.sqa-markdown :deep(tbody tr:nth-child(even) td) {
  background-color: var(--sqa-surface-card);
}

.sqa-markdown :deep(code) {
  @apply bg-surface border border-subtle rounded px-1.5 py-0.5 font-mono text-[13px] text-primary;
}

.sqa-markdown :deep(.sqa-code-block) {
  margin-top: 0.875rem;
  margin-bottom: 0.875rem;
  border: 1px solid var(--sqa-border);
  border-radius: var(--sqa-radius-md);
  background-color: var(--sqa-surface);
  overflow: hidden;
}

.sqa-markdown :deep(.sqa-code-header) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.375rem 0.75rem;
  background-color: var(--sqa-surface-card);
  border-bottom: 1px solid var(--sqa-border);
}

.sqa-markdown :deep(.sqa-code-lang) {
  font-size: 0.75rem;
  color: var(--sqa-text-muted);
  text-transform: lowercase;
}

.sqa-markdown :deep(.sqa-code-copy) {
  padding: 0.125rem 0.625rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--sqa-text-secondary);
  border: 1px solid var(--sqa-border);
  background-color: var(--sqa-surface);
  transition: color 150ms ease, border-color 150ms ease;
}

.sqa-markdown :deep(.sqa-code-copy:hover) {
  color: var(--sqa-text-primary);
  border-color: var(--sqa-border-strong);
}

.sqa-markdown :deep(.sqa-code-copy[data-copied='true']) {
  color: var(--sqa-success);
  border-color: var(--sqa-success);
}

.sqa-markdown :deep(pre) {
  @apply bg-surface border border-subtle rounded-md p-4 overflow-x-auto font-mono text-[13px];
  margin-top: 0.875rem;
  margin-bottom: 0.875rem;
  color: var(--sqa-text-primary);
  line-height: 1.55;
}

.sqa-markdown :deep(.sqa-code-block pre) {
  margin: 0;
  border: 0;
  border-radius: 0;
  background-color: transparent;
}

.sqa-markdown :deep(pre code) {
  background-color: transparent;
  border: 0;
  border-radius: 0;
  padding: 0;
  font-size: inherit;
  color: inherit;
}

.sqa-markdown :deep(.katex) {
  color: var(--sqa-text-primary);
}

.sqa-markdown :deep(.katex-display) {
  margin-top: 1rem;
  margin-bottom: 1rem;
  overflow-x: auto;
  overflow-y: hidden;
  padding-top: 0.25rem;
  padding-bottom: 0.25rem;
}
</style>
