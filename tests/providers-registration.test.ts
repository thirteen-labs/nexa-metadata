import * as root from "../src/index";
import {
  providerRegistry,
  lookupWithProvider,
  registerDefaultProviders,
  type MetadataProvider,
} from "../src/providers";

const DEFAULT_IDS = ["musicbrainz", "coverart", "tmdb"];

beforeEach(() => {
  providerRegistry.unregister("test-provider");
});

describe("§28 provider registration", () => {
  test("package root exports the registration helper", () => {
    expect(typeof root.registerDefaultProviders).toBe("function");
    expect(typeof root.Metadata.lookup).toBe("function");
  });

  test("lookup throws clearly when a provider is not registered", async () => {
    await expect(lookupWithProvider("file:///a.mp3", "missing", {})).rejects.toThrow(/Provider not registered/);
  });

  test("registerDefaultProviders registers the known providers once", () => {
    registerDefaultProviders();
    expect(providerRegistry.list().map((p) => p.id)).toEqual(expect.arrayContaining(DEFAULT_IDS));

    const count = providerRegistry.list().length;
    registerDefaultProviders();
    expect(providerRegistry.list()).toHaveLength(count);
  });

  test("custom providers can be registered and looked up", async () => {
    const provider: MetadataProvider = {
      id: "test-provider",
      async lookup() {
        return { provider: "test-provider", data: { ok: true }, confidence: 1 };
      },
    };
    providerRegistry.register(provider);
    const result = await lookupWithProvider("file:///a.mp3", "test-provider", {});
    expect(result).toMatchObject({ provider: "test-provider", confidence: 1 });
  });
});
