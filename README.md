# Atlas Bleed Lab

**Why can a four-pixel border look fine up close and pick up the next sprite at a distance?** Open [index.html](index.html) locally and select M3. The orange square shows the sampling footprint. Change the guard from 4 to 6 and compare the result. The tool runs offline in a modern browser, in English or 中文. No upload or build step.

![An offline sprite atlas inspection with the M3 footprint highlighted](proof/lab.png)

## Reproduce the result

The demo uses four 60 × 60 frames. The trial copies four texels past each edge. One cell spans 68 px, so the M3 block [64, 72) straddles the seam. At (63.5, 63.5), the other frame contributes 7/32 per axis. The corner receives **1 − (25/32)² = 399/1024** of its filter weight from other frames. With six copied texels the pitch is 72 px and the bound is zero through M3. Five yields an uneven reduction and an unknown M3.

These are geometric weights. Visible differences depend on content, colour space, compression, blending and the actual sampling path. In a [clean UE 5.6.1 import](proof/ue-import.json) the 144 px export had mip generation off and both axes wrapped. See [engine checks and controls](qa/README.md) before applying a fix.

## A portable Knolo example

Six [field notes](notes) are packed into one [Apache-2.0 skills image](proof/pack/skills.v5). The pinned reader replays a search, fetches its top result and compares the returned body with the corresponding note. A separate pixel reducer tests two competing readings of that same receipt. One is deliberately false.

With Node 22 or newer and npm, run from the repository root.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run pack:verify
npm run pack:replay
```

Only installation needs the registry. The verification command rechecks the committed [redacted bundle](proof/pack/mip.receipt.json), [verify output](proof/pack/verify.json), [citation](proof/pack/cite.json) and [independent measurement](proof/pack/measurement.json). Replay also builds the image from six allowlisted files, compares every byte, launches the real Knolo MCP stdio server and checks [six distinct queries](proof/pack/queries.json). Each replay uses a private scratch directory, with an empty home and no default memory or transcript roots. `npm run pack:build` produces a separate example under `.scratch/`.

| [Pin](proof/pack/pin.json) | Value |
| --- | --- |
| SHA-256 | `42e08b8da94839385c1e7d83e150daa71848fce16ffe75710c0810b47e4453c5` |
| stateRoot | `sha256-84a6ad8438a57928b089a5c4ad442382777543dda6f2030b3856da88ce08add9` |

The receipt covers **one search** for `four guard pixels still bleed third mip`. It checks integrity and policy replay. It cannot establish how a GPU filtered a particular texture. See [reader setup and evidence boundaries](replay/README.md).

## Use your own sheet

Start with an unpadded equal grid. Choose the last mip the renderer can sample and a trial guard in base pixels per side. The two downloads always describe the **aligned export**. Use the new UVs when exchanging the texture. The tool preserves the source RGBA bytes, including RGB under fully transparent pixels.

The same calculator and PNG writer run from the command line without packages. The example below uses two columns, two rows, mip levels 0 through 3 and a four-pixel trial guard.

```sh
node bin/atlas.cjs source.png 2 2 3 4
node bin/atlas.cjs source.png 2 2 3 4 --out repaired
```

- A check returns 0 for clear, 1 for risk, 2 for invalid input or I/O failure, and 3 for an unresolved bound without an earlier known risk. With `--out`, success writes a PNG and JSON pair and exits 0. Existing files are refused.
- `--edges` includes the full frame edges. The default samples the centres of the outermost base texels. `--pot` rounds aligned pitches up to powers of two, requiring power-of-two row and column counts.
- `frames[i].rect` is [x, y, width, height] in output pixels. `frames[i].uv` is [u0, v0, u1, v1]. Origin is top left, indexing starts at zero and proceeds row by row.
- Use a static non-interlaced 8-bit PNG without an ICC profile, up to 80 MiB. Maximum 128 rows or columns, 4,096 frames, 8,192 pixels on a side and 16,777,216 total pixels for input and output. The tool does not rotate by EXIF or act as an image metadata archive.

The model assumes a whole-sheet 2×2 box pyramid and bilinear clamp. Odd reductions are marked unknown. It does not predict arbitrary downscalers, compressed blocks, an engine's anisotropic kernel or sampling beyond the selected last mip. [The independent oracle](test/oracle.test.cjs) checks every half-texel lattice point on small sheets, including asymmetric padding.

## Authorship and license

Developed with OpenAI Codex, including code, notes, procedural demo artwork and verification scripts. The packaged evidence uses only the supplied public examples. [Apache License 2.0](LICENSE). The pinned packages retain their own licenses.
