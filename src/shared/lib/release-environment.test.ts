import { describe, expect, test } from "bun:test";
import {
  resolveAppEnvironmentInfo,
  resolveUserDataSuffix,
  shouldShowAppEnvironmentBadge,
} from "./release-environment";

describe("resolveUserDataSuffix", () => {
  test("leaves the packaged production app on its existing userData", () => {
    expect(
      resolveUserDataSuffix({
        isPackaged: true,
        releaseEnvironment: undefined,
        apiUrl: undefined,
      })
    ).toBeNull();
  });

  test("separates unpackaged runs by the gateway they talk to", () => {
    expect(
      resolveUserDataSuffix({
        isPackaged: false,
        releaseEnvironment: undefined,
        apiUrl: undefined,
      })
    ).toBe("local-localhost");
    expect(
      resolveUserDataSuffix({
        isPackaged: false,
        releaseEnvironment: "local-prod",
        apiUrl: "https://api.collabute.ai",
      })
    ).toBe("local-api.collabute.ai");
  });

  test("separates packaged non-production builds", () => {
    expect(
      resolveUserDataSuffix({
        isPackaged: true,
        releaseEnvironment: "local",
        apiUrl: "http://localhost:8080",
      })
    ).toBe("local-localhost");
  });
});

describe("resolveAppEnvironmentInfo", () => {
  test("identifies a correctly configured LOCAL build", () => {
    expect(
      resolveAppEnvironmentInfo({
        releaseEnvironment: "local",
        productName: "Collabute",
        apiUrl: "http://localhost:8080",
      })
    ).toEqual({
      environment: "local",
      label: "LOCAL",
      productName: "Collabute",
      apiOrigin: "http://localhost:8080",
      isConfigurationConsistent: true,
    });
  });

  test("flags a LOCAL build pointed at production", () => {
    expect(
      resolveAppEnvironmentInfo({
        releaseEnvironment: "local",
        productName: "Collabute",
        apiUrl: "https://api.collabute.ai",
      })
    ).toMatchObject({
      environment: "local",
      label: "LOCAL",
      isConfigurationConsistent: false,
    });
  });

  test("treats an unlabelled packaged build as production", () => {
    const environment = resolveAppEnvironmentInfo({
      releaseEnvironment: undefined,
      productName: "Collabute",
      apiUrl: "https://api.collabute.ai",
    });

    expect(environment).toMatchObject({
      environment: "production",
      label: "PRODUCTION",
      isConfigurationConsistent: true,
    });
    expect(shouldShowAppEnvironmentBadge(environment)).toBe(false);
  });

  test("treats a retired dev label as production", () => {
    expect(
      resolveAppEnvironmentInfo({
        releaseEnvironment: "dev",
        productName: "Collabute",
        apiUrl: "https://api.collabute.ai",
      })
    ).toMatchObject({
      environment: "production",
      isConfigurationConsistent: true,
    });
  });

  test("shows non-production and configuration mismatch badges", () => {
    const localEnvironment = resolveAppEnvironmentInfo({
      releaseEnvironment: "local",
      productName: "Collabute",
      apiUrl: "http://localhost:8080",
    });
    const productionMismatch = resolveAppEnvironmentInfo({
      releaseEnvironment: "production",
      productName: "Collabute",
      apiUrl: "http://localhost:8080",
    });

    expect(shouldShowAppEnvironmentBadge(localEnvironment)).toBe(true);
    expect(shouldShowAppEnvironmentBadge(productionMismatch)).toBe(true);
  });
});
