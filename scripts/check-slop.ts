import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

type RuleId =
  | "hover-zoom"
  | "ai-buzzword-copy"
  | "forbidden-brand-copy"
  | "stub-or-debug"
  | "ui-emoji-chrome"
  | "raw-hex-in-pages"
  | "hero-actions-badge";

interface Violation {
  rule: RuleId;
  file: string;
  line: number;
  snippet: string;
  detail: string;
}

interface RuleMeta {
  title: string;
  fixHint: string;
}

const RULE_META: Record<RuleId, RuleMeta> = {
  "hover-zoom": {
    title: "Hover zoom / scale / lift classes",
    fixHint:
      "Remove hover:scale-*, group-hover:scale-*, hover:-translate-y-*, group-hover:-translate-y-*, and inline scale transforms; use subtle border/background transitions instead.",
  },
  "ai-buzzword-copy": {
    title: "Banned AI buzzword copy",
    fixHint:
      "Replace generic AI marketing buzzwords (delve, unleash, elevate, seamlessly, revolutionary, etc.) with concrete, domain-specific copy.",
  },
  "forbidden-brand-copy": {
    title: 'Forbidden external brand reference ("Kaggle")',
    fixHint:
      'Remove all "Kaggle" references (case-insensitive) from frontend/src/ user-facing copy, templates, docs, and assets, plus README.md, docs/, server/migrations/, and server/src/ (including filenames and tests).',
  },
  "stub-or-debug": {
    title: "Stubs, empty catches, or leftover debug calls",
    fixHint:
      "Remove alert(), template TODOs, and frontend console.log() calls; handle or log errors inside catch blocks instead of swallowing them silently.",
  },
  "ui-emoji-chrome": {
    title: "Emoji characters inside UI chrome",
    fixHint:
      "Replace emojis in headings, buttons, and nav/label elements with Lucide icons or clean text.",
  },
  "raw-hex-in-pages": {
    title: "Hardcoded Tailwind arbitrary hex colors in pages",
    fixHint:
      "Use semantic design tokens / CSS variables or UI components from components/ui/ instead of bg-[#...], text-[#...], or border-[#...] in pages/.",
  },
  "hero-actions-badge": {
    title: "<Badge> inside PageHeroBanner #actions slot",
    fixHint:
      "Keep PageHeroBanner <template #actions> buttons-only; move <Badge> or count pills to the section header above the grid.",
  },
};

const ROOT_DIR = process.cwd();
const SCAN_ROOTS = ["frontend/src", "server/src"];
const EXCLUDED_EXTS = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".woff", ".woff2"]);
const BRAND_SCAN_ROOTS = ["README.md", "docs", "server/migrations", "server/src"];
const BRAND_BINARY_EXTS = new Set([
  ...EXCLUDED_EXTS,
  ".pdf",
  ".mp4",
  ".webm",
  ".mp3",
  ".wav",
  ".ogg",
  ".zip",
  ".gz",
  ".ttf",
  ".otf",
  ".eot",
  ".wasm",
]);
const BRAND_SCAN_EXCLUDED_FILES = new Set(
  ["scripts/check-slop.ts", "scripts/gen-api-docs.ts", ".cursor/rules/ai-slop-protection.mdc"].flatMap(
    (path) => {
      const fullPath = resolve(ROOT_DIR, path);
      try {
        return [fullPath, realpathSync(fullPath)];
      } catch {
        return [fullPath];
      }
    },
  ),
);

const HOVER_ZOOM_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /(?<!group-)hover:scale-/, label: "hover:scale-" },
  { regex: /group-hover:scale-/, label: "group-hover:scale-" },
  { regex: /(?<!group-)hover:-translate-y-/, label: "hover:-translate-y-" },
  { regex: /group-hover:-translate-y-/, label: "group-hover:-translate-y-" },
  { regex: /this\.style\.transform\s*=\s*['"]scale/, label: "this.style.transform='scale" },
];

const AI_BUZZWORDS = [
  "delve",
  "unleash",
  "elevate",
  "seamlessly",
  "revolutionary",
  "cutting-edge",
  "next-generation",
  "game-changer",
  "harness the power",
  "empower your",
  "comprehensive suite",
  "unlock the potential",
  "lorem ipsum",
];
const AI_BUZZWORD_REGEX = new RegExp(
  `\\b(${AI_BUZZWORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`,
  "i",
);
const FORBIDDEN_BRAND_REGEX = /\bkaggle\b/i;

const EMOJI_REGEX = /(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/u;
const CHROME_OPEN_TAG_REGEX =
  /<(h[1-6]|button|Button|nav|label|SidebarItem|RouterLink|router-link)\b([^>]*)>/g;
const CHROME_CLOSE_TAG_REGEX =
  /<\/(h[1-6]|button|Button|nav|label|SidebarItem|RouterLink|router-link)\s*>/g;

const RAW_HEX_REGEX = /\b(?:bg|text|border)-\[#[0-9a-fA-F]{3,8}(?:\/[0-9]{1,3})?\]/;

function collectFiles(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }

  for (const entry of entries) {
    if (entry === "node_modules" || entry === ".git" || entry === "dist") continue;
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectFiles(fullPath, out);
    } else if (stat.isFile()) {
      const ext = extname(entry).toLowerCase();
      if (EXCLUDED_EXTS.has(ext)) continue;
      if (entry.endsWith(".test.ts") || entry.endsWith(".spec.ts")) continue;
      out.push(fullPath);
    }
  }
  return out;
}

/**
 * Returns a boolean array indexed by 0-based line index indicating whether
 * each line belongs to a top-level Vue <template> block.
 */
function getVueTemplateLineMask(lines: string[]): boolean[] {
  const mask = new Array<boolean>(lines.length).fill(false);
  let depth = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const openMatches = line.match(/<template\b[^>]*>/g) ?? [];
    const closeMatches = line.match(/<\/template\s*>/g) ?? [];

    const wasInside = depth > 0;
    let delta = 0;
    for (const tag of openMatches) {
      if (!tag.endsWith("/>")) delta++;
    }
    delta -= closeMatches.length;

    if (wasInside || openMatches.length > 0) {
      mask[i] = true;
    }
    depth = Math.max(0, depth + delta);
  }

  return mask;
}

function isI18nOrCopyFile(relPath: string): boolean {
  return /(?:^|\/)(?:i18n|locales?|copy|messages|translations)(?:\/|\.)/i.test(relPath);
}

function stripJsComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");
}

function findEmptyCatchBlocks(content: string, relPath: string): Violation[] {
  const violations: Violation[] = [];
  const catchRegex = /\bcatch\b(?:\s*\([^)]*\))?\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = catchRegex.exec(content)) !== null) {
    const openBraceIdx = match.index + match[0].length - 1;
    let depth = 1;
    let idx = openBraceIdx + 1;

    while (idx < content.length && depth > 0) {
      const ch = content[idx];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      idx++;
    }

    if (depth === 0) {
      const body = content.slice(openBraceIdx + 1, idx - 1);
      if (stripJsComments(body).trim() === "") {
        const line = content.slice(0, match.index).split("\n").length;
        const snippet = content.split("\n")[line - 1]?.trim() ?? "catch {}";
        violations.push({
          rule: "stub-or-debug",
          file: relPath,
          line,
          snippet,
          detail: "Empty catch block",
        });
      }
    }
  }

  return violations;
}

function stripHtmlCommentsFromLine(
  line: string,
  state: { inHtmlComment: boolean },
): string {
  let cleanLine = line;
  if (state.inHtmlComment) {
    const endIdx = cleanLine.indexOf("-->");
    if (endIdx === -1) {
      return "";
    }
    cleanLine = cleanLine.slice(endIdx + 3);
    state.inHtmlComment = false;
  }
  cleanLine = cleanLine.replace(/<!--[\s\S]*?-->/g, "");
  const startCommentIdx = cleanLine.indexOf("<!--");
  if (startCommentIdx !== -1) {
    cleanLine = cleanLine.slice(0, startCommentIdx);
    state.inHtmlComment = true;
  }
  return cleanLine;
}

function findHeroActionsBadges(
  lines: string[],
  templateMask: boolean[],
  relPath: string,
): Violation[] {
  const violations: Violation[] = [];
  const commentState = { inHtmlComment: false };
  let heroState: "outside" | "in_open_tag" | "inside" = "outside";
  let actionsTemplateDepth = 0;

  for (let i = 0; i < lines.length; i++) {
    if (!templateMask[i]) continue;

    const lineNum = i + 1;
    const trimmed = lines[i].trim();
    const cleanLine = stripHtmlCommentsFromLine(lines[i], commentState);

    let cursor = 0;
    while (cursor < cleanLine.length) {
      if (heroState === "outside") {
        const rest = cleanLine.slice(cursor);
        const openMatch = /<PageHeroBanner(?=\s|>|\/|$)/.exec(rest);
        if (!openMatch) break;
        cursor += openMatch.index + openMatch[0].length;
        heroState = "in_open_tag";
        continue;
      }

      if (heroState === "in_open_tag") {
        const closeBracketIdx = cleanLine.indexOf(">", cursor);
        if (closeBracketIdx === -1) break;
        const isSelfClosing = closeBracketIdx > 0 && cleanLine[closeBracketIdx - 1] === "/";
        heroState = isSelfClosing ? "outside" : "inside";
        cursor = closeBracketIdx + 1;
        continue;
      }

      // heroState === "inside"
      const rest = cleanLine.slice(cursor);
      const nextHeroClose = /<\/PageHeroBanner\s*>/.exec(rest);
      const searchSlice = nextHeroClose ? rest.slice(0, nextHeroClose.index) : rest;

      const tagRegex = /<\/?([a-zA-Z][\w-]*)([^>]*)>/g;
      let tagMatch: RegExpExecArray | null;
      let flaggedThisLine = false;

      while ((tagMatch = tagRegex.exec(searchSlice)) !== null) {
        const fullTag = tagMatch[0];
        const tagName = tagMatch[1];
        const attrs = tagMatch[2] ?? "";
        const isClosing = fullTag.startsWith("</");
        const isSelfClosing = !isClosing && attrs.trimEnd().endsWith("/");

        if (actionsTemplateDepth === 0) {
          if (
            !isClosing &&
            !isSelfClosing &&
            tagName === "template" &&
            /(?:^|\s)(?:#actions|v-slot:actions)(?=\s|=|$)/.test(attrs)
          ) {
            actionsTemplateDepth = 1;
          }
        } else {
          if (!isClosing && tagName === "Badge" && !flaggedThisLine) {
            violations.push({
              rule: "hero-actions-badge",
              file: relPath,
              line: lineNum,
              snippet: trimmed,
              detail: "<Badge> is not allowed inside PageHeroBanner #actions",
            });
            flaggedThisLine = true;
          } else if (!isClosing && !isSelfClosing && tagName === "template") {
            actionsTemplateDepth++;
          } else if (isClosing && tagName === "template") {
            actionsTemplateDepth = Math.max(0, actionsTemplateDepth - 1);
          }
        }
      }

      if (nextHeroClose) {
        heroState = "outside";
        actionsTemplateDepth = 0;
        cursor += nextHeroClose.index + nextHeroClose[0].length;
      } else {
        break;
      }
    }
  }

  return violations;
}

function scanFile(fullPath: string): Violation[] {
  const relPath = relative(ROOT_DIR, fullPath).replaceAll("\\", "/");
  const content = readFileSync(fullPath, "utf8");
  const lines = content.split("\n");
  const ext = extname(fullPath).toLowerCase();
  const isVue = ext === ".vue";
  const isCss = ext === ".css" || ext === ".scss" || ext === ".less";
  const isFrontend = relPath.startsWith("frontend/src/");
  const isPages = relPath.startsWith("frontend/src/pages/");
  const isUiComponent = relPath.startsWith("frontend/src/components/ui/");

  const templateMask = isVue ? getVueTemplateLineMask(lines) : null;
  const violations: Violation[] = [];

  let chromeDepth = 0;
  const commentState = { inHtmlComment: false };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];
    const trimmed = line.trim();
    const inTemplate = templateMask ? templateMask[i] : false;

    // Rule 1: hover-zoom
    for (const { regex, label } of HOVER_ZOOM_PATTERNS) {
      if (regex.test(line)) {
        violations.push({
          rule: "hover-zoom",
          file: relPath,
          line: lineNum,
          snippet: trimmed,
          detail: `Matched "${label}"`,
        });
      }
    }

    // Rule 2: ai-buzzword-copy (in .vue <template> blocks or i18n/copy files)
    if (inTemplate || isI18nOrCopyFile(relPath)) {
      const buzzMatch = AI_BUZZWORD_REGEX.exec(line);
      if (buzzMatch) {
        violations.push({
          rule: "ai-buzzword-copy",
          file: relPath,
          line: lineNum,
          snippet: trimmed,
          detail: `Banned copy "${buzzMatch[0]}"`,
        });
      }
    }

    // Rule 2b: forbidden-brand-copy ("Kaggle" in frontend/src user-facing copy/docs)
    const cleanTemplateLine = inTemplate ? stripHtmlCommentsFromLine(line, commentState) : line;
    if (
      isFrontend &&
      (inTemplate ||
        isI18nOrCopyFile(relPath) ||
        relPath.startsWith("frontend/src/content/") ||
        relPath === "frontend/src/composables/useLocale.ts")
    ) {
      const brandMatch = FORBIDDEN_BRAND_REGEX.exec(inTemplate ? cleanTemplateLine : line);
      if (brandMatch) {
        violations.push({
          rule: "forbidden-brand-copy",
          file: relPath,
          line: lineNum,
          snippet: trimmed,
          detail: `Forbidden brand reference "${brandMatch[0]}"`,
        });
      }
    }

    // Rule 3: stub-or-debug
    if (/(?<![\w])alert\(/.test(line) && !trimmed.startsWith("//") && !trimmed.startsWith("*")) {
      violations.push({
        rule: "stub-or-debug",
        file: relPath,
        line: lineNum,
        snippet: trimmed,
        detail: "Leftover alert() call",
      });
    }

    if (inTemplate && /\bTODO:/.test(line)) {
      violations.push({
        rule: "stub-or-debug",
        file: relPath,
        line: lineNum,
        snippet: trimmed,
        detail: "TODO: in Vue template",
      });
    }

    if (isFrontend && /\bconsole\.log\(/.test(line) && !trimmed.startsWith("//") && !trimmed.startsWith("*")) {
      violations.push({
        rule: "stub-or-debug",
        file: relPath,
        line: lineNum,
        snippet: trimmed,
        detail: "Leftover console.log() in frontend/src/",
      });
    }

    // Rule 4: ui-emoji-chrome (inside .vue <template> headings, buttons, or nav/label elements)
    if (inTemplate) {
      const cleanLine = cleanTemplateLine;

      const openTags = [...cleanLine.matchAll(CHROME_OPEN_TAG_REGEX)];
      const closeTags = [...cleanLine.matchAll(CHROME_CLOSE_TAG_REGEX)];

      const wasInChrome = chromeDepth > 0;
      let delta = 0;
      for (const m of openTags) {
        const attrs = m[2] ?? "";
        if (!attrs.trimEnd().endsWith("/")) {
          delta++;
        }
      }
      delta -= closeTags.length;

      const isChromeLine = wasInChrome || openTags.length > 0;
      if (isChromeLine && EMOJI_REGEX.test(cleanLine)) {
        violations.push({
          rule: "ui-emoji-chrome",
          file: relPath,
          line: lineNum,
          snippet: trimmed,
          detail: "Emoji in UI chrome element",
        });
      }

      chromeDepth = Math.max(0, chromeDepth + delta);
    }

    // Rule 5: raw-hex-in-pages
    if (isPages && !isUiComponent && !isCss) {
      const hexMatch = RAW_HEX_REGEX.exec(line);
      if (hexMatch) {
        violations.push({
          rule: "raw-hex-in-pages",
          file: relPath,
          line: lineNum,
          snippet: trimmed,
          detail: `Hardcoded hex class "${hexMatch[0]}"`,
        });
      }
    }
  }

  // Rule 3 (multi-line): empty catch blocks
  violations.push(...findEmptyCatchBlocks(content, relPath));

  // Rule 6: <Badge> inside PageHeroBanner #actions
  if (isVue && templateMask) {
    violations.push(...findHeroActionsBadges(lines, templateMask, relPath));
  }

  return violations;
}

function isBrandScanExcluded(fullPath: string): boolean {
  if (BRAND_SCAN_EXCLUDED_FILES.has(resolve(fullPath))) return true;
  try {
    return BRAND_SCAN_EXCLUDED_FILES.has(realpathSync(fullPath));
  } catch {
    return false;
  }
}

function collectBrandScanFiles(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }

  for (const entry of entries) {
    if (entry === "node_modules" || entry === ".git" || entry === "dist") continue;
    const fullPath = join(dir, entry);
    if (isBrandScanExcluded(fullPath)) continue;
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectBrandScanFiles(fullPath, out);
    } else if (stat.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

function collectBrandScanTargets(): string[] {
  const targets: string[] = [];
  for (const root of BRAND_SCAN_ROOTS) {
    const fullPath = resolve(ROOT_DIR, root);
    if (isBrandScanExcluded(fullPath)) continue;
    let stat: ReturnType<typeof statSync>;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      collectBrandScanFiles(fullPath, targets);
    } else if (stat.isFile()) {
      targets.push(fullPath);
    }
  }
  return targets.sort();
}

function scanBrandFile(fullPath: string): Violation[] {
  const relPath = relative(ROOT_DIR, fullPath).replaceAll("\\", "/");
  const violations: Violation[] = [];

  if (/kaggle/i.test(relPath)) {
    violations.push({
      rule: "forbidden-brand-copy",
      file: relPath,
      line: 1,
      snippet: relPath,
      detail: 'Forbidden brand filename containing "Kaggle"',
    });
  }

  if (BRAND_BINARY_EXTS.has(extname(fullPath).toLowerCase())) {
    return violations;
  }

  const content = readFileSync(fullPath, "utf8");
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const brandMatch = FORBIDDEN_BRAND_REGEX.exec(lines[i]);
    if (brandMatch) {
      violations.push({
        rule: "forbidden-brand-copy",
        file: relPath,
        line: i + 1,
        snippet: lines[i].trim(),
        detail: `Forbidden brand reference "${brandMatch[0]}"`,
      });
    }
  }

  return violations;
}

function collectAssetPaths(dir: string, out: string[] = []): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      collectAssetPaths(fullPath, out);
    } else if (stat.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

function main(): void {
  const files = SCAN_ROOTS.flatMap((root) => collectFiles(join(ROOT_DIR, root))).sort();
  const assetViolations: Violation[] = collectAssetPaths(join(ROOT_DIR, "frontend/src/assets"))
    .filter((assetPath) => /kaggle/i.test(relative(ROOT_DIR, assetPath)))
    .map((assetPath) => {
      const rel = relative(ROOT_DIR, assetPath).replaceAll("\\", "/");
      return {
        rule: "forbidden-brand-copy",
        file: rel,
        line: 1,
        snippet: rel,
        detail: 'Forbidden brand asset filename containing "Kaggle"',
      };
    });
  const brandViolations = collectBrandScanTargets().flatMap(scanBrandFile);
  const allViolations = [...files.flatMap(scanFile), ...assetViolations, ...brandViolations];

  if (allViolations.length === 0) {
    console.log(`check:slop: PASS (${files.length} files scanned, 0 violations)`);
    const docsCheck = spawnSync(process.execPath, ["scripts/gen-api-docs.ts", "--check"], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
    if (docsCheck.status !== 0) {
      process.exit(docsCheck.status ?? 1);
    }
    process.exit(0);
  }

  const grouped = new Map<RuleId, Violation[]>();
  for (const v of allViolations) {
    const list = grouped.get(v.rule) ?? [];
    list.push(v);
    grouped.set(v.rule, list);
  }

  console.error(
    `check:slop: FAIL (${allViolations.length} violation(s) across ${files.length} scanned files)\n`,
  );

  for (const [ruleId, items] of grouped.entries()) {
    const meta = RULE_META[ruleId];
    console.error(`[${ruleId}] ${meta.title} (${items.length})`);
    console.error(`  Hint: ${meta.fixHint}`);
    for (const item of items) {
      const preview =
        item.snippet.length > 100 ? `${item.snippet.slice(0, 97)}...` : item.snippet;
      console.error(`  - ${item.file}:${item.line} (${item.detail}) -> ${preview}`);
    }
    console.error("");
  }

  process.exit(1);
}

main();
