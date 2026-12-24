import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { tagApi } from "../../api/tags";
import type { CreateTagPayload, UpdateTagPayload } from "../../api/tags";
import { handleQueryRetry, useEntityMutation } from "../../lib/queryHelpers";

export const tagsQueryOptions = () => ({
    queryKey: ['tags'] as const,
    queryFn: () => tagApi.getAll().then(r => r.data),
    staleTime: 5 * 60_000,
});

export const useTagsQuery = (enabled: boolean = true) => {
    const { token } = useAuth();
    return useQuery({
        ...tagsQueryOptions(),
        enabled: !!token && enabled,
        retry: handleQueryRetry,
    });
};

/** Everything that shows a label. */
const TAGGED_KEYS = [['tags'], ['tasks'], ['tickets'], ['todos']];

export const useCreateTagMutation = () =>
    useEntityMutation({
        mutationFn: (payload: CreateTagPayload) => tagApi.create(payload).then(r => r.data),
        invalidateKeys: [['tags']],
        successMessage: null,
        errorFallback: "Couldn't create that label. Try again.",
    });

export const useUpdateTagMutation = () =>
    useEntityMutation({
        mutationFn: ({ id, payload }: { id: string; payload: UpdateTagPayload }) => tagApi.update(id, payload).then(r => r.data),
        invalidateKeys: TAGGED_KEYS,
        successMessage: null,
        errorFallback: "Couldn't change that label. Try again.",
    });

export const useDeleteTagMutation = () =>
    useEntityMutation({
        mutationFn: (id: string) => tagApi.delete(id),
        invalidateKeys: TAGGED_KEYS,
        successMessage: null,
        errorFallback: "Couldn't delete that label. Try again.",
    });

export const useTagCleanupQuery = (enabled: boolean = true) => {
    const { token } = useAuth();
    return useQuery({
        queryKey: ['tags', 'cleanup'] as const,
        queryFn: () => tagApi.cleanup(),
        enabled: !!token && enabled,
        retry: handleQueryRetry,
    });
};

export const useBulkDeleteTagsMutation = () =>
    useEntityMutation({
        mutationFn: (ids: string[]) => tagApi.bulkDelete(ids),
        invalidateKeys: TAGGED_KEYS,
        successMessage: null,
        errorFallback: "Couldn't delete those labels. Try again.",
    });

export const useMergeTagsMutation = () =>
    useEntityMutation({
        mutationFn: ({ fromIds, intoId }: { fromIds: string[]; intoId: string }) => tagApi.merge(fromIds, intoId),
        invalidateKeys: TAGGED_KEYS,
        successMessage: null,
        errorFallback: "Couldn't merge those labels. Try again.",
    });
