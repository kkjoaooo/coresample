const LANGUAGES = {
  JavaScript: 'js jsx mjs cjs', TypeScript: 'ts tsx mts cts', Python: 'py pyi pyx', Go: 'go', Rust: 'rs',
  C: 'c h', 'C++': 'cc cpp cxx hpp hh hxx', 'C#': 'cs', Java: 'java', Kotlin: 'kt kts', Swift: 'swift',
  Ruby: 'rb rake erb gemspec', PHP: 'php', Lua: 'lua luau', Shell: 'sh bash zsh fish', PowerShell: 'ps1 psm1',
  HTML: 'html htm', CSS: 'css scss sass less styl', Vue: 'vue', Svelte: 'svelte', Astro: 'astro',
  Markdown: 'md mdx markdown', Text: 'txt rst adoc', JSON: 'json json5 jsonc', YAML: 'yml yaml', TOML: 'toml', SQL: 'sql',
  Dart: 'dart', Elixir: 'ex exs', Erlang: 'erl hrl', Haskell: 'hs', Scala: 'scala', Clojure: 'clj cljs cljc edn',
  Zig: 'zig', Perl: 'pl pm t', R: 'r', Julia: 'jl', OCaml: 'ml mli', 'F#': 'fs fsx', Nix: 'nix', Assembly: 's asm',
  'Objective-C': 'm mm', GLSL: 'glsl vert frag', CoffeeScript: 'coffee', Vim: 'vim', Terraform: 'tf',
  Make: 'mk mak', CMake: 'cmake', GDScript: 'gd', Pug: 'pug jade', Tcl: 'tcl',
};
const BY_EXT = new Map();
for (const [lang, exts] of Object.entries(LANGUAGES)) for (const ext of exts.split(' ')) BY_EXT.set(ext, lang);
const PROSE = new Set(['Markdown', 'Text', 'JSON', 'YAML', 'TOML', 'Other']);

export function languageOf(path) {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  if (name === 'makefile') return 'Make';
  if (name === 'dockerfile') return 'Docker';
  if (name === 'cmakelists.txt') return 'CMake';
  const dot = name.lastIndexOf('.');
  return (dot > 0 && BY_EXT.get(name.slice(dot + 1))) || 'Other';
}
export const isCode = (lang) => !PROSE.has(lang);

const SKIP = [
  /(^|\/)(node_modules|bower_components|vendor|vendored|third[_-]?party|dist|__snapshots__|\.yarn)\//i,
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|cargo\.lock|poetry\.lock|uv\.lock|gemfile\.lock|composer\.lock|go\.sum|pipfile\.lock|flake\.lock)$/i,
  /(^|\/)(licen[cs]e|copying|notice|authors|contributors)(\.[a-z]+)?$/i,
  /\.(min\.(js|css)|map|snap|svg|csv|tsv|po|pot|lock|ipynb|pb\.go)$/i,
];
/** Dependencies, lockfiles, licences and generated files are not code somebody wrote here. */
export const isSkipped = (path) => SKIP.some((re) => re.test(path));

/** The same idea as git pathspecs, for the `git log` pass. */
export const LOG_EXCLUDES = [
  '**/node_modules/**', '**/bower_components/**', '**/vendor/**', '**/third_party/**', '**/dist/**', '**/__snapshots__/**',
  '**/package-lock.json', '**/npm-shrinkwrap.json', '**/yarn.lock', '**/pnpm-lock.yaml', '**/*.lock', '**/go.sum',
  '**/*.min.js', '**/*.min.css', '**/*.map', '**/*.snap', '**/*.svg', '**/*.csv', '**/*.tsv', '**/*.po', '**/*.pot', '**/*.ipynb', '**/*.pb.go', '**/bun.lockb',
].map((g) => `:(exclude,glob)${g}`);
