import { rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = resolve(projectRoot, "dist");

// `winapp run` stages its loose-layout package under dist/AppX. Vite's default
// emptyOutDir would try to delete that package on every frontend build, and
// Windows can keep its executable locked even after the app window is closed.
rmSync(resolve(outputDir, "assets"), { recursive: true, force: true });

for (const entry of ["index.html", "dock.html", "overlay.html", "settings.html"]) {
	rmSync(resolve(outputDir, entry), { force: true });
}
