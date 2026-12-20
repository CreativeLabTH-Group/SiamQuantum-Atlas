import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import ts from "../server/node_modules/typescript";

type AuthLevel = "Public" | "Session required" | "Admin only";
type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

interface ParamDoc {
  name: string;
  location: "body" | "query";
  type: string;
  required: boolean;
  limits: string;
}

interface EndpointDoc {
  method: HttpMethod;
  path: string;
  auth: AuthLevel;
  description: string | null;
  params: ParamDoc[];
}

interface RouteGroupDoc {
  fileName: string;
  groupTitle: string;
  endpoints: EndpointDoc[];
}

const ROOT_DIR = process.cwd();
const APP_FILE = join(ROOT_DIR, "server/src/app.ts");
const OUTPUT_FILE = join(ROOT_DIR, "frontend/src/content/docs/api/reference.md");

const HTTP_METHODS = new Set<string>(["get", "post", "patch", "put", "delete"]);

function parseSourceFile(filePath: string): ts.SourceFile {
  const content = readFileSync(filePath, "utf8");
  return ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function unwrapParens(node: ts.Expression): ts.Expression {
  let current = node;
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current)) {
    current = current.expression;
  }
  return current;
}

function getStringLiteralValue(node: ts.Expression | undefined): string | null {
  if (!node) return null;
  const unwrapped = unwrapParens(node);
  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return unwrapped.text;
  }
  return null;
}

function formatGroupTitle(fileName: string): string {
  const stem = basename(fileName, ".ts");
  return stem
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function joinApiPath(prefix: string, routePath: string): string {
  const cleanPrefix = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  const cleanRoute = routePath.startsWith("/") ? routePath : `/${routePath}`;
  if (cleanRoute === "/") return cleanPrefix || "/";
  return `${cleanPrefix}${cleanRoute}`.replace(/\/{2,}/g, "/");
}

function getMountedRoutes(): Array<{ prefix: string; filePath: string }> {
  const sf = parseSourceFile(APP_FILE);
  const importMap = new Map<string, string>();
  const mounted: Array<{ prefix: string; filePath: string }> = [];

  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && stmt.importClause?.namedBindings) {
      const moduleSpec = getStringLiteralValue(stmt.moduleSpecifier);
      if (!moduleSpec || !moduleSpec.startsWith("./routes/")) continue;
      const resolvedPath = resolve(dirname(APP_FILE), `${moduleSpec}.ts`);
      if (ts.isNamedImports(stmt.importClause.namedBindings)) {
        for (const el of stmt.importClause.namedBindings.elements) {
          importMap.set(el.name.text, resolvedPath);
        }
      }
    }
  }

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const prop = node.expression;
      if (
        ts.isIdentifier(prop.expression) &&
        prop.expression.text === "app" &&
        prop.name.text === "route" &&
        node.arguments.length >= 2
      ) {
        const prefix = getStringLiteralValue(node.arguments[0]);
        const target = unwrapParens(node.arguments[1]);
        if (prefix && ts.isIdentifier(target)) {
          const filePath = importMap.get(target.text);
          if (filePath && existsSync(filePath)) {
            mounted.push({ prefix, filePath });
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return mounted;
}

function extractDocComment(sourceText: string, node: ts.Node): string | null {
  const ranges = ts.getLeadingCommentRanges(sourceText, node.pos);
  if (!ranges || ranges.length === 0) return null;

  for (let i = ranges.length - 1; i >= 0; i--) {
    const raw = sourceText.slice(ranges[i].pos, ranges[i].end);
    if (!raw.startsWith("/**")) continue;
    const body = raw
      .slice(3, -2)
      .split("\n")
      .map((line) => line.replace(/^\s*\*\s?/, "").trim())
      .join(" ")
      .trim();
    const docMatch = /@doc\s+([\s\S]+)/i.exec(body);
    if (docMatch) {
      return docMatch[1].replace(/\s+/g, " ").trim();
    }
  }
  return null;
}

interface ZodFieldInfo {
  type: string;
  required: boolean;
  nullable: boolean;
  limits: string[];
}

function formatLiteralArg(node: ts.Expression | undefined): string | null {
  if (!node) return null;
  const unwrapped = unwrapParens(node);
  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return `'${unwrapped.text}'`;
  }
  if (ts.isNumericLiteral(unwrapped)) {
    return unwrapped.text.replace(/_/g, "");
  }
  if (
    ts.isPrefixUnaryExpression(unwrapped) &&
    unwrapped.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(unwrapped.operand)
  ) {
    return `-${unwrapped.operand.text.replace(/_/g, "")}`;
  }
  if (unwrapped.kind === ts.SyntaxKind.TrueKeyword) return "true";
  if (unwrapped.kind === ts.SyntaxKind.FalseKeyword) return "false";
  if (ts.isArrayLiteralExpression(unwrapped) && unwrapped.elements.length === 0) return "[]";
  return null;
}

function resolveZodFieldInfo(
  expr: ts.Expression,
  schemas: Map<string, ts.Expression>,
  seen = new Set<string>(),
): ZodFieldInfo {
  const unwrapped = unwrapParens(expr);

  if (ts.isIdentifier(unwrapped)) {
    const target = schemas.get(unwrapped.text);
    if (target && !seen.has(unwrapped.text)) {
      const nextSeen = new Set(seen);
      nextSeen.add(unwrapped.text);
      return resolveZodFieldInfo(target, schemas, nextSeen);
    }
    return { type: unwrapped.text, required: true, nullable: false, limits: [] };
  }

  if (!ts.isCallExpression(unwrapped)) {
    return { type: "unknown", required: true, nullable: false, limits: [] };
  }

  const callee = unwrapped.expression;
  if (!ts.isPropertyAccessExpression(callee)) {
    return { type: "unknown", required: true, nullable: false, limits: [] };
  }

  const methodName = callee.name.text;
  const receiver = callee.expression;

  // Base z.<type>(...)
  if (ts.isIdentifier(receiver) && receiver.text === "z") {
    switch (methodName) {
      case "string":
        return { type: "string", required: true, nullable: false, limits: [] };
      case "number":
        return { type: "number", required: true, nullable: false, limits: [] };
      case "boolean":
        return { type: "boolean", required: true, nullable: false, limits: [] };
      case "object":
        return { type: "object", required: true, nullable: false, limits: [] };
      case "enum": {
        const arg = unwrapped.arguments[0];
        if (arg && ts.isArrayLiteralExpression(arg)) {
          const vals = arg.elements
            .map((el) => getStringLiteralValue(el))
            .filter((v): v is string => v !== null);
          return {
            type: "enum",
            required: true,
            nullable: false,
            limits: vals.length > 0 ? [`values: ${vals.map((v) => `\`${v}\``).join(" \\| ")}`] : [],
          };
        }
        return { type: "enum", required: true, nullable: false, limits: [] };
      }
      case "array": {
        const inner = unwrapped.arguments[0]
          ? resolveZodFieldInfo(unwrapped.arguments[0], schemas, seen)
          : null;
        const innerType = inner ? inner.type : "unknown";
        const limits = inner && inner.limits.length > 0 ? [`item: ${inner.limits.join(", ")}`] : [];
        return { type: `array<${innerType}>`, required: true, nullable: false, limits };
      }
      case "record": {
        const valArg = unwrapped.arguments[1] ?? unwrapped.arguments[0];
        const valInfo = valArg ? resolveZodFieldInfo(valArg, schemas, seen) : null;
        return {
          type: `record<string, ${valInfo ? valInfo.type : "unknown"}>`,
          required: true,
          nullable: false,
          limits: [],
        };
      }
      case "literal": {
        const val = formatLiteralArg(unwrapped.arguments[0]);
        return {
          type: "literal",
          required: true,
          nullable: false,
          limits: val ? [`value: ${val}`] : [],
        };
      }
      default:
        return { type: methodName, required: true, nullable: false, limits: [] };
    }
  }

  // Chained method on a zod expression
  const base = resolveZodFieldInfo(receiver, schemas, seen);
  const limits = [...base.limits];
  let type = base.type;
  let required = base.required;
  let nullable = base.nullable;

  switch (methodName) {
    case "optional":
      required = false;
      break;
    case "nullable":
      nullable = true;
      break;
    case "nullish":
      required = false;
      nullable = true;
      break;
    case "default": {
      required = false;
      const val = formatLiteralArg(unwrapped.arguments[0]);
      if (val !== null) limits.push(`default: ${val}`);
      break;
    }
    case "int":
      if (type === "number") type = "integer";
      break;
    case "positive":
      limits.push("> 0");
      break;
    case "nonnegative":
      limits.push(">= 0");
      break;
    case "min": {
      const val = formatLiteralArg(unwrapped.arguments[0]);
      if (val !== null) limits.push(`min: ${val}`);
      break;
    }
    case "max": {
      const val = formatLiteralArg(unwrapped.arguments[0]);
      if (val !== null) limits.push(`max: ${val}`);
      break;
    }
    case "length": {
      const val = formatLiteralArg(unwrapped.arguments[0]);
      if (val !== null) limits.push(`length: ${val}`);
      break;
    }
    case "email":
      limits.push("email");
      break;
    case "url":
      limits.push("url");
      break;
    case "datetime":
      limits.push("ISO datetime");
      break;
    case "regex":
      limits.push("regex");
      break;
    case "trim":
    case "toLowerCase":
    case "refine":
    case "superRefine":
    case "transform":
    case "describe":
      break;
    default:
      break;
  }

  return { type, required, nullable, limits };
}

function extractObjectSchemaProperties(
  expr: ts.Expression,
  schemas: Map<string, ts.Expression>,
  seen = new Set<string>(),
): Array<{ name: string; info: ZodFieldInfo }> {
  const unwrapped = unwrapParens(expr);

  if (ts.isIdentifier(unwrapped)) {
    const target = schemas.get(unwrapped.text);
    if (target && !seen.has(unwrapped.text)) {
      const nextSeen = new Set(seen);
      nextSeen.add(unwrapped.text);
      return extractObjectSchemaProperties(target, schemas, nextSeen);
    }
    return [];
  }

  if (!ts.isCallExpression(unwrapped) || !ts.isPropertyAccessExpression(unwrapped.expression)) {
    return [];
  }

  const methodName = unwrapped.expression.name.text;
  const receiver = unwrapped.expression.expression;

  if (ts.isIdentifier(receiver) && receiver.text === "z" && methodName === "object") {
    const objArg = unwrapped.arguments[0];
    if (!objArg || !ts.isObjectLiteralExpression(objArg)) return [];
    const fields: Array<{ name: string; info: ZodFieldInfo }> = [];
    for (const prop of objArg.properties) {
      if (ts.isPropertyAssignment(prop)) {
        const propName = ts.isIdentifier(prop.name)
          ? prop.name.text
          : ts.isStringLiteral(prop.name)
            ? prop.name.text
            : null;
        if (!propName) continue;
        fields.push({ name: propName, info: resolveZodFieldInfo(prop.initializer, schemas) });
      }
    }
    return fields;
  }

  if (methodName === "partial") {
    return extractObjectSchemaProperties(receiver, schemas, seen).map((field) => ({
      name: field.name,
      info: { ...field.info, required: false },
    }));
  }

  if (methodName === "extend" && unwrapped.arguments[0] && ts.isObjectLiteralExpression(unwrapped.arguments[0])) {
    const baseFields = extractObjectSchemaProperties(receiver, schemas, seen);
    const merged = new Map(baseFields.map((f) => [f.name, f]));
    for (const prop of unwrapped.arguments[0].properties) {
      if (ts.isPropertyAssignment(prop)) {
        const propName = ts.isIdentifier(prop.name)
          ? prop.name.text
          : ts.isStringLiteral(prop.name)
            ? prop.name.text
            : null;
        if (!propName) continue;
        merged.set(propName, { name: propName, info: resolveZodFieldInfo(prop.initializer, schemas) });
      }
    }
    return [...merged.values()];
  }

  if (
    methodName === "refine" ||
    methodName === "superRefine" ||
    methodName === "transform" ||
    methodName === "passthrough" ||
    methodName === "strict"
  ) {
    return extractObjectSchemaProperties(receiver, schemas, seen);
  }

  return [];
}

function detectAuthLevel(
  nodes: ts.Node[],
  localFunctions: Map<string, ts.FunctionDeclaration>,
  visitedFns = new Set<string>(),
): AuthLevel {
  let hasAdmin = false;
  let hasUser = false;
  let hasCurrentUser = false;
  let hasCurrentUser401 = false;

  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const fnName = node.expression.text;
      if (fnName === "requireAdmin") hasAdmin = true;
      else if (
        fnName === "requireUser" ||
        fnName === "requireCookieAuth" ||
        fnName === "requireScope"
      )
        hasUser = true;
      else if (fnName === "currentUser") hasCurrentUser = true;
      else if (localFunctions.has(fnName) && !visitedFns.has(fnName)) {
        visitedFns.add(fnName);
        const nested = detectAuthLevel([localFunctions.get(fnName)!], localFunctions, visitedFns);
        if (nested === "Admin only") hasAdmin = true;
        else if (nested === "Session required") hasUser = true;
      }
    }

    // Detect `const viewer = await currentUser(c); if (!viewer) return fail(c, 401, ...)`
    if (ts.isIfStatement(node) && hasCurrentUser) {
      const text = node.getText();
      if (/\b401\b/.test(text) && /\breturn\b/.test(text)) {
        hasCurrentUser401 = true;
      }
    }

    ts.forEachChild(node, visit);
  }

  for (const n of nodes) visit(n);

  if (hasAdmin) return "Admin only";
  if (hasUser || hasCurrentUser401) return "Session required";
  return "Public";
}

function extractParamsFromHandler(
  nodes: ts.Node[],
  schemas: Map<string, ts.Expression>,
  localFunctions: Map<string, ts.FunctionDeclaration>,
): ParamDoc[] {
  const paramsByKey = new Map<string, ParamDoc>();
  const visitedFns = new Set<string>();

  function addParam(param: ParamDoc) {
    const key = `${param.location}:${param.name}`;
    if (!paramsByKey.has(key)) {
      paramsByKey.set(key, param);
    }
  }

  function visit(node: ts.Node) {
    // 1. Zod schema .safeParse(...) / .parse(...)
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const propName = node.expression.name.text;
      if (propName === "safeParse" || propName === "parse") {
        const schemaExpr = node.expression.expression;
        const fields = extractObjectSchemaProperties(schemaExpr, schemas);
        const argText = node.arguments[0]?.getText() ?? "";
        const location: "body" | "query" = /\bc\.req\.query\(/.test(argText) ? "query" : "body";

        for (const { name, info } of fields) {
          const typeLabel = info.nullable ? `${info.type} | null` : info.type;
          addParam({
            name,
            location,
            type: typeLabel,
            required: info.required,
            limits: info.limits.length > 0 ? info.limits.join(", ") : "-",
          });
        }
      }
    }

    // 2. Query parameters: c.req.query('name') or intParam(c.req.query('name'), def, min, max)
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "intParam" &&
      node.arguments.length >= 1
    ) {
      const firstArg = node.arguments[0];
      if (
        ts.isCallExpression(firstArg) &&
        firstArg.expression.getText() === "c.req.query" &&
        firstArg.arguments.length >= 1
      ) {
        const qName = getStringLiteralValue(firstArg.arguments[0]);
        if (qName) {
          const defVal = formatLiteralArg(node.arguments[1]);
          const minVal = formatLiteralArg(node.arguments[2]);
          const maxVal = formatLiteralArg(node.arguments[3]);
          const limits: string[] = [];
          if (minVal !== null) limits.push(`min: ${minVal}`);
          if (maxVal !== null) limits.push(`max: ${maxVal}`);
          if (defVal !== null) limits.push(`default: ${defVal}`);
          addParam({
            name: qName,
            location: "query",
            type: "integer",
            required: false,
            limits: limits.length > 0 ? limits.join(", ") : "-",
          });
        }
      }
    } else if (
      ts.isCallExpression(node) &&
      node.expression.getText() === "c.req.query" &&
      node.arguments.length >= 1
    ) {
      const qName = getStringLiteralValue(node.arguments[0]);
      if (qName) {
        addParam({
          name: qName,
          location: "query",
          type: "string",
          required: false,
          limits: "-",
        });
      }
    }

    // 3. Follow local helper calls
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const fnName = node.expression.text;
      if (localFunctions.has(fnName) && !visitedFns.has(fnName)) {
        visitedFns.add(fnName);
        visit(localFunctions.get(fnName)!);
      }
    }

    ts.forEachChild(node, visit);
  }

  for (const n of nodes) visit(n);
  return [...paramsByKey.values()];
}

function parseRouteFile(filePath: string, mountPrefix: string): RouteGroupDoc {
  const sourceText = readFileSync(filePath, "utf8");
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

  const schemas = new Map<string, ts.Expression>();
  const localFunctions = new Map<string, ts.FunctionDeclaration>();
  let routerVarName: string | null = null;

  for (const stmt of sf.statements) {
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          const initText = decl.initializer.getText(sf);
          if (/\bnew\s+Hono\b/.test(initText)) {
            routerVarName = decl.name.text;
          } else {
            schemas.set(decl.name.text, decl.initializer);
          }
        }
      }
    } else if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      localFunctions.set(stmt.name.text, stmt);
    }
  }

  const endpoints: EndpointDoc[] = [];

  for (const stmt of sf.statements) {
    if (!ts.isExpressionStatement(stmt)) continue;
    const expr = unwrapParens(stmt.expression);
    if (!ts.isCallExpression(expr) || !ts.isPropertyAccessExpression(expr.expression)) continue;

    const receiver = expr.expression.expression;
    const methodLower = expr.expression.name.text.toLowerCase();
    if (!HTTP_METHODS.has(methodLower)) continue;
    if (routerVarName && (!ts.isIdentifier(receiver) || receiver.text !== routerVarName)) continue;
    if (expr.arguments.length < 2) continue;

    const rawPath = getStringLiteralValue(expr.arguments[0]);
    if (!rawPath) continue;

    const handlerNodes = expr.arguments.slice(1);
    const method = methodLower.toUpperCase() as HttpMethod;
    const fullPath = joinApiPath(mountPrefix, rawPath);
    const description = extractDocComment(sourceText, stmt);
    const auth = detectAuthLevel(handlerNodes, localFunctions);
    const params = extractParamsFromHandler(handlerNodes, schemas, localFunctions);

    endpoints.push({
      method,
      path: fullPath,
      auth,
      description,
      params,
    });
  }

  const fileName = basename(filePath);
  return {
    fileName,
    groupTitle: formatGroupTitle(fileName),
    endpoints,
  };
}

const SAMPLE_PARAM_VALUES: Record<string, string> = {
  year: "2026",
  q: "quantum",
  search: "quantum",
  domain: "superconducting",
  quantum_domain: "superconducting",
  category: "quantum-computing",
  status: "approved",
  platform: "web",
};

function encodeQueryValue(value: unknown): string {
  const raw = String(value);
  return /^<[^>]+>$/.test(raw) ? raw : encodeURIComponent(raw);
}

function sampleValueForParam(param: ParamDoc): unknown {
  const namedSample = SAMPLE_PARAM_VALUES[param.name];
  if (namedSample !== undefined) return namedSample;
  const baseType = param.type.replace(/\s*\|\s*null$/, "");
  if (baseType === "enum") {
    const match = /values:\s*`([^`]+)`/.exec(param.limits);
    return match ? match[1] : "value";
  }
  if (baseType === "integer" || baseType === "number") return 1;
  if (baseType === "boolean") return true;
  if (baseType.startsWith("array<")) return [];
  if (baseType.startsWith("record<")) return {};
  if (param.limits.includes("email")) return "researcher@example.org";
  if (param.limits.includes("ISO datetime")) return "2026-01-01T00:00:00Z";
  return `<${param.name}>`;
}

function buildCurlExample(endpoint: EndpointDoc): string {
  const queryParams = endpoint.params.filter((p) => p.location === "query");
  const bodyParams = endpoint.params.filter((p) => p.location === "body");

  let pathWithQuery = endpoint.path;
  if (endpoint.method === "GET" && queryParams.length > 0) {
    const first = queryParams[0];
    pathWithQuery = `${endpoint.path}?${first.name}=${encodeQueryValue(sampleValueForParam(first))}`;
  }

  const parts: string[] = ["curl -sS"];
  if (endpoint.method !== "GET") {
    parts.push(`-X ${endpoint.method}`);
  }
  if (endpoint.auth !== "Public") {
    parts.push("-b cookies.txt");
  }
  if (endpoint.method !== "GET" && bodyParams.length > 0) {
    const sampleObj: Record<string, unknown> = {};
    for (const p of bodyParams.slice(0, 4)) {
      sampleObj[p.name] = sampleValueForParam(p);
    }
    parts.push(`-H "Content-Type: application/json"`);
    parts.push(`-d '${JSON.stringify(sampleObj)}'`);
  }
  parts.push(`"${pathWithQuery}"`);

  return parts.join(" ");
}

function renderMarkdown(groups: RouteGroupDoc[], updatedDate: string): string {
  const lines: string[] = [
    "---",
    "title: API Reference",
    "description: Auto-generated HTTP endpoint reference for SiamQuantum Atlas.",
    "order: 1",
    "section: api",
    `updated: ${updatedDate}`,
    "---",
    "",
  ];

  for (const group of groups) {
    if (group.endpoints.length === 0) continue;
    lines.push(`## ${group.groupTitle}`);
    lines.push("");
    lines.push(`Source: \`server/src/routes/${group.fileName}\``);
    lines.push("");

    for (const ep of group.endpoints) {
      lines.push(`### \`${ep.method}\` \`${ep.path}\``);
      lines.push("");
      if (ep.description) {
        lines.push(ep.description);
        lines.push("");
      }
      lines.push(`- **Auth:** ${ep.auth}`);
      lines.push("");

      if (ep.params.length > 0) {
        lines.push("| Name | In | Type | Required | Limits |");
        lines.push("| --- | --- | --- | --- | --- |");
        for (const p of ep.params) {
          lines.push(
            `| \`${p.name}\` | ${p.location} | \`${p.type}\` | ${p.required ? "Yes" : "No"} | ${p.limits} |`,
          );
        }
        lines.push("");
      }

      lines.push("```bash");
      lines.push(buildCurlExample(ep));
      lines.push("```");
      lines.push("");
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

function stripUpdatedLine(markdown: string): string {
  return markdown.replace(/^updated:\s*.*$/m, "updated: <DATE>");
}

function extractExistingUpdated(markdown: string): string | null {
  const match = /^updated:\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(markdown);
  return match ? match[1] : null;
}

function assertSafeOutput(markdown: string): void {
  if (/\bkaggle\b/i.test(markdown)) {
    throw new Error('Generated API docs contain forbidden term "Kaggle".');
  }
}

function main(): void {
  const isCheck = process.argv.includes("--check");
  const mounted = getMountedRoutes();

  const groups: RouteGroupDoc[] = [];
  for (const entry of mounted) {
    groups.push(parseRouteFile(entry.filePath, entry.prefix));
  }

  const today = new Date().toISOString().slice(0, 10);
  const existing = existsSync(OUTPUT_FILE) ? readFileSync(OUTPUT_FILE, "utf8") : null;
  const candidate = renderMarkdown(groups, today);
  assertSafeOutput(candidate);

  if (isCheck) {
    if (existing === null) {
      console.error(`docs:api --check FAIL: missing ${OUTPUT_FILE}. Run \`bun run docs:api\`.`);
      process.exit(1);
    }
    if (stripUpdatedLine(existing) !== stripUpdatedLine(candidate)) {
      console.error(`docs:api --check FAIL: ${OUTPUT_FILE} is stale. Run \`bun run docs:api\`.`);
      process.exit(1);
    }
    const totalEndpoints = groups.reduce((acc, g) => acc + g.endpoints.length, 0);
    console.log(`docs:api --check: PASS (${totalEndpoints} endpoints across ${groups.length} route groups)`);
    process.exit(0);
  }

  const finalUpdated =
    existing !== null && stripUpdatedLine(existing) === stripUpdatedLine(candidate)
      ? extractExistingUpdated(existing) ?? today
      : today;
  const finalMarkdown = renderMarkdown(groups, finalUpdated);
  assertSafeOutput(finalMarkdown);

  mkdirSync(dirname(OUTPUT_FILE), { recursive: true });
  writeFileSync(OUTPUT_FILE, finalMarkdown, "utf8");
  const totalEndpoints = groups.reduce((acc, g) => acc + g.endpoints.length, 0);
  console.log(`docs:api: wrote ${OUTPUT_FILE} (${totalEndpoints} endpoints across ${groups.length} route groups)`);
}

main();
