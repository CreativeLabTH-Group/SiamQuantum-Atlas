import { t } from '@/composables/useLocale'

export interface NotebookExecutionOutput {
  stdout: string
  stderr: string
  error?: string | null
  images: string[]
  ran_at: string
}

interface IpynbCell {
  cell_type: string
  metadata?: Record<string, unknown>
  source?: string | string[]
  execution_count?: number | null
  outputs?: unknown[]
}

interface IpynbDocument {
  cells?: IpynbCell[]
  metadata?: {
    title?: string
    kernelspec?: {
      display_name?: string
      language?: string
      name?: string
    }
    language_info?: {
      name?: string
    }
    [key: string]: unknown
  }
  nbformat?: number
  nbformat_minor?: number
}

interface PyodideInterface {
  loadPackagesFromImports: (code: string) => Promise<void>
  runPythonAsync: (code: string) => Promise<unknown>
  globals: {
    set: (name: string, value: unknown) => void
    delete: (name: string) => void
  }
}

declare global {
  interface Window {
    __sqaPyodide?: PyodideInterface
    __sqaPyodidePromise?: Promise<PyodideInterface>
    loadPyodide?: (opts: { indexURL: string }) => Promise<PyodideInterface>
  }
}

const PYODIDE_BASE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/'
const PYODIDE_SCRIPT_URL = `${PYODIDE_BASE_URL}pyodide.js`

function normalizeCellSource(source: string | string[] | undefined): string {
  if (Array.isArray(source)) return source.join('')
  return typeof source === 'string' ? source : ''
}

function toIpynbLines(text: string): string[] {
  if (!text) return []
  const lines = text.split('\n')
  return lines.map((line, idx) => (idx < lines.length - 1 ? `${line}\n` : line))
}

function kernelspecForLanguage(language: string): {
  display_name: string
  language: string
  name: string
} {
  const norm = language.toLowerCase()
  if (norm === 'python') {
    return { display_name: 'Python 3', language: 'python', name: 'python3' }
  }
  if (norm === 'typescript') {
    return { display_name: 'TypeScript', language: 'typescript', name: 'tslab' }
  }
  if (norm === 'qasm') {
    return { display_name: 'OpenQASM', language: 'qasm', name: 'qasm' }
  }
  return { display_name: language, language: norm, name: norm }
}

export function parseIpynbToCode(rawJson: string): {
  code: string
  language?: string
  title?: string
} {
  let doc: IpynbDocument
  try {
    doc = JSON.parse(rawJson) as IpynbDocument
  } catch {
    throw new Error(t('Invalid .ipynb file: could not parse JSON'))
  }

  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.cells)) {
    throw new Error(t('Invalid .ipynb file: missing cells array'))
  }

  const sections: string[] = []
  for (const cell of doc.cells) {
    const rawSource = normalizeCellSource(cell.source).replace(/\r\n/g, '\n').trimEnd()
    if (cell.cell_type === 'markdown') {
      const commented = rawSource
        .split('\n')
        .map((line) => (line.length > 0 ? `# ${line}` : '#'))
        .join('\n')
      sections.push(commented ? `# %% [markdown]\n${commented}` : '# %% [markdown]')
    } else if (cell.cell_type === 'code') {
      sections.push(rawSource ? `# %%\n${rawSource}` : '# %%')
    } else {
      const commented = rawSource
        .split('\n')
        .map((line) => (line.length > 0 ? `# ${line}` : '#'))
        .join('\n')
      sections.push(commented ? `# %% [${cell.cell_type || 'raw'}]\n${commented}` : `# %% [${cell.cell_type || 'raw'}]`)
    }
  }

  const rawLang =
    doc.metadata?.kernelspec?.language ?? doc.metadata?.language_info?.name
  const language =
    typeof rawLang === 'string' && rawLang.trim()
      ? rawLang.trim().toLowerCase()
      : undefined

  const title =
    typeof doc.metadata?.title === 'string' && doc.metadata.title.trim()
      ? doc.metadata.title.trim()
      : undefined

  return {
    code: sections.join('\n\n'),
    language,
    title,
  }
}

function splitCodeIntoCells(code: string): IpynbCell[] {
  const normalized = code.replace(/\r\n/g, '\n')
  const markerRegex = /^# %%(?: \[([^\]]+)\])?[ \t]*$/gm
  const matches = Array.from(normalized.matchAll(markerRegex))

  if (matches.length === 0) {
    return [
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: toIpynbLines(normalized),
      },
    ]
  }

  const cells: IpynbCell[] = []
  const leading = normalized.slice(0, matches[0].index).trim()
  if (leading) {
    cells.push({
      cell_type: 'code',
      execution_count: null,
      metadata: {},
      outputs: [],
      source: toIpynbLines(leading),
    })
  }

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]
    const cellKind = (match[1] ?? 'code').toLowerCase()
    const bodyStart = (match.index ?? 0) + match[0].length
    const bodyEnd = i + 1 < matches.length ? (matches[i + 1].index ?? normalized.length) : normalized.length
    const body = normalized.slice(bodyStart, bodyEnd).replace(/^\n+/, '').replace(/\n+$/, '')

    if (cellKind === 'markdown') {
      const unwrapped = body
        .split('\n')
        .map((line) => line.replace(/^# ?/, ''))
        .join('\n')
      cells.push({
        cell_type: 'markdown',
        metadata: {},
        source: toIpynbLines(unwrapped),
      })
    } else {
      cells.push({
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: toIpynbLines(body),
      })
    }
  }

  return cells
}

export function buildIpynbJson(opts: {
  title: string
  language: string
  code: string
  output?: NotebookExecutionOutput | null
}): string {
  const cells = splitCodeIntoCells(opts.code)

  if (opts.output) {
    const outputs: unknown[] = []
    if (opts.output.stdout) {
      outputs.push({
        output_type: 'stream',
        name: 'stdout',
        text: toIpynbLines(opts.output.stdout),
      })
    }
    if (opts.output.stderr) {
      outputs.push({
        output_type: 'stream',
        name: 'stderr',
        text: toIpynbLines(opts.output.stderr),
      })
    }
    if (opts.output.error) {
      outputs.push({
        output_type: 'error',
        ename: 'ExecutionError',
        evalue: opts.output.error.split('\n').slice(-1)[0] || 'Error',
        traceback: opts.output.error.split('\n'),
      })
    }
    for (const img of opts.output.images ?? []) {
      const base64 = img.replace(/^data:image\/png;base64,/, '')
      outputs.push({
        output_type: 'display_data',
        data: { 'image/png': base64 },
        metadata: {},
      })
    }

    const lastCodeCell = [...cells].reverse().find((c) => c.cell_type === 'code')
    if (lastCodeCell) {
      lastCodeCell.execution_count = 1
      lastCodeCell.outputs = outputs
    } else {
      cells.push({
        cell_type: 'code',
        execution_count: 1,
        metadata: {},
        outputs,
        source: [],
      })
    }
  }

  const doc: IpynbDocument = {
    cells,
    metadata: {
      title: opts.title,
      kernelspec: kernelspecForLanguage(opts.language),
      language_info: {
        name: opts.language.toLowerCase(),
      },
    },
    nbformat: 4,
    nbformat_minor: 5,
  }

  return JSON.stringify(doc, null, 2)
}

export function downloadIpynb(filename: string, ipynbJson: string): void {
  const cleanName = (filename || 'notebook').trim() || 'notebook'
  const finalName = cleanName.toLowerCase().endsWith('.ipynb')
    ? cleanName
    : `${cleanName}.ipynb`

  const blob = new Blob([ipynbJson], { type: 'application/x-ipynb+json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = finalName
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function loadPyodideScript(): Promise<void> {
  if (typeof window.loadPyodide === 'function') {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${PYODIDE_SCRIPT_URL}"]`
    )
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener(
        'error',
        () => reject(new Error(t('Failed to load Pyodide runtime script'))),
        { once: true }
      )
      return
    }

    const script = document.createElement('script')
    script.src = PYODIDE_SCRIPT_URL
    script.async = true
    script.onload = () => resolve()
    script.onerror = () =>
      reject(new Error(t('Failed to load Pyodide runtime script')))
    document.head.appendChild(script)
  })
}

async function getPyodideInstance(
  onStatus?: (msg: string) => void
): Promise<PyodideInterface> {
  if (window.__sqaPyodide) {
    return window.__sqaPyodide
  }

  onStatus?.(t('Loading Python runtime (Pyodide)...'))

  if (!window.__sqaPyodidePromise) {
    window.__sqaPyodidePromise = (async () => {
      await loadPyodideScript()
      if (typeof window.loadPyodide !== 'function') {
        throw new Error(t('Pyodide loader did not initialize'))
      }
      const instance = await window.loadPyodide({ indexURL: PYODIDE_BASE_URL })
      window.__sqaPyodide = instance
      return instance
    })().catch((err) => {
      window.__sqaPyodidePromise = undefined
      throw err
    })
  }

  return window.__sqaPyodidePromise
}

export async function runPythonInBrowser(
  code: string,
  onStatus?: (msg: string) => void
): Promise<NotebookExecutionOutput> {
  const pyodide = await getPyodideInstance(onStatus)

  onStatus?.(t('Running Python...'))

  try {
    await pyodide.loadPackagesFromImports(code)
  } catch (err) {
    // Let Python execution report any missing-module traceback cleanly.
    console.warn('Pyodide package preloading failed; continuing to execution.', err)
  }

  pyodide.globals.set('__sqa_user_code', code)

  const runner = `
import sys, io, os, json, base64, traceback

os.environ.setdefault("MPLBACKEND", "Agg")
__sqa_old_stdout = sys.stdout
__sqa_old_stderr = sys.stderr
__sqa_stdout_buf = io.StringIO()
__sqa_stderr_buf = io.StringIO()
sys.stdout = __sqa_stdout_buf
sys.stderr = __sqa_stderr_buf
__sqa_error = None
__sqa_images = []

try:
    exec(compile(__sqa_user_code, "<notebook>", "exec"), {})
    if "matplotlib.pyplot" in sys.modules:
        plt = sys.modules["matplotlib.pyplot"]
        for __sqa_fig_num in plt.get_fignums():
            __sqa_fig = plt.figure(__sqa_fig_num)
            __sqa_img_buf = io.BytesIO()
            __sqa_fig.savefig(__sqa_img_buf, format="png", bbox_inches="tight")
            __sqa_img_buf.seek(0)
            __sqa_images.append(
                "data:image/png;base64," + base64.b64encode(__sqa_img_buf.read()).decode("ascii")
            )
        plt.close("all")
except Exception:
    __sqa_error = traceback.format_exc()
finally:
    sys.stdout = __sqa_old_stdout
    sys.stderr = __sqa_old_stderr

json.dumps({
    "stdout": __sqa_stdout_buf.getvalue(),
    "stderr": __sqa_stderr_buf.getvalue(),
    "error": __sqa_error,
    "images": __sqa_images,
})
`

  try {
    const rawResult = await pyodide.runPythonAsync(runner)
    const parsed = JSON.parse(String(rawResult)) as {
      stdout: string
      stderr: string
      error: string | null
      images: string[]
    }
    return {
      stdout: parsed.stdout ?? '',
      stderr: parsed.stderr ?? '',
      error: parsed.error ?? null,
      images: Array.isArray(parsed.images) ? parsed.images : [],
      ran_at: new Date().toISOString(),
    }
  } finally {
    pyodide.globals.delete('__sqa_user_code')
  }
}
