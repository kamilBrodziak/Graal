# Presets: your 3MFs with your slicer's presets as they are now

A 3MF keeps the settings it was saved with. Change a preset in the slicer, and every older 3MF still has the old values: the
slicer opens it as "changed", and its filament is counted with them. **Update presets** on the Models page puts today's
presets into your models' 3MFs, after showing what that changes in each.

```
library.js       pure: the slicers' presets as whole settings (a preset only says what it changes of the one it's made from)
project.js       pure: what's different in a project from its presets, the project with changes in; PrusaSlicer's too
presets-data.js  the flow: reading, the preview, the update, its copies, the summary, Restore; `pr`: what the components share
backups.js       Remove backups… (Settings): every copy in the models' graal-backup/, after asking
components/      presetButton (Models page), presetDialog (the preview), presetChanges (a 3MF's settings, before and after),
                 presetPick (the printer and print settings for all), presetMap (another filament in one's place), presetSummary (what it did), presetSettings (Settings › Materials)
```

- **Reading**: Chrome lets no extension open `%APPDATA%`, so slicing's script (features/slicing, `presets.go`) copies the preset files
  into the run's folder for a moment: `BambuStudio` / `OrcaSlicer` `user` and `system` (machine, process, filament), `PrusaSlicer` print,
  filament, printer, vendor. Never the slicers' .conf (your account is there); print hosts and their keys in a printer preset
  are left out of everything (library.js `isSetting`).
- **Which preset**: the printer and print settings picked for all your 3MFs (settings.json `presetAll`: `bambu/printer`, `bambu/process`),
  else the ones each 3MF names; its filaments, unless you picked another in one's place (`presetMap`: `bambu/filament/<name>` ->
  name): never one for all, as a 3MF can mix materials, and colours stay.
  Offered: what's made for the printer picked (`compatible_printers`), else for the printers of the 3MFs with that filament. One
  that isn't in the slicer leaves the file's settings as they are. Bambu Studio's / OrcaSlicer's projects take the presets of the
  slicer you prefer, else of the one that saved them.
- **What changes** (project.js): printer, print settings and each filament. Objects, plates, painting, colours and what's set
  per object stay. Lists per nozzle ("Direct Drive High Flow"…) go by the nozzle's name; `nil` in a preset: as in the one it's made
  from; in a filament also "as the printer has it". Another printer needs the same bed size and nozzle, and
  print settings made for it (`compatible_printers`: the slicer refuses the file otherwise), so pick both.
- **Settings newer than the file** are added when Bambu Studio writes them now (the ones in your newest 3MF): its own
  default for a missing one may not be the preset's, and it would open as changed. A 3MF with only those isn't listed.
- **OrcaSlicer 2.5** packs its own presets (`system/*.opc`, no types in it), so only what your presets change is known;
  how many other settings a file has its own way is said.
- **Checked with Bambu Studio 2.9**: updated copies open with their printer and print settings unchanged (no `*`
  before the preset's name) and slice. Most filaments too; some presets of your own keep a `*` though every value is the preset's.
  The same files show it before the update. Not the cause: settings missing from the file, the drying lists
  (`filament*dev*_`), the values for the other nozzle type.
- **Only what differs is written**: by the values, not the preset's name (the same preset with older values counts). A 3MF already
  as its presets, or with nothing ticked, isn't touched, copied or sliced.
- **Safe**: the 3MF is written with only its settings part replaced (models/zip.js `replaceIn`: every other byte as it was), checked,
  then put in place at once. One changed since the preview is left alone. The copy from before is in the model folder's
  `graal-backup/` (settings.json `presetBackup`, on at first; the last update's only); Restore puts it back, and asks when the file
  was changed after the update. "Last modified" stays.
- **presets.json** (config folder): `read` (when), `names` (what there is to pick), `used` (the presets your 3MFs name), `last` (the last update: each 3MF's
  changes, grams before, error).
