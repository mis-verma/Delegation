import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from "@tailwindcss/vite"
import path from "node:path"
import { visualizer } from "rollup-plugin-visualizer"
import { contentSecurityPolicy } from "./vite.csp"
import { writingChecker } from "./vite.writing"

// One id per build: the commit on CI, a timestamp locally. The page compares it with /version.json to notice a new deploy.
const BUILD_ID = (process.env.GITHUB_SHA ?? '').slice(0, 12) || Date.now().toString(36)

const appVersion = (): Plugin => ({
  name: 'app-version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) })
  },
})

export default defineConfig(({ mode }) => ({
  define: {
    __APP_BUILD__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    appVersion(),
    writingChecker(),
    react(),
    tailwindcss(),
    contentSecurityPolicy(loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL),
    process.env.ANALYZE === 'true' &&
      visualizer({ filename: process.env.ANALYZE_TEMPLATE === 'raw-data' ? 'dist/stats.json' : 'dist/stats.html', gzipSize: true, brotliSize: true, template: (process.env.ANALYZE_TEMPLATE as 'treemap' | 'raw-data' | undefined) ?? 'treemap' }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
            { name: 'vendor-router', test: /node_modules[\\/]react-router/, priority: 20 },
            { name: 'vendor-radix', test: /node_modules[\\/](@radix-ui|@floating-ui|react-remove-scroll)/, priority: 20 },
            { name: 'vendor-zod', test: /node_modules[\\/]zod[\\/]/, priority: 20 },
            { name: 'vendor-query', test: /node_modules[\\/]@tanstack[\\/]/, priority: 20 },
            { name: 'vendor-icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 20 },
            // Only code that most pages use belongs here; anything rarer stays with the pages that need it.
            { name: 'ui', test: /src[\\/](components|lib|api|context)[\\/]/, minShareCount: 20, priority: 10, includeDependenciesRecursively: false },
          ],
        },
      },
    },
  },
  worker: { format: 'es' },
  // Made by a plugin, so there is no package to scan.
  optimizeDeps: { include: ['harper.js'], exclude: ['virtual:writing-checker'] },
  server: {
    port: 5173,
    strictPort: true,
  },
}))
