import { useMemo, useRef, useState } from "react";
import { Reorder } from "framer-motion";
import { cn } from "@renderer/lib/utils";
import { FolderGlyph } from "@renderer/features/folders/components/folder-glyph";
import {
  useReorderFolders,
  useUpdateFolder,
} from "@renderer/features/folders/hooks/use-folder-queries";
import type { Folder } from "@shared/types";

type FolderGroup = "pinned" | "others";

interface SidebarFolderListProps {
  /** Pinned first, then by saved order (what `useFolders` returns). */
  folders: Folder[];
  isCompact: boolean;
  selectedFolderId?: string | null;
  onSelectFolder?: (folder: Folder) => void;
  onEditFolder?: (folder: Folder) => void;
  onDeleteFolder?: (folder: Folder) => void;
}

/**
 * The sidebar's folders. Drag a row to move it within its group (pinned or
 * not); right-click for edit, pin, and delete.
 */
export function SidebarFolderList({
  folders,
  isCompact,
  selectedFolderId,
  onSelectFolder,
  onEditFolder,
  onDeleteFolder,
}: SidebarFolderListProps) {
  const reorderFolders = useReorderFolders();
  const updateFolder = useUpdateFolder();
  // While a drag is in flight (and until its save settles) this holds the
  // order on screen, so the row doesn't jump back before the cache catches up.
  const [dragOrder, setDragOrder] = useState<Record<
    FolderGroup,
    string[]
  > | null>(null);
  const draggedRef = useRef(false);

  const byId = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const groups = useMemo(() => {
    const ids: Record<FolderGroup, string[]> = {
      pinned: folders.filter((f) => f.pinned).map((f) => f.id),
      others: folders.filter((f) => !f.pinned).map((f) => f.id),
    };
    if (!dragOrder) return ids;
    // Keep the dragged order, but only for folders that are still in the group.
    const keep = (group: FolderGroup) => {
      const current = new Set(ids[group]);
      const ordered = dragOrder[group].filter((id) => current.has(id));
      const added = ids[group].filter((id) => !ordered.includes(id));
      return [...ordered, ...added];
    };
    return { pinned: keep("pinned"), others: keep("others") };
  }, [folders, dragOrder]);

  const handleReorder = (group: FolderGroup, ids: string[]) => {
    setDragOrder({ ...groups, [group]: ids });
  };

  const handleDragEnd = () => {
    // The click that ends a drag shouldn't also open the folder.
    setTimeout(() => {
      draggedRef.current = false;
    }, 0);
    if (!dragOrder) return;

    const next = [...groups.pinned, ...groups.others];
    const unchanged = next.every((id, index) => folders[index]?.id === id);
    if (unchanged) {
      setDragOrder(null);
      return;
    }
    reorderFolders.mutate(next, { onSettled: () => setDragOrder(null) });
  };

  const handleContextMenu = async (event: React.MouseEvent, folder: Folder) => {
    event.preventDefault();
    const pinned = Boolean(folder.pinned);
    const action = await window.collabute.folders.showContextMenu({ pinned });

    switch (action) {
      case "edit":
        onEditFolder?.(folder);
        break;
      case "delete":
        onDeleteFolder?.(folder);
        break;
      case "pin":
      case "unpin":
        updateFolder.mutate({
          folderId: folder.id,
          data: { pinned: action === "pin" },
        });
        break;
    }
  };

  const renderGroup = (group: FolderGroup) => {
    if (groups[group].length === 0) return null;

    return (
      <Reorder.Group
        as="div"
        axis="y"
        values={groups[group]}
        onReorder={(ids: string[]) => handleReorder(group, ids)}
        className="space-y-0.5"
      >
        {groups[group].map((id) => {
          const folder = byId.get(id);
          if (!folder) return null;
          const isSelected = selectedFolderId === folder.id;

          return (
            <Reorder.Item
              as="div"
              key={folder.id}
              value={folder.id}
              onDragStart={() => {
                draggedRef.current = true;
              }}
              onDragEnd={handleDragEnd}
              whileDrag={{ scale: 1.02, zIndex: 10 }}
              className="relative"
            >
              <button
                type="button"
                onClick={() => {
                  if (draggedRef.current) return;
                  onSelectFolder?.(folder);
                }}
                onContextMenu={(event) => void handleContextMenu(event, folder)}
                onDoubleClick={() => {
                  if (draggedRef.current) return;
                  onEditFolder?.(folder);
                }}
                className={cn(
                  "group sidebar-row-hover flex items-center rounded-md",
                  isCompact
                    ? "justify-center p-2 mx-auto"
                    : "w-full gap-2 px-2.5 py-1.5",
                  isSelected && "sidebar-glass-active"
                )}
                title={isCompact ? folder.name : undefined}
              >
                <FolderGlyph
                  icon={folder.icon}
                  color={folder.color}
                  size={16}
                />
                {!isCompact && (
                  <>
                    <span
                      dir="auto"
                      className={cn(
                        "flex-1 truncate text-start transition-colors",
                        isSelected
                          ? "text-foreground"
                          : "text-muted-foreground group-hover:text-foreground"
                      )}
                    >
                      {folder.name}
                    </span>
                    <span className="text-small text-muted-foreground/70">
                      {folder.counts.meetings +
                        folder.counts.tasks +
                        folder.counts.events}
                    </span>
                  </>
                )}
              </button>
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
    );
  };

  const showDivider = groups.pinned.length > 0 && groups.others.length > 0;

  return (
    <>
      {renderGroup("pinned")}
      {showDivider && (
        <div
          role="separator"
          className={cn(
            "my-1.5 h-px bg-border/60",
            isCompact ? "mx-2" : "mx-2.5"
          )}
        />
      )}
      {renderGroup("others")}
    </>
  );
}
