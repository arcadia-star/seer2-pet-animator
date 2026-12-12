import { defineConfig } from "vite";
import libAssetsPlugin from "@laynezh/vite-plugin-lib-assets";

export default defineConfig(({ mode }) => {
  const core = mode === "core";
  const entry = core ? "core" : "pet-render";
  return {
    plugins: [
      libAssetsPlugin({
        include: ["**/*.swf"],
        outputPath: "assets",
      }),
    ],
    assetsInclude: ["**/*.swf"],
    build: {
      emptyOutDir: !core,
      lib: {
        entry: `src/${entry}.ts`,
        formats: core ? ["es", "cjs"] : ["es", "cjs", "umd"],
        name: "PetRenderer",
        fileName: (format) => {
          if (format === "es") return `${entry}.js`;
          if (format === "cjs") return `${entry}.cjs`;
          return `${entry}.${format}.js`;
        },
      },
    },
  };
});
