export const homeTitle = 'Free Online PDF, Image & Text Tools | Daykit';

const guides = {
  'edit-pdf': {
    title: 'Edit & Organize PDF Pages Without Uploading | Daykit',
    detail: 'Open a PDF to rearrange, rotate, or delete pages. Use the annotation controls to add text, highlights, drawings, or images. Download a copy and review it before sending. The whiteout tool covers content visually and should never be used to redact sensitive information.',
  },
  'compress-pdf': {
    title: 'Compress PDF Files in Your Browser | Daykit',
    detail: 'Choose a PDF, set the compression quality, and compare the output size. This tool rasterizes pages, so the result may lose selectable text and interactive features. Keep the original and check small text for legibility.',
  },
  'pdf-to-images': {
    title: 'Convert PDF Pages to JPG or PNG Online | Daykit',
    detail: 'Choose JPG for compact page previews or PNG for crisp diagrams and text. Download each page image you need after conversion.',
  },
  'remove-photo-metadata': {
    title: 'Remove Photo EXIF & GPS Metadata Online | Daykit',
    detail: 'Choose a JPG, PNG, or WebP photo and download a freshly encoded copy. PNG is the default to avoid another round of lossy compression. This removes source metadata such as EXIF GPS and camera details. It cannot remove addresses or other clues visible in the picture.',
  },
  'merge-pdf': {
    title: 'Merge PDF Files Online Without Uploading | Daykit',
    detail: 'Add at least two PDFs, arrange them in the order you want, then process and download a single PDF. Review the result before sharing it, especially if the originals contain signatures or interactive forms.',
  },
  'split-pdf': {
    title: 'Extract PDF Pages Online Without Uploading | Daykit',
    detail: 'Enter the pages to keep using numbers and ranges such as 1–3, 5. Use a hyphen for ranges in the input. Daykit keeps your chosen order and saves the selection as a new PDF.',
  },
  'compress-image': {
    title: 'Compress JPG, PNG & WebP Images Online | Daykit',
    detail: 'Choose JPG or WebP and lower the quality to reduce file size. If the result is still too large, lower the width and compare again. PNG uses lossless encoding, so the quality slider does not affect it.',
  },
  'resize-image': {
    title: 'Resize Images by Pixel Width Online | Daykit',
    detail: 'Enter the target width in pixels. Daykit keeps the aspect ratio and calculates the height automatically. Choose PNG or WebP if you want to keep a transparent background.',
  },
  'word-counter': {
    title: 'Free Word, Character & Reading Time Counter | Daykit',
    detail: 'Paste your draft to see word and character counts as you type. Generate the result to see line count and an estimated reading time based on 200 words per minute.',
  },
  'json-formatter': {
    title: 'Format, Validate & Minify JSON Online | Daykit',
    detail: 'Paste JSON and select Pretty print to indent it or Minify to remove extra whitespace. If validation fails, check for trailing commas, single quotes, or missing brackets.',
  },
};

export function searchContent(tool) {
  if (!tool) return { title: homeTitle };
  return guides[tool.id] ?? { title: `${tool.name} — Free Online Tool | Daykit` };
}
