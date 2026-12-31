// Throwaway state workbench (delete the whole `_states` folder when done).
// Opened with `#__states=<scene>&__state=<state>`; `__hide` hides the switcher.
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";

import { hashSnapshot, setParam, statesRequested, subscribe } from "./hash";
import { tick } from "./play";
import { approvalScene } from "./scenes/approval";
import { clipEditorScene } from "./scenes/clip-editor";
import { clipEditorAlignScene } from "./scenes/clip-editor-align";
import { clipEditorLoopScene } from "./scenes/clip-editor-loop";
import { connectionScene } from "./scenes/connection";
import { editorScene } from "./scenes/editor";
import {
  effectGenerateScene,
  effectGenerateSmallScene,
} from "./scenes/effect-generate";
import { godotClipScene } from "./scenes/godot-clip";
import { godotClipSetScene } from "./scenes/godot-clip-set";
import { godotTargetScene } from "./scenes/godot-target";
import { godotTilesetScene } from "./scenes/godot-tileset";
import { godotUiKitScene } from "./scenes/godot-ui-kit";
import { jobDetailScene } from "./scenes/job-detail";
import { jobsRailScene } from "./scenes/jobs-rail";
import { referenceSetsScene } from "./scenes/reference-sets";
import { referencesScene } from "./scenes/references";
import { sentImagesScene } from "./scenes/sent-images";
import { spriteSheetScene } from "./scenes/sprite-sheet";
import { terrainScene } from "./scenes/terrain";
import { tilesetsScene } from "./scenes/tilesets";
import { vfxScene, vfxSmallScene } from "./scenes/vfx";

import "./switcher.css";

export interface StateDef {
  id: string;
  label: string;
  group: string;
  render: () => ReactNode;
  /** Steps a person takes to reach the state, run once after mount. */
  play?: (root: HTMLElement) => Promise<void>;
  online?: boolean;
}

export interface Scene {
  id: string;
  title: string;
  width: number;
  height: number;
  states: StateDef[];
}

const scenes: Scene[] = [
  jobsRailScene,
  jobDetailScene,
  sentImagesScene,
  editorScene,
  approvalScene,
  connectionScene,
  clipEditorScene,
  clipEditorAlignScene,
  clipEditorLoopScene,
  spriteSheetScene,
  godotClipScene,
  godotClipSetScene,
  godotTilesetScene,
  godotUiKitScene,
  godotTargetScene,
  tilesetsScene,
  terrainScene,
  referencesScene,
  referenceSetsScene,
  effectGenerateScene,
  effectGenerateSmallScene,
  vfxScene,
  vfxSmallScene,
];

// The audit spec reads the state list from here.
Object.assign(window, {
  __statesScenes: scenes.map((scene) => ({
    id: scene.id,
    width: scene.width,
    height: scene.height,
    states: scene.states.map((entry) => ({ id: entry.id })),
  })),
});

function StateStage({ scene, state }: { scene: Scene; state: StateDef }) {
  const root = useRef<HTMLDivElement>(null);
  const client = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      }),
    []
  );
  useEffect(() => {
    onlineManager.setOnline(state.online ?? true);
    const element = root.current;
    let live = true;
    if (element !== null) {
      element.dataset.ready = "false";
      const run = async () => {
        // Let the first queries settle before a person would act.
        await tick(150);
        await state.play?.(element);
        await tick(250);
        if (live) {
          element.dataset.ready = "true";
        }
      };
      void run();
    }
    return () => {
      live = false;
    };
  }, [state]);
  return (
    <div
      className="state-stage"
      ref={root}
      data-scene={scene.id}
      data-state={state.id}
      style={{ width: scene.width, height: scene.height }}
    >
      <QueryClientProvider client={client}>
        {state.render()}
      </QueryClientProvider>
    </div>
  );
}

function StatesWorkbench() {
  const hash = useSyncExternalStore(subscribe, hashSnapshot);
  const params = new URLSearchParams(hash.slice(1));
  const scene =
    scenes.find((entry) => entry.id === params.get("__states")) ?? scenes[0];
  const state =
    scene.states.find((entry) => entry.id === params.get("__state")) ??
    scene.states[0];
  const hidden = params.has("__hide");
  const groups = [...new Set(scene.states.map((entry) => entry.group))];
  const list = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { target } = event;
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        (target instanceof HTMLElement &&
          (target.isContentEditable ||
            ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)))
      ) {
        return;
      }
      const index = scene.states.indexOf(state);
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        const next = scene.states[(index + 1) % scene.states.length];
        setParam("__state", next.id);
        event.preventDefault();
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        const next =
          scene.states[(index - 1 + scene.states.length) % scene.states.length];
        setParam("__state", next.id);
        event.preventDefault();
      } else if (event.key === "h" || event.key === "H") {
        setParam("__hide", hidden ? null : "");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [scene, state, hidden]);

  useEffect(() => {
    list.current
      ?.querySelector(`button[data-state="${CSS.escape(state.id)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [state.id]);

  const breakpoint = 232 + scene.width;
  return (
    <div className="state-page" data-hidden={hidden || undefined}>
      <style>{`@container state-page (min-width: ${breakpoint}px) {
  .state-layout { display: grid; grid-template-columns: 208px ${scene.width}px; justify-content: center; gap: 24px; align-items: start; max-width: none; }
  .state-switcher { display: flex; position: sticky; top: 24px; }
  .state-switcher-select { display: none; }
}`}</style>
      <div className="state-layout" style={{ maxWidth: scene.width }}>
        <nav
          className="state-switcher"
          aria-label={`${scene.title} states`}
          ref={list}
          hidden={hidden}
        >
          {groups.map((group) => {
            const headingId = `states-${scene.id}-${group}`.replaceAll(
              /\W+/gu,
              "-"
            );
            return (
              <div
                key={group}
                className="state-switcher-group"
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A fieldset changes the switcher's grid sizing.
                role="group"
                aria-labelledby={headingId}
              >
                <span className="state-switcher-heading" id={headingId}>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    width="12"
                    height="12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 3v4a3 3 0 0 0 3 3h7" />
                    <path d="m10 7 3 3-3 3" />
                  </svg>
                  {group}
                </span>
                {scene.states
                  .filter((entry) => entry.group === group)
                  .map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      data-state={entry.id}
                      aria-pressed={entry === state}
                      onClick={() => {
                        setParam("__state", entry.id);
                      }}
                    >
                      {entry.label}
                    </button>
                  ))}
              </div>
            );
          })}
        </nav>
        <div className="state-switcher-select" hidden={hidden}>
          <select
            aria-label="State"
            value={state.id}
            onChange={(event) => {
              setParam("__state", event.target.value);
            }}
          >
            {groups.map((group) => (
              <optgroup key={group} label={group}>
                {scene.states
                  .filter((entry) => entry.group === group)
                  .map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            width="12"
            height="12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        </div>
        <Fragment key={`${scene.id}/${state.id}`}>
          <StateStage scene={scene} state={state} />
        </Fragment>
      </div>
    </div>
  );
}

export function StatesGate({ app }: { app: ReactNode }): ReactNode {
  const on = useSyncExternalStore(subscribe, statesRequested);
  return on ? <StatesWorkbench /> : app;
}
