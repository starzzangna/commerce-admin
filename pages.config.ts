import { defineConfig } from '@playwright/test'
import live from './live.config'
export default defineConfig({ ...live, globalSetup: './tests/pages-setup.ts' })
