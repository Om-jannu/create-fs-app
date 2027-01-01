// Registry URL for the latest version of a package. Scoped names keep the literal
// "@" and encode only the slash: "@types/node" -> ".../@types%2Fnode/latest".
export function npmLatestUrl(pkg) {
  return `https://registry.npmjs.org/${encodeURIComponent(pkg).replaceAll('%40', '@')}/latest`;
}
