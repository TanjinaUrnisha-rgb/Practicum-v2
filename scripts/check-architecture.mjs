import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@babel/parser";

const root = fileURLToPath(new URL("../", import.meta.url));
const sourceExtensions = [".js", ".jsx"];
const stockModules = [
  "backend/src/modules/inventory/stock-posting",
  "backend/src/modules/inventory/stock-rules",
];

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return sourceExtensions.includes(extname(file)) ? [file] : [];
  });
}

function projectPath(file) {
  return relative(root, file).split(sep).join("/");
}

function resolveImport(file, specifier, project) {
  const target = resolve(dirname(file), specifier);
  const candidates = [target];
  if (project === "frontend") {
    candidates.push(...sourceExtensions.map((extension) => target + extension));
  }
  return candidates.find((path) =>
    statSync(path, { throwIfNoEntry: false })?.isFile(),
  );
}

function* relativeImports(node) {
  if (Array.isArray(node)) {
    for (const child of node) yield* relativeImports(child);
    return;
  }
  if (!node || typeof node.type !== "string") return;
  if (
    node.source?.type === "StringLiteral" &&
    node.source.value.startsWith(".")
  ) {
    yield node.source.value;
  }
  for (const child of Object.values(node)) yield* relativeImports(child);
}

function boundary(source, target) {
  const module = source.slice(0, -extname(source).length);
  if (
    source.startsWith("backend/src/modules/") &&
    target.startsWith("backend/src/app/")
  ) {
    return "feature modules depend on app composition";
  }
  if (
    stockModules.includes(module) &&
    target.startsWith("backend/src/modules/") &&
    !target.startsWith("backend/src/modules/inventory/")
  ) {
    return "stock posting depends on another feature";
  }
  if (
    module === "frontend/src/app/workspace-provider" &&
    target.startsWith("frontend/src/features/")
  ) {
    return "workspace provider depends on a feature page";
  }
  if (
    source.includes("/src/shared/") &&
    /\/src\/(app|modules|features)\//.test(target)
  ) {
    return "shared layer depends on app or feature code";
  }
}

const issues = [];
let checked = 0;
for (const project of ["backend", "frontend"]) {
  for (const file of sourceFiles(join(root, project, "src"))) {
    checked++;
    const source = projectPath(file);
    try {
      const { program } = parse(readFileSync(file, "utf8"), {
        sourceType: "module",
        createImportExpressions: true,
        plugins: file.endsWith(".jsx") ? ["jsx"] : [],
      });
      for (const specifier of relativeImports(program)) {
        const target = resolveImport(file, specifier, project);
        if (!target) {
          issues.push(`${source} -> ${specifier}: local import is missing`);
          continue;
        }
        const destination = projectPath(target);
        const violation = boundary(source, destination);
        if (violation) issues.push(`${source} -> ${destination}: ${violation}`);
      }
    } catch (error) {
      issues.push(`${source}: ${error.message}`);
    }
  }
}

if (issues.length) {
  console.error(issues.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Inventory boundaries passed (${checked} source files).`);
}
