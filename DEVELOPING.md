# How this works

There are 2 main parts of the app:

1. renderer: this is the HTML/Javascript-based UI rendered within the Electron container. This runs Vue.js, a React-like Javascript framework for rendering front-end.
2. main: includes the main app (written in Electron). Handles keyboard shortcuts, brings up the UI and overlays.

Note that these 2 both depend on each other, and one cannot run without the other.

# How to develop

The most up-to-date instructions can always be derived from CI:

[.github/workflows/main.yml](https://github.com/Kvan7/exiled-exchange-2/blob/master/.github/workflows/main.yml)

Here's what that looks like as of 2023-12-03.

```shell
cd renderer
npm install
npm run make-index-files
npm run dev

# In a second shell
cd main
npm install
npm run dev
```

## Formatting

```shell
cd renderer
npm run format
```

# How to build

```shell
cd renderer
npm install
npm run make-index-files
npm run build

cd ../main
npm install
npm run build
# We want to sign with a distribution certificate to ensure other users can
# install without errors
CSC_NAME="Certificate name in Keychain" npm run package
```

# Prices of Expedition rewards and Ritual favours

`renderer/src/web/screen-prices` reads the game window after a key press (F6
and F7 by default) and shows the prices of poe.ninja and poe2scout over it.

- Expedition: finds the rows of the "Runeshape Combinations" panel, reads their
  text with tesseract.js, and looks up the name in the game data. It reads them
  again after the user scrolled the list.
  A rune in a gold frame gets its name from `runeshapes.json`, the list of
  recipes by Endre-Tonnessen (MIT, the license is in the file), because a reward
  always has the same runes. Update it when the game changes its recipes.
  A click on a reward remembers its runes until the next map.
  After a click or a key, it takes another picture to see whether the list closed.
- Rumours: without such a panel, the same key looks for the paper of the
  "Uncharted Waters" panel on the Atlas and reads its lines. `rumours.ts` has all
  rumours, their ratings, and what they can drop.
- Ritual: finds the grid of the "Favours" window by its lines, and compares what
  is in it with the art of all uniques, omens, currency and such in
  `renderer/public/data/item-art.dat`.
  For currency, `stack-size.ts` cuts out the size of the stack for tesseract.js,
  and counts the lines of the "II" or "III" that a Greater or Perfect orb has.
  After a click beside the items, it takes pictures for up to 2.5 seconds, to
  show the prices of the new items after a reroll, or to hide when the window
  closed.

`unique-art.json` has the art of uniques for which the game data has only the art of
their base, or that exist with more than one.

Make that file again after an update of the game data that adds uniques,
omens or currency. Until then, the app downloads the art that is missing from the CDN.

```shell
pip install pillow
python dataParser/src/make_item_art.py
```

# How to release this fork

1. Raise the number at the end of `release/VERSION`, such as `1.0.105-er.2`. The
   first part is the version of Exiled Exchange 2 below it.
2. Write what is new in `release/NOTES.md`, which becomes the text of the release.
3. Merge to `master`. `.github/workflows/release.yml` builds the installer
   and the portable `.exe`, and publishes them when the version has no tag yet.
   Installed apps then update themselves.

The steps below are those of the original project.

# How to release a build

1. Commit all changes
2. Bump version in `main/package.json`
3. `npm i` in renderer & main (update `package-lock.json` with new version)
4. `npm run build` in renderer & main
5. Stage & commit bumped version
6. `git push`
7. `git tag vX.X.X`
8. `git push origin vX.X.X`
9. Open release page, create release with tag & title as text of tag & save as draft

# How to build yourself

```shell
sh testUpdate.sh
```

Read the contents of `testUpdate.sh` to understand what it does. Running random scripts from the internet is not recommended so you really should read the code before running it.

## New versions of Exiled Exchange 2

The workflow `.github/workflows/upstream.yml` runs every morning at 6:00, Paris
time. It merges a new version into a branch `upstream/vX.Y.Z`, runs the tests,
and opens a pull request. It fails on a conflict, on a failed test, or when the
new version changes `.github/workflows`: merge that version by hand.

It needs the setting "Allow GitHub Actions to create and approve pull requests"
(Settings, Actions, General). GitHub stops a schedule after 60 days without
activity in the repository.
