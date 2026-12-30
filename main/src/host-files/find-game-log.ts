import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";

const STEAM_GAME = "steamapps\\common\\Path of Exile 2";
const LOG = "logs\\Client.txt";

/** Where the game mostly is on a drive, other than in a Steam library. */
const GAME_DIRS = [
  "Program Files (x86)\\Grinding Gear Games\\Path of Exile 2",
  "Program Files\\Grinding Gear Games\\Path of Exile 2",
  "Grinding Gear Games\\Path of Exile 2",
  "Games\\Grinding Gear Games\\Path of Exile 2",
  "Games\\Path of Exile 2",
  "Path of Exile 2",
  "Program Files\\Epic Games\\PathOfExile2",
  "Epic Games\\PathOfExile2",
];

const STEAM_DIRS = [
  "Program Files (x86)\\Steam",
  "Program Files\\Steam",
  "Steam",
  "SteamLibrary",
  "Games\\Steam",
  "Games\\SteamLibrary",
];

/** Returns the folders in "libraryfolders.vdf" of Steam. */
export function parseSteamLibraries(vdf: string): string[] {
  return Array.from(vdf.matchAll(/"path"\s+"([^"]+)"/g), (match) =>
    match[1].replaceAll("\\\\", "\\"),
  );
}

async function readSteamPath(): Promise<string | null> {
  const reg = path.win32.join(
    process.env.SystemRoot ?? "C:\\Windows",
    "System32\\reg.exe",
  );
  return await new Promise((resolve) => {
    execFile(
      reg,
      ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"],
      { windowsHide: true, timeout: 3000 },
      (error, stdout) => {
        const match = error ? null : /REG_SZ\s+(.+)/.exec(stdout);
        resolve(match ? path.win32.normalize(match[1].trim()) : null);
      },
    );
  });
}

async function findSteamLibraries(): Promise<string[]> {
  const roots = ["C:\\Program Files (x86)\\Steam"];
  const steamPath = await readSteamPath();
  if (steamPath) roots.push(steamPath);

  const libraries = [...roots];
  for (const root of roots) {
    try {
      const file = path.win32.join(root, "steamapps\\libraryfolders.vdf");
      libraries.push(...parseSteamLibraries(await fs.readFile(file, "utf8")));
    } catch {}
  }
  return libraries;
}

/** Returns the file that changed last, as an old copy of the game can be left. */
export async function findNewest(files: string[]): Promise<string | null> {
  const found = await Promise.all(
    files.map(async (file) => {
      try {
        const stats = await fs.stat(file);
        return stats.isFile() ? { file, time: stats.mtimeMs } : null;
      } catch {
        return null;
      }
    }),
  );
  return (
    found
      .filter((entry) => entry !== null)
      .sort((a, b) => b.time - a.time)
      .at(0)?.file ?? null
  );
}

/** Finds "Client.txt" on Windows, on any drive. */
export async function findGameLog(): Promise<string | null> {
  const files = (await findSteamLibraries()).map((library) =>
    path.win32.join(library, STEAM_GAME, LOG),
  );
  for (const drive of "CDEFGHIJKLMNOPQRSTUVWXYZ") {
    for (const dir of GAME_DIRS) {
      files.push(path.win32.join(`${drive}:\\`, dir, LOG));
    }
    for (const dir of STEAM_DIRS) {
      files.push(path.win32.join(`${drive}:\\`, dir, STEAM_GAME, LOG));
    }
  }
  return await findNewest(files);
}
