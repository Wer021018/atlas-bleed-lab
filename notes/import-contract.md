# Unreal import settings can invalidate the predicted mip path

Inspect the imported texture before attributing a seam to mip sampling. In the bundled Unreal Engine 5.6.1 editor probe, the 120, 136 and 144 pixel square PNGs imported as TMGS_NO_MIPMAPS. The 128 and 256 pixel controls imported as TMGS_FROM_TEXTURE_GROUP. Both address axes were TA_WRAP for all five. These are observations in a fresh project. A texture group value alone does not show how many levels were built.

Check both address modes, imported size, texture group and mip generation. The calculator assumes clamp. A sampler override in the material can supersede the asset settings. Confirm actual mip levels on the cooked target before diagnosing M3. If no M3 exists, inspect base UVs, frame indexing, in-frame alpha fringes or UV transforms first.

For a two by two, 60 px grid, a power-of-two sheet of 128 leaves two texels on each side. This geometry is still at risk in the box model. Preserving the artwork, regular grid and M3 guard with a power-of-two sheet requires a 256 px export in this tool. That is 3.16 times as many base pixels as 144 square. Verify the memory cost before choosing it.

Read proof/ue-import.json and repeat the check in qa/ue_probe.py on your own scratch project. The snapshot records metadata, not render evidence.
