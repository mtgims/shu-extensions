# Shu extensions

Extensions for Shu, the audiobook player. One catalog to find books, and four sources to play
them.

| Extension | What it does | What you need |
|---|---|---|
| [Audiobook Catalog](#audiobook-catalog) | Trending books, new releases and genres on Home, with narrator, length and series | Nothing |
| [LibriVox](#librivox) | Free public-domain recordings from the Internet Archive | Nothing |
| [MP3 Audiobooks](#mp3-audiobooks) | Books streamed as MP3s from four sites | Nothing |
| [Audiobook Torrents](#audiobook-torrents) | Torrents played by Shu itself | Shu 0.6.0 or later; a VPN is advised |
| [Audiobook Scraper](#audiobook-scraper) | Torrents played through a debrid service | A debrid account |

## Installing

In Shu, open **Addons → Add → Extension or repository** and paste this link:

```
https://raw.githubusercontent.com/mtgims/shu-extensions/main/index.json
```

Shu lists the extensions in this repository and you pick the ones you want. When a new version
lands here, a dot on the Addons tab tells you, and you choose when to update.

To install just one, paste the raw link to its file in `dist/` instead, for example
[`audiobook-catalog/dist/audiobook-catalog.js`](audiobook-catalog/dist/audiobook-catalog.js).

## Audiobook Catalog

Fills Home with what's trending, new audiobook releases and the most read books of each genre,
and lets you browse by genre and search. Book pages show the narrator, length, rating and
series, with the other books of the series.

The lists come from [Open Library](https://openlibrary.org) (what people are reading), the
audiobook details from Audible's public catalog. The catalog plays nothing itself: pressing
Play on one of its books asks your sources for versions.

**Settings**

- **Genres on Home**: which genre rows show up
- **Book language**: language of the trending and genre lists
- **Audible store**: where narrators, lengths, ratings and new releases come from

## LibriVox

Free public-domain audiobooks read by [LibriVox](https://librivox.org) volunteers, streamed from
the [Internet Archive](https://archive.org), where LibriVox keeps every recording.

Search by title or author, browse the most played and newest recordings from Home, or let it
offer versions of classics from the catalog. Chapters come with their names and lengths. Many
books have several recordings ("Version 2" and so on), each read by different people.

## MP3 Audiobooks

Books from [Golden Audiobooks](https://goldenaudiobooks.com),
[Full Length Audiobooks](https://fulllengthaudiobooks.com),
[Hot Audiobooks](https://hotaudiobooks.com) and [Book Audiobooks](https://bookaudiobooks.com),
streamed as MP3 files. No torrents, no account, no settings.

A book posted on several of these sites shows up once. Search it, browse what's new from Home,
or let it offer versions of catalog books. Mostly popular English books. Some posts don't name
the author, so those never count as a clear match.

## Audiobook Torrents

The same search as the scraper below, but Shu plays the torrents itself: no account and no
setup.

Before installing it you accept a warning. Everyone sharing a book can see your IP address, how
fast a book starts depends on how many people share it, and a VPN is strongly advised.

**Settings**

- **Download folder**, and whether to delete a book when you finish it
- **Delete books not played for** and **Space for downloads**: older books go first
- **Download and upload speed**, and whether to keep sharing while Shu is open

## Audiobook Scraper

Searches public indexers for audiobooks (and your own Jackett or Prowlarr, if you have one),
then plays them through a debrid service: Real-Debrid, AllDebrid, TorBox or Premiumize. You need
an account with one of them.

It finds versions of catalog books, and you can search it directly too. Each version says how
well it matches the book: "Same narrator", "Length matches", or what's off, like "Different
narrator", "Abridged" or "Possibly a collection". The best match comes first. Shu plays a clear
match right away and asks you to pick when none is clear.

**Settings**

- **API keys** for the debrid services you use; with more than one, Shu lets you pick per book
- **Search on**: which indexers to search
- **Audiobook language**: versions in another language count as poor matches
- **Minimum seeders**: hides results with few seeders
- **Jackett / Prowlarr**: a Torznab URL and API key, to add any indexer they support

## Development

Each extension is a small TypeScript project bundled into one file with esbuild. You need
Node 24; `npm install` brings the rest.

```sh
cd audiobook-catalog   # or audiobook-scraper
npm install
npm test               # unit tests
npm run typecheck
npm run lint           # biome
npm run build          # dist/<name>.js
```

To release a new version:

1. Bump the version in the source (`src/index.ts` for the catalog, `src/version.ts` for the
   four extensions in `audiobook-scraper`, which share one version), in `package.json` and in
   `index.json`.
2. Add a line to the extension's `CHANGELOG.md`.
3. Rebuild and commit the `dist/` file. CI checks that it matches the source.

The extension API is described in the app's `docs/EXTENSIONS.md`.

## License

[GNU General Public License v3.0](LICENSE) or any later version.
