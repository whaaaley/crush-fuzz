# crush-fuzz

[![Release](https://github.com/whaaaley/crush-fuzz/actions/workflows/release.yaml/badge.svg)](https://github.com/whaaaley/crush-fuzz/actions/workflows/release.yaml)
[![npm](https://img.shields.io/npm/v/@whaaaley/crush-fuzz)](https://www.npmjs.com/package/@whaaaley/crush-fuzz)
[![JSR](https://jsr.io/badges/@whaaaley/crush-fuzz)](https://jsr.io/@whaaaley/crush-fuzz)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

crush-fuzz is a [crush](https://github.com/whaaaley/crush) plugin that searches for inputs which break a TypeScript project's exported functions, starting from the calls the project's tests made in its crush record.
Its entry is `fuzzProject` in `src/edges/plugin.ts`, and `vite.config.ts` holds its own lint, format and test settings.

## Background

It runs on Node and Vitest through Vite+, inside the project's own crush.

- It reads and writes the project's record only through `@whaaaley/crush/api`, so the project's one crush owns the record, the counters and the Vitest run.
- It starts each search from the arguments the project's tests passed, so the seeds are the calls that answer crush's questions.
- It edits those arguments and keeps an edit that reaches code no input reached before, measured by crush's counters.
- It saves each input that makes an export throw, or makes a property's test fail, as a finding, which crush asks about as a question naming the plugin.
- It knows nothing of the code it searches beyond what a run shows it, so it carries no knowledge of any one domain.

## Install

You need Node, Vite+ (`vp`) and a project already set up with `@whaaaley/crush`.

```sh
npm install --save-dev @whaaaley/crush-fuzz
jsr add --dev @whaaaley/crush-fuzz
```

crush-fuzz takes `@whaaaley/crush` as a peer dependency on the crush minor it was built against, so a crush minor that changes the plugin API refuses the install rather than failing at run time.

## Usage

Add the `fuzz` project to the project's `vite.config.ts` beside crush's own, and a task to run it:

```ts
import { fuzzProject } from '@whaaaley/crush-fuzz'

if (mode === 'fuzz') return [fuzzProject({ ...options, fuzz: { maxTotalTime: 60 } })]
```

```json
"fuzz": "vp test --run --mode fuzz --project fuzz --reporter @whaaaley/crush/reporter"
```

1. Run `vp run record` from the project root, so the record holds the calls the tests made.
2. Run `vp run fuzz`, which searches each eligible export the record captured and each eligible property a test declares, as the list below the steps says.
3. Run `vp run questions`, which lists each finding as a question to answer with a regression test.

A test declares a property with `meta: { explores: '<export>' }`, naming an export of its own file, and its calls to that export become the property's seeds.
The property must answer synchronously with `'passed'`, `'discarded'` or `'failed'`: a throw counts as `'failed'`, and any other answer, a boolean among them, ends the search with an error.

```ts
export const holds = (input: Input): Verdict => {
  if (!isValid(input)) return 'discarded'
  return check(input) ? 'passed' : 'failed'
}

it('holds for a known input', { meta: { explores: 'holds' } }, () => {
  expect(holds(known)).toBe('passed')
})
```

The search skips what it cannot replay, so skipped code is not checked:

- An export or property whose calls reach a file under an `edges/` folder.
- A property with no recorded calls to seed it.
- A call that returns a promise, which ends its target's search, since the search waits on nothing.
- Under `vp test related`, a target outside the named paths that reaches none of them.

`vp run fuzz -- --sequence.seed <n>` repeats a run's choices, and `fuzz` takes `maxTotalTime` in seconds for the whole run, `targetTime` in seconds for each target, and `runs` in target calls, all open by default.

## Project structure

- `src/coordinator.test.ts`: The run a project's `fuzz` command makes, seeding from the record, searching each target and saving findings.
- `src/explore/`: The search, one `<domain>.operations.ts` per decision, with `edges/` for the search loop on crush's counters and the seeded draw.
- `src/edges/`: The `fuzzProject` entry and the values it hands the coordinator through Vitest.
- `src/utils/`: Shared helpers for safe results, indexed reads and line positions.
- `scripts/`: The CI scripts the workflows run, and `check`, the format, lint and test gate.
- `tools.config.json`: The settings crush-fuzz's own tools read, such as the reviewer saga runs.

## Testing instructions

- `vp run test:unit` and `vp run test:integration` at the root run the two suites.
- `vp run typecheck` at the root checks types.
- `vp run lint` and `vp run fmt` at the root check lint and formatting.
- `vp run konsistent` at the root checks the structure `konsistent.json` declares.
- `vp run record`, then `vp run judge`, then `vp run questions` at the root run crush over crush-fuzz and its tests, keeping the record in `.crush/`.

## Code style

Load the skill for each kind of change:

- `crush` for reading a report or answering its questions.
- `konsistent` for `konsistent.json`.
- `test` for a suite.
- `write-docs` for this README.

## Unsupported

- **Knowledge of one domain:** a mutator, step function or repair written for one kind of code stays out, since the search must work on any project crush records.

## Contributing

1. Clone crush-fuzz and run `vp install` at its root.
2. Run the checks in [Testing instructions](#testing-instructions) before each commit.
3. Write the commit message as a Conventional Commits subject.

A pull request runs `.github/workflows/check.yaml`, and each push to `main` runs `.github/workflows/release.yaml`, which publishes to npm and JSR and tags a release once those checks pass, all at package.json's major and minor with the run number as the patch, as `scripts/ci/release-version.sh` prints it.

## License

[MIT](LICENSE), copyright 2026 Dustin Dowell.
