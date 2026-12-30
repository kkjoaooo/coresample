# coresample

Drill into any git repository and see its history as rock.

![Geological cross-section of git](docs/gallery/git.svg)

This is git itself. The trilobite marks a line Linus Torvalds wrote on April 7, 2005: "GIT - The information manager from hell".

```sh
npx github:kkjoaooo/coresample
```

That draws the repository you are standing in and saves `coresample.svg`. It also works on repositories you have not cloned:

```sh
npx github:kkjoaooo/coresample expressjs/express -o express.html
```

You need Node 20 or newer and git. There are no dependencies, and nothing is uploaded.

[See the gallery](https://kkjoaooo.github.io/coresample/): git, SQLite, Vue, ripgrep and more.

## How to read it

| In the picture | In your repository |
| --- | --- |
| Layer | Lines written in that period that are still there today, according to `git blame` |
| Hill | A folder. Bigger folders make higher and wider hills |
| Rock texture | The main language of that folder |
| Fossil | The oldest line still alive, then the oldest in other folders |
| Dark seam | An extinction: one of the three commits that removed the most code |
| Tree | Files changed in the 90 days before the last commit |

Colours follow the [International Chronostratigraphic Chart](https://stratigraphy.org/chart), the one geologists use, with the newest layer in Quaternary yellow.

## Keep one in your README

```yaml
# .github/workflows/coresample.yml
name: coresample
on:
  schedule: [{ cron: '0 6 1 * *' }]
  workflow_dispatch:
permissions: { contents: write }
jobs:
  drill:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: kkjoaooo/coresample@main
      - run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add coresample.svg
          git diff --cached --quiet || (git commit -m "Update core sample" && git push)
```

Then add `![Core sample](coresample.svg)` to your README.

## Options

```text
-o, --out <file>       .svg, .html or .json (default: coresample.svg)
-t, --theme <name>     day or night (default: day)
-x, --exclude <glob>   Leave out matching paths. Repeat for more
    --max-files <n>    Survey a sample above this many files (default: 2500)
    --all              Survey every file, however long it takes
    --no-code          Keep code lines and commit messages out of the result
    --name <text>      Use another title
-q, --quiet            Write the file and print nothing
```

The `.html` output has hover details and a button that saves a PNG.

**Private repositories:** the picture quotes up to four lines of code and three commit messages, and names authors, files and folders. Lines that look like secrets or contain an email address are skipped, but that is a guess, not a guarantee. `--no-code` removes the quotes. Look at the picture before you share it.

## What the numbers mean

- Lockfiles, licences, minified files, `vendor`, `node_modules`, `dist` and files over 1 MB are left out.
- Whitespace-only changes do not make a line younger. `.git-blame-ignore-revs` is respected.
- Merge commits are not counted.
- An extinction is a net loss within one commit. Code deleted in one commit and added back in the next still counts as one.
- Layer thickness is compressed (share to the power of 0.6), so that old, thin layers stay visible. The percentages in the key are not compressed.
- Above 2,500 files, a fixed sample is surveyed and the picture says so. Totals are then estimates, and an older line may exist outside the sample. `--all` surveys everything.
- The same commit always gives the same picture.

## Use it from code

```js
import { survey, renderSvg } from 'coresample';

const result = await survey('.');
console.log(result.fossils[0]);
const svg = renderSvg(result, { theme: 'night' });
```

## Contributing

`npm test` runs everything. New languages go in `src/files.js`, colours and rocks in `src/style.js`.

## Licence

MIT
