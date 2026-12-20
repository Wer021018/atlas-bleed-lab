# Four guard pixels still bleed at the third mip

**Verdict.** On a 2 by 2 sheet of 60 px square frames, four copied texels on each side leave 38.96484375% neighbouring weight at the worst M3 corner. The first three levels M0 to M2 are clean. This is a bound on source identity. Matching colours can conceal the leak.

**Reproduce.** Open the default sheet in Atlas Bleed Lab. Keep centre endpoints and select M3. Each cell spans 68 texels on a 136 px atlas. At (63.5, 63.5) in frame zero, the second horizontal box [64, 72) reaches across the cell boundary at 68. Its linear tap has weight 7/16. Half that box is foreign, so the per-axis contribution is 7/32. Multiplying the two owned fractions gives (25/32)². Subtract from one for 399/1024. Adding the axis errors would count the diagonal twice.

**Change one thing.** Keep the four guards but use 64 px frames. The pitch is now 72, divisible by the M3 footprint of eight. The same guard works. For the original 60 px artwork, extrude six pixels per side instead, giving the same pitch without resampling. Use the new frame coordinates.

**Scope.** Whole-sheet box reduction by two, bilinear clamp, a rectangular grid and no LOD beyond three. A different mip filter or wrap mode calls for a new measurement.
