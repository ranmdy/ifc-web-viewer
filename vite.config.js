import { defineConfig } from "vite";

// On GitHub Pages the site lives under /<repo-name>/, the deploy workflow
// passes that in as BASE_PATH. Locally it is just "/".
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  build: {
    target: "es2022",
    // @thatopen/components is one ~4.9 MB bundle (777 kB gzipped) and there
    // is nothing to split, so the default 500 kB warning is just noise here
    chunkSizeWarningLimit: 6000,
  },
});
