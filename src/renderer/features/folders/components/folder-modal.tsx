import { t } from "@renderer/lib/i18n";
/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 *    0ms   modal mounts
 *  150ms   backdrop fades in
 *  200ms   panel scales in (0.96 → 1)
 *  350ms   form content ready
 * ───────────────────────────────────────────────────────── */

import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@renderer/components/ui/button";
import { Input } from "@renderer/components/ui/input";
import { Textarea } from "@renderer/components/ui/textarea";
import {
  useCreateFolder,
  useUpdateFolder,
} from "@renderer/features/folders/hooks/use-folder-queries";
import {
  FOLDER_COLORS,
  folderColorName,
  folderDisplayColor,
  DEFAULT_FOLDER_COLOR,
} from "@renderer/features/folders/lib/folder-colors";
import {
  DEFAULT_FOLDER_ICON,
  FOLDER_ICONS,
  folderIconOption,
} from "@renderer/features/folders/lib/folder-icons";
import { FilledIcon } from "@renderer/features/folders/components/folder-glyph";
import { cn } from "@renderer/lib/utils";
import type { Folder } from "@shared/types";

const TIMING = {
  backdropFade: 150,
  panelScale: 200,
};

const PANEL = {
  initialScale: 0.96,
  finalScale: 1,
  spring: { type: "spring" as const, stiffness: 400, damping: 30 },
};

interface FolderModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The folder to edit. Leave empty to create a new one. */
  folder?: Folder | null;
  onCreated?: (folder: Folder) => void;
  onSaved?: (folder: Folder) => void;
}

export function FolderModal({
  isOpen,
  onClose,
  folder,
  onCreated,
  onSaved,
}: FolderModalProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(DEFAULT_FOLDER_COLOR);
  const [icon, setIcon] = useState<string>(DEFAULT_FOLDER_ICON);
  const [instructions, setInstructions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const createFolder = useCreateFolder();
  const updateFolder = useUpdateFolder();
  const isEditing = Boolean(folder);
  const isPending = createFolder.isPending || updateFolder.isPending;

  useEffect(() => {
    if (isOpen) {
      setName(folder?.name ?? "");
      // An older color outside the palette is kept until another is picked.
      setColor(folder?.color || DEFAULT_FOLDER_COLOR);
      setIcon(folderIconOption(folder?.icon).key);
      setInstructions(folder?.instructions ?? "");
      setError(null);
      // Next frame, once the input is mounted: a fixed 100ms delay dropped
      // the first keystrokes.
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isOpen, folder]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      const trimmedName = name.trim();
      if (!trimmedName) {
        setError(t("Name is required"));
        return;
      }

      setError(null);
      const trimmedInstructions = instructions.trim();

      const onError = (err: unknown) => {
        const fallback = isEditing
          ? t("Failed to save folder")
          : t("Failed to create folder");
        setError(err instanceof Error ? err.message : fallback);
      };

      if (folder) {
        updateFolder.mutate(
          {
            folderId: folder.id,
            data: {
              name: trimmedName,
              color,
              icon: icon === DEFAULT_FOLDER_ICON ? null : icon,
              instructions: trimmedInstructions || null,
            },
          },
          {
            onSuccess: (updated) => {
              onSaved?.(updated);
              onClose();
            },
            onError,
          }
        );
        return;
      }

      createFolder.mutate(
        {
          name: trimmedName,
          color,
          ...(icon !== DEFAULT_FOLDER_ICON && { icon }),
          ...(trimmedInstructions && { instructions: trimmedInstructions }),
        },
        {
          onSuccess: (newFolder) => {
            onCreated?.(newFolder);
            onClose();
          },
          onError,
        }
      );
    },
    [
      name,
      color,
      icon,
      instructions,
      folder,
      isEditing,
      createFolder,
      updateFolder,
      onClose,
      onCreated,
      onSaved,
    ]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: TIMING.backdropFade / 1000 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />

          <motion.div
            initial={{
              opacity: 0,
              scale: PANEL.initialScale,
            }}
            animate={{
              opacity: 1,
              scale: PANEL.finalScale,
            }}
            exit={{
              opacity: 0,
              scale: PANEL.initialScale,
            }}
            transition={PANEL.spring}
            className="relative z-10 w-full max-w-md mx-4 max-h-[calc(100dvh-2rem)] overflow-y-auto bg-background border border-border rounded-xl shadow-xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <h2 className="text-sm font-semibold text-foreground">
                {isEditing ? t("Edit folder") : t("Create folder")}
              </h2>
              <button
                onClick={onClose}
                className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                aria-label={t("Close")}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="folder-name"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {t("Name")}
                </label>
                <Input
                  ref={inputRef}
                  id="folder-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("Enter folder name")}
                  maxLength={100}
                  disabled={isPending}
                  className="rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("Color")}
                </label>
                <div className="flex gap-2">
                  {FOLDER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`
                      w-7 h-7 rounded-lg transition-[opacity,box-shadow] duration-100
                      ${color === c ? "ring-2 ring-offset-2 ring-offset-background ring-foreground/30" : "hover:opacity-90"}
                    `}
                      style={{ backgroundColor: folderDisplayColor(c) }}
                      aria-label={t("{color} folder color", {
                        color: folderColorName(c),
                      })}
                      aria-pressed={color === c}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  {t("Icon")}
                </label>
                <div className="grid grid-cols-8 gap-1">
                  {FOLDER_ICONS.map((option) => {
                    const isSelected = icon === option.key;
                    return (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setIcon(option.key)}
                        className={cn(
                          "flex h-8 w-full items-center justify-center rounded-lg transition-colors",
                          isSelected
                            ? "bg-muted ring-1 ring-foreground/20"
                            : "hover:bg-muted/60"
                        )}
                        title={option.label}
                        aria-label={t("{name} icon", { name: option.label })}
                        aria-pressed={isSelected}
                      >
                        <FilledIcon
                          option={option}
                          size={16}
                          style={{
                            color: isSelected
                              ? folderDisplayColor(color)
                              : "var(--muted-foreground)",
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="folder-instructions"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {t("Agent instructions")}
                </label>
                <Textarea
                  id="folder-instructions"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder={t(
                    "e.g. These are sales calls with Acme. Keep follow-ups formal and flag any pricing questions."
                  )}
                  maxLength={4000}
                  disabled={isPending}
                  className="min-h-20 resize-none rounded-lg"
                />
                <p className="text-xs text-muted-foreground">
                  {t(
                    "The agent follows this whenever it chats about a meeting, task, or event in this folder."
                  )}
                </p>
              </div>

              {error && <p className="text-xs text-destructive">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={isPending}
                  className="rounded-lg"
                >
                  {t("Cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || !name.trim()}
                  className="rounded-lg"
                >
                  {isEditing
                    ? updateFolder.isPending
                      ? t("Saving…")
                      : t("Save")
                    : createFolder.isPending
                      ? t("Creating…")
                      : t("Create")}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
