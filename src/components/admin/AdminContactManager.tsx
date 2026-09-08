"use client";

import { ChangeEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { FormInput, FormSelect, FormTextarea } from "../forms";
import { apiFetch } from "../../lib/apiFetch";
import { assetUrl, withBasePath } from "../../lib/basePath";

interface ContactItem {
  id: number;
  sender_name: string;
  email: string;
  phone: string | null;
  line_id: string | null;
  facebook_url: string | null;
  instagram_handle: string | null;
  subject: string;
  message: string;
  file_url: string | null;
  status: "new" | "in_progress" | "closed";
  created_at: string;
}

interface ContactMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface ContactKpi {
  total: number;
  newCount: number;
  inProgressCount: number;
  closedCount: number;
  overdueNewCount: number;
}

interface ContactTrendPoint {
  date: string;
  total: number;
}

interface TrendComparison {
  currentTotal: number;
  previousTotal: number;
  changePercent: number | null;
}

type ChangeDisplayMode = "percent" | "absolute";

const PAGE_SIZE = 10;
const SLA_DAYS = Number(process.env.NEXT_PUBLIC_LEAD_SLA_DAYS || "3") > 0
  ? Number(process.env.NEXT_PUBLIC_LEAD_SLA_DAYS || "3")
  : 3;
const BAR_HEIGHT_CLASSES = [
  "h-[6%]",
  "h-[12%]",
  "h-[18%]",
  "h-[24%]",
  "h-[30%]",
  "h-[36%]",
  "h-[42%]",
  "h-[48%]",
  "h-[54%]",
  "h-[60%]",
  "h-[66%]",
  "h-[72%]",
  "h-[78%]",
  "h-[84%]",
  "h-[90%]",
  "h-[96%]",
] as const;
const AVG_LINE_TOP_CLASSES = [
  "top-[94%]",
  "top-[88%]",
  "top-[82%]",
  "top-[76%]",
  "top-[70%]",
  "top-[64%]",
  "top-[58%]",
  "top-[52%]",
  "top-[46%]",
  "top-[40%]",
  "top-[34%]",
  "top-[28%]",
  "top-[22%]",
  "top-[16%]",
  "top-[10%]",
  "top-[4%]",
] as const;

export function AdminContactManager() {
  const router = useRouter();
  const t = useTranslations("admin");
  const locale = useLocale();
  const [items, setItems] = useState<ContactItem[]>([]);
  const [query, setQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "new" | "in_progress" | "closed">("all");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [meta, setMeta] = useState<ContactMeta>({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 });
  const [kpi, setKpi] = useState<ContactKpi>({
    total: 0,
    newCount: 0,
    inProgressCount: 0,
    closedCount: 0,
    overdueNewCount: 0,
  });
  const [trendWindow, setTrendWindow] = useState<7 | 30>(7);
  const [trend, setTrend] = useState<ContactTrendPoint[]>([]);
  const [trendComparison, setTrendComparison] = useState<TrendComparison | null>(null);
  const [changeDisplayMode, setChangeDisplayMode] = useState<ChangeDisplayMode>("percent");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedContact, setSelectedContact] = useState<ContactItem | null>(null);
  const [isSavingContact, setIsSavingContact] = useState(false);
  const [isConfirmingBulkDelete, setIsConfirmingBulkDelete] = useState(false);

  function statusLabel(status: ContactItem["status"]): string {
    if (status === "in_progress") {
      return t("statusInProgress");
    }
    if (status === "closed") {
      return t("statusClosed");
    }
    return t("statusNew");
  }

  function dateLocale(): string {
    return locale === "en" ? "en-GB" : "th-TH";
  }

  useEffect(() => {
    void fetchContacts();
  }, [page, fromDate, toDate, statusFilter]);

  useEffect(() => {
    void fetchKpi();
  }, []);

  useEffect(() => {
    void fetchTrend(trendWindow);
  }, [trendWindow]);

  async function fetchKpi() {
    try {
      const response = await apiFetch("/api/admin/contacts/kpi", { cache: "no-store" });
      const result = await response.json();

      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (response.ok && result.success) {
        setKpi(result.data as ContactKpi);
      }
    } catch {
      setKpi((prev) => prev);
    }
  }

  async function fetchTrend(days: 7 | 30) {
    try {
      const response = await apiFetch(`/api/admin/contacts/trend?days=${days}`, { cache: "no-store" });
      const result = await response.json();

      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (response.ok && result.success) {
        setTrend(result.data as ContactTrendPoint[]);
        setTrendComparison((result.meta?.comparison || null) as TrendComparison | null);
      }
    } catch {
      setTrend((prev) => prev);
      setTrendComparison((prev) => prev);
    }
  }

  async function fetchContacts(search = query, targetPage = page) {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        q: search,
        page: String(targetPage),
        limit: String(PAGE_SIZE),
      });

      if (fromDate) {
        params.set("from", fromDate);
      }

      if (toDate) {
        params.set("to", toDate);
      }

      if (statusFilter !== "all") {
        params.set("status", statusFilter);
      }

      const response = await apiFetch(`/api/admin/contacts?${params.toString()}`, { cache: "no-store" });
      const result = await response.json();

      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load contacts.");
      }

      setItems(result.data as ContactItem[]);
      setMeta(result.meta as ContactMeta);
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load contacts.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    await fetchContacts(query, 1);
  }

  async function handleDelete(id: number) {
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch(`/api/admin/contacts/${id}`, {
        method: "DELETE",
      });
      const result = await response.json();

      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to delete contact.");
      }

      setMessage("Contact submission deleted.");
      await fetchContacts();
      await fetchKpi();
      await fetchTrend(trendWindow);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete contact.");
    }
  }

  async function handleStatusUpdate(id: number, status: "new" | "in_progress" | "closed") {
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch(`/api/admin/contacts/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();

      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to update contact status.");
      }

      setMessage("Lead status updated.");
      await fetchContacts();
      await fetchKpi();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update contact status.");
    }
  }

  function updateSelectedContactField<K extends keyof ContactItem>(field: K, value: ContactItem[K]) {
    setSelectedContact((prev) => {
      if (!prev) {
        return prev;
      }

      return {
        ...prev,
        [field]: value,
      };
    });
  }

  async function handleSaveSelectedContact() {
    if (!selectedContact) {
      return;
    }

    setError(null);
    setMessage(null);
    setIsSavingContact(true);

    try {
      const response = await apiFetch(`/api/admin/contacts/${selectedContact.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender_name: selectedContact.sender_name,
          email: selectedContact.email,
          phone: selectedContact.phone,
          line_id: selectedContact.line_id,
          facebook_url: selectedContact.facebook_url,
          instagram_handle: selectedContact.instagram_handle,
          subject: selectedContact.subject,
          message: selectedContact.message,
          status: selectedContact.status,
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to update contact.");
      }

      setMessage("Contact updated.");
      setSelectedContact(null);
      await fetchContacts();
      await fetchKpi();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update contact.");
    } finally {
      setIsSavingContact(false);
    }
  }

  function getStatusPillClass(status: "new" | "in_progress" | "closed") {
    if (status === "new") {
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    }
    if (status === "in_progress") {
      return "bg-amber-50 text-amber-700 border-amber-200";
    }
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }

  function getLeadAgeDays(createdAt: string): number {
    const created = new Date(createdAt).getTime();
    const now = Date.now();
    const diff = Math.max(0, now - created);
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) {
      return;
    }

    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch("/api/admin/contacts/bulk-delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const result = await response.json();

      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to delete selected contacts.");
      }

      setMessage(`Deleted ${result.deletedCount} contact(s).`);
      setIsConfirmingBulkDelete(false);
      await fetchContacts();
      await fetchKpi();
      await fetchTrend(trendWindow);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete selected contacts.");
    }
  }

  function toggleSelection(id: number) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function toggleSelectAll() {
    const currentIds = items.map((item) => item.id);
    const allSelected = currentIds.length > 0 && currentIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allSelected ? [] : currentIds);
  }

  function getBarHeightClass(value: number, maxValue: number): string {
    const ratio = maxValue > 0 ? value / maxValue : 0;
    const index = Math.max(0, Math.min(BAR_HEIGHT_CLASSES.length - 1, Math.round(ratio * (BAR_HEIGHT_CLASSES.length - 1))));
    return BAR_HEIGHT_CLASSES[index];
  }

  function formatDateLabel(value: string): string {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return value;
    }

    return parsed.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
  }

  function getAverageLineTopClass(average: number, maxValue: number): string {
    const ratio = maxValue > 0 ? average / maxValue : 0;
    const index = Math.max(0, Math.min(AVG_LINE_TOP_CLASSES.length - 1, Math.round(ratio * (AVG_LINE_TOP_CLASSES.length - 1))));
    return AVG_LINE_TOP_CLASSES[index];
  }

  function renderTrendChange(): string {
    if (!trendComparison) {
      return "n/a";
    }

    const absoluteChange = trendComparison.currentTotal - trendComparison.previousTotal;
    if (changeDisplayMode === "absolute") {
    return `${absoluteChange >= 0 ? "+" : ""}${absoluteChange} ${t("leadsUnit")}`;
    }

    if (trendComparison.changePercent === null) {
      return "n/a";
    }

    return `${trendComparison.changePercent >= 0 ? "+" : ""}${trendComparison.changePercent.toFixed(1)}%`;
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <a
          href={withBasePath(`/api/admin/contacts/export?q=${encodeURIComponent(query)}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}&status=${encodeURIComponent(statusFilter)}`)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          {t("exportCsv")}
        </a>
      </div>

      <form className="mt-4 flex flex-wrap gap-2.5" onSubmit={handleSearch}>
        <FormInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("searchPlaceholder")}
          containerClassName="min-w-[240px] flex-1"
          inputClassName="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-indigo-600"
        />
        <button
          type="submit"
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          {t("search")}
        </button>
        <FormInput
          type="date"
          value={fromDate}
          onChange={(event) => setFromDate(event.target.value)}
          inputClassName="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-indigo-600"
          containerClassName="flex-none"
        />
        <FormInput
          type="date"
          value={toDate}
          onChange={(event) => setToDate(event.target.value)}
          inputClassName="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-indigo-600"
          containerClassName="flex-none"
        />
        <button
          type="button"
          onClick={() => {
            setFromDate("");
            setToDate("");
            setQuery("");
            setPage(1);
            void fetchContacts("", 1);
          }}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          {t("clear")}
        </button>
        <FormSelect
          id="statusFilter"
          value={statusFilter}
          onChange={(event: ChangeEvent<HTMLSelectElement>) => setStatusFilter(event.target.value as "all" | "new" | "in_progress" | "closed")}
          selectClassName="rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-indigo-600"
          containerClassName="flex-none"
          options={[
            { value: "all", label: t("allStatus") },
            { value: "new", label: t("statusNew") },
            { value: "in_progress", label: t("statusInProgress") },
            { value: "closed", label: t("statusClosed") },
          ]}
        />
      </form>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-slate-500">{t("kpiTotal")}</p>
          <p className="mt-1 text-xl font-semibold text-slate-900">{kpi.total}</p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-indigo-600">{t("statusNew")}</p>
          <p className="mt-1 text-xl font-semibold text-indigo-700">{kpi.newCount}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-amber-600">{t("statusInProgress")}</p>
          <p className="mt-1 text-xl font-semibold text-amber-700">{kpi.inProgressCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-emerald-600">{t("statusClosed")}</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700">{kpi.closedCount}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-rose-600">{t("kpiOverdue")}</p>
          <p className="mt-1 text-xl font-semibold text-rose-700">{kpi.overdueNewCount}</p>
          <p className="mt-0.5 text-[11px] text-rose-700/80">SLA ≥ {SLA_DAYS}d</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800">{t("leadTrend")}</p>
            {trendComparison ? (
              <p className="mt-0.5 text-xs text-slate-600">
                {t("trendCurrent")}: <span className="font-semibold text-slate-800">{trendComparison.currentTotal}</span>
                {" · "}
                {t("trendPrevious")}: <span className="font-semibold text-slate-800">{trendComparison.previousTotal}</span>
                {" · "}
                {t("trendChange")}:{" "}
                <span
                  className={
                    trendComparison.changePercent === null
                      ? "font-semibold text-slate-700"
                      : trendComparison.changePercent >= 0
                        ? "font-semibold text-emerald-700"
                        : "font-semibold text-rose-700"
                  }
                >
                  {renderTrendChange()}
                </span>
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={withBasePath(`/api/admin/contacts/trend/export?days=${trendWindow}&window=current`)}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100"
            >
              {t("exportCurrent")}
            </a>
            <a
              href={withBasePath(`/api/admin/contacts/trend/export?days=${trendWindow}&window=previous`)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              {t("exportPrevious")}
            </a>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTrendWindow(7)}
                className={`rounded-md px-2.5 py-1 transition ${
                  trendWindow === 7 ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-800"
                }`}
              >
                7d
              </button>
              <button
                type="button"
                onClick={() => setTrendWindow(30)}
                className={`rounded-md px-2.5 py-1 transition ${
                  trendWindow === 30 ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-800"
                }`}
              >
                30d
              </button>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setChangeDisplayMode("percent")}
                className={`rounded-md px-2.5 py-1 transition ${
                  changeDisplayMode === "percent"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-800"
                }`}
              >
                %
              </button>
              <button
                type="button"
                onClick={() => setChangeDisplayMode("absolute")}
                className={`rounded-md px-2.5 py-1 transition ${
                  changeDisplayMode === "absolute"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-800"
                }`}
              >
                Abs
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3">
          {trend.length === 0 ? (
            <p className="text-sm text-slate-500">{t("noTrend")}</p>
          ) : (
            (() => {
              const maxValue = Math.max(1, ...trend.map((item) => item.total));
              const average = trend.reduce((sum, item) => sum + item.total, 0) / Math.max(1, trend.length);

              return (
                <div className="relative flex h-28 items-end gap-1 rounded-lg border border-slate-100 bg-white p-2.5">
                  <div className="pointer-events-none absolute inset-x-2.5 top-[25%] border-t border-slate-200/80" />
                  <div className="pointer-events-none absolute inset-x-2.5 top-[50%] border-t border-slate-200/80" />
                  <div className="pointer-events-none absolute inset-x-2.5 top-[75%] border-t border-slate-200/80" />
                  <div className={`pointer-events-none absolute inset-x-2.5 border-t border-dashed border-amber-400/90 ${getAverageLineTopClass(average, maxValue)}`} />
                  {trend.map((point) => (
                    <div key={point.date} className="group relative flex min-w-0 flex-1 items-end justify-center">
                      <div className={`w-full rounded-t bg-indigo-500/85 transition group-hover:bg-indigo-600 ${getBarHeightClass(point.total, maxValue)}`} />
                      <div className="pointer-events-none absolute -top-8 rounded-md bg-slate-900 px-2 py-1 text-[10px] text-white opacity-0 transition group-hover:opacity-100">
                        {formatDateLabel(point.date)}: {point.total}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()
          )}
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>{trend[0]?.date ? formatDateLabel(trend[0].date) : "-"}</span>
            <span>{trend[trend.length - 1]?.date ? formatDateLabel(trend[trend.length - 1].date) : "-"}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={items.length > 0 && items.every((item) => selectedIds.includes(item.id))}
            onChange={toggleSelectAll}
          />
          {t("selectAll")}
        </label>

        <button
          type="button"
          onClick={() => setIsConfirmingBulkDelete(true)}
          disabled={selectedIds.length === 0 || isLoading}
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t("deleteSelected", { count: selectedIds.length })}
        </button>
      </div>

      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
      {message ? <p className="mt-3 text-sm text-emerald-700">{message}</p> : null}

      {isLoading ? <p className="mt-3 text-sm text-slate-500">{t("loadingContacts")}</p> : null}

      {!isLoading && items.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">{t("noContacts")}</p>
      ) : null}

      {!isLoading && items.length > 0 ? (
        <>
          <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.14em] text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">
                    <span className="sr-only">Select</span>
                  </th>
                  <th className="py-2.5 pr-3 font-medium">{t("colName")}</th>
                  <th className="py-2.5 pr-3 font-medium">{t("colEmail")}</th>
                  <th className="py-2.5 pr-3 font-medium">{t("colSubject")}</th>
                  <th className="py-2.5 pr-3 font-medium">{t("colStatus")}</th>
                  <th className="py-2.5 pr-3 font-medium">{t("colSla")}</th>
                  <th className="py-2.5 pr-3 font-medium">{t("colDate")}</th>
                  <th className="py-2.5 font-medium">{t("colActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const ageDays = getLeadAgeDays(item.created_at);
                  const slaAlert = item.status === "new" && ageDays >= SLA_DAYS;

                  return (
                    <tr key={item.id} className="align-middle hover:bg-slate-50/80">
                      <td className="py-2.5 pr-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelection(item.id)}
                          aria-label={`Select contact ${item.id}`}
                        />
                      </td>
                      <td className="max-w-[140px] truncate py-2.5 pr-3 font-medium text-slate-900">{item.sender_name}</td>
                      <td className="max-w-[180px] truncate py-2.5 pr-3 text-slate-600">{item.email}</td>
                      <td className="max-w-[200px] truncate py-2.5 pr-3 text-slate-700">{item.subject}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${getStatusPillClass(item.status)}`}>
                          {statusLabel(item.status)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-slate-600">
                        {slaAlert ? (
                          <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                            {ageDays}d
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-xs text-slate-500">
                        {new Date(item.created_at).toLocaleDateString(dateLocale(), {
                          day: "numeric",
                          month: "short",
                          year: "2-digit",
                        })}
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={item.status}
                            onChange={(event) =>
                              void handleStatusUpdate(item.id, event.target.value as "new" | "in_progress" | "closed")
                            }
                            title={t("leadStatus")}
                            aria-label={t("leadStatus")}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none transition focus:border-indigo-600"
                          >
                            <option value="new">{t("statusNew")}</option>
                            <option value="in_progress">{t("statusInProgress")}</option>
                            <option value="closed">{t("statusClosed")}</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => setSelectedContact(item)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                          >
                            {t("view")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
                          >
                            {t("delete")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3 space-y-2 md:hidden">
            {items.map((item) => {
              const ageDays = getLeadAgeDays(item.created_at);
              const slaAlert = item.status === "new" && ageDays >= SLA_DAYS;

              return (
                <article key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={selectedIds.includes(item.id)}
                      onChange={() => toggleSelection(item.id)}
                      aria-label={`Select contact ${item.id}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">{item.sender_name}</p>
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${getStatusPillClass(item.status)}`}>
                          {statusLabel(item.status)}
                        </span>
                        {slaAlert ? (
                          <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                            SLA {ageDays}d
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">{item.email}</p>
                      <p className="mt-1 truncate text-sm text-slate-700">{item.subject}</p>
                      <p className="mt-1 text-[11px] text-slate-500">{new Date(item.created_at).toLocaleString()}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <select
                          value={item.status}
                          onChange={(event) =>
                            void handleStatusUpdate(item.id, event.target.value as "new" | "in_progress" | "closed")
                          }
                          title={t("leadStatus")}
                          aria-label={t("leadStatus")}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none transition focus:border-indigo-600"
                        >
                          <option value="new">{t("statusNew")}</option>
                          <option value="in_progress">{t("statusInProgress")}</option>
                          <option value="closed">{t("statusClosed")}</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setSelectedContact(item)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                        >
                          {t("view")}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-100"
                        >
                          {t("delete")}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : null}

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setPage((prev) => Math.max(1, prev - 1))}
          disabled={page === 1 || isLoading}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t("previous")}
        </button>
        <span className="text-xs text-slate-500">{t("page", { page })}</span>
        <button
          type="button"
          onClick={() => setPage((prev) => prev + 1)}
          disabled={isLoading || page >= meta.totalPages}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {t("next")}
        </button>
      </div>

      <p className="mt-1.5 text-right text-xs text-slate-500">
        {t("totalSubmissions", { total: meta.total, pages: meta.totalPages })}
      </p>

      {isConfirmingBulkDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-panel">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rose-600">{t("confirmDeletion")}</p>
            <h3 className="mt-2 text-lg font-semibold text-slate-900">{t("deleteSelectedTitle")}</h3>
            <p className="mt-2 text-sm text-slate-600">
              {t("deleteSelectedBody", { count: selectedIds.length })}
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsConfirmingBulkDelete(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
              >
                {t("confirmDelete")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {selectedContact ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="flex h-screen max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-panel md:p-0">
            <div className="flex flex-shrink-0 items-start justify-between gap-4 border-b border-slate-200 p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">{t("editContact")}</p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900">#{selectedContact.id}</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {t("submitted")}: {new Date(selectedContact.created_at).toLocaleString(dateLocale())}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedContact(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                {t("close")}
              </button>
            </div>

            <div className="flex-1 overflow-auto p-6">
              <div className="grid gap-4 md:grid-cols-2">
              <FormInput
                id="editSenderName"
                label={t("colName")}
                value={selectedContact.sender_name}
                onChange={(event) => updateSelectedContactField("sender_name", event.target.value)}
                containerClassName="w-full"
              />
              <FormInput
                id="editEmail"
                type="email"
                label={t("colEmail")}
                value={selectedContact.email}
                onChange={(event) => updateSelectedContactField("email", event.target.value)}
                containerClassName="w-full"
              />
              <FormInput
                id="editPhone"
                type="text"
                label={t("phone")}
                value={selectedContact.phone || ""}
                onChange={(event) => updateSelectedContactField("phone", event.target.value || null)}
                containerClassName="w-full"
              />
              <FormInput
                id="editLineId"
                type="text"
                label={t("lineId")}
                value={selectedContact.line_id || ""}
                onChange={(event) => updateSelectedContactField("line_id", event.target.value || null)}
                containerClassName="w-full"
              />
              <FormInput
                id="editFacebookUrl"
                type="text"
                label={t("facebookUrl")}
                value={selectedContact.facebook_url || ""}
                onChange={(event) => updateSelectedContactField("facebook_url", event.target.value || null)}
                containerClassName="w-full"
              />
              <FormInput
                id="editInstagramHandle"
                type="text"
                label={t("instagram")}
                value={selectedContact.instagram_handle || ""}
                onChange={(event) => updateSelectedContactField("instagram_handle", event.target.value || null)}
                containerClassName="w-full"
              />
              <FormInput
                id="editSubject"
                type="text"
                label={t("colSubject")}
                value={selectedContact.subject}
                onChange={(event) => updateSelectedContactField("subject", event.target.value)}
                containerClassName="md:col-span-2 w-full"
              />

              <div className="md:col-span-2">
                <label htmlFor="editStatus" className="block text-sm font-medium text-slate-900">
                  {t("colStatus")}
                </label>
                <select
                  id="editStatus"
                  value={selectedContact.status}
                  onChange={(event) =>
                    updateSelectedContactField("status", event.target.value as "new" | "in_progress" | "closed")
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none transition focus:bg-white focus:border-indigo-600"
                >
                  <option value="new">{t("statusNew")}</option>
                  <option value="in_progress">{t("statusInProgress")}</option>
                  <option value="closed">{t("statusClosed")}</option>
                </select>
              </div>

              <FormTextarea
                id="editMessage"
                label={t("message")}
                rows={7}
                value={selectedContact.message}
                onChange={(event) => updateSelectedContactField("message", event.target.value)}
                containerClassName="md:col-span-2 w-full"
              />
              </div>

              {selectedContact.file_url ? (
                <a
                  href={assetUrl(selectedContact.file_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-700"
                >
                  {t("openFile")}
                </a>
              ) : null}
            </div>

            <div className="flex flex-shrink-0 justify-end gap-2 border-t border-slate-200 p-6">
              <button
                type="button"
                onClick={() => setSelectedContact(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveSelectedContact()}
                disabled={isSavingContact}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSavingContact ? t("saving") : t("saveChanges")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}