import { useState, useEffect, useRef } from "react";
import { Check, Plus, Folder as FolderIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import type { Folder, FolderItemType } from "../../../shared/types";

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

  // Position the picker relative to anchor
  useEffect(() => {
    if (isOpen && anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      setPosition({
        top: rect.bottom + 4,
        left: Math.min(rect.left, window.innerWidth - 220),
      });
    }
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
      <div className="px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
        Add to folder
      </div>
      <div className="max-h-48 overflow-y-auto">
        {folders.length === 0 ? (
          <div className="px-3 py-2 text-sm text-muted-foreground">
            No folders yet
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
                  {isSelected && <Check className="w-3 h-3 text-primary-foreground" />}
                </div>
                <FolderIcon
                  className="w-4 h-4"
                  style={{ color: folder.color }}
                  fill={folder.color}
                  fillOpacity={0.2}
                />
                <span className="truncate flex-1 text-left">{folder.name}</span>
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
            <Plus className="w-4 h-4" />
            New folder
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
          <FolderIcon
            className="w-3 h-3"
            style={{ color: folder.color }}
            fill={folder.color}
            fillOpacity={0.2}
          />
          {folder.name}
          <button
            onClick={() => onRemoveFromFolder(folder.id)}
            className="ml-0.5 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
          >
            ×
          </button>
        </span>
      ))}
      <button
        onClick={onAddToFolder}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      >
        <Plus className="w-3 h-3" />
        Add to folder
      </button>
    </div>
  );
}
