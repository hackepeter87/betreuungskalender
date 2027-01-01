import { useEffect, useMemo, useState } from "react";
import {
  calculateDataQuality,
  calculateMonthlyStats,
  entriesForMonth,
  entriesForRange,
  unavailablePeriodsForRange
} from "../lib/analytics";
import { formatDate, formatDateTime, formatMonth, rangeForMonth, rangeForWeek, toDateKey } from "../lib/date";
import { filterCalendarOverlayEvents } from "../lib/calendar";
import { buildMonthlyClosureSummary } from "../lib/monthClosure";
import type { CareEntry, ExternalCalendarEvent } from "../types";
import { useAppStore } from "../store/AppStore";
import { CalendarGrid } from "../components/CalendarGrid";
import { CalendarAgenda } from "../components/CalendarAgenda";
import { CareConfirmationCenter } from "../components/CareConfirmationCenter";
import { FieldHelpButton, FieldHelpLabel } from "../components/FieldHelp";
import { Icon, type IconName } from "../components/Icon";
import { Modal } from "../components/Modal";
import { MonthToolbar, WeekToolbar } from "../components/MonthToolbar";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useI18n } from "../i18n/I18nProvider";
import { copy } from "../i18n/catalog";
import { api } from "../lib/api";

const calendarModeKey = "betreuungskalender.dashboard.calendar-mode";

function readCalendarMode() {
  try {
    return window.localStorage.getItem(calendarModeKey) === "week" ? "week" : "month";
  } catch {
    return "month";
  }
}

export function DashboardPage({
  monthKey,
  onMonthChange,
  onNewEntry,
  onEditEntry,
  onOpenSettings,
  onOpenCalendar,
  onOpenEntries,
  onOpenBackup
}: {
  monthKey: string;
  onMonthChange: (month: string) => void;
  onNewEntry: (date?: string) => void;
  onEditEntry: (entry: CareEntry) => void;
  onOpenSettings: () => void;
  onOpenCalendar: () => void;
  onOpenEntries: () => void;
  onOpenBackup: () => void;
}) {
  const { locale, intlLocale, t } = useI18n();
  const isMobile = useMediaQuery("(max-width: 767px)");
  const [calendarMode, setCalendarMode] = useState<"month" | "week">(readCalendarMode);
  const [weekSelection, setWeekSelection] = useState<{ month: string; date: string }>();
  const showWeek = isMobile && calendarMode === "week";
  const today = toDateKey(new Date());
  const weekAnchor = weekSelection?.month === monthKey ? weekSelection.date
    : today.startsWith(monthKey) ? today : `${monthKey}-01`;
  const {
    data,
    closeMonth,
    canWrite,
    isSaving,
    openConfirmations,
    session
  } = useAppStore();
  const canCreateAppointments = session.permissions?.includes("appointments:create") ?? true;
  const canManageChildren = session.permissions?.includes("children:manage") ?? true;
  const canViewPlanning = session.permissions?.includes("planning:view") ?? true;
  const canCloseMonth = session.permissions?.includes("reports:view") ?? true;
  const canRunExports = session.permissions?.includes("exports:run") ?? true;
  const [showClosure, setShowClosure] = useState(false);
  const [closureConfirmed, setClosureConfirmed] = useState(false);
  const [externalEvents, setExternalEvents] = useState<ExternalCalendarEvent[]>([]);
  const stats = useMemo(() => calculateMonthlyStats(data, monthKey), [data, monthKey]);
  const monthEntries = useMemo(
    () => entriesForMonth(data.entries, monthKey),
    [data.entries, monthKey]
  );
  const upcoming = useMemo(
    () =>
      data.entries
        .filter((entry) => !entry.deletedAt && entry.status !== "cancelled" && new Date(entry.endDateTime) >= new Date())
        .slice()
        .sort((a, b) => a.startDateTime.localeCompare(b.startDateTime))
        .slice(0, 4),
    [data.entries]
  );
  const range = useMemo(() => rangeForMonth(monthKey), [monthKey]);
  const calendarRange = useMemo(() => showWeek ? rangeForWeek(weekAnchor) : range, [range, showWeek, weekAnchor]);
  const calendarEntries = useMemo(() => showWeek
    ? entriesForRange(data.entries, calendarRange.startDate, calendarRange.endDate)
    : monthEntries, [calendarRange, data.entries, monthEntries, showWeek]);
  const holidayPeriods = useMemo(() => isMobile ? data.holidayPeriods.filter((period) =>
    !period.deletedAt && period.startDate <= calendarRange.endDate && period.endDate >= calendarRange.startDate
  ) : undefined, [calendarRange, data.holidayPeriods, isMobile]);
  const calendarEvents = useMemo(() => isMobile ? filterCalendarOverlayEvents(externalEvents, data.externalCalendarSources)
    : externalEvents, [data.externalCalendarSources, externalEvents, isMobile]);
  const unavailablePeriods = useMemo(
    () =>
      unavailablePeriodsForRange(
        data.unavailablePeriods,
        calendarRange.startDate,
        calendarRange.endDate
      ),
    [data.unavailablePeriods, calendarRange]
  );
  const dataQuality = useMemo(
    () => calculateDataQuality(data.entries, range.startDate, range.endDate),
    [data.entries, range.endDate, range.startDate]
  );
  const closurePreview = useMemo(
    () => buildMonthlyClosureSummary(data, monthKey),
    [data, monthKey]
  );
  const closure = data.monthClosures.find((item) => item.monthKey === monthKey);
  const backupTimestamp = data.lastJsonBackupAt ? Date.parse(data.lastJsonBackupAt) : null;
  const backupAgeDays = backupTimestamp !== null && Number.isFinite(backupTimestamp)
    ? Math.floor((Date.now() - backupTimestamp) / 86_400_000)
    : null;
  const backupState = !data.lastJsonBackupAt
    ? "never"
    : backupAgeDays === null || backupAgeDays < 0
      ? "unavailable"
      : backupAgeDays <= 7
        ? "current"
        : "overdue";
  const backupIsCurrent = backupState === "current";

  useEffect(() => {
    if (!canViewPlanning) {
      setExternalEvents([]);
      return;
    }
    let ignore = false;
    void api
      .listExternalCalendarEvents(
        `${calendarRange.startDate}T00:00:00.000Z`,
        `${calendarRange.endDate}T23:59:59.999Z`
      )
      .then((events) => {
        if (!ignore) setExternalEvents(events);
      })
      .catch(() => {
        if (!ignore) setExternalEvents([]);
      });
    return () => {
      ignore = true;
    };
  }, [canViewPlanning, calendarRange.endDate, calendarRange.startDate]);

  function changeCalendarMode(mode: "month" | "week") {
    setCalendarMode(mode);
    try { window.localStorage.setItem(calendarModeKey, mode); } catch { /* The toggle still works for this visit. */ }
  }

  function moveWeek(date: string) {
    const month = date.slice(0, 7);
    setWeekSelection({ month, date });
    if (month !== monthKey) onMonthChange(month);
  }

  const metrics: Array<{ label: string; value: string; detail: string; icon: IconName; tone: string }> = [
    { label: copy(locale, "dashboard", "careDays"), value: String(stats.careDays), detail: copy(locale, "dashboard", "actualDays"), icon: "calendar", tone: "teal" },
    { label: copy(locale, "dashboard", "overnights"), value: String(stats.overnights), detail: copy(locale, "dashboard", "selectedMonth"), icon: "moon", tone: "violet" },
    { label: copy(locale, "dashboard", "weekends"), value: String(stats.weekends), detail: copy(locale, "dashboard", "documentedCare"), icon: "users", tone: "amber" },
    { label: copy(locale, "dashboard", "completeness"), value: `${stats.completeness} %`, detail: copy(locale, "dashboard", "checkedEntries", { count: monthEntries.length }), icon: stats.completeness === 100 ? "check" : "alert", tone: stats.completeness === 100 ? "teal" : "coral" },
    { label: copy(locale, "dashboard", "dataQuality"), value: String(dataQuality.totalIssues), detail: dataQuality.totalIssues ? copy(locale, "dashboard", "monthHints") : copy(locale, "dashboard", "noOpenHints"), icon: dataQuality.totalIssues ? "alert" : "check", tone: dataQuality.totalIssues ? "coral" : "teal" }
  ];
  const mobileMetrics: Array<{ label: string; value: string; detail: string; icon: IconName; tone: string; onClick?: () => void; testId?: string }> = [
    { label: copy(locale, "dashboard", "overnights"), value: String(stats.overnights), detail: copy(locale, "dashboard", "selectedMonth"), icon: "moon", tone: "violet" },
    { label: copy(locale, "dashboard", "additionalCare"), value: String(monthEntries.filter((entry) => (entry.status === "completed" || entry.status === "partial") && entry.additionalCare).length), detail: copy(locale, "dashboard", "completedDates"), icon: "plus", tone: "teal" },
    { label: copy(locale, "dashboard", "openDates"), value: String(monthEntries.filter((entry) => entry.status === "planned" && entry.generatedByPatternId).length), detail: copy(locale, "dashboard", "plannedDates"), icon: "calendar", tone: "amber", onClick: onOpenEntries, testId: "dashboard-open-dates-card" },
    { label: copy(locale, "dashboard", "dataQuality"), value: String(dataQuality.totalIssues), detail: dataQuality.totalIssues ? copy(locale, "dashboard", "openHints") : copy(locale, "dashboard", "noHints"), icon: dataQuality.totalIssues ? "alert" : "check", tone: dataQuality.totalIssues ? "coral" : "teal" }
  ];

  const openClosureDialog = () => {
    setClosureConfirmed(false);
    setShowClosure(true);
  };

  return (
    <div className="page" data-testid="page-dashboard">
      <div className="page-header">
        <div>
          <div className="action-with-help">
            <h1>{t("nav.dashboard")}</h1>
            <FieldHelpButton fieldId="analytics.month" showRequirement={false} />
          </div>
        </div>
        <div className="page-header__actions dashboard-page-header__actions">
          {showWeek ? <WeekToolbar date={weekAnchor} onChange={moveWeek} /> : <MonthToolbar monthKey={monthKey} onChange={onMonthChange} />}
          <div className="form-actions__right">
            {canCloseMonth ? <span className="action-with-help action-with-help--header">
              <button
                className={closure ? "button button--secondary" : "button button--primary"}
                type="button"
                data-testid="dashboard-close-month"
                onClick={openClosureDialog}
                disabled={!closure && (!canWrite || isSaving)}
              >
                <Icon name={closure ? "lock" : "check"} size={17} />
                {closure ? copy(locale, "dashboard", "monthClosed") : copy(locale, "dashboard", "closeMonth")}
              </button>
              <FieldHelpButton fieldId="monthClosure.close" />
            </span> : null}
            {canCreateAppointments ? <button className="button button--primary desktop-only" data-testid="dashboard-new-entry" type="button" onClick={() => onNewEntry()} disabled={!canWrite || isSaving}>
              <Icon name="plus" />
              {copy(locale, "dashboard", "createEntry")}
            </button> : null}
          </div>
        </div>
      </div>

      {data.children.length === 0 ? (
        <section className="onboarding-panel">
          <div className="onboarding-panel__icon"><Icon name="child" size={28} /></div>
          <div>
            <h2>{copy(locale, "dashboard", "setupTitle")}</h2>
            <p>{copy(locale, "dashboard", "setupDescription")}</p>
          </div>
          {canManageChildren ? <button className="button button--primary" type="button" data-testid="dashboard-setup-child" onClick={onOpenSettings}>
            {copy(locale, "dashboard", "addChild")}
          </button> : null}
        </section>
      ) : null}

      {closure ? (
        <section className={`closure-banner ${closure.changedAfterCloseAt ? "closure-banner--warning" : ""}`}>
          <Icon name="lock" size={20} />
          <div>
            <strong>{copy(locale, "dashboard", "closureOn", { date: formatDateTime(closure.closedAt, intlLocale) })}</strong>
            <p>
              {copy(locale, "dashboard", "closureSummary", { entries: closure.summary.entryCount, days: closure.summary.careDays, overnights: closure.summary.overnights })}
              {closure.changedAfterCloseAt ? copy(locale, "dashboard", "changedOn", { date: formatDateTime(closure.changedAfterCloseAt, intlLocale) }) : ""}
            </p>
          </div>
        </section>
      ) : null}

      <div className="dashboard-planning" data-testid="dashboard-planning">
        <section className={showWeek ? "calendar-panel" : "panel calendar-panel"}>
          <div className="panel__header">
            <div>
              <h2>{copy(locale, "dashboard", "calendar")}</h2>
            </div>
            <button className="button button--quiet" type="button" onClick={onOpenCalendar} aria-label={copy(locale, "dashboard", "openCalendar")}>
              {copy(locale, "dashboard", "openCalendar")}
              <Icon name="chevronRight" size={16} />
            </button>
          </div>
          {isMobile && <div className="calendar-view-toggle" role="group" aria-label={copy(locale, "calendarPage", "viewLabel")}>
            <button type="button" aria-pressed={!showWeek} onClick={() => changeCalendarMode("month")}>
              <Icon name="calendar" size={17} />{copy(locale, "calendarPage", "month")}
            </button>
            <button type="button" aria-pressed={showWeek} onClick={() => changeCalendarMode("week")}>
              <Icon name="list" size={17} />{copy(locale, "calendar", "weekView")}
            </button>
          </div>}
          {showWeek ? <CalendarAgenda
            entries={calendarEntries}
            unavailablePeriods={unavailablePeriods}
            externalEvents={calendarEvents}
            holidayPeriods={holidayPeriods ?? []}
            visibleStartDate={calendarRange.startDate}
            visibleEndDate={calendarRange.endDate}
            children={data.children}
            conflicts={data.careConflicts}
            canWrite={canWrite}
            onSelectDate={onNewEntry}
            onSelectEntry={onEditEntry}
            onSelectUnavailable={onOpenCalendar}
            allowCreate={canCreateAppointments && canWrite}
            weekAnchor={weekAnchor}
          /> : <CalendarGrid
            monthKey={monthKey}
            entries={monthEntries}
            unavailablePeriods={unavailablePeriods}
            externalEvents={calendarEvents}
            {...(holidayPeriods ? { holidayPeriods } : {})}
            children={data.children}
            onSelectDate={onNewEntry}
            onOpenDay={(date) => setWeekSelection({ month: monthKey, date })}
            onSelectEntry={onEditEntry}
            onSelectUnavailable={() => onOpenCalendar()}
            allowCreate={canCreateAppointments && canWrite}
            compact={isMobile}
          />}
          {!isMobile ? <div className="calendar-legend">
            {data.children.map((child) => (
              <span key={child.id}><span className="child-dot" style={{ backgroundColor: child.color }} />{child.name}</span>
            ))}
            <span><Icon name="moon" size={14} />{copy(locale, "agenda", "overnight")}</span>
            <span><span className="legend-line legend-line--planned" />{copy(locale, "dashboard", "planned")}</span>
            <span><span className="legend-line legend-line--cancelled" />{copy(locale, "dashboard", "cancelled")}</span>
            <span><span className="legend-line legend-line--external" />{copy(locale, "dashboard", "externalCalendar")}</span>
            <span><span className="legend-line legend-line--unavailable" />{copy(locale, "dashboard", "unavailability")}</span>
          </div> : null}
        </section>

        <section className="panel dashboard-upcoming-panel">
          <div className="panel__header panel__header--compact">
            <div>
              <h2>{copy(locale, "dashboard", "upcoming")}</h2>
              <p>{copy(locale, "dashboard", "upcomingDescription")}</p>
            </div>
          </div>
          <div className="upcoming-list upcoming-list--prominent">
            {upcoming.map((entry) => (
              <button type="button" key={entry.id} onClick={() => onEditEntry(entry)}>
                <span className="upcoming-list__date">{formatDate(entry.startDateTime, intlLocale)}</span>
                <strong>
                  {entry.childIds.map((id) => data.children.find((child) => child.id === id)?.name).filter(Boolean).join(locale === "en" ? " and " : " und ")}
                </strong>
                <small>{entry.status === "planned" ? copy(locale, "dashboard", "plannedTitle") : copy(locale, "dashboard", "completed")}{entry.overnight ? ` · ${copy(locale, "agenda", "overnight")}` : ""}</small>
              </button>
            ))}
            {upcoming.length === 0 ? <p className="empty-copy empty-copy--padded">{copy(locale, "dashboard", "noUpcoming")}</p> : null}
          </div>
        </section>

      </div>

      <div className="dashboard-layout">

        {openConfirmations.length ? (
          <section className="panel confirmation-panel dashboard-confirmation-panel" data-testid="open-confirmations">
            <div className="panel__header panel__header--compact">
              <div>
                <h2>{copy(locale, "confirmation", "title")}</h2>
                <p>{copy(locale, "confirmation", "description")}</p>
              </div>
            </div>
            <CareConfirmationCenter limit={4} onOpenEntry={onEditEntry} />
          </section>
        ) : null}

        <aside className="dashboard-sidebar" data-testid="dashboard-summary-grid">
          <section className="panel">
            <div className="panel__header panel__header--compact">
              <div>
                <h2>{copy(locale, "dashboard", "perChild")}</h2>
                <p>{copy(locale, "dashboard", "actualCare")}</p>
              </div>
            </div>
            <div className="child-stat-list">
              {data.children.map((child) => {
                const childStats = stats.byChild.find((item) => item.childId === child.id);
                return (
                  <div className="child-stat" key={child.id}>
                    <span className="child-stat__name"><span className="child-dot" style={{ backgroundColor: child.color }} />{child.name}</span>
                    <span><strong>{childStats?.careDays ?? 0}</strong><small>{copy(locale, "dashboard", "days")}</small></span>
                    <span><strong>{childStats?.overnights ?? 0}</strong><small>{copy(locale, "dashboard", "nights")}</small></span>
                  </div>
                );
              })}
              {data.children.length === 0 ? <p className="empty-copy">{copy(locale, "dashboard", "noChildren")}</p> : null}
            </div>
          </section>

          <section className="panel">
            <div className="panel__header panel__header--compact">
              <div>
                <h2>{copy(locale, "dashboard", "dataQuality")}</h2>
                <p>{copy(locale, "dashboard", "qualityFor", { month: formatMonth(monthKey, intlLocale) })}</p>
              </div>
              <FieldHelpButton fieldId="monthClosure.dataQuality" />
            </div>
            <dl className="quality-list">
              <div><dt>{copy(locale, "dashboard", "incompleteEntries")}</dt><dd>{dataQuality.incompleteEntries}</dd></div>
              <div><dt>{copy(locale, "dashboard", "cancellationsWithoutReason")}</dt><dd>{dataQuality.cancellationsWithoutReason}</dd></div>
              <div><dt>{copy(locale, "dashboard", "tripsWithoutPurpose")}</dt><dd>{dataQuality.tripsWithoutPurpose}</dd></div>
              <div><dt>{copy(locale, "dashboard", "costsWithoutCategory")}</dt><dd>{dataQuality.costsWithoutCategory}</dd></div>
              <div><dt>{copy(locale, "dashboard", "overduePlanned")}</dt><dd>{dataQuality.overduePlannedEntries}</dd></div>
            </dl>
          </section>

        </aside>

        <section
          className={`privacy-card dashboard-backup-status ${backupIsCurrent ? "" : "privacy-card--warning"}`}
          data-testid="dashboard-backup-status"
          aria-labelledby="dashboard-backup-status-title"
        >
          <Icon name={backupIsCurrent ? "check" : "alert"} size={19} />
          <div>
            <strong id="dashboard-backup-status-title">
              {backupState === "current"
                ? copy(locale, "dashboard", "backupUpToDate")
                : backupState === "unavailable"
                  ? copy(locale, "dashboard", "backupUnavailable")
                  : copy(locale, "dashboard", "backupNeeded")}
            </strong>
            <p>
              {backupState === "current" && data.lastJsonBackupAt
                ? copy(locale, "dashboard", "latestBackup", { date: formatDate(data.lastJsonBackupAt, intlLocale) })
                : backupState === "overdue"
                  ? copy(locale, "dashboard", "backupDaysAgo", { days: backupAgeDays ?? 0 })
                  : backupState === "unavailable"
                    ? copy(locale, "dashboard", "backupUnavailableDescription")
                    : copy(locale, "dashboard", "noBackup")}
              {canRunExports ? (
                <>
                  <br />
                  <button
                    className="button button--quiet"
                    type="button"
                    data-testid="dashboard-open-backup"
                    onClick={onOpenBackup}
                  >
                    <Icon name="backup" size={16} />
                    {copy(locale, "dashboard", "openBackup")}
                  </button>
                </>
              ) : null}
            </p>
          </div>
        </section>
      </div>

      <section className="metric-grid metric-grid--desktop" aria-label={copy(locale, "dashboard", "metrics")}>
        {metrics.map((metric) => (
          <article className="metric-card" key={metric.label}>
            <span className={`metric-card__icon metric-card__icon--${metric.tone}`}>
              <Icon name={metric.icon} size={22} />
            </span>
            <span>
              <small>{metric.label}</small>
              <strong>{metric.value}</strong>
              <em>{metric.detail}</em>
            </span>
          </article>
        ))}
      </section>
      <section className="metric-grid metric-grid--mobile" aria-label={copy(locale, "dashboard", "mobileMetrics")}>
        {mobileMetrics.map((metric) => {
          const content = (
            <>
              <span className={`metric-card__icon metric-card__icon--${metric.tone}`}>
                <Icon name={metric.icon} size={22} />
              </span>
              <span>
                <small>{metric.label}</small>
                <strong>{metric.value}</strong>
                <em>{metric.detail}</em>
              </span>
            </>
          );
          return metric.onClick ? (
            <button
              className="metric-card metric-card--button"
              key={metric.label}
              type="button"
              data-testid={metric.testId}
              onClick={metric.onClick}
            >
              {content}
            </button>
          ) : (
            <article className="metric-card" key={metric.label}>
              {content}
            </article>
          );
        })}
      </section>

      {showClosure ? (
        <Modal
          title={closure ? copy(locale, "dashboard", "closureTitle", { month: formatMonth(monthKey, intlLocale) }) : copy(locale, "dashboard", "closeTitle", { month: formatMonth(monthKey, intlLocale) })}
          onClose={() => setShowClosure(false)}
        >
          <div className="closure-dialog">
            {closure ? (
              <>
                <div className="notice">
                  <Icon name="lock" />
                  <p>{copy(locale, "dashboard", "closedInfo", { date: formatDateTime(closure.closedAt, intlLocale) })}</p>
                </div>
                <ClosureSummary summary={closure.summary} locale={locale} />
              </>
            ) : (
              <>
                {closurePreview.warnings.length ? (
                  <div className="notice notice--warning">
                    <Icon name="alert" />
                    <div>
                      <strong>{copy(locale, "dashboard", "warningsBeforeClose")}</strong>
                      <ul>
                        {closurePreview.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <div className="notice notice--success">
                    <Icon name="check" />
                    <p>{copy(locale, "dashboard", "noValidationHints")}</p>
                  </div>
                )}
                <ClosureSummary summary={closurePreview} locale={locale} />
                <p className="muted-copy">{copy(locale, "dashboard", "closureDescription")}</p>
                <label className="closure-confirmation">
                  <input
                    type="checkbox"
                    checked={closureConfirmed}
                    onChange={(event) => setClosureConfirmed(event.target.checked)}
                  />
                  <FieldHelpLabel fieldId="monthClosure.warnings">
                    {copy(locale, "dashboard", "confirmed")}
                  </FieldHelpLabel>
                </label>
              </>
            )}
            <footer className="form-actions">
              <span />
              <div className="form-actions__right">
                <button className="button button--secondary" type="button" onClick={() => setShowClosure(false)}>{copy(locale, "common", "cancel")}</button>
                {!closure ? (
                  <button
                    className="button button--primary"
                    type="button"
                    disabled={!closureConfirmed || !canWrite || isSaving}
                    onClick={async () => {
                      if (await closeMonth(monthKey)) setShowClosure(false);
                    }}
                  >
                    <Icon name="lock" size={17} />
                    {copy(locale, "dashboard", "finalClose")}
                  </button>
                ) : null}
              </div>
            </footer>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function ClosureSummary({
  summary,
  locale
}: {
  summary: ReturnType<typeof buildMonthlyClosureSummary>;
  locale: "de" | "en";
}) {
  return (
    <dl className="closure-summary">
      <div><dt>{copy(locale, "dashboard", "entries")}</dt><dd>{summary.entryCount}</dd></div>
      <div><dt>{copy(locale, "dashboard", "completed")}</dt><dd>{summary.completedEntries}</dd></div>
      <div><dt>{copy(locale, "dashboard", "plannedTitle")}</dt><dd>{summary.plannedEntries}</dd></div>
      <div><dt>{copy(locale, "dashboard", "cancelledTitle")}</dt><dd>{summary.cancelledEntries}</dd></div>
      <div><dt>{copy(locale, "dashboard", "careDays")}</dt><dd>{summary.careDays}</dd></div>
      <div><dt>{copy(locale, "dashboard", "overnights")}</dt><dd>{summary.overnights}</dd></div>
      <div><dt>{copy(locale, "dashboard", "weekends")}</dt><dd>{summary.weekends}</dd></div>
      <div><dt>{copy(locale, "app", "completeness")}</dt><dd>{summary.completeness} %</dd></div>
    </dl>
  );
}
