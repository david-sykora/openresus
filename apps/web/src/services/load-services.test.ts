import { describe, expect, it, vi } from "vitest";

import { createTestServices } from "../device-host/services.test-support.js";
import { createServicesLoader } from "./load-services.js";

import type { BrowserServicesModule } from "./load-services.js";

describe("services loader", () => {
  const { services } = createTestServices();

  it("LB-05 fetches nothing until a route asks, and then the browser's services once", async () => {
    const created = vi.fn(() => services);
    const fetchModule = vi.fn(() =>
      Promise.resolve<BrowserServicesModule>({ createBrowserServices: created }),
    );
    const load = createServicesLoader(services, undefined, fetchModule);
    expect(fetchModule).not.toHaveBeenCalled();
    const [first, second] = await Promise.all([load(), load()]);
    await load();
    expect(first).toBe(services);
    expect(second).toBe(services);
    expect(fetchModule).toHaveBeenCalledTimes(1);
    expect(created).toHaveBeenCalledWith(services);
  });

  it("LB-01 uses the services a caller supplies and fetches nothing", async () => {
    const fetchModule = vi.fn(() => Promise.reject(new Error("not expected")));
    const load = createServicesLoader(services, services, fetchModule);
    expect(await load()).toBe(services);
    expect(fetchModule).not.toHaveBeenCalled();
  });

  it("LB-02 forgets a failed fetch, so the next call fetches the module again", async () => {
    const fetchModule = vi
      .fn<() => Promise<BrowserServicesModule>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ createBrowserServices: () => services });
    const load = createServicesLoader(services, undefined, fetchModule);
    await expect(load()).rejects.toThrow("offline");
    expect(await load()).toBe(services);
    expect(fetchModule).toHaveBeenCalledTimes(2);
  });
});
