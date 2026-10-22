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
        releaseEnvironment: "dev",
        apiUrl: "https://api-dev.collabute.ai",
      })
    ).toBe("local-api-dev.collabute.ai");
  });

  test("separates packaged non-production builds", () => {
    expect(
      resolveUserDataSuffix({
        isPackaged: true,
        releaseEnvironment: "dev",
        apiUrl: "https://api-dev.collabute.ai",
      })
    ).toBe("dev-api-dev.collabute.ai");
  });
});

describe("resolveAppEnvironmentInfo", () => {
  test("identifies a correctly configured DEV build", () => {
    expect(
      resolveAppEnvironmentInfo({
        releaseEnvironment: "dev",
        productName: "Collabute Dev",
        apiUrl: "https://api-dev.collabute.ai",
      })
    ).toEqual({
      environment: "dev",
      label: "DEV",
      productName: "Collabute Dev",
      apiOrigin: "https://api-dev.collabute.ai",
      isConfigurationConsistent: true,
    });
  });

  test("flags a DEV build pointed at production", () => {
    expect(
      resolveAppEnvironmentInfo({
        releaseEnvironment: "dev",
        productName: "Collabute Dev",
        apiUrl: "https://api.collabute.ai",
      })
    ).toMatchObject({
      environment: "dev",
      label: "DEV",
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

  test("shows non-production and configuration mismatch badges", () => {
    const devEnvironment = resolveAppEnvironmentInfo({
      releaseEnvironment: "dev",
      productName: "Collabute Dev",
      apiUrl: "https://api-dev.collabute.ai",
    });
    const productionMismatch = resolveAppEnvironmentInfo({
      releaseEnvironment: "production",
      productName: "Collabute",
      apiUrl: "https://api-dev.collabute.ai",
    });

    expect(shouldShowAppEnvironmentBadge(devEnvironment)).toBe(true);
    expect(shouldShowAppEnvironmentBadge(productionMismatch)).toBe(true);
  });
});
