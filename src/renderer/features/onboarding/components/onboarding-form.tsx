import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { t } from "@renderer/lib/i18n";
import { renderSlots } from "../lib/render-slots";
import { GLIDE, REVEAL, STAGGER, ENTER } from "../lib/motion";
import {
  buildHeardAboutAnswer,
  HEARD_ABOUT_OPTIONS,
  HEARD_ABOUT_OTHER_MAX,
  type HeardAboutAnswer,
  type HeardAboutSource,
} from "../lib/heard-about";

const LABEL_CLASS =
  "text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
const FIELD_CLASS =
  "block w-full border-0 border-b border-border bg-transparent px-0 pb-2.5 pt-1.5 text-[16px] text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-foreground";

const ROLE_OPTIONS = [
  "CEO",
  "CTO",
  "Founder",
  "Engineering Manager",
  "Product Manager",
  "Engineer",
  "Designer",
  "Other",
] as const;

/** Roles are stored in English; only the chip label is translated. */
const ROLE_LABELS: Record<(typeof ROLE_OPTIONS)[number], string> = {
  CEO: t("CEO"),
  CTO: t("CTO"),
  Founder: t("Founder"),
  "Engineering Manager": t("Engineering Manager"),
  "Product Manager": t("Product Manager"),
  Engineer: t("Engineer"),
  Designer: t("Designer"),
  Other: t("Other"),
};

const HEARD_ABOUT_LABELS: Record<HeardAboutSource, string> = {
  ChatGPT: t("ChatGPT"),
  Claude: t("Claude"),
  Perplexity: t("Perplexity"),
  "Google search": t("Google search"),
  Reddit: t("Reddit"),
  YouTube: t("YouTube"),
  "X / Twitter": t("X / Twitter"),
  "Product Hunt": t("Product Hunt"),
  "Hacker News": t("Hacker News"),
  "Friend or colleague": t("Friend or colleague"),
  Other: t("Other"),
};

export interface OnboardingFormData {
  name: string;
  companyName: string;
  role: string;
  /** Analytics only; never sent to the backend. */
  heardAbout: HeardAboutAnswer | null;
}

interface OnboardingFormProps {
  initialName?: string;
  organizationName?: string;
  onSubmit: (data: OnboardingFormData) => void;
  onFieldChange: (
    field: "name" | "companyName" | "role" | "acceptedLegal",
    value: string | boolean
  ) => void;
  isSubmitting?: boolean;
}

export function OnboardingForm({
  initialName = "",
  organizationName,
  onSubmit,
  onFieldChange,
  isSubmitting = false,
}: OnboardingFormProps) {
  const [name, setName] = useState(initialName);
  const [companyName, setCompanyName] = useState(organizationName ?? "");
  const [selectedRole, setSelectedRole] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [heardAbout, setHeardAbout] = useState("");
  const [heardAboutOther, setHeardAboutOther] = useState("");
  const [touched, setTouched] = useState({
    name: false,
    companyName: false,
    role: false,
    legal: false,
  });
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  const effectiveRole = selectedRole === "Other" ? customRole : selectedRole;
  const isValid =
    name.length >= 2 &&
    companyName.length >= 2 &&
    effectiveRole.length >= 2 &&
    acceptedLegal;

  // Validation helpers
  const nameError = touched.name && name.length < 2;
  const companyError = touched.companyName && companyName.length < 2;
  const roleError = touched.role && effectiveRole.length < 2;
  const legalError = touched.legal && !acceptedLegal;

  const handleNameChange = (value: string) => {
    setName(value);
    onFieldChange("name", value);
    if (!touched.name) setTouched((prev) => ({ ...prev, name: true }));
  };

  const handleCompanyChange = (value: string) => {
    setCompanyName(value);
    onFieldChange("companyName", value);
    if (!touched.companyName)
      setTouched((prev) => ({ ...prev, companyName: true }));
  };

  const handleRoleSelect = (role: string) => {
    setSelectedRole(role);
    if (!touched.role) setTouched((prev) => ({ ...prev, role: true }));
    if (role !== "Other") {
      onFieldChange("role", role);
    }
  };

  const handleCustomRoleChange = (value: string) => {
    setCustomRole(value);
    onFieldChange("role", value);
    if (!touched.role) setTouched((prev) => ({ ...prev, role: true }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Mark all fields as touched on submit attempt
    setTouched({ name: true, companyName: true, role: true, legal: true });
    if (!isValid) return;
    onSubmit({
      name,
      companyName,
      role: effectiveRole,
      heardAbout: buildHeardAboutAnswer(heardAbout, heardAboutOther),
    });
  };

  const handleOpenExternalLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    url: string
  ) => {
    e.preventDefault();
    void window.collabute.shell.openExternal(url);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-8">
      <div className="space-y-7">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="name" className={LABEL_CLASS}>
              {t("Your name")}
            </label>
            {touched.name && name.length > 0 && (
              <span className="font-mono text-[10.5px] text-muted-foreground">
                {t("{count}/{max}", { count: name.length, max: 100 })}
              </span>
            )}
          </div>
          <input
            id="name"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
            placeholder={t("Your full name")}
            autoFocus
            className={cn(FIELD_CLASS, nameError && "border-destructive")}
          />
          {nameError && (
            <p className="text-xs text-destructive">
              {t("Name must be at least 2 characters")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="company" className={LABEL_CLASS}>
              {t("Company")}
            </label>
            {!organizationName &&
              touched.companyName &&
              companyName.length > 0 && (
                <span className="font-mono text-[10.5px] text-muted-foreground">
                  {t("{count}/{max}", { count: companyName.length, max: 100 })}
                </span>
              )}
          </div>
          {organizationName ? (
            <div
              dir="auto"
              className="border-b border-border pb-2.5 pt-1.5 text-[16px] text-muted-foreground"
            >
              {organizationName}
            </div>
          ) : (
            <input
              id="company"
              value={companyName}
              onChange={(e) => handleCompanyChange(e.target.value)}
              onBlur={() =>
                setTouched((prev) => ({ ...prev, companyName: true }))
              }
              placeholder={t("Where you work")}
              className={cn(FIELD_CLASS, companyError && "border-destructive")}
            />
          )}
          {!organizationName && companyError && (
            <p className="text-xs text-destructive">
              {t("Company name must be at least 2 characters")}
            </p>
          )}
        </div>

        <div className="space-y-3">
          <label className={LABEL_CLASS}>{t("Your role")}</label>
          <div className="flex flex-wrap gap-2">
            {ROLE_OPTIONS.map((role, index) => (
              <motion.button
                data-press="none"
                key={role}
                type="button"
                onClick={() => handleRoleSelect(role)}
                aria-pressed={selectedRole === role}
                initial={ENTER.initial}
                animate={ENTER.animate}
                transition={{
                  ...ENTER.transition,
                  delay: 0.1 + index * STAGGER,
                }}
                className={cn(
                  "relative h-8 rounded-full border px-3.5 text-[12.5px] font-medium transition-[color,border-color,scale] duration-150 ease-out active:scale-[0.97]",
                  selectedRole === role
                    ? "border-transparent text-primary-foreground"
                    : "border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                )}
              >
                {/* One fill that slides to whichever role is picked, instead
                    of one chip switching off and another on. */}
                {selectedRole === role ? (
                  <motion.span
                    layoutId="onboarding-role-fill"
                    transition={GLIDE}
                    className="absolute inset-0 rounded-full bg-primary"
                  />
                ) : null}
                <span className="relative">{ROLE_LABELS[role]}</span>
              </motion.button>
            ))}
          </div>

          <AnimatePresence initial={false}>
            {selectedRole === "Other" && (
              <motion.div
                key="custom-role"
                {...REVEAL}
                className="overflow-hidden"
              >
                <input
                  value={customRole}
                  onChange={(e) => handleCustomRoleChange(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, role: true }))}
                  placeholder={t("What you do")}
                  autoFocus
                  className={cn(
                    FIELD_CLASS,
                    "mt-2",
                    roleError && "border-destructive"
                  )}
                />
                {touched.role && customRole.length > 0 && (
                  <span className="text-xs text-muted-foreground mt-1 block">
                    {t("{count}/{max}", { count: customRole.length, max: 100 })}
                  </span>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {roleError && (
            <p className="text-xs text-destructive">
              {t("Please select or enter your role")}
            </p>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-baseline gap-2">
            <label className={LABEL_CLASS}>
              {t("How did you hear about us?")}
            </label>
            <span className="text-[11px] text-muted-foreground/70">
              {t("Optional")}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {HEARD_ABOUT_OPTIONS.map((source, index) => (
              <motion.button
                data-press="none"
                key={source}
                type="button"
                onClick={() =>
                  setHeardAbout((prev) => (prev === source ? "" : source))
                }
                aria-pressed={heardAbout === source}
                initial={ENTER.initial}
                animate={ENTER.animate}
                transition={{
                  ...ENTER.transition,
                  delay: 0.1 + index * STAGGER,
                }}
                className={cn(
                  "relative h-8 rounded-full border px-3.5 text-[12.5px] font-medium transition-[color,border-color,scale] duration-150 ease-out active:scale-[0.97]",
                  heardAbout === source
                    ? "border-transparent text-primary-foreground"
                    : "border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                )}
              >
                {heardAbout === source ? (
                  <motion.span
                    layoutId="onboarding-heard-about-fill"
                    transition={GLIDE}
                    className="absolute inset-0 rounded-full bg-primary"
                  />
                ) : null}
                <span className="relative">{HEARD_ABOUT_LABELS[source]}</span>
              </motion.button>
            ))}
          </div>

          <AnimatePresence initial={false}>
            {heardAbout === "Other" && (
              <motion.div
                key="heard-about-other"
                {...REVEAL}
                className="overflow-hidden"
              >
                <input
                  value={heardAboutOther}
                  onChange={(e) => setHeardAboutOther(e.target.value)}
                  maxLength={HEARD_ABOUT_OTHER_MAX}
                  placeholder={t("Where did you find us?")}
                  autoFocus
                  className={cn(FIELD_CLASS, "mt-2")}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-start gap-2.5 text-[12.5px] leading-5 text-muted-foreground">
          <input
            type="checkbox"
            checked={acceptedLegal}
            onChange={(e) => {
              setAcceptedLegal(e.target.checked);
              onFieldChange("acceptedLegal", e.target.checked);
              if (!touched.legal)
                setTouched((prev) => ({ ...prev, legal: true }));
            }}
            onBlur={() => setTouched((prev) => ({ ...prev, legal: true }))}
            className={cn(
              "mt-0.5 h-4 w-4 rounded border border-border bg-background accent-[var(--primary)]",
              legalError && "border-destructive"
            )}
          />
          <span>
            {renderSlots(t("I agree to the {terms} and {privacy}."), {
              terms: (
                <a
                  href="https://collabute.ai/terms-and-conditions"
                  onClick={(e) =>
                    handleOpenExternalLink(
                      e,
                      "https://collabute.ai/terms-and-conditions"
                    )
                  }
                  className="text-foreground underline decoration-foreground/30 underline-offset-[3px] hover:decoration-foreground"
                >
                  {t("Terms and Conditions")}
                </a>
              ),
              privacy: (
                <a
                  href="https://collabute.ai/privacy-policy"
                  onClick={(e) =>
                    handleOpenExternalLink(
                      e,
                      "https://collabute.ai/privacy-policy"
                    )
                  }
                  className="text-foreground underline decoration-foreground/30 underline-offset-[3px] hover:decoration-foreground"
                >
                  {t("Privacy Policy")}
                </a>
              ),
            })}
          </span>
        </label>
        {legalError && (
          <p className="text-xs text-destructive">
            {t("You must accept the Terms and Privacy Policy to continue.")}
          </p>
        )}
      </div>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={!isValid || isSubmitting}
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-[14px] font-medium text-primary-foreground transition-[opacity,scale] duration-150 ease-out hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isSubmitting ? t("Setting up…") : t("Continue")}
        </button>
        <span className="text-[12.5px] text-muted-foreground">
          {t("Takes about a minute")}
        </span>
      </div>
    </form>
  );
}
