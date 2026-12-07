import { judgeProject, questionsProject, recordProject } from '@whaaaley/crush'
import { defineConfig } from 'vite-plus'

const include = ['src/**/*.test.ts']
const integration = 'src/**/*.integration.test.ts'

// The coordinator runs only inside a project's own crush-fuzz run, never in crush-fuzz's own suites.
const coordinator = 'src/coordinator.test.ts'

const unitProject = { test: { name: 'unit', include, exclude: ['**/node_modules/**', integration, coordinator] } }
const integrationProject = { test: { name: 'integration', include: [integration], exclude: ['**/node_modules/**'] } }

const projectsOf = (mode: string): object[] => {
  // Vite+ loads the plugin by its package entry and crush loads the coordinator by path.
  const options = { root: import.meta.dirname, include, entries: ['src/edges/plugin.ts', coordinator], exclude: [integration, coordinator], steps: true }
  if (mode === 'record') return [recordProject(options)]
  if (mode === 'judge') return [judgeProject(options)]
  if (mode === 'redundant') return [judgeProject({ ...options, redundant: true })]
  if (mode === 'questions') return [questionsProject(options)]
  return [unitProject, integrationProject]
}

// A plain `vp test` runs the project's tests. The command's mode adds its Crush projects.
export default defineConfig(({ mode }) => ({
  fmt: {
    printWidth: 240,
    semi: false,
    singleQuote: true,
    ignorePatterns: ['package.json', 'PLAN.md'],
  },
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc'],
    categories: { perf: 'error' },
    options: { typeAware: true },
    rules: {
      curly: ['error', 'multi-line'],
      'typescript/explicit-function-return-type': 'error',
      'typescript/explicit-module-boundary-types': 'error',
      'typescript/no-explicit-any': 'error',
      'typescript/no-non-null-assertion': 'error',
      'typescript/no-unsafe-argument': 'error',
      'typescript/no-unsafe-assignment': 'error',
      'typescript/no-unsafe-call': 'error',
      'typescript/no-unsafe-member-access': 'error',
      'typescript/no-unsafe-return': 'error',
    },
    ignorePatterns: ['**/node_modules/**'],
  },
  test: { projects: projectsOf(mode) },
}))
