import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {artworks} from '../david-lee-studio/dist/data.js';

// One-time import from the trusted, local legacy checkout. Builds do not need it.
const legacyPath = process.argv[2];
if (!legacyPath) throw new Error('Pass the path to the legacy index.html');
const legacy = await readFile(legacyPath, 'utf8');
const text = legacy.match(/var translations = (\{[\s\S]*?\n\s*\});\s*var artworkTranslations = (\{[\s\S]*?\n\s*\});\s*function getTranslation/);
if (!text) throw new Error('Legacy translations were not found');
const [ui, translations] = text.slice(1).map(literal =>
  runInNewContext('(' + literal + ')', Object.create(null), {timeout: 1000}));
for (const language of Object.keys(ui)) {
  delete ui[language].art;
  for (const artwork of artworks) {
    if (!translations[language]?.[artwork.id]?.description) throw new Error(`${language}: ${artwork.id}`);
  }
}

const slugs = [
  'under-the-blue-umbrella', 'the-breath-of-jazz', 'the-violinost', 'saxophonist', 'double-bassist',
  'bordeaux-elegy', 'at-the-bar', 'two-graces', 'dream-of-nietzsche', 'rendezvous-by-the-eiffel-tower',
  'blue-cat', 'harmony', 'once-upon-a-time-in-paris', 'the-look', 'between-laughter',
  'dreamer', 'melody', 'coffee-break', 'french-motif', 'federico-fellini', 'love-story',
  'the-eternal-blues', 'three-girlfriends', 'walking', 'muse',
];
const dimensions = file => {
  const info = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], {encoding: 'utf8'});
  return ['Width', 'Height'].map(axis => {
    const size = Number(info.match(new RegExp(`pixel${axis}: (\\d+)`))?.[1]);
    if (!size) throw new Error(`Invalid image dimensions: ${file}`);
    return size;
  });
};
const file = url => new URL('../david-lee-studio/dist' + url, import.meta.url).pathname;
const small = new URL('../content/previews/', import.meta.url);
await mkdir(small, {recursive: true});
const legacyRoot = path.dirname(path.resolve(legacyPath));
const legacyAssets = new URL('../content/legacy/', import.meta.url);
await mkdir(legacyAssets, {recursive: true});
await copyFile(path.join(legacyRoot, 'img/logo1.svg'), new URL('logo1.svg', legacyAssets));
await copyFile(path.join(legacyRoot, 'google2aa1bfaf2965fa05.html'), new URL('google2aa1bfaf2965fa05.html', legacyAssets));
const items = artworks.map((artwork, index) => {
  const thumb = file(artwork.thumbnail);
  const [width, height] = dimensions(file(artwork.image));
  const [thumbnailWidth, thumbnailHeight] = dimensions(thumb);
  const previewFile = new URL(artwork.id + '-320.jpg', small).pathname;
  execFileSync('sips', ['-z', String(Math.round(thumbnailHeight * 320 / thumbnailWidth)), '320',
    '-s', 'format', 'jpeg', '-s', 'formatOptions', '78', thumb, '--out', previewFile]);
  return {
    id: artwork.id, slug: slugs[index], category: artwork.category, image: artwork.image,
    thumbnail: artwork.thumbnail, legacy: new URL(artwork.source).pathname,
    width, height, thumbnailWidth, thumbnailHeight,
  };
});
const content = {items, ui, translations};
await writeFile(new URL('../content/catalog.mjs', import.meta.url), 'export default ' + JSON.stringify(content, null, 2) + ';\n');
