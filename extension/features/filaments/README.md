# Filaments

The filaments you print with, and what each model or insert was printed with.

```
filaments.js        pure: your list grouped (brand › material › colour), SpoolmanDB read and searched, a 3MF's filament
                    matched to yours, the price per kg and the density of what something was printed with
filaments-data.js   SpoolmanDB downloaded, adding and removing yours
components/
  filamentList      Settings › Materials › Filament: yours, + Add filaments
  filamentField     "Printed with": on a model's Files & numbers tab and on someone else's printed insert
```

- **Yours**: settings.json `filaments`, an entry per colour: `{ id, brand, material, name, colors, density, price }`. The
  price is per kg in the main currency; without one, `filamentPerKg` counts.
- **SpoolmanDB** (https://github.com/Donkie/SpoolmanDB, MIT): one file of about 7 MB (compressed on the way), downloaded
  when the search opens and kept while the app is open; searched here, so nothing you type is sent. It has an entry for each
  spool size and thickness: a colour counts once. It has no prices.
- **Preferred brand** (`filamentBrand`): suggested before the others when several of yours are close; first in the lists and
  the search. Slicers have few brands' profiles, so the brand a 3MF names is often not the real one.
- **A model or insert**: `filaments: [{ id, from, grams, painted }]`; `from`: which of the 3MF's filaments it stands for
  (`usedKey`: brand, material, colour), none for one added by hand. An id that's gone from the list is ignored.
- **From the 3MF** (models/threemf.js `usedFilaments`), read each time the model's page opens: only what it prints with – a part
  set to the slot, or the colour painted on (`paint_color` in the meshes); a sliced one's by its grams (slice_info `used_g`:
  supports, wipe tower and flushing are in it, in Bambu Studio and Orca). A row each; nothing is put in by itself.
- **The suggestion** (`rankFor`, `suggestions`): one its profile names; else of its material with a close colour, else of the
  same hue; each of yours once. Colours are compared by lightness, hue and vividness (`compareColors`), not RGB: the
  slicer's are purer than the real ones.
- Not for other people's inserts: their 3MF says what the author used.
- Several filaments: prices and densities count by their grams; without grams, the average, leaving out the ones only
  painted on.
- **Costs**: always `perKgOf(settings, model or insert)`, never `settings.filamentPerKg` itself (Games, Sell, Sales, Inserts).
- **The estimate** of an unsliced model's weight uses the picked filament's density, else the 3MF's; picking another changes
  an estimated figure with it (`files.analysis.density`).
- **The model template**: `filamentNames` (a line) and `filaments` (a list: name, brand, material, color).
