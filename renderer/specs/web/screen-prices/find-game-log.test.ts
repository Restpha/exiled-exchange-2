import { execFileSync } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { expect, it } from "vitest";
import {
  findGameLog,
  findNewest,
  parseSteamLibraries,
} from "../../../../main/src/host-files/find-game-log";

it("reads the libraries of Steam", () => {
  const vdf = `"libraryfolders"
{
	"0"
	{
		"path"		"C:\\\\Program Files (x86)\\\\Steam"
		"apps" { "228980"		"10" }
	}
	"1"
	{
		"path"		"E:\\\\Jeux\\\\SteamLibrary"
	}
}`;
  expect(parseSteamLibraries(vdf)).toEqual([
    "C:\\Program Files (x86)\\Steam",
    "E:\\Jeux\\SteamLibrary",
  ]);
});

it("takes the log that changed last", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "game-log-"));
  const [older, newer] = ["older.txt", "newer.txt"].map((name) =>
    path.join(dir, name),
  );
  await fs.writeFile(older, "");
  await fs.writeFile(newer, "");
  await fs.utimes(older, 1000, 1000);
  const missing = path.join(dir, "missing.txt");
  expect(await findNewest([missing, newer, older])).toBe(newer);
  expect(await findNewest([missing])).toBeNull();
  await fs.rm(dir, { recursive: true });
});

// Changes the registry, so not on the computer of a user
it.runIf(process.platform === "win32" && process.env.CI)(
  "finds the game in another library of Steam",
  async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "steam-"));
    const steam = path.join(dir, "Steam");
    const library = path.join(dir, "Library");
    const logs = path.join(library, "steamapps/common/Path of Exile 2/logs");
    await fs.mkdir(path.join(steam, "steamapps"), { recursive: true });
    await fs.mkdir(logs, { recursive: true });
    await fs.writeFile(path.join(logs, "Client.txt"), "");
    await fs.writeFile(
      path.join(steam, "steamapps/libraryfolders.vdf"),
      `"path"\t\t"${library.replaceAll("\\", "\\\\")}"`,
    );
    const key = "HKCU\\Software\\Valve\\Steam";
    // Steam writes the path with slashes
    const value = steam.replaceAll("\\", "/");
    execFileSync("reg", ["add", key, "/v", "SteamPath", "/d", value, "/f"]);
    expect(await findGameLog()).toBe(path.join(logs, "Client.txt"));
  },
);
