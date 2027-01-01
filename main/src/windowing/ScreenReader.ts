import { desktopCapturer, session } from "electron";
import { uIOhook, UiohookKey } from "uiohook-napi";
import type { ServerEvents } from "../server";
import type { Logger } from "../RemoteLogger";
import type { GameWindow } from "./GameWindow";

const PRESS_MS = 5000;

const KEY_NAMES = Object.fromEntries(
  Object.entries(UiohookKey).map(([name, code]) => [code, name]),
);

/**
 * Lets the overlay take a picture of the game window, once per key press, click
 * or turn of the mouse wheel, and tells it about input in the game while it shows
 * something on top.
 */
export class ScreenReader {
  private windowTitle = "";
  private allowedUntil = 0;
  private isWatching = false;

  constructor(
    private server: ServerEvents,
    private logger: Logger,
    private poeWindow: GameWindow,
  ) {
    session.defaultSession.setDisplayMediaRequestHandler((request, respond) => {
      const isAllowed =
        performance.now() < this.allowedUntil &&
        request.videoRequested &&
        !request.audioRequested &&
        request.frame?.top === request.frame &&
        new URL(request.securityOrigin).hostname === "localhost";
      this.allowedUntil = 0;
      if (!isAllowed) {
        this.logger.write("warn [ScreenReader] Denied an unexpected request.");
        respond({});
        return;
      }
      this.findGame()
        .then((video) => {
          respond(video ? { video } : {});
        })
        .catch((e) => {
          this.logger.write(`error [ScreenReader] ${(e as Error).message}`);
          respond({});
        });
    });

    this.server.onEventAnyClient("OVERLAY->MAIN::watch-input", (e) => {
      this.isWatching = e.enabled;
    });
    uIOhook.on("keydown", (e) => {
      if (!this.isWatching || !this.poeWindow.isActive) return;
      const key = KEY_NAMES[e.keycode] ?? "";
      // Such as the hotkey of a price check
      if (e.ctrlKey || e.altKey || /^(Ctrl|Alt|Shift|Meta)/.test(key)) return;
      // Whether the key closed what the overlay is about
      this.allowOnce();
      this.send({ type: "key", key });
    });
    uIOhook.on("wheel", () => {
      if (!this.isWatching || !this.poeWindow.isActive) return;
      // What it shows can be a list, which has other lines now
      this.allowOnce();
      this.send({ type: "wheel" });
    });
    uIOhook.on("mousedown", (e) => {
      if (!this.isWatching || !this.poeWindow.isActive) return;
      const { bounds } = this.poeWindow;
      this.allowOnce();
      this.send({
        type: "click",
        x: (e.x - bounds.x) / bounds.width,
        y: (e.y - bounds.y) / bounds.height,
        isLeft: e.button === 1,
      });
    });
  }

  updateOptions(windowTitle: string) {
    this.windowTitle = windowTitle;
  }

  /** The user did something that needs a new look at the screen. */
  allowOnce() {
    this.allowedUntil = performance.now() + PRESS_MS;
  }

  private async findGame() {
    const windows = await desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: { width: 0, height: 0 }, // takes no pictures of them
    });
    const game = windows.find(({ name }) => name === this.windowTitle);
    if (!game) {
      this.logger.write(
        `error [ScreenReader] Found no window "${this.windowTitle}".`,
      );
    }
    return game;
  }

  private send(
    payload: Extract<
      Parameters<ServerEvents["sendEventTo"]>[1],
      { name: "MAIN->OVERLAY::game-input" }
    >["payload"],
  ) {
    this.server.sendEventTo("broadcast", {
      name: "MAIN->OVERLAY::game-input",
      payload,
    });
  }
}
