import { Match, Switch, createSignal, lazy, onCleanup, untrack } from "solid-js";

import { useLocaleChoice } from "../i18n/locale-choice.js";
import { ServicesContext } from "../services/services-context.js";
import { useRouteTheme } from "../theme/route-theme.js";
import { useRouteEnvironment } from "./route-environment.js";
import { RouteBusy, RouteFailed } from "./RouteStatus.js";

import type { AppServices } from "../services/app-services.js";
import type { RouteThemeScope } from "../theme/route-theme.js";
import type { Component } from "solid-js";

/** The module a route loads: its page as `default`, the shape Solid's `lazy` expects. */
export interface RoutePageModule {
  readonly default: Component;
}

/** Options of {@link lazyRoute}. */
export interface LazyRouteOptions {
  /** Which theme the route shows, also while its code loads and when loading fails (LB-02). */
  readonly scope: RouteThemeScope;
  /** Loads the code of the page: a dynamic `import()` that returns the page as `default`. */
  readonly load: () => Promise<RoutePageModule>;
}

/** Props of the part of a route that loads. */
interface LoadingRouteProps {
  readonly load: LazyRouteOptions["load"];
}

/** Everything is loading. */
interface LoadingState {
  readonly kind: "loading";
}

/** Something could not be loaded. */
interface FailedState {
  readonly kind: "failed";
}

/** The page, the services and the catalogue are there. */
interface ReadyState {
  readonly kind: "ready";
  readonly services: AppServices;
}

/** Where the loading of a route stands. */
type LoadState = LoadingState | FailedState | ReadyState;

const LOADING: LoadState = { kind: "loading" };
const FAILED: LoadState = { kind: "failed" };

/**
 * Loads the code of the page, the services and the complete catalogue of the language, all at once,
 * and renders the page when everything is there. There is no `Suspense` around the page: the
 * resources the page reads itself must not bring the busy state back.
 */
const LoadingRoute: Component<LoadingRouteProps> = (props) => {
  const environment = useRouteEnvironment();
  const language = useLocaleChoice();
  // While the route is open a change of language waits for the complete catalogue of the new one.
  onCleanup(environment.catalogues.hold());
  const Page = lazy(untrack(() => props.load));
  const [state, setState] = createSignal<LoadState>(LOADING);
  const start = (): void => {
    setState(LOADING);
    void Promise.all([
      Page.preload(),
      environment.loadServices(),
      environment.catalogues.load(untrack(language.locale)),
    ]).then(
      ([, services]) => {
        setState({ kind: "ready", services });
      },
      () => {
        // The code, the services or the catalogue could not be fetched (offline, a new build replaced
        // the files): the route shows its message, and "Try again" starts the load again.
        setState(FAILED);
      },
    );
  };
  start();
  const ready = (): AppServices | undefined => {
    const current = state();
    return current.kind === "ready" ? current.services : undefined;
  };
  return (
    <Switch fallback={<RouteBusy />}>
      <Match when={state().kind === "failed"}>
        <RouteFailed onRetry={start} />
      </Match>
      <Match when={ready()} keyed>
        {(services) => (
          <ServicesContext.Provider value={services}>
            <Page />
          </ServicesContext.Provider>
        )}
      </Match>
    </Switch>
  );
};

/**
 * A route whose code loads when the route is opened (LB-01): a quiet busy state while it loads, a
 * message with "Try again" when it fails (LB-02). The services and the complete catalogue of the
 * language are loaded with it and ready before the page renders (LB-03).
 *
 * @param options - The theme of the route and how to load its page.
 */
export function lazyRoute(options: LazyRouteOptions): Component {
  return () => {
    useRouteTheme(options.scope);
    return <LoadingRoute load={options.load} />;
  };
}
