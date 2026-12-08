import { readFile } from "node:fs/promises";

function isTextModule(specifier) {
  return specifier.endsWith(".html") || (specifier.includes("/shopping-list/") && specifier.endsWith(".js"));
}

export async function resolve(specifier, context, nextResolve) {
  if (isTextModule(specifier)) {
    return {
      url: new URL(specifier, context.parentURL).href,
      shortCircuit: true,
    };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (isTextModule(url)) {
    const text = await readFile(new URL(url), "utf8");
    return {
      format: "module",
      source: `export default ${JSON.stringify(text)};`,
      shortCircuit: true,
    };
  }
  return nextLoad(url, context);
}
