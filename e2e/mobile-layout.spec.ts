import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  createChild,
  expectNoDocumentHorizontalOverflow,
  navigate,
  openApp,
  resetApp
} from "./helpers";

async function expectChildrenInside(owner: Locator, children: Locator) {
  const boundary = await owner.boundingBox();
  expect(boundary).toBeTruthy();
  for (const child of await children.all()) {
    const box = await child.boundingBox();
    if (!box) continue;
    expect(box.x).toBeGreaterThanOrEqual(boundary!.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(boundary!.x + boundary!.width + 1);
  }
}

async function mockEmailPreferences(page: Page) {
  await page.route("**/api/notification-preferences", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        preferences: [
          {
            eventType: "care_confirmation_due",
            inAppEnabled: true,
            pushEnabled: true,
            emailEnabled: true
          },
          {
            eventType: "care_confirmation_reminder",
            inAppEnabled: true,
            pushEnabled: true,
            emailEnabled: false
          }
        ],
        pushAvailable: true,
        pushConfigured: true,
        emailAvailable: true,
        emailRecipientAvailable: true,
        activePushSubscriptions: 1
      })
    });
  });
}

test.beforeEach(async ({ request }) => {
  await resetApp(request);
});

test("switches between a compact dashboard month and a readable week", async ({
  page,
  request
}) => {
  await page.clock.setFixedTime(new Date("2026-09-02T10:00:00.000Z"));

  const childResponse = await request.post("/api/children", {
    data: {
      name: "Raster Testkind",
      birthMonth: 4,
      birthYear: 2018,
      color: "#0f8b83"
    }
  });
  expect(childResponse.ok(), await childResponse.text()).toBeTruthy();
  const child = await childResponse.json() as { id: string };

  const partiesResponse = await request.get("/api/care-parties");
  expect(partiesResponse.ok(), await partiesResponse.text()).toBeTruthy();
  const parties = await partiesResponse.json() as Array<{ id: string; name: string }>;
  const party = parties.find((candidate) => candidate.name === "Hauptbetreuung");
  expect(party).toBeTruthy();

  const entryDefaults = {
    status: "completed",
    careScope: "full_day",
    overnight: false,
    schoolHandover: false,
    holiday: false,
    weekend: false,
    additionalCare: false,
    location: "other",
    customLocation: "Fiktiver Ort",
    hasEvidence: false,
    trips: [],
    costs: [],
    childIds: [child.id],
    responsiblePartyId: party!.id
  };
  const entries: Array<{ id: string; startTime: string; endTime: string }> = [];
  for (const [startTime, endTime] of [["08:00", "09:00"], ["11:00", "12:00"], ["14:00", "15:00"]]) {
    const response = await request.post("/api/care-entries", {
      data: {
        ...entryDefaults,
        additionalCare: startTime === "11:00",
        startDateTime: `2026-09-03T${startTime}:00+02:00`,
        endDateTime: `2026-09-03T${endTime}:00+02:00`
      }
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const entry = await response.json() as { id: string };
    entries.push({ id: entry.id, startTime, endTime });
  }

  await page.setViewportSize({ width: 320, height: 800 });
  await openApp(page);

  for (const width of [320, 390]) {
    if (width !== 320) {
      await page.setViewportSize({ width, height: 844 });
      await page.reload();
      await expect(page.getByTestId("app-loading")).toBeHidden();
    }

    const planning = page.getByTestId("dashboard-planning");
    const calendar = planning.locator(":scope > .calendar-panel");
    const compact = calendar.locator(".calendar-wrap--compact");
    await expect(compact).toBeVisible();

    const monthPicker = page.getByTestId("month-picker");
    await monthPicker.fill("2026-08");
    await expect(compact.locator(".calendar-day")).toHaveCount(42);
    await monthPicker.fill("2026-09");
    await expect(compact.locator(".calendar-day")).toHaveCount(35);

    const dayButtons = compact.locator(".calendar-day__number");
    await expect(dayButtons).toHaveCount(35);
    const dayMetrics = await compact.locator(".calendar-day").evaluateAll((days) => {
      const panel = days[0]?.closest(".calendar-panel")?.getBoundingClientRect();
      return {
        panel: panel ? { left: panel.left, right: panel.right } : null,
        days: days.map((day) => {
          const button = day.querySelector<HTMLElement>(":scope > .calendar-day__number");
          const box = button?.getBoundingClientRect();
          return {
            buttonCount: day.querySelectorAll(":scope > .calendar-day__number").length,
            height: box?.height ?? 0,
            left: box?.left ?? 0,
            right: box?.right ?? 0
          };
        })
      };
    });
    expect(dayMetrics.panel).not.toBeNull();
    expect(dayMetrics.days).toHaveLength(35);
    for (const day of dayMetrics.days) {
      expect(day.buttonCount).toBe(1);
      expect(day.height).toBe(44);
      expect(day.left).toBeGreaterThanOrEqual(dayMetrics.panel!.left - 1);
      expect(day.right).toBeLessThanOrEqual(dayMetrics.panel!.right + 1);
    }

    const activeDay = page.getByTestId("calendar-day-2026-09-03");
    await expect(activeDay).toHaveAttribute("aria-label", /Einträge: 3/);
    await expect(activeDay.locator(".calendar-day__preview")).toHaveText("Raster");
    await expect(activeDay.locator(".calendar-event")).toHaveCount(0);
    await expect(activeDay.getByText("+2", { exact: true })).toBeVisible();

    await activeDay.click();
    const dialog = page.locator(".calendar-day-popover");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("role", "dialog");
    const detailButtons = dialog.locator(".calendar-day-popover__body section").first().locator("button.calendar-day-popover__item");
    await expect(detailButtons).toHaveCount(3);
    for (const detailButton of await detailButtons.all()) {
      await expect(detailButton).toContainText("Raster Testkind");
    }
    await dialog.locator(".calendar-day-popover__header .icon-button").click();
    await expect(dialog).toHaveCount(0);
    await expect(activeDay).toBeFocused();
    await expectNoDocumentHorizontalOverflow(page);

    const calendarViews = page.getByRole("group", { name: "Kalenderansicht" });
    const monthView = calendarViews.getByRole("button", { name: "Monat", exact: true });
    const weekView = calendarViews.getByRole("button", { name: "Woche", exact: true });
    await expect(monthView).toHaveAttribute("aria-pressed", "true");
    await expect(weekView).toHaveAttribute("aria-pressed", "false");

    await weekView.click();
    await expect(weekView).toHaveAttribute("aria-pressed", "true");
    const weekToolbar = page.getByTestId("week-toolbar");
    await expect(weekToolbar).toBeVisible();
    await expect(weekToolbar.getByRole("button", { name: "Vorherige Woche" })).toBeVisible();
    await expect(weekToolbar.getByRole("button", { name: "Nächste Woche" })).toBeVisible();
    await expect(weekToolbar.getByRole("button", { name: "Heute" })).toBeVisible();
    await expect(weekToolbar).toHaveAttribute("data-start-date", "2026-08-31");
    await expect(weekToolbar).toHaveAttribute("data-end-date", "2026-09-06");

    const weekThursday = page.getByTestId("agenda-day-2026-09-03");
    await expect(weekThursday).toBeVisible();
    await expect(weekThursday.locator("button[data-testid^='agenda-entry-']")).toHaveCount(3);
    for (const entry of entries) {
      const card = weekThursday.getByTestId(`agenda-entry-${entry.id}`);
      await expect(card).toBeVisible();
      await expect(card.getByText("Raster Testkind", { exact: true })).toBeVisible();
      const time = card.getByTestId(`agenda-entry-${entry.id}-day`);
      await expect(time).toContainText(entry.startTime);
      await expect(time).toContainText(entry.endTime);
    }

    await page.reload();
    await expect(page.getByTestId("app-loading")).toBeHidden();
    const persistedViews = page.getByRole("group", { name: "Kalenderansicht" });
    await expect(persistedViews.getByRole("button", { name: "Monat", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(persistedViews.getByRole("button", { name: "Woche", exact: true })).toHaveAttribute("aria-pressed", "true");
    const persistedWeekToolbar = page.getByTestId("week-toolbar");
    await expect(persistedWeekToolbar).toHaveAttribute("data-start-date", "2026-08-31");
    await expect(persistedWeekToolbar).toHaveAttribute("data-end-date", "2026-09-06");

    await persistedWeekToolbar.getByRole("button", { name: "Nächste Woche" }).click();
    await expect(persistedWeekToolbar).toHaveAttribute("data-start-date", "2026-09-07");
    await expect(persistedWeekToolbar).toHaveAttribute("data-end-date", "2026-09-13");
    await expect(page.locator(".agenda-day")).toHaveCount(0);
    await expect(page.locator(".agenda-empty")).toBeVisible();

    await persistedWeekToolbar.getByRole("button", { name: "Heute" }).click();
    await expect(persistedWeekToolbar).toHaveAttribute("data-start-date", "2026-08-31");
    await expect(persistedWeekToolbar).toHaveAttribute("data-end-date", "2026-09-06");
    await expect(page.getByTestId("agenda-day-2026-09-03")).toBeVisible();
    await expectNoDocumentHorizontalOverflow(page);

    await persistedWeekToolbar.getByRole("button", { name: "Vorherige Woche" }).click();
    await expect(persistedWeekToolbar).toHaveAttribute("data-start-date", "2026-08-24");
    await monthView.click();
    await expect(monthPicker).toHaveValue("2026-08");
    await weekView.click();
    await expect(persistedWeekToolbar).toHaveAttribute("data-start-date", "2026-08-24");

    if (width === 320) {
      await page.evaluate(() => window.localStorage.removeItem("betreuungskalender.dashboard.calendar-mode"));
    }
  }
});

for (const viewport of [
  { width: 320, height: 800 },
  { width: 390, height: 844 }
]) {
  test(`keeps dense mobile surfaces readable inside their owners at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockEmailPreferences(page);
    await openApp(page);
    await createChild(page, "Layout Testkind");

    await navigate(page, "dashboard");
    const dashboardActions = page.locator(".page-header__actions");
    const closeMonth = page.getByTestId("dashboard-close-month").locator("..");
    const actionWidth = await dashboardActions.evaluate((element) => element.getBoundingClientRect().width);
    const closeWidth = await closeMonth.evaluate((element) => element.getBoundingClientRect().width);
    expect(closeWidth).toBeGreaterThan(actionWidth * 0.8);
    await expectChildrenInside(dashboardActions, dashboardActions.locator(":scope > *"));

    await navigate(page, "settings");
    const notificationHeader = page
      .getByTestId("notification-preferences")
      .locator(".notification-preferences-row--head");
    await expect(notificationHeader.locator(":scope > *")).toHaveCount(4);
    await expectChildrenInside(notificationHeader, notificationHeader.locator(":scope > *"));
    const cells = await notificationHeader.locator(":scope > *").evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      })
    );
    for (let index = 1; index < cells.length; index += 1) {
      expect(cells[index].left).toBeGreaterThanOrEqual(cells[index - 1].right - 1);
    }
    const feedStatus = page.locator(".calendar-feed-status");
    await expectChildrenInside(feedStatus, feedStatus.locator(":scope > *"));
    await expect(feedStatus.locator(".status-pill")).toHaveText(/Nicht angelegt|Not created/);

    await navigate(page, "analytics");
    const periodSelector = page.locator(".period-selector");
    await expectChildrenInside(periodSelector, periodSelector.locator(".period-selector__anchor input"));

    await navigate(page, "holidays");
    const holidaySummary = page.locator(".summary-strip--five");
    const finalHolidayMetric = holidaySummary.locator(":scope > div").last();
    await expect(finalHolidayMetric).toHaveCSS("display", "flex");
    const finalHolidayChildren = await finalHolidayMetric.locator(":scope > *").evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().top)
    );
    expect(Math.abs(finalHolidayChildren[0] - finalHolidayChildren[1])).toBeLessThanOrEqual(4);

    await navigate(page, "contact");
    const steps = page.locator(".mobile-rule-steps");
    expect(await steps.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(2);
    const previousStep = page.locator(".mobile-rule-step-actions .button").first();
    await expect(previousStep).toBeHidden();
    await expect(page.getByTestId("contact-mobile-next-step")).toBeVisible();
    await expectChildrenInside(
      page.getByTestId("contact-generation-range"),
      page.locator("[data-testid='contact-generation-start'], [data-testid='contact-generation-end']")
    );

    await navigate(page, "audit");
    const auditCell = page.locator(".audit-table tbody td").first();
    await expect(auditCell).toBeVisible();
    expect(await auditCell.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(1);

    await navigate(page, "report");
    const reportMetadata = page.locator(".report-document__header dl > div").first();
    await expect(reportMetadata).toBeVisible();
    expect(await reportMetadata.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(1);

    const pagePaddingBottom = await page.locator("main.main > .page").evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).paddingBottom)
    );
    expect(pagePaddingBottom).toBeLessThanOrEqual(32);
    await expectNoDocumentHorizontalOverflow(page);
  });
}
