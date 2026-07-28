import { describe, expect, test } from "bun:test";
import {
  resolveAppEnvironmentInfo,
  shouldShowAppEnvironmentBadge,
} from "./release-environment";

describe("resolveAppEnvironmentInfo", () => {
  test("identifies a correctly configured DEV build", () => {
    expect(
      resolveAppEnvironmentInfo({
        releaseEnvironment: "dev",
        productName: "Collabute Dev",
        apiUrl: "https://collabute-gateway-dev.up.railway.app",
      })
    ).toEqual({
      environment: "dev",
      label: "DEV",
      productName: "Collabute Dev",
      apiOrigin: "https://collabute-gateway-dev.up.railway.app",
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
      apiUrl: "https://collabute-gateway-dev.up.railway.app",
    });
    const productionMismatch = resolveAppEnvironmentInfo({
      releaseEnvironment: "production",
      productName: "Collabute",
      apiUrl: "https://collabute-gateway-dev.up.railway.app",
    });

    expect(shouldShowAppEnvironmentBadge(devEnvironment)).toBe(true);
    expect(shouldShowAppEnvironmentBadge(productionMismatch)).toBe(true);
  });
});
