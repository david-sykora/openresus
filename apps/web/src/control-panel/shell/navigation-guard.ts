import { createContext, useContext } from "solid-js";

/**
 * Takes over a navigation while a view holds unsaved work. It returns true when it asked the
 * instructor and will run `proceed` itself after the answer; false when nothing is in the way.
 */
export type LeaveInterceptor = (proceed: () => void) => boolean;

/**
 * Lets the content of the frame with unsaved changes (the settings editor, the notes of the
 * debriefing) ask before the frame is left or its content is replaced (ST-05, MX-94).
 */
export interface NavigationGuard {
  /** Runs `proceed` now, or after every editor that holds unsaved work was asked and agreed to leave. */
  readonly request: (proceed: () => void) => void;
  /**
   * Adds an editor that may take over a navigation.
   *
   * @param interceptor - Asks the instructor when the editor holds unsaved work.
   * @returns The function that removes the editor again.
   */
  readonly register: (interceptor: LeaveInterceptor) => () => void;
}

/** An editor that registered with the guard; a holder per registration, so one function registered twice is removed once. */
interface Registration {
  readonly interceptor: LeaveInterceptor;
}

/** Creates the guard of one run screen. */
export function createNavigationGuard(): NavigationGuard {
  const registrations = new Set<Registration>();
  return {
    request: (proceed): void => {
      const asked = [...registrations].map((registration) => registration.interceptor);
      const step = (index: number): void => {
        const interceptor = asked.at(index);
        if (interceptor === undefined) {
          proceed();
        } else if (
          !interceptor(() => {
            step(index + 1);
          })
        ) {
          step(index + 1);
        }
      };
      step(0);
    },
    register: (interceptor): (() => void) => {
      const registration: Registration = { interceptor };
      registrations.add(registration);
      return (): void => {
        registrations.delete(registration);
      };
    },
  };
}

/** A guard that never intercepts, for a view shown outside the run screen. */
export const NO_NAVIGATION_GUARD: NavigationGuard = {
  request: (proceed): void => {
    proceed();
  },
  register: (): (() => void) => () => undefined,
};

/** The guard of the nearest run screen. */
export const NavigationGuardContext = createContext<NavigationGuard>(NO_NAVIGATION_GUARD);

/** Returns the navigation guard of the nearest run screen. */
export function useNavigationGuard(): NavigationGuard {
  return useContext(NavigationGuardContext);
}
