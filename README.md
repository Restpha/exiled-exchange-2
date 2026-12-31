# ![Perfect Jewelers Orb](./renderer/public/images/jeweler.png) Exiled Exchange 2

[![GitHub Downloads (specific asset, latest release)](https://img.shields.io/github/downloads/kvan7/exiled-exchange-2/latest/Exiled-Exchange-2-Setup-1.0.106.exe?style=plastic&link=https%3A%2F%2Ftooomm.github.io%2Fgithub-release-stats%2F%3Fusername%3Dkvan7%26repository%3DExiled-Exchange-2)](https://tooomm.github.io/github-release-stats/?username=kvan7&repository=Exiled-Exchange-2)
[![GitHub Tag](https://img.shields.io/github/v/tag/kvan7/exiled-exchange-2?style=plastic&label=latest%20version)](https://github.com/Kvan7/Exiled-Exchange-2/releases/latest)
[![GitHub commits since latest release (branch)](https://img.shields.io/github/commits-since/kvan7/exiled-exchange-2/latest/dev?style=plastic)](https://github.com/Kvan7/Exiled-Exchange-2/commits/dev/)
[![Translation status](https://translate.codeberg.org/widget/exiled-exchange-2/svg-badge.svg)](https://translate.codeberg.org/engage/exiled-exchange-2/)

> **Unofficial fork** of [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) that adds in-game help for Expedition and Ritual. Please do not report problems of this fork to the original project.
>
> - **F6, Expedition:** prices of the "Runeshape Combinations" rewards, the runes in a gold frame, and the runes already taken.
> - **F6, Atlas:** what each logbook rumour of the "Uncharted Waters" panel stands for.
> - **F7, Ritual:** colored frames around the valuable uniques and omens.
>
> See [Sources of this fork](#sources-of-this-fork) for all projects and sites behind it. The rest of this page comes from the original project.

Path of Exile 2 overlay program for price checking items, among many other loved features.

Fork of [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade).

The ONLY official download sites are <https://kvan7.github.io/Exiled-Exchange-2/download> or <https://github.com/Kvan7/Exiled-Exchange-2/releases>, any other locations are not official and may be malicious.

## Moving from POE1/Awakened PoE Trade

1. Download latest release from [releases](https://github.com/Kvan7/exiled-exchange-2/releases)
2. Run installer
3. Run Exiled Exchange 2
4. Launch PoE2 to generate correct files
5. Quit PoE2 and EE2 after seeing the banner popup that EE2 loaded
6. Copy `apt-data` from `%APPDATA%\awakened-poe-trade` to `%APPDATA%\exiled-exchange-2` to copy your previous settings
  - Resulting directory structure should look like this:
  - `%APPDATA%\exiled-exchange-2\apt-data\`
    - `config.json`
7. Edit `config.json` and change the value of "windowTitle": "Path of Exile" to instead be "Path of Exile 2", otherwise it will open only for poe1
8. Start Exiled Exchange 2 and PoE2

## FAQ

<https://kvan7.github.io/Exiled-Exchange-2/faq>

## Tool showcase

| Gem                                                | Rare                                                 | Unique                                                   | Currency                                                     |
| -------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| ![Gem Check](./docs/reference-images/GemCheck.png) | ![Rare Check](./docs/reference-images/RareCheck.png) | ![Unique Check](./docs/reference-images/UniqueCheck.png) | ![Currency Check](./docs/reference-images/CurrencyCheck.png) |

### Development

See [DEVELOPING.md](./DEVELOPING.md)

### Acknowledgments

- [awakened-poe-trade](https://github.com/SnosMe/awakened-poe-trade)
- [libuiohook](https://github.com/kwhat/libuiohook)
- [RePoE](https://github.com/brather1ng/RePoE)
- [poeprices.info](https://www.poeprices.info/)
- [poe.ninja](https://poe.ninja/)

### Sources of this fork

Reused, with its license:

- [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) by Kvan7 (MIT), itself a fork of [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade) by SnosMe (MIT): the whole app
- [Exiled-Exchange-2-Expedition-Checker](https://github.com/Endre-Tonnessen/Exiled-Exchange-2-Expedition-Checker) by Endre-Tonnessen (MIT): the table of Runeshape recipes and the texts of the runes
- [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0): reads the text on the screen

Ideas only, no code copied:

- [Kalandra](https://github.com/davidcristian/Kalandra) by davidcristian: one key press reads the Expedition or Ritual window
- [poe2pricer](https://github.com/saxe78/poe2pricer) by saxe78: how the Expedition list and the rumour panel behave
- [RuneshapePriceChecker](https://github.com/Barragek0/RuneshapePriceChecker) by Barragek0: prices next to the Runeshape rewards

Prices:

- [poe.ninja](https://poe.ninja/)
- [poe2scout](https://poe2scout.com/)

Game data and ratings:

- [poe2db](https://poe2db.tw/): [Runeshape Combinations](https://poe2db.tw/Runeshape_Combinations), [Island Rumours](https://poe2db.tw/us/Island_Rumours), and what the bosses drop
- Fubgun's Expedition guide: the default ratings of the runes, and part of those of the rumours
- Guides compared for the ratings of the rumours: [Conquest Capped](https://conquestcapped.com/guides/path-of-exile-2/expedition-tier-list/), [allthings.how](https://allthings.how/path-of-exile-2-island-rumours/), buildexile.ru, raidrelay.com and cfnboost.com

This fork is not affiliated with these projects and sites, nor with Grinding Gear Games.

![graph](https://i.imgur.com/MATqhv7.png)
