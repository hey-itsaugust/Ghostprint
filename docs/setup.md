# Running Ghostprint

Ghostprint uses plain HTML, CSS and JavaScript. Its browser libraries are bundled locally; no paid services or API keys are required.

With Python 3 installed, from the project directory:

```sh
python3 -m http.server 8080 --directory dist
```

Open http://localhost:8080 in your browser. A server is needed for ES modules and the PDF worker.

With Node.js installed, run the small bundled regression suite:

```sh
npm test
```

The tests cover JPEG quick/selected metadata removal and PDF structural rewrite and JavaScript removal. In separate end-to-end browser checks, six controlled source files were imported, cleaned, and downloaded in three ZIPs; independent inspection confirmed JPEG pixels/orientation, preserved PDF text/links/layout, deep-cleaned attachments and comments, permanent PNG mask pixels, cleaned PNG/WebP tags, unchanged DOCX document body and a six-entry report. These checks do not cover every file or privacy risk.

For Vercel, import this repository as a static project. The output directory is `dist`; no build command is required.

The HEIC decoder is a separate, byte-identical upstream module. See `dist/licenses.txt` for sources, build guidance and license notices.

## Format and privacy limitations

JPEG lossless cleaning preserves orientation and color profiles. HEIC, PNG and WebP export as single-frame PNGs; HEIC tags may be incomplete, and HDR/depth data can be lost. DOCX cleaning targets standard document properties only. PDF preservation removes supported metadata while retaining page content; hidden text, embedded image metadata, unsupported data and scripts may remain. Deep cleaning can remove selected attachments, comments and scripts, and flattening discards searchable text, links, forms and accessibility. Modifying signed PDFs can invalidate signatures. HEIC, unusual or encrypted PDFs and very large inputs have not been broadly verified.
