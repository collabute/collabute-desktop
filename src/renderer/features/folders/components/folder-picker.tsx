import { isRtl, t } from "@renderer/lib/i18n";
import { HugeiconsIcon } from "@renderer/lib/hugeicons";
import { Add01Icon, Plug01Icon } from "@hugeicons/core-free-icons";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "@renderer/lib/utils";
import type { Folder } from "@shared/types";
import { FolderGlyph } from "@renderer/features/folders/components/folder-glyph";

interface FolderPickerProps {
  folders: Folder[];
  selectedFolderIds: string[];
  onToggleFolder: (folderId: string, isSelected: boolean) => void;
  onCreateFolder?: () => void;
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement>;
}

export function FolderPicker({
  folders,
  selectedFolderIds,
  onToggleFolder,
  onCreateFolder,
  isOpen,
  onClose,
  anchorRef,
}: FolderPickerProps) {
  const pickerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  // Position the picker relative to anchor, clamped to the viewport so it never
  // renders off-screen (e.g. for cards low in a scrolled list). Runs in a layout
  // effect so the measured picker size is applied before paint (no flicker).
  useLayoutEffect(() => {
    if (!isOpen || !anchorRef.current || !pickerRef.current) return;

    const margin = 8;
    const anchor = anchorRef.current.getBoundingClientRect();
    const picker = pickerRef.current.getBoundingClientRect();

    const spaceBelow = window.innerHeight - anchor.bottom;
    let top = anchor.bottom + 4;
    // Flip above the anchor when there isn't room below but there is above.
    if (
      spaceBelow < picker.height + margin &&
      anchor.top > picker.height + margin
    ) {
      top = anchor.top - picker.height - 4;
    }
    top = Math.max(
      margin,
      Math.min(top, window.innerHeight - picker.height - margin)
    );

    // Align to the anchor's start edge: its right edge in right-to-left.
    const startEdge = isRtl() ? anchor.right - picker.width : anchor.left;
    const left = Math.max(
      margin,
      Math.min(startEdge, window.innerWidth - picker.width - margin)
    );

    setPosition({ top, left });
  }, [isOpen, anchorRef]);

  // Close on click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        pickerRef.current &&
        !pickerRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, onClose, anchorRef]);

  // Close on escape
  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={pickerRef}
      className="fixed z-50 w-52 bg-popover border border-border rounded-lg shadow-lg py-1"
      style={{ top: position.top, left: position.left }}
    >
      <div className="px-3 py-2 text-label">{t("Add to folder")}</div>
      <div className="max-h-48 overflow-y-auto">
        {folders.length === 0 ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">
            {t("No folders yet")}
          </div>
        ) : (
          folders.map((folder) => {
            const isSelected = selectedFolderIds.includes(folder.id);
            return (
              <button
                key={folder.id}
                onClick={() => onToggleFolder(folder.id, !isSelected)}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:bg-muted transition-colors"
              >
                <div
                  className={cn(
                    "w-4 h-4 rounded border flex items-center justify-center transition-colors",
                    isSelected
                      ? "bg-primary border-primary"
                      : "border-muted-foreground/30"
                  )}
                >
                  {isSelected && (
                    <svg
                      viewBox="0 0 24 24"
                      width="12"
                      height="12"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-primary-foreground"
                    >
                      <path d="M5 13.2592L7.58583 15.9568C8.2525 16.6523 8.58583 17.0001 9.00004 17.0001C9.41425 17.0001 9.74759 16.6523 10.4143 15.9568L19 7.00006" />
                    </svg>
                  )}
                </div>
                <FolderGlyph
                  icon={folder.icon}
                  color={folder.color}
                  size={16}
                />
                <span dir="auto" className="truncate flex-1 text-start">
                  {folder.name}
                </span>
              </button>
            );
          })
        )}
      </div>
      {onCreateFolder && (
        <>
          <div className="border-t border-border my-1" />
          <button
            onClick={() => {
              onClose();
              onCreateFolder();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <HugeiconsIcon icon={Add01Icon} className="w-4 h-4" />
            {t("New folder")}
          </button>
        </>
      )}
    </div>
  );
}

// Folder tags component for detail view
interface FolderTagsProps {
  folders: Folder[];
  itemFolderIds: string[];
  onRemoveFromFolder: (folderId: string) => void;
  onAddToFolder: () => void;
}

export function FolderTags({
  folders,
  itemFolderIds,
  onRemoveFromFolder,
  onAddToFolder,
}: FolderTagsProps) {
  const itemFolders = folders.filter((f) => itemFolderIds.includes(f.id));

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {itemFolders.map((folder) => (
        <span
          key={folder.id}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium bg-muted hover:bg-muted/80 transition-colors group"
        >
          <FolderGlyph icon={folder.icon} color={folder.color} size={12} />
          {folder.name}
          <button
            onClick={() => onRemoveFromFolder(folder.id)}
            aria-label={t("Remove from {name}", { name: folder.name })}
            className="ms-0.5 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
          >
            ×
          </button>
        </span>
      ))}
      <button
        onClick={onAddToFolder}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        <HugeiconsIcon icon={Plug01Icon} weight="fill" className="w-3 h-3" />
        {t("Add to folder")}
      </button>
    </div>
  );
}
