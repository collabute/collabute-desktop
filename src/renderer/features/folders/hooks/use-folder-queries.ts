import { t } from "@renderer/lib/i18n";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  Folder,
  CreateFolderRequest,
  UpdateFolderRequest,
  FolderItemType,
} from "@shared/types";
import { sortFolders } from "@renderer/features/folders/lib/folder-order";

const THIRTY_MINUTES = 30 * 60 * 1000;

// Query keys
const folderKeyRoot = ["folders"] as const;
export const folderKeys = {
  all: folderKeyRoot,
  list: () => [...folderKeyRoot, "list"] as const,
  itemFolders: (itemType: FolderItemType, itemId: string) =>
    [...folderKeyRoot, "item", itemType, itemId] as const,
  items: (folderId: string) => [...folderKeyRoot, "items", folderId] as const,
};

/** Fetch all folders */
export function useFolders() {
  return useQuery({
    queryKey: folderKeys.list(),
    queryFn: async () => sortFolders(await window.collabute.folders.list()),
    staleTime: THIRTY_MINUTES,
    gcTime: 60 * 60 * 1000, // 1 hour — folders rarely change
  });
}

/** Fetch folder IDs for a specific item */
export function useItemFolderIds(itemType: FolderItemType, itemId: string) {
  return useQuery({
    queryKey: folderKeys.itemFolders(itemType, itemId),
    queryFn: () => window.collabute.folders.getItemFolders(itemType, itemId),
    enabled: Boolean(itemId),
    staleTime: THIRTY_MINUTES,
    gcTime: 60 * 60 * 1000,
  });
}

/** Create a new folder */
export function useCreateFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateFolderRequest) =>
      window.collabute.folders.create(data),
    onSuccess: (newFolder) => {
      // Optimistically add to cache
      queryClient.setQueryData<Folder[]>(folderKeys.list(), (old) =>
        old ? [...old, newFolder] : [newFolder]
      );
    },
  });
}

/** Update a folder */
export function useUpdateFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      folderId,
      data,
    }: {
      folderId: string;
      data: UpdateFolderRequest;
    }) => window.collabute.folders.update(folderId, data),
    onSuccess: (updatedFolder) => {
      queryClient.setQueryData<Folder[]>(folderKeys.list(), (old) =>
        old
          ? sortFolders(
              old.map((f) => (f.id === updatedFolder.id ? updatedFolder : f))
            )
          : old
      );
    },
  });
}

/** Save a new folder order. `folderIds` lists every folder, top to bottom. */
export function useReorderFolders() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (folderIds: string[]) =>
      window.collabute.folders.reorder(folderIds),
    onMutate: async (folderIds) => {
      await queryClient.cancelQueries({ queryKey: folderKeys.list() });
      const previous = queryClient.getQueryData<Folder[]>(folderKeys.list());

      if (previous) {
        const byId = new Map(previous.map((f) => [f.id, f]));
        const reordered = folderIds
          .map((id, index) => {
            const folder = byId.get(id);
            return folder ? { ...folder, sortOrder: index } : null;
          })
          .filter((f): f is Folder => f !== null);
        queryClient.setQueryData<Folder[]>(folderKeys.list(), reordered);
      }

      return { previous };
    },
    onError: (_, __, context) => {
      if (context?.previous) {
        queryClient.setQueryData(folderKeys.list(), context.previous);
      }
    },
    onSuccess: (folders) => {
      queryClient.setQueryData<Folder[]>(
        folderKeys.list(),
        sortFolders(folders)
      );
    },
  });
}

/** Delete a folder */
export function useDeleteFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (folderId: string) => {
      const result = await window.collabute.folders.delete(folderId);
      if (!result.success) throw new Error(t("Couldn't delete the folder"));
      return result;
    },
    onSuccess: (_, folderId) => {
      queryClient.setQueryData<Folder[]>(folderKeys.list(), (old) =>
        old?.filter((f) => f.id !== folderId)
      );
    },
  });
}

/** Add item to folder */
export function useAddToFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      folderId,
      itemType,
      itemId,
    }: {
      folderId: string;
      itemType: FolderItemType;
      itemId: string;
    }) =>
      window.collabute.folders.addItems(folderId, [
        { type: itemType, id: itemId },
      ]),
    onMutate: async ({ folderId, itemType, itemId }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({
        queryKey: folderKeys.itemFolders(itemType, itemId),
      });

      // Snapshot previous value
      const previousFolderIds = queryClient.getQueryData<string[]>(
        folderKeys.itemFolders(itemType, itemId)
      );

      // Optimistic update - add folderId to item's folders
      queryClient.setQueryData<string[]>(
        folderKeys.itemFolders(itemType, itemId),
        (old) => (old ? [...old, folderId] : [folderId])
      );

      return { previousFolderIds };
    },
    onError: (_, { itemType, itemId }, context) => {
      // Rollback on error
      if (context?.previousFolderIds) {
        queryClient.setQueryData(
          folderKeys.itemFolders(itemType, itemId),
          context.previousFolderIds
        );
      }
    },
    onSettled: (_, __, { folderId, itemType, itemId }) => {
      // Refetch to ensure consistency
      queryClient.invalidateQueries({
        queryKey: folderKeys.itemFolders(itemType, itemId),
      });
      // Also refresh folder list to update counts, and the folder's contents
      queryClient.invalidateQueries({ queryKey: folderKeys.list() });
      queryClient.invalidateQueries({ queryKey: folderKeys.items(folderId) });
    },
  });
}

/** Remove item from folder */
export function useRemoveFromFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      folderId,
      itemType,
      itemId,
    }: {
      folderId: string;
      itemType: FolderItemType;
      itemId: string;
    }) => window.collabute.folders.removeItem(folderId, itemType, itemId),
    onMutate: async ({ folderId, itemType, itemId }) => {
      await queryClient.cancelQueries({
        queryKey: folderKeys.itemFolders(itemType, itemId),
      });

      const previousFolderIds = queryClient.getQueryData<string[]>(
        folderKeys.itemFolders(itemType, itemId)
      );

      // Optimistic update - remove folderId from item's folders
      queryClient.setQueryData<string[]>(
        folderKeys.itemFolders(itemType, itemId),
        (old) => old?.filter((id) => id !== folderId)
      );

      return { previousFolderIds };
    },
    onError: (_, { itemType, itemId }, context) => {
      if (context?.previousFolderIds) {
        queryClient.setQueryData(
          folderKeys.itemFolders(itemType, itemId),
          context.previousFolderIds
        );
      }
    },
    onSettled: (_, __, { folderId, itemType, itemId }) => {
      queryClient.invalidateQueries({
        queryKey: folderKeys.itemFolders(itemType, itemId),
      });
      queryClient.invalidateQueries({ queryKey: folderKeys.list() });
      queryClient.invalidateQueries({ queryKey: folderKeys.items(folderId) });
    },
  });
}

/** Toggle item in folder (add or remove) */
export function useToggleItemFolder() {
  const addToFolder = useAddToFolder();
  const removeFromFolder = useRemoveFromFolder();

  return {
    mutate: (params: {
      folderId: string;
      itemType: FolderItemType;
      itemId: string;
      isSelected: boolean;
    }) => {
      const { folderId, itemType, itemId, isSelected } = params;
      if (isSelected) {
        addToFolder.mutate({ folderId, itemType, itemId });
      } else {
        removeFromFolder.mutate({ folderId, itemType, itemId });
      }
    },
    isPending: addToFolder.isPending || removeFromFolder.isPending,
  };
}

/**
 * Fetch items in a folder. The cache is saved across restarts, so it always
 * refetches on open: the saved copy shows at once, then the server's replaces it.
 */
export function useFolderItems(folderId: string) {
  return useQuery({
    queryKey: folderKeys.items(folderId),
    queryFn: () => window.collabute.folders.getItems(folderId),
    enabled: Boolean(folderId),
    staleTime: 0,
    gcTime: 60 * 60 * 1000,
  });
}
