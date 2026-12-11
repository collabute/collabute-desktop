import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { normalizePersonalEntitlement } from "@shared/lib/billing";
import { PersonalPlanCards } from "./personal-plan-cards";

describe("PersonalPlanCards", () => {
  it("renders Free, Pro and Enterprise in a 3-column grid with Custom pricing and Contact us CTA", () => {
    const personal = normalizePersonalEntitlement({
      tier: "free",
      trial: { available: true, eligibleTiers: ["pro"] },
    });

    const html = renderToStaticMarkup(
      <PersonalPlanCards
        personal={personal}
        featuredTier="pro"
        isBusy={false}
        onCheckout={() => {}}
        onPortal={() => {}}
        onContactEnterprise={() => {}}
      />
    );

    expect(html).toContain("@container");
    expect(html).toContain("@[640px]:grid-cols-3");
    expect(html).not.toContain("whitespace-nowrap");
    expect(html).toContain('aria-label="Free plan"');
    expect(html).toContain('aria-label="Pro plan"');
    expect(html).toContain('aria-label="Enterprise plan"');
    expect(html).toContain("Custom");
    expect(html).toContain("Contact us");
    expect(html).toContain("Unlimited meetings");
    expect(html).toContain("Everything in Pro");
    expect(html).not.toMatch(/\blite\b|\bultra\b/i);
  });

  it("shows Manage plan on Pro and Contact us on Enterprise when subscribed to Pro", () => {
    const personal = normalizePersonalEntitlement({ tier: "pro" });

    const html = renderToStaticMarkup(
      <PersonalPlanCards
        personal={personal}
        featuredTier={null}
        isBusy={false}
        onCheckout={() => {}}
        onPortal={() => {}}
      />
    );

    expect(html).toContain("Manage plan");
    expect(html).toContain("Contact us");
    expect(html).not.toContain("Upgrade to Enterprise");
  });
});
