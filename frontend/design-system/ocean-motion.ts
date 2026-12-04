const surfaceSelector = ".ocean-glass, [data-ocean-light]";
const buttonSelector = "[data-ocean-magnetic], .ocean-button";
const staggerSelector = "[data-ocean-stagger]";
const root = () => document.documentElement;

function motionTiming() {
  const style = getComputedStyle(root());
  const token = (name: string) => style.getPropertyValue(`--ocean-${name}`).trim();
  const duration = (name: string) => parseFloat(token(name));
  const settings = (name: string, easing = "ease") => ({ duration: duration(`${name}-duration`), easing: token(easing) });
  return {
    page: settings("page"), shared: settings("shared", "shared-ease"), ripple: settings("ripple", "ripple-ease"),
    stagger: settings("stagger"), step: duration("stagger-step"), micro: duration("micro"),
  };
}

let timing: ReturnType<typeof motionTiming>;

function enabled() {
  return root().dataset.oceanMotion === "active" && typeof Element.prototype.animate === "function";
}

function localPoint(element: HTMLElement, x: number, y: number) {
  const rect = element.getBoundingClientRect();
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return {
    x: clamp((x - rect.left) / Math.max(1, rect.width)),
    y: clamp((y - rect.top) / Math.max(1, rect.height)),
  };
}

const activeEffects = new Set<Animation>();

function animate(element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, finish?: () => void) {
  const animation = element.animate(frames, options);
  activeEffects.add(animation);
  const done = () => {
    activeEffects.delete(animation);
    finish?.();
  };
  void animation.finished.then(done, done);
  return animation;
}

export function installOceanMotion() {
  timing = motionTiming();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const slow = matchMedia("(update: slow)");
  const fine = matchMedia("(pointer: fine)");
  let motionFrame = 0;
  let layoutFrame = 0;
  let pending: PointerEvent | undefined;
  let surface: HTMLElement | null = null;
  let button: HTMLElement | null = null;
  const stagger = new Set<HTMLElement>();
  const navigations = new Set<HTMLElement>();
  const navSizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(scheduleLayout);

  function clearFocus(target: HTMLElement | null) {
    target?.removeAttribute("data-ocean-lit");
    for (const key of ["light-x", "light-y", "pull-x", "pull-y"]) target?.style.removeProperty(`--ocean-${key}`);
  }

  function reset() {
    cancelAnimationFrame(motionFrame);
    motionFrame = 0;
    pending = undefined;
    clearFocus(surface);
    clearFocus(button);
    surface = button = null;
    root().style.removeProperty("--ocean-parallax-x");
    root().style.removeProperty("--ocean-parallax-y");
  }

  function sync() {
    root().dataset.oceanMotion = reduced.matches || slow.matches ? "reduced" : document.hidden ? "paused" : "active";
    reset();
    if (!enabled()) for (const effect of activeEffects) effect.cancel();
  }

  function drawPointer() {
    motionFrame = 0;
    const event = pending;
    if (!event || !(event.target instanceof Element) || !event.target.isConnected) return;
    const { clientX, clientY } = event;
    const nextSurface = event.target.closest<HTMLElement>(surfaceSelector);
    const target = event.target.closest<HTMLElement>(buttonSelector);
    const nextButton = target && !target.matches(":disabled, [aria-disabled=true]") ? target : null;
    const surfacePoint = nextSurface ? localPoint(nextSurface, clientX, clientY) : null;
    const buttonPoint = nextButton ? localPoint(nextButton, clientX, clientY) : null;

    if (surface !== nextSurface) clearFocus(surface);
    if (button !== nextButton) clearFocus(button);
    surface = nextSurface;
    button = nextButton;

    root().style.setProperty("--ocean-parallax-x", `${(clientX / innerWidth - 0.5) * 16}px`);
    root().style.setProperty("--ocean-parallax-y", `${(clientY / innerHeight - 0.5) * 10}px`);
    for (const [element, point] of [[surface, surfacePoint], [button, buttonPoint]] as const) {
      if (!element || !point) continue;
      element.dataset.oceanLit = "";
      element.style.setProperty("--ocean-light-x", `${point.x * 100}%`);
      element.style.setProperty("--ocean-light-y", `${point.y * 100}%`);
    }
    if (button && buttonPoint && button.matches("[data-ocean-magnetic], .ocean-button--primary")) {
      button.style.setProperty("--ocean-pull-x", `${(buttonPoint.x - 0.5) * 8}px`);
      button.style.setProperty("--ocean-pull-y", `${(buttonPoint.y - 0.5) * 8}px`);
    }
  }

  function onPointer(event: PointerEvent) {
    if (!enabled() || !fine.matches || event.pointerType !== "mouse") return;
    pending = event;
    if (!motionFrame) motionFrame = requestAnimationFrame(drawPointer);
  }

  function ripple(event: MouseEvent) {
    if (!enabled() || !(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLButtonElement>(`${buttonSelector}, [data-ocean-ripple]`);
    if (!target || target.matches(":disabled, [aria-disabled=true]")) return;
    const rect = target.getBoundingClientRect();
    const wave = document.createElement("span");
    wave.className = "ocean-ripple";
    wave.setAttribute("aria-hidden", "true");
    wave.style.left = `${event.detail ? event.clientX - rect.left : rect.width / 2}px`;
    wave.style.top = `${event.detail ? event.clientY - rect.top : rect.height / 2}px`;
    wave.style.width = wave.style.height = `${Math.min(220, Math.max(rect.width, rect.height) * 1.65)}px`;
    const previous = target.querySelector(".ocean-ripple");
    previous?.getAnimations().forEach(effect => effect.cancel());
    previous?.remove();
    target.append(wave);
    animate(wave, [{ scale: .08, opacity: .82 }, { scale: 1, opacity: 0 }], timing.ripple, () => wave.remove());
  }

  function updateLayout() {
    layoutFrame = 0;
    const current = Array.from(document.querySelectorAll<HTMLElement>("[data-ocean-nav]"));
    for (const nav of navigations) {
      if (!nav.isConnected) {
        navSizes?.unobserve(nav);
        navigations.delete(nav);
      }
    }
    const positions = current.map(nav => {
      if (!navigations.has(nav)) {
        navigations.add(nav);
        navSizes?.observe(nav);
      }
      const active = nav.querySelector<HTMLElement>("button.primary");
      return { nav, active, x: active?.offsetLeft, y: active?.offsetTop, w: active?.offsetWidth, h: active?.offsetHeight };
    });
    for (const { nav, active, x, y, w, h } of positions) {
      nav.toggleAttribute("data-ocean-nav-ready", Boolean(active));
      if (active) nav.style.setProperty("--ocean-nav-rect", `${x}px ${y}px`);
      if (active) nav.style.setProperty("--ocean-nav-width", `${w}px`);
      if (active) nav.style.setProperty("--ocean-nav-height", `${h}px`);
    }
    if (enabled()) {
      Array.from(stagger).filter(element => element.isConnected).slice(0, 6).forEach((element, index) => {
        animate(element, [{ opacity: .62, translate: "0 10px" }, { opacity: 1, translate: "0 0" }],
          { ...timing.stagger, delay: index * timing.step, fill: "backwards" });
      });
    }
    stagger.clear();
  }

  function scheduleLayout() {
    if (!layoutFrame) layoutFrame = requestAnimationFrame(updateLayout);
  }

  const observer = new MutationObserver((records) => {
    let needsLayout = false;
    for (const record of records) {
      if (record.type === "attributes" && record.target instanceof Element && record.target.closest("[data-ocean-nav]")) needsLayout = true;
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(staggerSelector) && stagger.size < 6) stagger.add(node);
        if (stagger.size < 6) for (const element of node.querySelectorAll<HTMLElement>(staggerSelector)) {
          stagger.add(element);
          if (stagger.size === 6) break;
        }
        if (node.matches("[data-ocean-nav]") || node.querySelector("[data-ocean-nav]")) needsLayout = true;
      }
    }
    if (needsLayout || stagger.size) scheduleLayout();
    if (records.some(record => record.removedNodes.length)) {
      for (const animation of activeEffects) {
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (target && !target.isConnected) animation.cancel();
      }
    }
  });

  sync();
  observer.observe(document.body, { childList: true, attributes: true, attributeFilter: ["class"], subtree: true });
  document.addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("click", ripple, { capture: true, passive: true });
  document.addEventListener("visibilitychange", sync);
  root().addEventListener("pointerleave", reset);
  window.addEventListener("blur", reset);
  window.addEventListener("resize", scheduleLayout, { passive: true });
  reduced.addEventListener("change", sync);
  slow.addEventListener("change", sync);

  return () => {
    reset();
    observer.disconnect();
    navSizes?.disconnect();
    cancelAnimationFrame(layoutFrame);
    for (const effect of activeEffects) effect.cancel();
    document.removeEventListener("pointermove", onPointer);
    document.removeEventListener("click", ripple, true);
    document.removeEventListener("visibilitychange", sync);
    root().removeEventListener("pointerleave", reset);
    window.removeEventListener("blur", reset);
    window.removeEventListener("resize", scheduleLayout);
    reduced.removeEventListener("change", sync);
    slow.removeEventListener("change", sync);
    delete root().dataset.oceanMotion;
  };
}

type Snapshot = {
  route: string;
  view: DOMRect;
  heading?: { text: string; rect: DOMRect; font: string; color: string };
  shared: Map<string, DOMRect>;
  sharedText: Map<string, DOMRect>;
};

export function captureOceanView(route: string): Snapshot | undefined {
  if (!enabled()) return;
  const view = document.querySelector<HTMLElement>("[data-ocean-viewport]");
  if (!view) return;
  const shared = new Map<string, DOMRect>();
  const sharedText = new Map<string, DOMRect>();
  for (const element of view.querySelectorAll<HTMLElement>("[data-ocean-shared]")) {
    if (element.dataset.oceanShared) shared.set(element.dataset.oceanShared, element.getBoundingClientRect());
  }
  for (const element of view.querySelectorAll<HTMLElement>("[data-ocean-shared-text]")) {
    if (element.dataset.oceanSharedText) sharedText.set(element.dataset.oceanSharedText, element.getBoundingClientRect());
  }
  const title = view.querySelector("h1");
  const font = title && getComputedStyle(title);
  const heading = title && font ? { text: title.textContent || "", rect: title.getBoundingClientRect(), font: font.font, color: font.color } : undefined;
  return { route, view: view.getBoundingClientRect(), shared, sharedText, heading };
}

function outline(start: DOMRect, end: DOMRect, shared: boolean, authExit = false) {
  if (!start.width || !start.height || !end.width || !end.height) return;
  const element = document.createElement("div");
  element.className = authExit ? "ocean-auth-exit" : shared ? "ocean-shared-outline" : "ocean-page-outline";
  element.setAttribute("aria-hidden", "true");
  Object.assign(element.style, { left: `${end.left}px`, top: `${end.top}px`, width: `${end.width}px`, height: `${end.height}px` });
  document.body.append(element);
  animate(element, [{
    transform: `translate(${start.left - end.left}px, ${start.top - end.top}px) scale(${start.width / end.width}, ${start.height / end.height})`,
    opacity: shared ? .85 : .5,
  }, { transform: "none", opacity: 0 }], shared ? timing.shared : timing.page, () => element.remove());
}

export function showOceanView(snapshot: Snapshot | undefined, route: string) {
  if (!snapshot || !enabled()) return;
  const view = document.querySelector<HTMLElement>("[data-ocean-viewport]");
  if (!view) return;
  for (const element of document.querySelectorAll<HTMLElement>(".ocean-shared-outline, .ocean-page-outline, .ocean-page-heading")) {
    for (const animation of element.getAnimations()) animation.cancel();
  }
  if (snapshot.route !== route) {
    const { x, y, width, height } = snapshot.view;
    const previous = new DOMRect(x, y, width, Math.min(height, innerHeight));
    outline(previous, previous, false);
    const auth = snapshot.route === "public" ? snapshot.shared.get("auth") : undefined;
    if (auth && route !== "public") {
      const lifted = new DOMRect(auth.x + auth.width * .015, auth.y - 15, auth.width * .97, auth.height * .97);
      outline(auth, lifted, true, true);
    }
    if (snapshot.heading) {
      const { text, rect, font, color } = snapshot.heading;
      const heading = document.createElement("div");
      heading.className = "ocean-page-heading";
      heading.setAttribute("aria-hidden", "true");
      heading.textContent = text;
      Object.assign(heading.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, font, color });
      document.body.append(heading);
      animate(heading, [{ opacity: .55, translate: "0 0" }, { opacity: 0, translate: "0 -5px" }],
        { ...timing.page, duration: timing.micro }, () => heading.remove());
    }
    for (const item of view.getAnimations()) {
      if (item.id === "ocean-page") item.cancel();
    }
    animate(view, [{ opacity: .15, translate: "0 12px" }, { opacity: 1, translate: "0 0" }], timing.page).id = "ocean-page";
  }
  for (const element of view.querySelectorAll<HTMLElement>("[data-ocean-shared]")) {
    const previous = snapshot.shared.get(element.dataset.oceanShared || "");
    if (!previous) continue;
    const next = element.getBoundingClientRect();
    if (Math.abs(previous.height - next.height) + Math.abs(previous.width - next.width) + Math.abs(previous.top - next.top) > 4) {
      outline(previous, next, true);
      const title = element.querySelector<HTMLElement>("h2:not([data-ocean-shared-text]), b");
      if (title) animate(title, [{ opacity: .45, translate: "0 8px" }, { opacity: 1, translate: "0 0" }], timing.page);
    }
  }
  for (const element of view.querySelectorAll<HTMLElement>("[data-ocean-shared-text]")) {
    const previous = snapshot.sharedText.get(element.dataset.oceanSharedText || "");
    if (!previous || previous.bottom < 0 || previous.top > innerHeight) continue;
    const next = element.getBoundingClientRect();
    if (Math.abs(previous.x - next.x) + Math.abs(previous.y - next.y) < 4) continue;
    animate(element, [
      { translate: `${previous.x - next.x}px ${previous.y - next.y}px`, opacity: .48 },
      { translate: "0 0", opacity: 1 },
    ], timing.shared);
  }
}
