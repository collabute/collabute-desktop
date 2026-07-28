import { describe, expect, test } from "bun:test";
import { resolveAppEnvironmentInfo } from "./release-environment";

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
    expect(
      resolveAppEnvironmentInfo({
        releaseEnvironment: undefined,
        productName: "Collabute",
        apiUrl: "https://api.collabute.ai",
      })
    ).toMatchObject({
      environment: "production",
      label: "PRODUCTION",
      isConfigurationConsistent: true,
    });
  });
});
