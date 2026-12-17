# Changelog

The extensions in this folder share their code and version.

## 1.8.1 - 2026-12-18

### Fixed
- An AudioBook Bay book you're listening to no longer stops when the site is down for a few
  minutes. Books opened from now on remember their torrent in their chapters and don't need
  the site to play at all
- When AudioBook Bay can't be reached, the message says so in plain words instead of showing
  the site's error page
- A book's torrent details are kept for a month instead of a day

## 1.8.0 - 2026-11-28

### New
- LibriVox: free public-domain audiobooks read by volunteers, streamed from the Internet
  Archive. Search it, browse what's popular or new, or let it offer versions of classics from
  the catalog. Chapters come with their names and lengths
- The scraper and Audiobook Torrents also search TheRARBG. If you changed "Search on" before,
  tick it there to use it
- Golden Audiobooks is now MP3 Audiobooks and also searches Full Length Audiobooks, Hot
  Audiobooks and Book Audiobooks: the same kind of site, with nearly three times as many books
  between them. A book posted on several shows up once

### Fixed
- A middle name no longer counts as a different author: "Mary Wollstonecraft Shelley" is
  the Mary Shelley of the catalog

### Changed
- Search shows the first results of every site together, without further pages
- "New on MP3 Audiobooks" mixes the newest posts of all four sites

## 1.7.0 - 2026-11-13

### New
- Golden Audiobooks: plays books from goldenaudiobooks.com, which streams them as MP3
  files, so there's no torrent, no account and no waiting for seeders. Search it, browse
  what's new, or let it offer versions of catalog books

### Fixed
- The scraper descriptions still said RuTracker; they now name Bitsearch and RuTor

## 1.6.0 - 2026-11-06

### New
- Searches Bitsearch and RuTor too. RuTor brings Russian audiobooks, which Knaben no
  longer finds on RuTracker

### Changed
- "Knaben (RuTracker)" is now just "Knaben": it only returns Pirate Bay results at the moment

## 1.5.0 - 2026-10-15

### New
- Audiobook Torrents: the same search, playing torrents in the app itself, with no account
  or setup (needs Shu 0.6.0). It asks you to accept a warning first: your IP address is
  visible to everyone sharing the book, speed depends on how many share it, and a VPN is
  strongly advised. Settings for the download folder, deleting finished books, how long
  and how much to keep, speed limits and sharing

### Changed
- Audiobook Scraper works as before; its code is now shared with Audiobook Torrents

## 1.4.1 - 2026-10-14

### Changed
- Copies installed from a computer on your network now update from GitHub, keeping your
  settings (needs Shu 0.4.1)

## 1.4.0 - 2026-10-14

### New
- Audiobook language setting: versions in your language are no longer marked as poor matches,
  and versions that say they're in another language are

### Changed
- "Translation" is now "Other language"
- The Knaben option now says what it adds for audiobooks: RuTracker. Its API no longer returns
  1337x and the other sites it used to list
- English audiobooks from RuTracker can be clear matches now; the Russian copy of the title
  they carry no longer counts against them

### Fixed
- Results from Knaben's second Pirate Bay mirror showed up twice, labeled "(proxy v2)"
- With Real-Debrid, torrents from Knaben or Jackett/Prowlarr came out as one chapter (just the
  biggest file). Opening such a book now adds it to your Real-Debrid account to read its files
- A torrent Real-Debrid or AllDebrid gave up on (dead, failed, timed out) showed as
  "downloading" forever; it's now an error, so the next version gets a try
- A torrent you deleted on Real-Debrid's site no longer fails until the app restarts; it's
  added again

## 1.3.0 - 2026-10-13

### New
- Each version says how sure the match is, so the app can play a clear match right away and
  ask which one to play when none is clear

## 1.2.0 - 2026-10-13

### New
- Each version found for a catalog book says why it matches or doesn't: "Same narrator",
  "Length matches", "Different narrator", "Too small for the whole book", "Possibly a
  collection", "Different author", "Abridged"

### Changed
- Better picks for catalog books:
  - words in a release name that aren't the title, author or narrator count against it, so
    "Dune Messiah" no longer passes for "Dune"
  - the catalog's narrator ranks first
  - a size far off the book's length ranks low (samples, single parts, hidden collections)
  - another author with the same surname, abridged readings and radio dramas rank low

## 1.1.0 - 2026-10-08

### New
- Finds versions of books from catalog extensions, so they can be played from their own page
  (title and author must match; single books rank above collections, translations and summaries)
- Translated editions ("Hindi Edition", "[Español]", Russian releases) rank below the original

### Removed
- The "Latest" and "Most seeded" rows. Home is for catalog extensions now; search still
  covers every indexer

## 1.0.0 - 2026-10-08

First release.

- Searches several public indexers, and optionally Jackett or Prowlarr
- Plays through Real-Debrid, AllDebrid, TorBox or Premiumize
- Matches files across services even when they are named differently (name, folder path, size,
  then chapter position)
