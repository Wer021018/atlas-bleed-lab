# Repair a tight flipbook with edge extrusion

Start with an unpadded PNG of equally sized frames. Check the grid before copying. A 120 by 120 source split into two columns and two rows yields four 60 by 60 rectangles. Reject fractions of a texel. Running extrusion twice treats the first margin as content.

Set the largest mip L the consumer may sample. The footprint spans S = 2^L base texels. For each axis with internal seams, choose a margin of ceil(S/2 - inset), where inset is 0.5 at pixel centres or 0 at frame edges. Use no required margin for a single cell on a clamped axis. Round content plus both margins up to a multiple of S. Split spare texels evenly and put the odd one on the right or bottom. This is a sufficient aligned layout. A less constrained search can yield other solutions.

Copy the nearest interior texel into each margin and corner, including all four channels. Generate a fresh UV record for every frame. For the 60 px example at L=3 the output is 144 by 144. Frame 1 begins at (78,6). Its first centre has coordinates (78.5/144,6.5/144).

Re-audit the encoded export with its new geometry. If a target cannot accept the size, compare power-of-two export or a smaller mip cap. Do not resize the finished sheet behind the UV table.
