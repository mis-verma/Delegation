import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Maximize2, Minimize2, Minus, Plus, ScanLine, Search as SearchIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, EmptyState, PANEL_CLASS } from '../../../components';
import { usePublicSettingsQuery } from '../../../lib/maintenance';
import { useIsMobile } from '../../../lib/useMediaQuery';
import type { AdminUser, UserPresence } from '../../../api/admin';
import type { Department } from '../../../api/departments';
import type { Store as StoreRow } from '../../../api/stores';
import { OrgChart, type ChartContext, type ChartEntry } from './OrgChart';
import { PersonDrawer } from './PersonDrawer';
import { isDepartmentHead } from './orgStructureDisplay';
import { buildPeopleTree, deptKey, searchPeople, storeKey, userKey, type DepartmentBranch, type PeopleTree, type PersonNode } from './peopleTree';
import { useKeptOnBack } from '../../../lib/useKeptOnBack';

const ZOOM_STEPS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25] as const;
const DEFAULT_ZOOM_INDEX = 7;
/** Auto-fit never shrinks below this on first load, so names stay readable; Fit can go further. */
const FIRST_FIT_FLOOR = 0.7;
const ROOT_KEY = 'org';
const LOOSE_KEY = 'loose';
/** Small teams open on every department; bigger ones start at the stores so the chart stays readable. */
const OPEN_TEAMS_UP_TO = 30;

interface OrgTreeViewProps {
  stores: readonly StoreRow[];
  departments: readonly Department[];
  users: readonly AdminUser[];
  presence: readonly UserPresence[] | undefined;
  query: string;
  showDeactivated: boolean;
}

const personEntry = (node: PersonNode): ChartEntry => ({ kind: 'person', key: userKey(node.id), node, children: node.reports.map(personEntry) });

const findHead = (branch: DepartmentBranch): PersonNode | null => {
  const walk = (list: PersonNode[]): PersonNode | null => {
    for (const node of list) {
      if (isDepartmentHead(node.user)) return node;
      const deeper = walk(node.reports);
      if (deeper) return deeper;
    }
    return null;
  };
  return walk(branch.leads);
};

const departmentEntry = (branch: DepartmentBranch): ChartEntry => ({
  kind: 'dept',
  key: deptKey(branch.id),
  branch,
  head: findHead(branch),
  children: [...branch.leads.map(personEntry), ...branch.subs.map(departmentEntry)],
});

const buildChart = (tree: PeopleTree, orgName: string): ChartEntry => {
  const storeEntries: ChartEntry[] = tree.stores.map((branch) => ({
    kind: 'store',
    key: storeKey(branch.store?.id ?? null),
    branch,
    children: branch.departments.map(departmentEntry),
  }));
  const loose: ChartEntry[] = tree.floating.length
    ? [{ kind: 'loose', key: LOOSE_KEY, count: tree.floating.length, children: tree.floating.map(personEntry) }]
    : [];
  const people = tree.stores.reduce((n, s) => n + s.headcount, 0) + tree.floating.length;
  return { kind: 'org', key: ROOT_KEY, name: orgName, storeCount: tree.stores.filter((s) => s.store).length, people, children: [...storeEntries, ...loose] };
};

const defaultOpenKeys = (tree: PeopleTree): Set<string> => {
  const keys = new Set<string>([ROOT_KEY]);
  const people = tree.userNodes.size;
  for (const store of tree.stores) {
    keys.add(storeKey(store.store?.id ?? null));
    if (people <= OPEN_TEAMS_UP_TO) for (const d of store.departments) for (const { id } of [d, ...d.subs]) keys.add(deptKey(id));
  }
  return keys;
};

const allKeys = (tree: PeopleTree): Set<string> => new Set([ROOT_KEY, LOOSE_KEY, ...tree.hasChildren]);

export const OrgTreeView = ({ stores, departments, users, presence, query, showDeactivated }: OrgTreeViewProps) => {
  // JS, not a CSS toggle: search scrolls to one node by id and only one layout may render it.
  const vertical = useIsMobile();
  const { data: publicSettings } = usePublicSettingsQuery();
  const orgName = publicSettings?.orgName?.trim() || 'Organization';
  const tree = useMemo(() => buildPeopleTree(stores, departments, users, showDeactivated), [stores, departments, users, showDeactivated]);
  const root = useMemo(() => buildChart(tree, orgName), [tree, orgName]);
  const search = useMemo(() => searchPeople(tree, query), [tree, query]);
  const online = useMemo(() => new Set((presence ?? []).filter((p) => p.online).map((p) => p.id)), [presence]);

  const [expanded, setExpanded] = useKeptOnBack<Set<string> | null>('chart:open', null);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [openUserId, setOpenUserId] = useState<string | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<{ x: number; y: number } | null>(null);
  const didFirstFit = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null);

  const searchOpen = useMemo(() => {
    const keys = new Set(search.open);
    if (search.matches.size) {
      keys.add(ROOT_KEY);
      for (const id of search.matches) if (!tree.userNodes.get(id)?.user.departmentId) keys.add(LOOSE_KEY);
    }
    return keys;
  }, [search, tree]);
  const baseOpen = useMemo(() => expanded ?? defaultOpenKeys(tree), [expanded, tree]);
  const isOpen = useCallback((key: string) => baseOpen.has(key) || searchOpen.has(key), [baseOpen, searchOpen]);
  const onToggle = useCallback((key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev ?? baseOpen);
      if (next.has(key) || searchOpen.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, [baseOpen, searchOpen, setExpanded]);

  const onlineIn = useCallback((entry: ChartEntry): number => {
    let total = 0;
    const walk = (list: ChartEntry[]) => list.forEach((e) => { if (e.kind === 'person' && online.has(e.node.id)) total += 1; walk(e.children); });
    walk(entry.children);
    return total;
  }, [online]);

  const ctx = useMemo<ChartContext>(() => ({ isOpen, onToggle, onOpenPerson: setOpenUserId, matches: search.matches, online, onlineIn, vertical }), [isOpen, onToggle, search.matches, online, onlineIn, vertical]);

  const zoom = ZOOM_STEPS[zoomIndex] ?? 1;

  /** Remember the point in the middle of the view so zooming keeps it in place. */
  const changeZoom = (index: number) => {
    const frame = frameRef.current;
    if (frame) centerRef.current = { x: (frame.scrollLeft + frame.clientWidth / 2) / Math.max(frame.scrollWidth, 1), y: (frame.scrollTop + frame.clientHeight / 2) / Math.max(frame.scrollHeight, 1) };
    setZoomIndex(index);
  };

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const center = centerRef.current;
    if (!frame || !center) return;
    frame.scrollLeft = center.x * frame.scrollWidth - frame.clientWidth / 2;
    frame.scrollTop = center.y * frame.scrollHeight - frame.clientHeight / 2;
    centerRef.current = null;
  }, [zoom]);

  const bestZoomFor = useCallback((floor: number): number => {
    const frame = frameRef.current;
    const chart = chartRef.current;
    if (!frame || !chart) return DEFAULT_ZOOM_INDEX;
    const natural = chart.getBoundingClientRect().width / zoom;
    const ratio = (frame.clientWidth - 32) / Math.max(natural, 1);
    if (ratio >= 1) return DEFAULT_ZOOM_INDEX;
    const fitting = ZOOM_STEPS.filter((step) => step <= Math.max(ratio, floor)).pop() ?? ZOOM_STEPS[0];
    return ZOOM_STEPS.indexOf(fitting);
  }, [zoom]);

  const fit = () => {
    centerRef.current = { x: 0.5, y: 0 };
    setZoomIndex(bestZoomFor(ZOOM_STEPS[0]));
  };

  // First paint: shrink a wide chart a little and put the top of the chart in the middle.
  useEffect(() => {
    if (didFirstFit.current) return;
    const frameId = requestAnimationFrame(() => {
      if (didFirstFit.current || !chartRef.current) return;
      didFirstFit.current = true;
      const index = bestZoomFor(FIRST_FIT_FLOOR);
      centerRef.current = { x: 0.5, y: 0 };
      if (index !== DEFAULT_ZOOM_INDEX) setZoomIndex(index);
      else {
        const frame = frameRef.current;
        if (frame) frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
        centerRef.current = null;
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [bestZoomFor]);

  useEffect(() => {
    if (!search.first) return;
    document.getElementById(`org-node-${search.first}`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [search.first]);

  // Drag the empty canvas to pan with a mouse; touch keeps its own native scrolling.
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('button, a, input')) return;
    const frame = frameRef.current;
    if (!frame) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: frame.scrollLeft, top: frame.scrollTop, moved: false };
    frame.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    const frame = frameRef.current;
    if (!state || !frame || state.id !== e.pointerId) return;
    const dx = e.clientX - state.x;
    const dy = e.clientY - state.y;
    if (!state.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    state.moved = true;
    frame.scrollLeft = state.left - dx;
    frame.scrollTop = state.top - dy;
  };
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    frameRef.current?.releasePointerCapture(e.pointerId);
  };

  if (tree.stores.length === 0 && tree.floating.length === 0) {
    return <EmptyState icon={SearchIcon} title="Nothing to show" description="Add stores and departments, then place people in them to see the chart." />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Chart controls">
        <Button variant="outline" size="sm" onClick={() => setExpanded(allKeys(tree))} aria-label="Expand all" className="max-sm:size-11 max-sm:px-0">
          <Maximize2 className="size-4 sm:size-3.5" aria-hidden /> <span className="max-sm:sr-only">Expand all</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => setExpanded(new Set([ROOT_KEY]))} aria-label="Collapse all" className="max-sm:size-11 max-sm:px-0">
          <Minimize2 className="size-4 sm:size-3.5" aria-hidden /> <span className="max-sm:sr-only">Collapse all</span>
        </Button>
        {!vertical && <span className="ml-auto flex items-center gap-1" role="group" aria-label="Zoom">
          <Button variant="outline" size="sm" aria-label="Zoom out" disabled={zoomIndex === 0} onClick={() => changeZoom(Math.max(0, zoomIndex - 1))} className="size-11 px-0 sm:size-8">
            <Minus className="size-3.5" aria-hidden />
          </Button>
          <span className="min-w-12 text-center t-meta font-display font-semibold tabular-nums text-text-secondary" aria-live="polite">{Math.round(zoom * 100)}%</span>
          <Button variant="outline" size="sm" aria-label="Zoom in" disabled={zoomIndex === ZOOM_STEPS.length - 1} onClick={() => changeZoom(Math.min(ZOOM_STEPS.length - 1, zoomIndex + 1))} className="size-11 px-0 sm:size-8">
            <Plus className="size-3.5" aria-hidden />
          </Button>
          <Button variant="outline" size="sm" onClick={fit} aria-label="Fit to screen" className="max-sm:size-11 max-sm:px-0">
            <ScanLine className="size-4 sm:size-3.5" aria-hidden /> <span className="max-sm:sr-only">Fit</span>
          </Button>
        </span>}
      </div>

      {vertical ? (
        <div className={cn(PANEL_CLASS, 'p-3')}>
          <OrgChart root={root} ctx={ctx} />
        </div>
      ) : (
        <>
          <div
            ref={frameRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={cn(
              PANEL_CLASS,
              'relative max-h-[min(74svh,60rem)] min-h-80 overflow-auto overscroll-contain cursor-grab active:cursor-grabbing',
              'bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] bg-size-[1.25rem_1.25rem]',
            )}
          >
            <div ref={chartRef} style={{ zoom }} className="w-max min-w-full p-6 pb-10 sm:p-8 sm:pb-12">
              <OrgChart root={root} ctx={ctx} />
            </div>
          </div>
          <p className="t-meta font-display text-text-muted">Click a person to see their details. Drag the empty space to move around the chart.</p>
        </>
      )}

      <PersonDrawer
        userId={openUserId}
        tree={tree}
        stores={stores}
        departments={departments}
        online={online}
        onClose={() => setOpenUserId(null)}
        onOpenUser={setOpenUserId}
      />
    </div>
  );
};
