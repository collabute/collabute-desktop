import { build, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { includesModule } from "./scripts/vite/module-id";

const bundleDir = process.env.MAIN_WINDOW_VITE_BUNDLE_DIR ?? ".vite";
const outDir = path.resolve(__dirname, bundleDir, "renderer", "main_window");
const protocolScheme =
  process.env.COLLABUTE_PROTOCOL_SCHEME ?? "collabute";

/**
 * Strips the `crossorigin` attribute from <script> and <link> tags in the built HTML.
 * When Electron loads pages via loadFile (file:// protocol), the crossorigin attribute
 * triggers CORS mode which silently fails because file:// has a null origin.
 * This causes all scripts/styles to fail loading → black screen in the packaged app.
 */
function removeCrossOrigin(): Plugin {
  return {
    name: "remove-crossorigin",
    enforce: "post",
    transformIndexHtml(html) {
      return html.replace(/ crossorigin/g, "");
    },
  };
}

/**
 * The Windows voice HUD page (hud.html, src/renderer/hud): a few KB, no
 * React. Built on its own beside index.html, so the main window's bundle
 * stays exactly as it was. The dev server serves hud.html as it is.
 */
function hudPage(): Plugin {
  return {
    name: "collabute-hud-page",
    apply: "build",
    async closeBundle() {
      await build({
        configFile: false,
        root: __dirname,
        base: "./",
        logLevel: "warn",
        plugins: [removeCrossOrigin()],
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          modulePreload: { polyfill: false },
          rollupOptions: {
            input: { hud: path.resolve(__dirname, "hud.html") },
          },
        },
      });
    },
  };
}

/**
 * src/renderer/index.tsx loads the main window's App with a dynamic import, so
 * the overlay windows (index.html?overlay=...) never load it. Without help, the
 * main window would only start fetching that chunk after the entry ran. This
 * adds a tiny classic script ahead of the entry that preloads the App chunk
 * (and its own imports) in the main window only, so it downloads in parallel
 * with the entry just as when it was one bundle. Overlays skip it.
 */
const MAIN_WINDOW_ROOT = path.resolve(__dirname, "src/renderer/main-window.tsx");
// Keep in sync with the overlay names in src/renderer/index.tsx and public/boot.js.
const OVERLAY_NAMES = [
  "recording-pill",
  "meeting-detected",
  "meeting-ended",
  "dictation",
];

function mainWindowPreload(): Plugin {
  return {
    name: "collabute-main-window-preload",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const html = bundle["index.html"];
      if (!html || html.type !== "asset") {
        this.error("index.html is missing from the main window bundle");
      }
      const chunks = Object.values(bundle).filter(
        (item) => item.type === "chunk"
      );
      const entry = chunks.find((chunk) => chunk.isEntry);
      const mainChunk = chunks.find((chunk) =>
        includesModule(Object.keys(chunk.modules), MAIN_WINDOW_ROOT)
      );
      if (!entry || !mainChunk || mainChunk === entry) {
        this.error(
          "main-window.tsx must be in its own dynamic chunk, apart from the entry"
        );
      }
      const staticGraph = (start: string) => {
        const seen = new Set<string>();
        const queue = [start];
        while (queue.length > 0) {
          const fileName = queue.pop() as string;
          const chunk = bundle[fileName];
          if (seen.has(fileName) || !chunk || chunk.type !== "chunk") {
            continue;
          }
          seen.add(fileName);
          queue.push(...chunk.imports);
        }
        return seen;
      };
      const entryGraph = staticGraph(entry.fileName);
      const files = [...staticGraph(mainChunk.fileName)].filter(
        (fileName) => !entryGraph.has(fileName)
      );
      const source = `(function () {
  var overlay = new URLSearchParams(location.search).get("overlay");
  if (${JSON.stringify(OVERLAY_NAMES)}.indexOf(overlay) !== -1) return;
  ${JSON.stringify(files.map((fileName) => `./${fileName}`))}.forEach(function (href) {
    var link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = href;
    document.head.appendChild(link);
  });
})();
`;
      const scriptFile = this.getFileName(
        this.emitFile({
          type: "asset",
          name: "main-window-preload.js",
          source,
        })
      );
      const entryTag = `<script type="module" src="./${entry.fileName}"></script>`;
      const htmlSource = String(html.source);
      if (!htmlSource.includes(entryTag)) {
        this.error(`index.html has no entry script tag: ${entryTag}`);
      }
      html.source = htmlSource.replace(
        entryTag,
        `<script src="./${scriptFile}"></script>\n    ${entryTag}`
      );
    },
  };
}

export default defineConfig({
  define: {
    "import.meta.env.VITE_COLLABUTE_PROTOCOL_SCHEME": JSON.stringify(
      protocolScheme
    ),
  },
  // Relative base so script/style URLs work when loading via loadFile (packaged DMG)
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  plugins: [react(), removeCrossOrigin(), mainWindowPreload(), hudPage()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@renderer": path.resolve(__dirname, "src/renderer"),
      "@shared": path.resolve(__dirname, "src/shared"),
    },
  },
  build: {
    outDir,
    emptyOutDir: false,
    rollupOptions: {
      input: {
        main_window: path.resolve(__dirname, "index.html"),
      },
      output: {
        // Rollup would name the App chunk after its first module (a streamdown
        // file); give it a name that says what it is.
        chunkFileNames: (chunk) =>
          includesModule(chunk.moduleIds, MAIN_WINDOW_ROOT)
            ? "assets/main-window-[hash].js"
            : "assets/[name]-[hash].js",
      },
      onwarn(warning, warn) {
        // Suppress eval warning from @protobufjs/inquire - this is a known issue
        // with protobufjs that uses eval for dynamic require, which is safe in Electron
        if (
          warning.code === "EVAL" &&
          warning.id?.includes("@protobufjs/inquire")
        ) {
          return;
        }
        warn(warning);
      },
    },
    // Enable minification
    minify: "terser",
    terserOptions: {
      compress: {
        drop_console: false, // Keep console in dev, can be enabled in production
        drop_debugger: true,
      },
    },
    // Optimize chunk size
    chunkSizeWarningLimit: 1000, // 1MB warning threshold
  },
});
