# Check the importer before diagnosing a mip

The [saved result](../proof/ue-import.json) was collected with Unreal Engine 5.6.1 on Windows in an empty editor project. Five procedurally generated PNGs were loaded via automated asset import using default settings. All five were Texture2D, sRGB, default compression and TA_WRAP on both axes. The probe did not render a frame, inspect cooked mips or save imported assets.

| Texture | Square side | Guard per side | Mip setting observed | Model at M3 with clamp |
| --- | ---: | ---: | --- | ---: |
| T_Orbit | 120 | 0 | TMGS_NO_MIPMAPS | Source only |
| T_Trial | 136 | 4 | TMGS_NO_MIPMAPS | 38.96484375% |
| T_Aligned | 144 | 6 | TMGS_NO_MIPMAPS | 0% |
| T_PotTrial | 128 | 2 | TMGS_FROM_TEXTURE_GROUP | 33.984375% |
| T_PotAligned | 256 | 34 | TMGS_FROM_TEXTURE_GROUP | 0% |

Check the actual sampler, group and mip count on your target. The first three trials have no M3 to blame under the recorded default import settings. The power-of-two controls let you investigate a group-driven configuration. Changing dimensions alone cannot set clamp or bound the selected mip. At the same bytes per pixel a 256 square export uses 3.16 times the base area of 144 square.

## Recreate the import

Use a disposable empty Unreal editor project with Python Script Plugin and Editor Scripting Utilities enabled. Start with no SheetProbe directory or ue-import.json in the project root. The fixture generator and report writer refuse to overwrite prior output.

In PowerShell, adjust the three paths and run the following from the repository root.

```powershell
$editor = 'C:\UE_5.6\Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
$dir = 'C:\Scratch\Probe'
$project = Join-Path $dir 'Probe.uproject'
$script = (Resolve-Path qa\ue_probe.py).Path
node qa/ue-fixture.cjs $dir
& $editor $project -run=pythonscript "-script=$script" -unattended -nop4 -nosound -nullrhi -NoLiveCoding -NoPythonPipInstall
node qa/ue.test.cjs (Join-Path $dir 'ue-import.json')
```

The last command checks all five dimensions and the presence of import settings. Compare the settings to the saved snapshot yourself. They can change across projects, import pipelines and versions. Without the engine, run `node qa/ue.test.cjs` to check only the committed snapshot.

## Browser smoke test

With Playwright and Chromium available, run `node qa/browser.cjs`. If needed, set `ATLAS_CHROME` to your installed Chrome executable. Set `ATLAS_PREVIEWS` to an empty output folder for optional screenshots. The test denies HTTP(S) requests, reads downloaded files, compares transparent RGB, exercises both UI languages, examines invalid and unknown inputs and checks layout widths down to 320 pixels.

Both engine and browser checks are optional. The Node-only unit tests do not depend on those runtimes.
