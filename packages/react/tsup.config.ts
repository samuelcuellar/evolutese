import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  external: ['react', 'react-dom', '@evolutese/shared', 'react-hook-form', '@tanstack/react-table', 'recharts', '@tiptap/react', '@tiptap/starter-kit'],
});
