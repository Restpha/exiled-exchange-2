#!/usr/bin/env bash
# Merges the newest version of Exiled Exchange 2 into a branch upstream/vX.Y.Z
# and pushes it. Writes "branch" and "version" to GITHUB_OUTPUT when a pull
# request has to be opened, and nothing when there is nothing to do.
set -euo pipefail

upstream="${UPSTREAM_URL:-https://github.com/Kvan7/Exiled-Exchange-2}"
output="${GITHUB_OUTPUT:-/dev/stdout}"

package_version() {
  git show "$1:main/package.json" | grep -m1 '"version"' | cut -d'"' -f4
}
is_newer() {
  [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -n1)" = "$1" ]
}

latest=$(git ls-remote --tags "$upstream" 'v*' |
  sed -nE 's#.*refs/tags/v([0-9]+\.[0-9]+\.[0-9]+)$#\1#p' | sort -V | tail -n1)
[ -n "$latest" ] || { echo "::error::Aucune version trouvée chez Exiled Exchange 2."; exit 1; }
current=$(package_version HEAD)
if ! is_newer "$latest" "$current"; then
  echo "Rien de neuf : $current (dernière version : $latest)."
  exit 0
fi

branch="upstream/v$latest"
if [ "$(gh pr list --head "$branch" --state all --json number --jq length)" != 0 ]; then
  echo "La pull request de $latest existe déjà."
  exit 0
fi
# A pull request from another branch can bring the version, after a conflict
for number in $(gh pr list --base master --state open --json number --jq '.[].number'); do
  git fetch -q origin "pull/$number/head"
  if ! is_newer "$latest" "$(package_version FETCH_HEAD)"; then
    echo "La pull request $number apporte déjà $latest."
    exit 0
  fi
done

# A branch left by a failed run is checked again, not made again
if [ -z "$(git ls-remote origin "refs/heads/$branch")" ]; then
  git config user.name 'github-actions[bot]'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  git fetch -q --no-tags "$upstream" "refs/tags/v$latest"
  git checkout -q -b "$branch"
  if ! git merge -q --no-ff -m "Merge v$latest of Exiled Exchange 2" FETCH_HEAD; then
    files=$(git diff --name-only --diff-filter=U | tr '\n' ' ')
    echo "::error::Conflit avec Exiled Exchange 2 $latest, à résoudre à la main : $files"
    exit 1
  fi

  last=$(tr -d '[:space:]' < release/VERSION)
  version="$latest-er.$((${last##*.} + 1))"
  echo "$version" > release/VERSION
  cat > release/NOTES.md <<NOTES
## Exiled Exchange 2 $latest

Cette mise à jour apporte la [version $latest d'Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2/releases/tag/v$latest). Les fonctions Expedition, Ritual et rumeurs sont gardées.

## Installation

Si tu as installé une version avec le \`Setup\`, cette mise à jour se télécharge toute seule et s'installe quand tu fermes l'application.

Sinon, ferme Exiled Exchange 2, puis télécharge et lance \`Exiled-Exchange-2-Expedition-Ritual-Setup.exe\`. Les réglages sont gardés. Le fichier n'est pas signé : Windows peut afficher un avertissement.
NOTES
  git commit -q -m "Release $version" release/VERSION release/NOTES.md
  if ! git push -q origin "$branch"; then
    echo "::error::GitHub a refusé la branche. Si Exiled Exchange 2 $latest modifie .github/workflows, la fusion doit être faite à la main."
    exit 1
  fi
fi

echo "branch=$branch" >> "$output"
echo "version=$latest" >> "$output"
