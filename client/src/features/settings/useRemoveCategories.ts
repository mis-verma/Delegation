import { toast } from 'sonner';
import { ApiError } from '../../api/http';
import type { Category } from '../../api/categories';
import { useConfirm } from '../../components';
import { useClearCategoriesMutation, useDeleteCategoryMutation } from './hook';

/** Deleting one category or many. Both ask again before touching any that tickets use. */
export const useRemoveCategories = () => {
  const confirm = useConfirm();
  const deleteOne = useDeleteCategoryMutation();
  const clear = useClearCategoriesMutation();

  const remove = async (c: Category) => {
    const ok = await confirm({
      title: `Delete "${c.name}"?`,
      description: 'This only works if no ticket was ever filed under it. If some were, turn it off instead and it stops showing on new tickets.',
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    const blocked = await deleteOne.mutateAsync({ id: c.id, quiet: true }).then(() => null, (err: unknown) => {
      if (err instanceof ApiError && err.status === 409) return err.message;
      toast.error(err instanceof Error ? err.message : 'Failed to delete category');
      return null;
    });
    if (!blocked) return;
    const force = await confirm({
      title: `Delete "${c.name}" anyway?`,
      description: `${blocked} They stay, with everything on them, but lose this category, so they drop out of reports counted by category. This can't be undone.`,
      confirmLabel: 'Delete and detach tickets',
      variant: 'danger',
    });
    if (force) deleteOne.mutate({ id: c.id, detachTickets: true });
  };

  /** Resolves to true once every one of them is dealt with. */
  const removeMany = async (list: readonly Category[], { all = false } = {}): Promise<boolean> => {
    if (list.length === 0) return false;
    const ok = await confirm({
      title: all ? `Remove all ${list.length} categories?` : `Remove ${list.length} ${list.length === 1 ? 'category' : 'categories'}?`,
      description: `Categories no ticket ever used are deleted for good. Ones with tickets are turned off, so old tickets keep their category. This can't be undone.${all ? ' The import opens next so you can add the new set.' : ''}`,
      confirmLabel: all ? 'Remove all and import' : 'Remove',
      variant: 'danger',
    });
    if (!ok) return false;
    const first = await clear.mutateAsync({ targets: list.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive })) });
    if (first.failed.length > 0) return false;
    if (first.kept.length === 0) return true;
    const force = await confirm({
      title: `Delete ${first.kept.length} more that tickets use?`,
      description: `${first.kept.map((c) => c.name).join(', ')}. Their tickets stay, with everything on them, but lose the category. This can't be undone.`,
      confirmLabel: 'Delete and detach tickets',
      cancelLabel: 'Keep them turned off',
      variant: 'danger',
    });
    if (!force) return true;
    const second = await clear.mutateAsync({ targets: first.kept, detachTickets: true });
    return second.failed.length === 0;
  };

  return { remove, removeMany, removingId: deleteOne.isPending ? deleteOne.variables?.id : undefined, isClearing: clear.isPending };
};
