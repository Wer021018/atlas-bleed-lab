# An odd reduction is an unknown, never a zero

Given a 2 by 2 grid of 60 px frames, try a uniform guard of five. The atlas spans 140 by 140. It halves to 70 then 35. M0, M1 and M2 have zero neighbouring weight under the box model. A third reduction would split an odd dimension. Different builders can pad, round, or rescale with different kernel phases.

Report M3 as unknown. Retain the known levels. If an earlier level already leaked, keep the risk flag and leave the overall maximum unset. An indeterminate later level cannot erase an observed problem.

Ask for the imported dimensions, generated mip dimensions, address modes and the highest sampled LOD. If a consumer samples fractional LOD 2.25 with trilinear filtering, both M2 and M3 can contribute. Checking only the floor is insufficient.

Use six guards for the 60 px case when the consumer supports that 144 px sheet. If it does not, export for the target geometry and check it again. Outside-clamp wrap, per-frame mips, anisotropic filtering, sharpening, compression and runtime repacks require their own evidence.
