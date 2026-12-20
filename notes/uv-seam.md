# A base-level seam at a frame edge

Use frame zero and freeze animation. Draw a nearest-sampled control, then a bilinear sample at M0. A two-frame row with no margin is a useful witness. The exact shared edge blends the two neighbours equally. The last pixel centre of the left frame has no such contribution at M0. At an interior corner of a two by two sheet the corresponding full-edge foreign weight is 75 percent.

For a frame with top-left pixel (x,y), size (w,h) and final sheet (W,H), sample from ((x+0.5)/W,(y+0.5)/H) to ((x+w-0.5)/W,(y+h-0.5)/H) for the centres convention. An edge convention drops the half-texel terms. Use one convention throughout material interpolation and export. A one-texel frame has equal centre endpoints.

Clamp at the outside of a whole atlas does not clamp an internal edge. Keep the coordinates inside the intended frame, or add an extruded margin if the full extent is important. An inset shrinks the UV span. If the sprite needs its original edge coverage, test edges with padding rather than shrinking the visible image.

A successful M0 control does not certify smaller mips. Advance one level at a time and inspect the contributing boxes.
