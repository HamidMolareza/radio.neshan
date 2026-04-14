import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      "/__radio_proxy": {
        target: "https://radio.neshanmap.ir",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/__radio_proxy/, ""),
      },
    },
  },
});
