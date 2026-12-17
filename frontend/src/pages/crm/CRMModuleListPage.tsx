import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { copyToClipboard } from "../../lib/clipboard";
import { apiRequest } from "../../api/client";
import ModuleToolbar from "../../components/crm/ModuleToolbar";
import FilterSidebar from "../../components/crm/FilterSidebar";
import CRMPagination from "../../components/crm/CRMPagination";
import CRMTable from "../../components/crm/CRMTable";
import type { DensityMode } from "../../components/crm/CRMPageSettingsModal";
import {
  ActivityDetailModal,
  AddTagsModal,
  ConvertLeadModal,
  DeleteModal,
  LogCallModal,
  MassConvertModal,
  MassDeleteModal,
  MassUpdateModal,
  MeetingModal,
  NoteModal,
  ScheduleCallModal,
  SendEmailModal,
  TaskModal,
} from "../../components/crm/CRMActionModals";
import DashboardLayout from "../../components/layout/DashboardLayout";
import { distributeChartPercentages, filterRecords, sortRecords } from "../../lib/shared/crmHelpers";
import type { CRMModuleConfig, CRMRecord } from "../../lib/shared/crmTypes";

const CRM_CHART_COLORS = ["#2563eb", "#0ea5e9", "#14b8a6", "#f59e0b", "#8b5cf6", "#64748b"];

type CRMModuleListPageProps<T extends CRMRecord> = {
  config: CRMModuleConfig<T>;
  rows: T[];
  loading?: boolean;
  pageSize?: number;
  showNotes?: boolean;
  showActivity?: boolean;
  showActivityActions?: boolean;
  showActionsColumn?: boolean;
  showGlobalSearch?: boolean;
  onDeleteRow?: (id: string) => Promise<void>;
  renderTopContent?: (context: {
    rows: T[];
    processedRows: T[];
    paginatedRows: T[];
    loading: boolean;
  }) => ReactNode;
  hideFilterSidebar?: boolean;
  hideTable?: boolean;
};

type ModalState =
  | null
  | "send-email"
  | "add-tags"
  | "task"
  | "meeting"
  | "schedule-call"
  | "log-call"
  | "note"
  | "convert"
  | "delete"
  | "activity-detail"
  | "mass-delete"
  | "mass-update"
  | "mass-convert";

/** Extract display name from any CRM record */
function getRecordName(row: CRMRecord): string {
  const r = row as Record<string, unknown>;
  return String(r.leadName ?? r.contactName ?? r.accountName ?? r.dealName ?? "");
}

/** Extract email from any CRM record */
function getRecordEmail(row: CRMRecord): string {
  const r = row as Record<string, unknown>;
  return String(r.email ?? "");
}

export default function CRMModuleListPage<T extends CRMRecord>({
  config,
  rows,
  loading = false,
  pageSize = 10,
  showNotes = false,
  showActivity = false,
  showActivityActions = true,
  showActionsColumn = true,
  showGlobalSearch = false,
  onDeleteRow,
  renderTopContent,
  hideFilterSidebar = false,
  hideTable = false,
}: CRMModuleListPageProps<T>) {
  const navigate = useNavigate();

  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<"list" | "table" | "grid" | "kanban" | "chart">("table");
  const [sortState, setSortState] = useState<{
    key: string;
    direction: "asc" | "desc";
  } | null>(null);
  const [density, setDensity] = useState<DensityMode>(() => {
    try {
      const saved = localStorage.getItem(`crm_density_${config.module}`);
      if (saved === "compact" || saved === "normal" || saved === "comfortable") {
        return saved;
      }
    } catch {}
    return "normal";
  });

  const [currentPageSize, setCurrentPageSize] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`crm_pageSize_${config.module}`);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
    } catch {}
    return pageSize;
  });

  const [currentShowNotes, setCurrentShowNotes] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`crm_showNotes_${config.module}`);
      if (saved !== null) return saved === "true";
    } catch {}
    return showNotes;
  });

  const [currentShowActivity, setCurrentShowActivity] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`crm_showActivity_${config.module}`);
      if (saved !== null) return saved === "true";
    } catch {}
    return showActivity;
  });

  const [hiddenColumns, setHiddenColumns] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`crm_hiddenCols_${config.module}`);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [pinnedColumn, setPinnedColumn] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(`crm_pinnedCol_${config.module}`);
      if (saved) return saved;
    } catch {}
    return null;
  });

  const [columnFilters, setColumnFilters] = useState<Partial<Record<string, string>>>({});
  const [sidebarFilters, setSidebarFilters] = useState<Record<string, string | string[]>>({});
  const [globalSearch, setGlobalSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalState>(null);
  const [activeRow, setActiveRow] = useState<T | null>(null);
  const isFilterOpen = filterOpen ?? !hideFilterSidebar;

  useEffect(() => {
    setViewMode("table");
    setPage(1);
  }, [config.module]);

  const handleSetHiddenColumns = (hidden: string[]) => {
    setHiddenColumns(hidden);
    try {
      localStorage.setItem(`crm_hiddenCols_${config.module}`, JSON.stringify(hidden));
    } catch {}
  };

  const handleSetPinnedColumn = (pinned: string | null) => {
    setPinnedColumn(pinned);
    try {
      if (pinned) {
        localStorage.setItem(`crm_pinnedCol_${config.module}`, pinned);
      } else {
        localStorage.removeItem(`crm_pinnedCol_${config.module}`);
      }
    } catch {}
  };

  const handlePageSizeChange = (newSize: number) => {
    setCurrentPageSize(newSize);
    setPage(1);
    try {
      localStorage.setItem(`crm_pageSize_${config.module}`, String(newSize));
    } catch {}
  };

  const handleDensityChange = (newDensity: DensityMode) => {
    setDensity(newDensity);
    try {
      localStorage.setItem(`crm_density_${config.module}`, newDensity);
    } catch {}
  };

  const handleToggleShowNotes = (show: boolean) => {
    setCurrentShowNotes(show);
    try {
      localStorage.setItem(`crm_showNotes_${config.module}`, String(show));
    } catch {}
  };

  const handleToggleShowActivity = (show: boolean) => {
    setCurrentShowActivity(show);
    try {
      localStorage.setItem(`crm_showActivity_${config.module}`, String(show));
    } catch {}
  };

  const visibleColumns = useMemo(
    () => config.columns.filter((column) => !hiddenColumns.includes(column.key)),
    [config.columns, hiddenColumns]
  );

  const processedRows = useMemo(() => {
    const combined: Partial<Record<string, string>> = {};
    Object.entries(columnFilters).forEach(([key, value]) => {
      if (value !== undefined) combined[key] = value;
    });
    Object.entries(sidebarFilters).forEach(([key, value]) => {
      combined[key] = Array.isArray(value) ? value.join("\u001f") : value;
    });
    let output = filterRecords(rows, config.columns, combined, globalSearch);

    if (sortState) {
      output = sortRecords(
        output,
        sortState.key as keyof T & string,
        sortState.direction
      );
    }

    return output;
  }, [rows, config.columns, columnFilters, sidebarFilters, sortState, globalSearch]);

  const groupingColumn = useMemo(
    () =>
      config.columns.find((column) => /status|stage|category|type|rating|source|owner/i.test(column.key)) ??
      config.columns[0],
    [config.columns]
  );
  const getGroupingValue = useCallback(
    (row: T) =>
      groupingColumn
        ? String((row as Record<string, unknown>)[groupingColumn.key] ?? "").trim() || "Uncategorized"
        : "All Records",
    [groupingColumn]
  );
  const chartDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    processedRows.forEach((row) => {
      const group = getGroupingValue(row);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    });

    const sorted = [...counts.entries()].sort((left, right) => right[1] - left[1]);
    const entries = sorted.slice(0, 5).map(([name, count]) => ({ name, count }));
    const remaining = sorted.slice(5).reduce((total, [, count]) => total + count, 0);
    if (remaining > 0) entries.push({ name: "Other", count: remaining });

    const percentages = distributeChartPercentages(
      entries.map((entry) => entry.count),
      processedRows.length
    );

    return {
      groupLabel: groupingColumn?.label ?? "Records",
      data: entries.map((entry, index) => ({ ...entry, percentage: percentages[index] })),
    };
  }, [getGroupingValue, groupingColumn, processedRows]);
  const kanbanGroups = useMemo(() => {
    const counts = new Map<string, number>();
    processedRows.forEach((row) => {
      const group = getGroupingValue(row);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    });
    return [...counts.entries()].sort((left, right) => right[1] - left[1]);
  }, [getGroupingValue, processedRows]);

  const paginatedRows = useMemo(() => {
    const start = (page - 1) * currentPageSize;
    return processedRows.slice(start, start + currentPageSize);
  }, [page, currentPageSize, processedRows]);

  const openModal = (modal: ModalState, row: T) => {
    setActiveRow(row);
    setActiveModal(modal);
  };

  const closeModal = () => {
    setActiveModal(null);
    setActiveRow(null);
  };

  const [copyToast, setCopyToast] = useState<{
    visible: boolean;
    message: string;
    type: "success" | "error";
  }>({
    visible: false,
    message: "",
    type: "success",
  });

  const handleRowAction = (actionKey: string, row: T) => {
    if (actionKey === "copy-url") {
      const url = `${window.location.origin}${config.baseRoute}/${row.id}`;
      void copyToClipboard(url).then((success) => {
        if (success) {
          setCopyToast({
            visible: true,
            message: "URL copied to clipboard!",
            type: "success",
          });
        } else {
          setCopyToast({
            visible: true,
            message: "Failed to copy URL to clipboard.",
            type: "error",
          });
        }
        setTimeout(() => {
          setCopyToast((prev) => ({ ...prev, visible: false }));
        }, 2500);
      });
      return;
    }

    if (actionKey === "send-email") return openModal("send-email", row);
    if (actionKey === "add-tags") return openModal("add-tags", row);
    if (actionKey === "create-task") return openModal("task", row);
    if (actionKey === "create-meeting") return openModal("meeting", row);
    if (actionKey === "schedule-call") return openModal("schedule-call", row);
    if (actionKey === "log-call") return openModal("log-call", row);
    if (actionKey === "convert" && config.module === "leads") {
      return openModal("convert", row);
    }
    if (actionKey === "delete") return openModal("delete", row);
    if (actionKey === "edit") {
      if (config.module === "leads") {
        return navigate(`${config.baseRoute}/${row.id}/edit`);
      }
      if (config.module === "contacts" || config.module === "accounts") {
        return navigate(`${config.baseRoute}/${row.id}/edit`);
      }
      return navigate(`${config.baseRoute}/${row.id}`);
    }
  };

  const handleOpenRow = (row: T) => {
    navigate(`${config.baseRoute}/${row.id}`);
  };

  const handleDelete = async (): Promise<void> => {
    if (!activeRow) return;
    if (onDeleteRow) {
      await onDeleteRow(activeRow.id);
    }
  };

  const handleSaveNote = async (note: string): Promise<void> => {
    if (!activeRow) {
      throw new Error("No record selected.");
    }

    if (config.module === "leads") {
      const { addLeadNote } = await import("../../lib/api/leadsApi");
      await addLeadNote(activeRow.id, note);
      return;
    }

    if (config.module === "accounts") {
      const { addAccountNote } = await import("../../lib/api/accountsApi");
      await addAccountNote(activeRow.id, note);
      return;
    }

    if (config.module === "contacts") {
      const { addContactNote } = await import("../../lib/api/contactsApi");
      await addContactNote(activeRow.id, note);
      return;
    }

    if (config.module === "deals") {
      const { addDealNote } = await import("../../lib/api/dealsApi");
      await addDealNote(activeRow.id, note);
      return;
    }

    throw new Error("Notes are not enabled for this module.");
  };

  const handleSendEmail = async (payload: {
    to: string;
    subject: string;
    body: string;
    from_email?: string;
  }): Promise<void> => {
    if (!activeRow) {
      throw new Error("No record selected.");
    }

    if (config.module === "contacts") {
      const { sendContactEmail } = await import("../../lib/api/contactsApi");
      await sendContactEmail(activeRow.id, {
        subject: payload.subject,
        body: payload.body,
        to: payload.to,
      });
      return;
    }

    if (config.module === "accounts") {
      const { sendAccountEmail } = await import("../../lib/api/accountsApi");
      await sendAccountEmail(activeRow.id, {
        subject: payload.subject,
        body: payload.body,
        to: payload.to,
      });
      return;
    }

    if (config.module === "leads") {
      const { sendLeadEmail } = await import("../../lib/api/leadsApi");
      await sendLeadEmail(activeRow.id, {
        subject: payload.subject,
        body: payload.body,
        to: payload.to,
      });
      return;
    }

    throw new Error(`Send Email is not wired for the ${config.module} module yet.`);
  };

  const handleCreateTask = async (payload: {
    subject: string;
    description?: string;
  }): Promise<void> => {
    if (!activeRow) {
      throw new Error("No record selected.");
    }

    if (config.module === "contacts") {
      const { createContactTask } = await import("../../lib/api/contactsApi");
      await createContactTask(activeRow.id, payload);
    } else if (config.module === "deals") {
      const { createDealTask } = await import("../../lib/api/dealsApi");
      await createDealTask(activeRow.id, payload);
    } else if (config.module === "accounts") {
      const { createAccountTask } = await import("../../lib/api/accountsApi");
      await createAccountTask(activeRow.id, payload);
    } else if (config.module === "leads") {
      const { createLeadTask } = await import("../../lib/api/leadsApi");
      await createLeadTask(activeRow.id, payload);
    } else {
      throw new Error(`Task action is not available for ${config.module}.`);
    }

    // Also create a real Task record visible in the Tasks page
    await apiRequest("/tasks/", {
      method: "POST",
      body: JSON.stringify({
        subject: payload.subject,
        description: payload.description || "",
        status: "Not Started",
        priority: "Normal",
      }),
    });
  };

  const handleCreateMeeting = async (payload: {
    meeting_subject: string;
    agenda?: string;
  }): Promise<void> => {
    if (!activeRow) {
      throw new Error("No record selected.");
    }

    if (config.module === "deals") {
      const { scheduleDealMeeting } = await import("../../lib/api/dealsApi");
      await scheduleDealMeeting(activeRow.id, payload);
    } else if (config.module === "accounts") {
      const { scheduleAccountMeeting } = await import("../../lib/api/accountsApi");
      await scheduleAccountMeeting(activeRow.id, payload);
    } else if (config.module === "contacts") {
      const { scheduleContactMeeting } = await import("../../lib/api/contactsApi");
      await scheduleContactMeeting(activeRow.id, payload);
    } else if (config.module === "leads") {
      const { scheduleLeadMeeting } = await import("../../lib/api/leadsApi");
      await scheduleLeadMeeting(activeRow.id, payload);
    } else {
      throw new Error(`Meeting action is not available for ${config.module}.`);
    }

    // Also create a real Meeting record visible in the Meetings page
    const startDate = new Date();
    startDate.setMinutes(0, 0, 0);
    const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
    await apiRequest("/meetings/", {
      method: "POST",
      body: JSON.stringify({
        title: payload.meeting_subject,
        description: payload.agenda || "",
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        status: "Scheduled",
      }),
    });
  };

  const handleCallAction = async (payload: {
    call_summary: string;
    call_outcome?: string;
    call_type?: string;
    call_start_time?: string;
    reminder?: string;
    duration_minutes?: number;
    duration_seconds?: number;
    voice_recording?: string;
  }): Promise<void> => {
    if (!activeRow) {
      throw new Error("No record selected.");
    }
    console.log("Call action debug:", {
      module: config.module,
      activeRow,
      activeModal,
      payload,
    });

    const isLog = activeModal === "log-call";
    const callStartTime = payload.call_start_time ?? new Date().toISOString();

    if (config.module === "contacts") {
      const { logContactCall } = await import("../../lib/api/contactsApi");
      await logContactCall(activeRow.id, payload);
    } else if (config.module === "deals") {
      const { logDealCall } = await import("../../lib/api/dealsApi");
      await logDealCall(activeRow.id, payload);
    } else if (config.module === "accounts") {
      const { logAccountCall } = await import("../../lib/api/accountsApi");
      await logAccountCall(activeRow.id, payload);
    } else if (config.module === "leads") {
      const { logLeadCall } = await import("../../lib/api/leadsApi");
      await logLeadCall(activeRow.id, payload);
      // For leads, log_call backend creates the Call record — skip duplicate
      return;
    } else {
      throw new Error(`Call action is not available for ${config.module}.`);
    }

    // Create a Call record visible in the Calls page (for non-lead modules)
    await apiRequest("/calls/", {
      method: "POST",
      body: JSON.stringify({
        subject: payload.call_summary,
        call_type: payload.call_type ?? "Outbound",
        call_status: isLog ? "Completed" : "Scheduled",
        call_start_time: callStartTime,
        duration_minutes: payload.duration_minutes ?? 0,
        duration_seconds: payload.duration_seconds ?? 0,
        purpose: payload.call_outcome || "",
        reminder: payload.reminder ?? "None",
        voice_recording: payload.voice_recording ?? "",
      }),
    });
  };

  const handleConvertLead = async (payload: {
    create_deal: boolean;
    deal_name?: string;
  }): Promise<void> => {
    if (!activeRow || config.module !== "leads") {
      throw new Error("Convert is only available for leads.");
    }

    const { convertLead } = await import("../../lib/api/leadsApi");
    await convertLead(activeRow.id, payload);
  };

  const targetIds = selectedIds.length > 0 ? selectedIds : processedRows.map((r) => r.id);
  const isSelection = selectedIds.length > 0;
  const targetCount = targetIds.length;

  const handleMassDelete = async (): Promise<void> => {
    if (targetIds.length === 0) return;
    if (config.module === "leads") {
      await apiRequest(`${config.baseRoute}/bulk-delete/`, {
        method: "POST",
        body: JSON.stringify({ ids: targetIds }),
      });
    } else {
      await Promise.all(
        targetIds.map((id) =>
          apiRequest(`${config.baseRoute}/${id}/`, { method: "DELETE" })
        )
      );
    }
    // Reload the page to reflect deleted records
    window.location.reload();
  };

  const handleMassUpdate = async (updates: Record<string, string>): Promise<void> => {
    if (targetIds.length === 0) return;
    await Promise.all(
      targetIds.map((id) =>
        apiRequest(`${config.baseRoute}/${id}/`, {
          method: "PATCH",
          body: JSON.stringify(updates),
        })
      )
    );
    window.location.reload();
  };

  const handleMassConvert = async (): Promise<void> => {
    if (config.module !== "leads" || targetIds.length === 0) return;
    const { convertLead } = await import("../../lib/api/leadsApi");
    await Promise.all(
      targetIds.map((id) =>
        convertLead(id, { create_deal: true })
      )
    );
    window.location.reload();
  };

  const recordName = activeRow ? getRecordName(activeRow as CRMRecord) : "";
  const recordEmail = activeRow ? getRecordEmail(activeRow as CRMRecord) : "";

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <ModuleToolbar
          viewName={config.subtitle}
          createButtonLabel={`Create ${config.title.slice(0, -1)}`}
          globalSearch={showGlobalSearch ? globalSearch : undefined}
          onGlobalSearchChange={
            showGlobalSearch
              ? (value) => {
                  setGlobalSearch(value);
                  setPage(1);
                }
              : undefined
          }
          globalSearchPlaceholder={`Search ${config.title.toLowerCase()}`}
          massDeleteLabel={
            ["accounts", "leads", "deals", "contacts"].includes(config.module)
              ? "Delete"
              : undefined
          }
          sortFields={config.sortFields}
          sortFieldKeyMap={config.sortFieldKeyMap}
          isFilterOpen={isFilterOpen}
          onToggleFilter={() => {
            if (!config.filterSections) return;
            setFilterOpen((prev) => !(prev ?? !hideFilterSidebar));
          }}
          onCreateClick={() => navigate(`${config.baseRoute}/create`)}
          onApplySort={
            config.sortFieldKeyMap
              ? (columnKey, direction) => {
                  if (!columnKey) {
                    setSortState(null);
                    return;
                  }
                  setSortState({ key: columnKey, direction });
                }
              : undefined
          }
          onMassAction={(action) => setActiveModal(action)}
          columns={config.columns}
          hiddenColumns={hiddenColumns}
          onSetHiddenColumns={handleSetHiddenColumns}
          pinnedColumn={pinnedColumn}
          onSetPinnedColumn={handleSetPinnedColumn}
          pageSize={currentPageSize}
          onPageSizeChange={handlePageSizeChange}
          density={density}
          onDensityChange={handleDensityChange}
          showNotes={currentShowNotes}
          onToggleShowNotes={handleToggleShowNotes}
          showActivity={currentShowActivity}
          onToggleShowActivity={handleToggleShowActivity}
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            setViewMode(mode);
            setPage(1);
          }}
          showViewModeControls
          sortState={sortState}
          moduleName={config.title}
        />

        <div className="flex gap-3">
          {config.filterSections && isFilterOpen && (
            <FilterSidebar
              title={`Filter ${config.title} by`}
              sections={config.filterSections}
              onApply={(filters) => {
                setSidebarFilters(filters);
                setPage(1);
              }}
              onClear={() => {
                setSidebarFilters({});
                setPage(1);
              }}
            />
          )}

          <div className="min-w-0 flex-1">
            {renderTopContent?.({
              rows,
              processedRows,
              paginatedRows,
              loading,
            })}

            {hideTable ? null : loading ? (
              <div className="flex min-h-[400px] items-center justify-center rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center gap-3 text-slate-500">
                  <svg className="h-5 w-5 animate-spin text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  <span className="text-sm font-medium">Loading {config.title ?? "records"}…</span>
                </div>
              </div>
            ) : (
              <>
                {viewMode === "table" && (
                  <CRMTable
                    rows={paginatedRows}
                    columns={visibleColumns}
                    rowActions={config.rowActions}
                    selectedIds={selectedIds}
                    hiddenColumns={hiddenColumns}
                    pinnedColumn={pinnedColumn}
                    columnFilters={columnFilters}
                    showNotes={currentShowNotes}
                    showActivity={currentShowActivity}
                    showActivityActions={showActivityActions}
                    showActionsColumn={showActionsColumn}
                    density={density}
                    onToggleAll={(checked) => {
                      if (!checked) {
                        setSelectedIds([]);
                        return;
                      }
                      setSelectedIds(paginatedRows.map((row) => row.id));
                    }}
                    onToggleRow={(id, checked) => {
                      if (!checked) {
                        setSelectedIds((prev) => prev.filter((item) => item !== id));
                        return;
                      }

                      setSelectedIds((prev) =>
                        prev.includes(id) ? prev : [...prev, id]
                      );
                    }}
                    onOpenRow={handleOpenRow}
                    onOpenNotes={(row) => openModal("note", row)}
                    onActivityBadgeClick={(row) => openModal("activity-detail", row)}
                    onOpenActivityAction={(row, actionKey) => {
                      if (actionKey === "create-task") openModal("task", row);
                      if (actionKey === "create-meeting") openModal("meeting", row);
                      if (actionKey === "schedule-call") openModal("schedule-call", row);
                      if (actionKey === "log-call") openModal("log-call", row);
                    }}
                    onRowAction={handleRowAction}
                    onSortColumn={(columnKey, direction) =>
                      setSortState({ key: columnKey, direction })
                    }
                    onToggleHideColumn={(columnKey) => {
                      const next = hiddenColumns.includes(columnKey)
                        ? hiddenColumns.filter((item) => item !== columnKey)
                        : [...hiddenColumns, columnKey];
                      handleSetHiddenColumns(next);

                      if (pinnedColumn === columnKey) {
                        handleSetPinnedColumn(null);
                      }
                    }}
                    onTogglePinColumn={(columnKey) =>
                      handleSetPinnedColumn(pinnedColumn === columnKey ? null : columnKey)
                    }
                    onFilterColumn={(columnKey, value) =>
                      setColumnFilters((prev) => ({ ...prev, [columnKey]: value }))
                    }
                  />
                )}

                {viewMode === "list" && (
                  <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {paginatedRows.map((row) => {
                      const values = row as Record<string, unknown>;
                      const title = String(values[config.nameKey] || `Record #${row.id}`);
                      const subtitle = String(values[config.subtitleKey] ?? "");
                      const isSelected = selectedIds.includes(row.id);

                      return (
                        <div key={row.id} className="flex items-center gap-4 p-4 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            aria-label={`Select ${title}`}
                            checked={isSelected}
                            onChange={(event) =>
                              setSelectedIds((previous) =>
                                event.target.checked
                                  ? [...new Set([...previous, row.id])]
                                  : previous.filter((item) => item !== row.id)
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => handleOpenRow(row)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="block truncate font-semibold text-slate-900 hover:text-blue-600">{title}</span>
                            <span className="mt-1 block truncate text-xs text-slate-500">{subtitle}</span>
                          </button>
                          <div className="hidden max-w-[50%] flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-slate-500 md:flex">
                            {visibleColumns
                              .filter((column) => column.key !== config.nameKey && column.key !== config.subtitleKey)
                              .slice(0, 3)
                              .map((column) => (
                                <span key={column.key} className="truncate">
                                  {String(values[column.key] ?? "")}
                                </span>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                    {paginatedRows.length === 0 && (
                      <p className="p-8 text-center text-sm text-slate-500">No records match the current filters.</p>
                    )}
                  </div>
                )}

                {viewMode === "grid" && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {paginatedRows.map((row) => {
                      const values = row as Record<string, unknown>;
                      const title = String(values[config.nameKey] || `Record #${row.id}`);
                      const subtitle = String(values[config.subtitleKey] ?? "");

                      return (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => handleOpenRow(row)}
                          className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-md"
                        >
                          <h3 className="truncate font-semibold text-slate-900">{title}</h3>
                          <p className="mt-1 truncate text-sm text-slate-500">{subtitle}</p>
                          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                            {visibleColumns
                              .filter((column) => column.key !== config.nameKey && column.key !== config.subtitleKey)
                              .slice(0, 3)
                              .map((column) => (
                                <div key={column.key} className="flex justify-between gap-3 text-xs">
                                  <span className="text-slate-500">{column.label}</span>
                                  <span className="truncate font-medium text-slate-700">{String(values[column.key] ?? "-")}</span>
                                </div>
                              ))}
                          </div>
                        </button>
                      );
                    })}
                    {paginatedRows.length === 0 && (
                      <p className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                        No records match the current filters.
                      </p>
                    )}
                  </div>
                )}

                {viewMode === "kanban" && (
                  kanbanGroups.length ? (
                    <div className="flex gap-4 overflow-x-auto pb-2">
                      {kanbanGroups.map(([group, count]) => (
                        <section key={group} className="w-72 shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="mb-3 flex items-center justify-between">
                            <h3 className="font-semibold text-slate-700">{group}</h3>
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">{count}</span>
                          </div>
                          <div className="space-y-2">
                            {processedRows
                              .filter((row) => getGroupingValue(row) === group)
                              .map((row) => {
                                const values = row as Record<string, unknown>;
                                const title = String(values[config.nameKey] || `Record #${row.id}`);
                                return (
                                  <button
                                    key={row.id}
                                    type="button"
                                    onClick={() => handleOpenRow(row)}
                                    className="block w-full rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-blue-400"
                                  >
                                    <span className="block truncate text-sm font-medium text-slate-800">{title}</span>
                                    <span className="mt-1 block truncate text-xs text-slate-500">
                                      {String(values[config.subtitleKey] ?? "")}
                                    </span>
                                  </button>
                                );
                              })}
                          </div>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                      No records match the current filters.
                    </div>
                  )
                )}

                {viewMode === "chart" && (
                  <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h3 className="text-lg font-semibold text-slate-900">{config.title} Distribution</h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Records grouped by {chartDistribution.groupLabel.toLowerCase()}
                    </p>
                    {chartDistribution.data.length === 0 ? (
                      <div className="flex min-h-64 items-center justify-center text-sm text-slate-500">
                        No records match the current filters.
                      </div>
                    ) : (
                      <div className="mt-5 grid items-center gap-6 md:grid-cols-[minmax(280px,360px)_1fr]">
                        <div className="relative h-[300px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={chartDistribution.data}
                                dataKey="count"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={70}
                                outerRadius={118}
                                paddingAngle={3}
                                stroke="#ffffff"
                                strokeWidth={3}
                              >
                                {chartDistribution.data.map((entry, index) => (
                                  <Cell
                                    key={entry.name}
                                    fill={CRM_CHART_COLORS[index % CRM_CHART_COLORS.length]}
                                  />
                                ))}
                              </Pie>
                              <Tooltip formatter={(value) => [`${value} records`, "Count"]} />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-2xl font-bold text-slate-800">{processedRows.length}</span>
                            <span className="text-[11px] text-slate-500">TOTAL RECORDS</span>
                          </div>
                        </div>
                        <div className="space-y-3">
                          {chartDistribution.data.map((entry, index) => (
                            <div key={entry.name} className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-4 py-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  className="h-3 w-3 shrink-0 rounded-full"
                                  style={{ backgroundColor: CRM_CHART_COLORS[index % CRM_CHART_COLORS.length] }}
                                />
                                <span className="truncate text-sm font-medium text-slate-700">{entry.name}</span>
                              </div>
                              <span className="shrink-0 text-sm font-semibold text-slate-900">
                                {entry.count} <span className="font-normal text-slate-500">({entry.percentage.toFixed(2)}%)</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}

            {!hideTable && !loading && processedRows.length > currentPageSize && (
              <CRMPagination
                page={page}
                pageSize={currentPageSize}
                totalItems={processedRows.length}
                onPageChange={setPage}
              />
            )}
          </div>
        </div>
      </div>

      <SendEmailModal
        open={activeModal === "send-email"}
        onClose={closeModal}
        toEmail={recordEmail}
        recordName={recordName}
        onSend={handleSendEmail}
      />
      <AddTagsModal
        open={activeModal === "add-tags"}
        onClose={closeModal}
        recordName={recordName}
      />
      <TaskModal
        open={activeModal === "task"}
        onClose={closeModal}
        recordName={recordName}
        onSave={handleCreateTask}
      />
      <MeetingModal
        open={activeModal === "meeting"}
        onClose={closeModal}
        recordName={recordName}
        onSave={handleCreateMeeting}
      />
      <ScheduleCallModal
        open={activeModal === "schedule-call"}
        onClose={closeModal}
        recordName={recordName}
        onSave={handleCallAction}
      />
      <LogCallModal
        open={activeModal === "log-call"}
        onClose={closeModal}
        recordName={recordName}
        onSave={handleCallAction}
      />
      <NoteModal
        open={activeModal === "note"}
        onClose={closeModal}
        recordName={recordName}
        onSave={handleSaveNote}
      />
      <ConvertLeadModal
        open={activeModal === "convert"}
        onClose={closeModal}
        leadName={recordName}
        onConvert={handleConvertLead}
      />
      <DeleteModal
        open={activeModal === "delete"}
        onClose={closeModal}
        onConfirm={handleDelete}
        recordName={recordName}
      />
      <ActivityDetailModal
        open={activeModal === "activity-detail"}
        onClose={closeModal}
        activity={(activeRow as { nextActivity?: { date: string; type: "call" | "task" | "meeting" | "other"; action: string } } | null)?.nextActivity}
        recordName={recordName}
        onViewLead={config.module === "leads" && activeRow ? () => navigate(`${config.baseRoute}/${activeRow.id}`) : undefined}
      />
      <MassDeleteModal
        open={activeModal === "mass-delete"}
        onClose={closeModal}
        count={targetCount}
        isSelection={isSelection}
        onConfirm={handleMassDelete}
      />
      <MassUpdateModal
        open={activeModal === "mass-update"}
        onClose={closeModal}
        count={targetCount}
        module={config.module}
        onConfirm={handleMassUpdate}
      />
      <MassConvertModal
        open={activeModal === "mass-convert"}
        onClose={closeModal}
        count={targetCount}
        onConfirm={handleMassConvert}
      />
      {copyToast.visible && (
        <div className="fixed bottom-6 right-6 z-[100] flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl transition-all">
          {copyToast.type === "success" ? (
            <CheckCircle2 size={18} className="text-emerald-400" />
          ) : (
            <AlertCircle size={18} className="text-rose-400" />
          )}
          <span>{copyToast.message}</span>
        </div>
      )}
    </DashboardLayout>
  );
}
