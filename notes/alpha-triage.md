# Transparent fringe with zero cross-frame weight

Keep alpha constant and change only a suspected neighbouring frame to saturated magenta. Compare the same camera, UVs and forced mip. A colour change tied to that substitution is evidence of a sampling path across frames. A stable dark outline calls for other controls. Do not infer visible error just from the weight percentage.

Try a second copy in which RGB in fully transparent pixels inside the target frame is filled from nearby opaque colours. Keep the alpha mask and all neighbours identical. If only that copy changes the fringe, investigate a straight versus premultiplied alpha mismatch or filtering within the frame. Match the blend equation and texture preparation in the renderer.

A concrete pixel check is [40,180,220,0]. Its extruded copy must remain [40,180,220,0] in a byte-preserving pipeline. A display canvas can discard this RGB on readback. Atlas Bleed Lab decodes and writes raw RGBA bytes separately from its visual preview. Reopen the PNG and compare bytes, including corners and transparent interiors.

No border can repair an incorrect frame index. Force a single frame with known UVs, turn off animation and compare uncompressed and cooked output before changing several knobs at once.
