// Measured photo margins in percent: top, right, bottom, left.
// Thumbnail overrides are used where the thumbnail came from a different photo.
const margins = {
  bar: [3.9, 4.7, 3.5, 4.5],
  bassist: [5.7, 5.4, 5.1, 5.6],
  blueCat: [12.6, 7.4, 11.9, 7.5],
  blues: [5.8, 5.6, 8.4, 5.6],
  bordeaux: [3.4, 3.6, 4.4, 4.4],
  breath: [5.1, 6.4, 6.9, 5.8],
  coffee: [5.1, 4.8, 5, 5.9],
  dateInParis: [15.1, 9.1, 14.15, 6.65],
  dreamer: [8.1, 5.2, 7.9, 5.2],
  fellini: [4.6, 3.6, 5.1, 3.6],
  french: [5.6, 4.2, 4.1, 4.9],
  girlfriends: [7.2, 3.8, 11.2, 3.9],
  graces: [11.5, 10.7, 10.75, 10.8],
  harmony: [12.5, 5.8, 10, 10.8],
  laughter: [3.2, 5.8, 5.4, 5.8],
  look: [4.8, 4.5, 5.2, 4.6],
  love: [5.4, 5.6, 4.5, 4.2],
  melody: [5, 6.1, 5.7, 5.8],
  muse: [3.6, 4.5, 4.2, 4.8],
  nietzsche: [7.4, 4.4, 7.7, 4.9],
  paris: [4.1, 4.6, 4.7, 4.4],
  sax: [2.8, 5.8, 4.7, 5.9],
  umbrella: [4.7, 5.5, 7.5, 6.1],
  violinost: [13.4, 10.9, 12.5, 13.9],
  walking: [7.2, 7.5, 7.5, 6.5],
};

const thumbnailMargins = {
  graces: [3.2, 4.5, 4.5, 3.7],
  harmony: [4.1, 4.1, 8.5, 5.3],
  violinost: [3.5, 4.4, 3.5, 4.2],
};

export function artworkCrop(source) {
  const match = /^\/assets\/deliba\/([a-zA-Z]+?)(-thumb)?\.jpg$/.exec(source);
  if (!match) return null;
  const [, name, isThumbnail] = match;
  return photoBounds(name, isThumbnail);
}

export function photoBounds(name, isThumbnail) {
  const values = (isThumbnail && thumbnailMargins[name]) || margins[name];
  if (!Array.isArray(values)) return null;
  const [top, right, bottom, left] = values.map(value => value / 100);
  return {top, bottom, left, width: 1 - left - right, height: 1 - top - bottom};
}

function frameStyle(crop, ratio) {
  return [
    '--crop-ratio:' + ratio * crop.width / crop.height,
    '--crop-width:' + 100 / crop.width + '%',
    '--crop-height:' + 100 / crop.height + '%',
    '--crop-x:' + -100 * crop.left / crop.width + '%',
    '--crop-y:' + -100 * crop.top / crop.height + '%',
  ].join(';');
}

function photoStyle(art, thumbnail) {
  const crop = photoBounds(art.id, thumbnail);
  const ratio = thumbnail ? art.thumbnailWidth / art.thumbnailHeight : art.width / art.height;
  return crop ? frameStyle(crop, ratio) : '';
}

export function framedPhoto(art, thumbnail, html) {
  const style = photoStyle(art, thumbnail);
  return style ? `<span class="artwork-crop" style="${style}">${html}</span>` : html;
}

export function displayArtwork(image, source, art) {
  const crop = artworkCrop(source);
  const style = art ? photoStyle(art, source === art.thumbnail)
    : crop && frameStyle(crop, source.startsWith('/assets/deliba/umbrella') ? 1.5 : 2 / 3);
  let frame = image.parentElement;
  const hasFrame = frame.classList.contains('artwork-crop');

  if (style) {
    if (!hasFrame) {
      frame = image.ownerDocument.createElement('div');
      frame.className = 'artwork-crop';
      image.replaceWith(frame);
      frame.append(image);
    }
    frame.style.cssText = style;
  } else if (hasFrame) {
    frame.replaceWith(image);
  }

  if (source) image.src = source;
  else image.removeAttribute('src');
}
