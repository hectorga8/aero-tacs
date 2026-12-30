import { defineConfig, mergeConfig } from 'vitest/config';
import baseConfig from './vitest.config.js';

export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      include: ['src/**/*.integration.test.ts'],
      exclude: [],
      fileParallelism: false,
      testTimeout: 30_000,
    },
  })
);
