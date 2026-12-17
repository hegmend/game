import { defineConfig } from "vite";

export default defineConfig({
  // відносні шляхи: зібраний dist/ можна викласти в будь-яку папку сервера (напр. GitHub Pages)
  base: "./",
  build: {
    // three.js сам по собі ~600 КБ, тож стандартне попередження про розмір тут не корисне
    chunkSizeWarningLimit: 1000,
  },
});
