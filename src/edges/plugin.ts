import { extname, join, relative, resolve } from 'node:path'
import { pluginProject } from '@whaaaley/crush'
import { exploreLimitsInput, type ExploreLimits } from '../explore/limits.operations.ts'
import { fuzzLimitsProvideKey, fuzzPathsProvideKey, fuzzSeedProvideKey } from './vitest.ts'

type CrushProject = ReturnType<typeof pluginProject>

// `fuzz` bounds the run by seconds or target calls, both open by default.
type FuzzProjectInput = Omit<Parameters<typeof pluginProject>[0], 'name' | 'coordinator' | 'metaKey'> & { fuzz?: ExploreLimits }

type Provide = <K extends typeof fuzzSeedProvideKey | typeof fuzzPathsProvideKey>(key: K, value: K extends typeof fuzzSeedProvideKey ? number : string[] | null) => void

type VitestContext = { vitest: { config: { related?: string[]; sequence: { seed: number } } }; project: { provide: Provide } }

// The coordinator ships beside this file, as `.ts` in source and `.js` once built, so its path takes this file's own extension.
const coordinator = join(import.meta.dirname, '..', `coordinator.test${extname(import.meta.filename)}`)

// Hands the coordinator Vitest's `--sequence.seed`, which its search draws from, so a seed given on the command line repeats a run, and the paths a related run names.
// Crush adds the coordinator to Vitest's `related` filter as every project starts together, so the paths read off the filter leave it out.
const fuzzSeedPlugin = (root: string): { name: string; configureVitest: (context: VitestContext) => void } => ({
  name: 'crush-fuzz:seed',
  configureVitest: ({ vitest, project }: VitestContext): void => {
    const { related } = vitest.config
    const named = related?.map((path) => resolve(root, path)).filter((path) => path !== coordinator)
    project.provide(fuzzSeedProvideKey, vitest.config.sequence.seed)
    project.provide(fuzzPathsProvideKey, named ? named.map((path) => relative(root, path)) : null)
  },
})

// The `fuzz` command's project: crush runs the coordinator against the planned record, handing it every test file that declares `explores`.
export const fuzzProject = ({ fuzz = {}, ...options }: FuzzProjectInput): CrushProject => {
  const project = pluginProject({ ...options, name: 'fuzz', coordinator, metaKey: 'explores' })
  return { ...project, plugins: [...project.plugins, fuzzSeedPlugin(options.root)], test: { ...project.test, provide: { ...Object(project.test.provide), [fuzzLimitsProvideKey]: exploreLimitsInput.parse(fuzz) } } }
}
