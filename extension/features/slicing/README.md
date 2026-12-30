# Slicing

The exact filament of your models' 3MFs, counted by the slicer installed on the computer: **Slice for exact numbers** on a
model's Files & numbers tab, **Slice (n)** on the Models page (the 3MFs that changed since they were last sliced). Windows only.

```
slicers.js     pure: which slicer a project goes to, another slicer's settings for PrusaSlicer, what a run said read into
               grams and errors, the .bat's text
slicing.js     a run: the script saved and opened, copies handed over, results written into the models; `sl`: its progress
script.js      the script on its way to Windows: saved for a run, or kept in the Graal folder; exchange.js: the files both sides
               tell each other things with; progress.js: `sl`
slice.bat      the script: finds the slicers, starts them, leaves what they said. Plain batch, short enough to read: no PowerShell
tick.js        a worker's clock (a hidden tab's own timers slow down to one a minute)
components/    sliceDialog (what it will do, before it starts), sliceButton (Slice, progress, stop), sliceErrors (what couldn't be sliced, Copy)
```

- **A part of Graal** (Settings › Features, under My models; off at first): off, its buttons, settings (presets' too), Log entries go
  and filament is the estimate. `follow.js` changes the figures over when it's turned (and when Graal opens, if they don't match):
  models/analysis.js keeps them both ways (`files.analysis`: `sliced`, `other`), good while the 3MFs are the same, else the files
  are read. `files.sliced` stays, so turned on again it's as if it never was off.
- **How it starts**: an extension can't run a program, but it can save a file and open it: `graal-slice.bat` (slice.bat with a
  few `set` lines above) goes to Downloads and is opened with `chrome.downloads.open`, which needs a fresh click: when
  that's too old, the button becomes **Start the slicer**. The file is removed when the run ends.
- **Kept in the Graal folder** (settings.json `sliceKeep`, off at first): Chrome only opens files it saved itself, so the first run
  asks where to save it (you pick the Graal folder; checked. An
  extension can't choose where that window opens, so the path is copied to paste, once a run has found it) and its download's id stays in chrome.storage `slicingScript`: opened
  again by it, after restarts too. Before each run its text is compared with this Graal's; a different one is written anew in
  place. Its download gone from Chrome's list, or the file from the folder: saved again. It has no run id and takes the one
  run in `slicing/`. Chrome's own "Allow Graal to open…" stays each time.
- **Keep the script plain**: antivirus programs distrust scripts that hide their window, unpack or build code, change the
  execution policy or wrap PowerShell, and so should users. It takes nothing to run from Graal's files: a request is an empty
  file whose name has a number, one of three slicers, a plate and a bed size, or `presets.go`. Anything it can leave to Graal, it does.
- **Asked first** (sliceDialog): a script starting on your computer is explained, with its code to read, until **Slice and
  don't ask again** (settings.json `sliceAsk`; Settings › Materials turns it on again).
- **Where they meet**: `slicing/<job>/` in the Graal folder, there only during a run. Chrome doesn't tell where the folder is, so
  the script looks for the one with it; where it was is kept in chrome.storage `slicingFolder` for
  the next time. Graal puts `<n>.3mf` (a copy; `<n>.ini` for PrusaSlicer) and asks with `<n>.<slicer>.<plate>.<bed>.go`; the
  script answers with `<n>.<plate>.sliced.3mf`, `.result.json`, `.grams.txt`, `.log.txt` and, last, `.exit.txt`. `ready.txt`: the
  slicers found; `alive.txt` / `here`: each side is still there; `end`: Graal is done; `closed.txt`: the script is.
- **Cut off**: Graal closed: the slicers running finish, nobody takes their results, and the script ends once it notices (its
  folder is gone when Graal opens again, or five minutes without a word). The window closed: Graal says so after half a minute.
  Either way, models already done keep their grams and the rest is offered again. The next time Graal's models open, or the
  next run, removes what was left. One run at a time over all tabs (lock `mg-slicing`).
- **Also reads presets** (features/presets): `presets.go` has the script copy the slicers' preset files into `presets/`, `presets.txt` says
  it's done. `withScript` starts the script for either.
- **Your files are only read**: copies are sliced, in a temporary folder the script removes.
- **Which slicer**: the one that saved the 3MF (threemf.js `savedBy`) when it's installed, else the preferred one (Settings ›
  Materials), else any. PrusaSlicer's own projects only go to PrusaSlicer. On Bambu Studio's / OrcaSlicer's, PrusaSlicer gets the
  main settings and one bed that holds all the plates; its total is 3–5 % off and not by filament, so it stays an estimate (`~`).
  Bambu Studio and OrcaSlicer agree within 1 %. OrcaSlicer 2.3 and older stop on projects of today's Bambu Studio.
- **How many at once**: a sixth of the processor's threads, 1 to 4, at low priority; another starts only while 3.5 GB of
  memory is free and the processor is under 80 % (chrome.system.memory / cpu). Without those permissions (Graal not
  loaded again since an update asked for them) half as many. Stop finishes the ones running.
- **A plate that can't be sliced** (empty, something over the bed's edge) stops the whole file, so then each plate is sliced
  on its own; the ones that can't count with the estimate. Plates aren't put on one big bed: changes of filament on
  different plates would share layers, and things parked off the bed would count.
- **Kept on the model**: `files.sliced[<3mf>] = { sig, at, slicer, grams (by slot) | total, missing (plates), errors, log }`.
  It counts while the file is the same (`sig`: size and date). A file with errors isn't tried again from the Models page
  until it changes; its own page can. "Last modified" stays.
