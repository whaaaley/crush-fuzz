# crush-fuzz

[![Release](https://github.com/whaaaley/crush-fuzz/actions/workflows/release.yaml/badge.svg)](https://github.com/whaaaley/crush-fuzz/actions/workflows/release.yaml)
[![npm](https://img.shields.io/npm/v/@whaaaley/crush-fuzz)](https://www.npmjs.com/package/@whaaaley/crush-fuzz)
[![JSR](https://jsr.io/badges/@whaaaley/crush-fuzz)](https://jsr.io/@whaaaley/crush-fuzz)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

crush-fuzz is a plugin for [crush](https://github.com/whaaaley/crush), a mutation testing tool for TypeScript projects that test with Vitest.
It looks for inputs that make your exported functions throw, or make a property your tests declare fail, starting from the arguments your tests already pass.
Each input it finds becomes a crush question, which you answer with a regression test.

You add it to a project already set up with crush, as [Install](#install) and [Usage](#usage) show.
In this repository, the plugin's entry is `fuzzProject` in `src/edges/plugin.ts`, and `vite.config.ts` holds its lint, format and test settings.

## Background

crush-fuzz runs on Node and Vitest through Vite+, as part of the project's own crush run.

- **Record:** it reads and writes the project's crush record only through `@whaaaley/crush/api`, so the project's one copy of crush owns the record, the branch counters and the Vitest run.
- **Seeds:** each search starts from the arguments the project's tests passed to the function, as crush recorded them.
- **Search:** it edits those arguments, and keeps an edit when crush's counters show it reached a branch side no earlier input reached, or passed through one a number of times in a range no earlier input hit.
- **Findings:** each search stops at its first failing input, a throw from a place the tests' own calls never threw from or a failed property, and saves it; crush lists each saved input as a question naming the plugin.
- **No domain knowledge:** it knows only what running the code shows it, so it works the same on any project crush records.

## Install

You need Node, Vite+ (`vp`), and a project already set up with `@whaaaley/crush`.

Install crush-fuzz from npm or JSR as a dev dependency:

```sh
npm install --save-dev @whaaaley/crush-fuzz
jsr add --dev @whaaaley/crush-fuzz
```

crush-fuzz lists `@whaaaley/crush` as a peer dependency on the crush minor version it was built against.
A crush minor that changes the plugin API is then refused at install time, rather than failing when the plugin runs.

## Usage

Add the `fuzz` project to your `vite.config.ts` beside crush's own projects, and a task to run it:

```ts
import { fuzzProject } from '@whaaaley/crush-fuzz'

if (mode === 'fuzz') return [fuzzProject({ ...options, fuzz: { maxTotalTime: 60 } })]
```

```json
"fuzz": "vp test --run --mode fuzz --project fuzz --reporter @whaaaley/crush/reporter"
```

Then run these from the project root, one after another:

1. `vp run record`, so crush's record holds the calls your tests made.
2. `vp run fuzz`, which searches each export and property crush-fuzz can search, listed below.
3. `vp run questions`, which lists each input crush-fuzz found as a question you answer with a regression test.

### Options

`fuzzProject` takes its limits under `fuzz`, each unlimited when left out:

- `maxTotalTime`: seconds for the whole run, unlimited at 0.
- `targetTime`: seconds for each export or property, unlimited at 0.
- `runs`: the most calls to the searched exports and properties in the whole run, unlimited at -1.

`vp run fuzz -- --sequence.seed <n>` repeats a run's choices.

### Properties

A test declares a property with `meta: { explores: '<export>' }`, naming an export of its own file, and the test's calls to that export become the property's seeds.
The property must return `'passed'`, `'discarded'` or `'failed'` synchronously.
A throw counts as `'failed'`, and any other answer, a boolean included, ends the search with an error.

```ts
export const holds = (input: Input): Verdict => {
  if (!isValid(input)) return 'discarded'
  return check(input) ? 'passed' : 'failed'
}

it('holds for a known input', { meta: { explores: 'holds' } }, () => {
  expect(holds(known)).toBe('passed')
})
```

### What it skips

crush-fuzz searches only code it can run again on its own, so it skips:

- an export or property whose calls reach a file under an `edges/` folder;
- a property with no recorded calls to start from;
- a call that returns a promise, which ends that target's search, since the search waits on nothing;
- under `vp test related`, a target outside the named paths that reaches none of them.

## Project structure

- `src/coordinator.test.ts`: the run a project's `fuzz` command makes; it reads the seeds from the record, searches each target and saves what it finds.
- `src/explore/`: the search, with one `<domain>.operations.ts` file per decision and an `edges/` folder for the parts that run code, the search loop on crush's counters and the seeded random draws.
- `src/edges/`: the `fuzzProject` entry and the values it hands the coordinator through Vitest.
- `src/utils/`: shared helpers for safe results, indexed reads and line positions.
- `scripts/`: the scripts the CI workflows run, and `check`, which runs the format, lint and test checks.
- `tools.config.json`: settings for the `parity` check, which compares this repository's shared files, such as its CI scripts, with crush's.

## Testing instructions

Run every command from the repository root.

- `vp run test:unit`: the unit suite.
- `vp run test:integration`: the integration suite, which runs the plugin inside a real crush project.
- `vp run typecheck`: types.
- `vp run lint`: lint.
- `vp run fmt`: formatting, without rewriting any file.
- `vp run konsistent`: the file layout `konsistent.json` declares.

crush-fuzz is also checked with crush itself: `vp run record`, then `vp run judge`, then `vp run questions` run crush over crush-fuzz and its tests, keeping the record in `.crush/`.

## Code style

Load the skill for each kind of change:

- `crush` for reading a report or answering its questions.
- `konsistent` for `konsistent.json`.
- `test` for a suite.
- `write-docs` for this README.

Keep crush-fuzz's lint, format and test settings in `vite.config.ts`, adding no separate config file for them.
A second config file would split those settings between two places that can disagree.

Keep a search decision out of `edges/` folders, which hold only what runs the code under test or reads the clock.
crush never changes code under an `edges/` folder, so a decision placed there ships without a mutation check.

## Unsupported

These were proposed and declined:

- **Knowledge of one kind of code:** a mutator, step function or repair written for one domain stays out, since the search must work on any project crush records.
- **Values the code compares against:** drawing the number literals a source compares against found some bugs sooner, but found fewer bugs on the register machine benchmark, so the search draws numbers only from the seeds, the inputs it keeps and small steps.
- **Redrawing edits that stop early:** drawing an edit again when its run stopped sooner than its parent's also found fewer bugs on that benchmark, so such an edit is kept like any other.

## Contributing

1. Clone crush-fuzz and run `vp install` at its root.
2. Before each commit, run the checks in [Testing instructions](#testing-instructions).
3. Write each commit message as a [Conventional Commits](https://www.conventionalcommits.org/) subject, such as `fix: ...` or `feat: ...`.

A pull request runs `.github/workflows/check.yaml`.
Each push to `main` runs `.github/workflows/release.yaml`, which runs the same checks and, once they pass, publishes to npm and JSR and tags a release.
The release version takes its major and minor from `package.json` and its patch from the workflow's run number, as `scripts/ci/release-version.sh` prints it.

## License

crush-fuzz is released under the [MIT license](LICENSE), copyright 2026 Dustin Dowell.
