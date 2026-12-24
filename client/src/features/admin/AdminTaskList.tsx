import { useState } from "react";
import { ClipboardList, Users, FileDown } from "lucide-react";
import { Button, Breadcrumbs, Combobox } from "../../components";
import { useAssignableUsersQuery } from "../tasks/hook";
import { TaskList } from "../tasks";
import { ExportDialog } from "../reports";
import { TEAM_DELEGATIONS_BREADCRUMBS } from "./adminBreadcrumbs";

export const AdminTaskList = () => {
  const { data: users = [] } = useAssignableUsersQuery();
  const [userId, setUserId] = useState("");
  const [showExport, setShowExport] = useState(false);

  return (
    <div className="flex flex-col gap-6 w-full">
        <Breadcrumbs items={TEAM_DELEGATIONS_BREADCRUMBS} />

        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-border">

          <div className="flex items-start gap-4">
            <div className="flex items-center justify-center size-12 rounded-2xl bg-primary-500/10 text-primary-700 dark:text-primary-300 border border-primary-500/20 shrink-0">
              <ClipboardList className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1">
              <h1 className="t-section font-display font-bold text-text">
                Team delegations
              </h1>
              <p className="hidden sm:block text-sm text-text-muted max-w-lg leading-relaxed">
                Every delegation across the organization. Filter by person, department, status or date to narrow your view.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">

            <Combobox
              value={userId}
              onChange={setUserId}
              options={users.map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName ?? ""}`.trim() }))}
              emptyOptionLabel="All people"
              label="Person"
              searchPlaceholder="Search people…"
              icon={Users}
              className="min-w-0 flex-1 sm:w-56"
            />

            <Button variant="secondary" className="gap-2 shrink-0 pointer-coarse:min-h-11" aria-label="Export delegations" onClick={() => setShowExport(true)}>
              <FileDown className="w-4 h-4" />
              <span className="hidden sm:inline">Export</span>
            </Button>

          </div>
        </header>

        <section aria-label="Delegation List" className="flex flex-col flex-1">
          <TaskList userId={userId || undefined} hideHeader />
        </section>

        {showExport && (
          <ExportDialog
            reportModule="tasks"
            title="Export delegations"
            description="Download delegations by department: a summary, a week or month breakdown, and every delegation in the period."
            onClose={() => setShowExport(false)}
          />
        )}
    </div>
  );
};
