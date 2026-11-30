// First start (choose the config and models folders) and reconnecting after a restart.
import { h, clear, toast } from "../core/ui/dom.js";
import { state, reconnect, pickConfigFolder, pickModelsRoot } from "./state.js";
import { $view, markReady, route } from "./app.js";

/* ---------- setup ---------- */

export function renderSetup() {
  clear(
    $view,
    h(
      "div.center.card",
      h("h1", "Welcome to MyGrail"),
      h(
        "p",
        "MyGrail keeps every model as a JSON file in a folder you choose, so nothing is lost if the browser is reset or reinstalled. Pick (or create) a folder for it, for example ",
        h("code", "D:\\3dPrints\\_MyGrail"),
        ".",
      ),
      h(
        "p.muted",
        "Next, pick the folder that holds all your model folders (e.g. D:\\3dPrints), not the config folder. It's only read, and it's optional: each model can also use any folder via Browse… in its Files section.",
      ),
      h(
        "div.row",
        h(
          "button.primary",
          {
            onclick: async () => {
              try {
                await pickConfigFolder();
                if (!state.modelsRoot) await pickModelsRoot().catch(() => {});
                markReady();
                location.hash = "#/";
                route();
              } catch (e) {
                if (e.name !== "AbortError") toast(e.message, "error");
              }
            },
          },
          "Choose folders…",
        ),
      ),
    ),
  );
}

export function renderReconnect() {
  clear(
    $view,
    h(
      "div.center.card",
      h("h1", "Reconnect your folders"),
      h(
        "p",
        "Chrome asks again for access to your folders after a restart. Click below and allow access (choose ",
        h("em", "Allow on every visit"),
        " if Chrome offers it, so you won't be asked again).",
      ),
      h(
        "button.primary",
        {
          onclick: async () => {
            try {
              await reconnect();
              markReady();
              route();
            } catch (e) {
              toast(e.message, "error");
            }
          },
        },
        "Allow access",
      ),
      h("p.hint", "Moved the folder? ", h("button.link", { onclick: () => renderSetup() }, "Choose folders again")),
    ),
  );
}
