import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach } from "vitest";
import { App } from "../app/App";
import { callsTo, mockRoutes, renderWithProviders, storeSession } from "./renderWithProviders";

// A stand-in for the browser's Notification: it remembers every pop-up so a test can look at them.
type Permission = "default" | "granted" | "denied";

class FakeNotification {
  static permission: Permission = "default";
  static shown: FakeNotification[] = [];
  static answerWhenAsked: Permission = "granted";
  static requestPermission = vi.fn(async () => {
    FakeNotification.permission = FakeNotification.answerWhenAsked;
    return FakeNotification.permission;
  });

  title: string;
  options: NotificationOptions | undefined;
  onclick: (() => void) | null = null;
  close = vi.fn();

  constructor(title: string, options?: NotificationOptions) {
    this.title = title;
    this.options = options;
    FakeNotification.shown.push(this);
  }
}

function useFakeNotification(permission: Permission) {
  FakeNotification.permission = permission;
  FakeNotification.shown = [];
  FakeNotification.answerWhenAsked = "granted";
  FakeNotification.requestPermission.mockClear();
  vi.stubGlobal("Notification", FakeNotification);
}

/** The pop-up at this position. Fails the test with a clear message when there is none. */
function popupAt(index: number): FakeNotification {
  const popup = FakeNotification.shown[index];
  if (!popup) {
    throw new Error(`Expected a browser notification at position ${index}, but only ${FakeNotification.shown.length} were shown`);
  }
  return popup;
}

/** Waits until the app has asked for this route AND handled the answer, so that what came back counts as "already there". */
async function firstLoadDone(fetchMock: ReturnType<typeof mockRoutes>, route: string) {
  await waitFor(() => expect(callsTo(fetchMock, route).length).toBeGreaterThan(0));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

/** Makes TanStack Query look again at once, the way it does when the person comes back to the tab. */
async function comeBackToTheTab() {
  await act(async () => {
    window.dispatchEvent(new Event("visibilitychange"));
  });
}

const LEAVE_ONE: Record<string, unknown> = { id: 1, leave_type: "casual", start_date: "2026-11-02", end_date: "2026-11-02", day_type: "full", days: 1, status: "approved", reason: null, document_path: null, description: "Casual leave on Mon, 02 Nov 2026 (full day)", decided_by_name: "Rahul Verma", decision_note: null };
const LEAVE_TWO: Record<string, unknown> = { ...LEAVE_ONE, id: 2, status: "rejected", description: "Casual leave on Fri, 20 Nov 2026 (full day)", decision_note: "Busy week" };

const WFH_ONE: Record<string, unknown> = { id: 1, start_date: "2026-11-02", end_date: "2026-11-02", day_type: "full", days: 1, status: "approved", reason: null, description: "Work From Home on Mon, 02 Nov 2026 (full day)", decided_by_name: "Rahul Verma", decision_note: null };
const WFH_TWO: Record<string, unknown> = { ...WFH_ONE, id: 2, status: "rejected", description: "Work From Home on Fri, 20 Nov 2026 (full day)", decision_note: "Client visit" };

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("the notification control in the bell", () => {
  it("asks the browser for permission when the button is clicked, then says notifications are on", async () => {
    useFakeNotification("default");
    storeSession();
    mockRoutes({});
    renderWithProviders(<App />, "/change-password");
    await userEvent.click(await screen.findByRole("button", { name: "No new notifications" }));
    await userEvent.click(screen.getByRole("button", { name: "Enable notifications" }));
    expect(await screen.findByText("Browser notifications are on.")).toBeInTheDocument();
    expect(FakeNotification.requestPermission).toHaveBeenCalledTimes(1);
    expect(FakeNotification.shown.map((item) => item.title)).toEqual(["Notifications are on"]);
  });

  it("explains how to unblock when the browser has blocked notifications", async () => {
    useFakeNotification("denied");
    storeSession();
    mockRoutes({});
    renderWithProviders(<App />, "/change-password");
    await userEvent.click(await screen.findByRole("button", { name: "No new notifications" }));
    expect(screen.getByText(/Browser notifications are blocked for this site/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enable notifications" })).not.toBeInTheDocument();
  });

  it("shows nothing at all in a browser that has no notifications", async () => {
    // jsdom has no Notification, which is the same as an iPhone browser.
    storeSession();
    mockRoutes({});
    renderWithProviders(<App />, "/change-password");
    await userEvent.click(await screen.findByRole("button", { name: "No new notifications" }));
    expect(screen.queryByTestId("notification-control")).not.toBeInTheDocument();
  });

  it("turns off and on again, and the choice is remembered", async () => {
    useFakeNotification("granted");
    storeSession();
    mockRoutes({});
    renderWithProviders(<App />, "/change-password");
    await userEvent.click(await screen.findByRole("button", { name: "No new notifications" }));
    await userEvent.click(screen.getByRole("button", { name: "Turn off" }));
    expect(screen.getByText("Browser notifications are off.")).toBeInTheDocument();
    expect(window.localStorage.getItem("browser-notifications")).toBe("off");
    await userEvent.click(screen.getByRole("button", { name: "Turn on" }));
    expect(screen.getByText("Browser notifications are on.")).toBeInTheDocument();
  });

  it("sends a test notification on request", async () => {
    useFakeNotification("granted");
    storeSession();
    mockRoutes({});
    renderWithProviders(<App />, "/change-password");
    await userEvent.click(await screen.findByRole("button", { name: "No new notifications" }));
    await userEvent.click(screen.getByRole("button", { name: "Send a test" }));
    expect(FakeNotification.shown.map((item) => item.title)).toEqual(["Test notification"]);
  });
});

describe("browser notifications for new decisions", () => {
  it("stays quiet about what was already there, then announces a decision that arrives later", async () => {
    useFakeNotification("granted");
    storeSession();
    let leaves = [LEAVE_ONE];
    const fetchMock = mockRoutes({ "GET /leave/mine": () => ({ body: leaves }) });
    renderWithProviders(<App />, "/change-password");
    await screen.findByRole("button", { name: "1 new decision" }); // the first load has finished
    await firstLoadDone(fetchMock, "GET /leave/mine");
    expect(FakeNotification.shown).toEqual([]);

    leaves = [LEAVE_TWO, LEAVE_ONE];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    const popup = popupAt(0);
    expect(popup.title).toBe("Your leave request was rejected");
    expect(popup.options?.body).toContain("Rejected by Rahul Verma: Busy week");
    expect(popup.options?.tag).toBe("leave-2");

    await comeBackToTheTab(); // nothing new this time
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("announces a work from home decision that arrives later, not the ones already there", async () => {
    useFakeNotification("granted");
    storeSession();
    let requests = [WFH_ONE];
    const fetchMock = mockRoutes({ "GET /wfh/mine": () => ({ body: requests }) });
    renderWithProviders(<App />, "/change-password");
    await screen.findByRole("button", { name: "1 new decision" });
    await firstLoadDone(fetchMock, "GET /wfh/mine");
    expect(FakeNotification.shown).toEqual([]);

    requests = [WFH_TWO, WFH_ONE];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    const popup = popupAt(0);
    expect(popup.title).toBe("Your work from home request was rejected");
    expect(popup.options?.body).toContain("Rejected by Rahul Verma: Client visit");
    expect(popup.options?.tag).toBe("wfh-2");

    await comeBackToTheTab(); // nothing new this time
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("announces a document request that someone makes of you", async () => {
    useFakeNotification("granted");
    storeSession();
    let inbox: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /documents/requests/inbox": () => ({ body: inbox }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /documents/requests/inbox");

    inbox = [{ id: 7, document: { id: 9, original_filename: "handbook.pdf" }, requester: { emp_id: "EMP002", full_name: "Ann Employee" }, requested_at: "2026-11-10T00:00:00Z" }];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("Someone asked for a document");
    expect(popupAt(0).options?.body).toBe("Ann Employee asked for access to handbook.pdf");
  });

  it("does not announce HR's own automatic attendance corrections", async () => {
    useFakeNotification("granted");
    storeSession();
    let corrections: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /attendance/corrections/mine": () => ({ body: corrections }), "GET /attendance/today": { body: {} } });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /attendance/corrections/mine");

    const base = { employee_id: 3, work_date: "2026-11-09", requested_check_in: null, requested_check_out: null, reason: "Forgot", created_at: "2026-11-10T05:00:00Z" };
    corrections = [
      { ...base, id: 5, status: "approved", decision_note: "Auto" },
      { ...base, id: 6, status: "rejected", decision_note: "No proof" },
    ];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("Your attendance correction was rejected");
    expect(popupAt(0).options?.body).toContain("No proof");
  });

  it("shows nothing while the person has switched notifications off, or the browser has not allowed them", async () => {
    useFakeNotification("granted");
    window.localStorage.setItem("browser-notifications", "off");
    storeSession();
    let leaves: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /leave/mine": () => ({ body: leaves }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /leave/mine");
    leaves = [LEAVE_ONE];
    await comeBackToTheTab();
    await screen.findByRole("button", { name: "1 new decision" }); // the dot still works
    expect(FakeNotification.shown).toEqual([]);
  });

  it("brings the window forward and opens the right page when a pop-up is clicked", async () => {
    useFakeNotification("granted");
    const focus = vi.spyOn(window, "focus").mockImplementation(() => undefined);
    storeSession();
    let leaves: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /leave/mine": () => ({ body: leaves }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /leave/mine");
    leaves = [LEAVE_ONE];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));

    act(() => popupAt(0).onclick?.());
    expect(focus).toHaveBeenCalled();
    expect(popupAt(0).close).toHaveBeenCalled();
    focus.mockRestore();
  });
});

describe("browser notifications for new messages", () => {
  const ANN = { emp_id: "EMP002", full_name: "Ann Employee", dept: "IT", role: "Developer", is_online: true };

  it("announces a new message, but not the ones already waiting when the app opened", async () => {
    useFakeNotification("granted");
    storeSession();
    let conversations = [{ person: ANN, last_message: "Old news", last_message_at: "2026-11-30T05:00:00Z", unread_count: 1 }];
    const fetchMock = mockRoutes({ "GET /messages/conversations": () => ({ body: conversations }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /messages/conversations");
    expect(FakeNotification.shown).toEqual([]);

    conversations = [{ person: ANN, last_message: "Are you free at 4?", last_message_at: "2026-11-30T06:00:00Z", unread_count: 2 }];
    await comeBackToTheTab(); // the sidebar also looks again every 20 seconds on its own
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("New message from Ann Employee");
    expect(popupAt(0).options?.body).toBe("Are you free at 4?");
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();      // the floating card is for the Messages page only

    await comeBackToTheTab(); // the same message again: no second pop-up
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("stays quiet while the person is already reading their messages", async () => {
    useFakeNotification("granted");
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    storeSession();
    let conversations: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /messages/conversations": () => ({ body: conversations }) });
    renderWithProviders(<App />, "/messages");
    await firstLoadDone(fetchMock, "GET /messages/conversations");

    conversations = [{ person: ANN, last_message: "Hello", last_message_at: "2026-11-30T06:00:00Z", unread_count: 1 }];
    await comeBackToTheTab();
    await screen.findByText("Ann Employee");
    expect(FakeNotification.shown).toEqual([]);
    vi.restoreAllMocks();
  });
});

describe("floating cards for new messages on the Messages page", () => {
  const ANN = { emp_id: "EMP002", full_name: "Ann Employee", dept: "IT", role: "Developer", is_online: true };
  const BOB = { emp_id: "EMP004", full_name: "Bob Builder", dept: "Ops", role: "Manager", is_online: false };
  const THREADS = {
    "GET /messages/thread/EMP002": { body: { person: ANN, messages: [] } },
    "GET /messages/thread/EMP004": { body: { person: BOB, messages: [] } },
  };
  const conversation = (person: typeof ANN, text: string, at: string, unread = 1) => ({ person, last_message: text, last_message_at: at, unread_count: unread });

  beforeEach(() => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it("floats a card in when a message arrives, instead of a browser notification", async () => {
    useFakeNotification("granted");
    storeSession();
    let conversations: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /messages/conversations": () => ({ body: conversations }), ...THREADS });
    renderWithProviders(<App />, "/messages");
    await firstLoadDone(fetchMock, "GET /messages/conversations");
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();

    conversations = [conversation(ANN, "Are you free at 4?", "2026-11-30T06:00:00Z")];
    await comeBackToTheTab();
    const card = await screen.findByTestId("floating-alert");
    expect(card).toHaveTextContent("New message from Ann Employee");
    expect(card).toHaveTextContent("Are you free at 4?");
    expect(FakeNotification.shown).toEqual([]);

    await comeBackToTheTab();                                                      // the same message again: still one card
    expect(screen.getAllByTestId("floating-alert")).toHaveLength(1);
  });

  it("opens that conversation when the card is clicked, and the card goes away", async () => {
    useFakeNotification("granted");
    storeSession();
    let conversations: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /messages/conversations": () => ({ body: conversations }), ...THREADS });
    renderWithProviders(<App />, "/messages");
    await firstLoadDone(fetchMock, "GET /messages/conversations");

    conversations = [conversation(BOB, "Lunch?", "2026-11-30T06:00:00Z")];
    await comeBackToTheTab();
    await userEvent.click(within(await screen.findByTestId("floating-alert")).getByRole("button", { name: /New message from Bob Builder/ }));

    expect(await screen.findByRole("heading", { name: "Bob Builder" })).toBeInTheDocument();
    expect(callsTo(fetchMock, "GET /messages/thread/EMP004").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
  });

  it("can be dismissed with its close button", async () => {
    useFakeNotification("granted");
    storeSession();
    let conversations: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /messages/conversations": () => ({ body: conversations }), ...THREADS });
    renderWithProviders(<App />, "/messages");
    await firstLoadDone(fetchMock, "GET /messages/conversations");

    conversations = [conversation(ANN, "Hello", "2026-11-30T06:00:00Z")];
    await comeBackToTheTab();
    await userEvent.click(within(await screen.findByTestId("floating-alert")).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
    expect(callsTo(fetchMock, "GET /messages/thread/EMP002")).toHaveLength(0);     // dismissing does not open anything
  });

  it("does not float a card for the conversation that is already open, only for the others", async () => {
    useFakeNotification("granted");
    storeSession();
    let conversations: unknown[] = [conversation(ANN, "Earlier", "2026-11-30T05:00:00Z", 0)];
    const fetchMock = mockRoutes({ "GET /messages/conversations": () => ({ body: conversations }), ...THREADS });
    renderWithProviders(<App />, "/messages");
    await firstLoadDone(fetchMock, "GET /messages/conversations");
    await userEvent.click(await screen.findByRole("button", { name: /Ann Employee/ }));
    await screen.findByRole("heading", { name: "Ann Employee" });

    conversations = [conversation(ANN, "Another one", "2026-11-30T06:00:00Z"), conversation(BOB, "Lunch?", "2026-11-30T06:01:00Z")];
    await comeBackToTheTab();
    const card = await screen.findByTestId("floating-alert");                      // Bob's has arrived, so Ann's has been looked at too
    expect(card).toHaveTextContent("New message from Bob Builder");
    expect(screen.getAllByTestId("floating-alert")).toHaveLength(1);
  });

  it("goes back to browser notifications when the tab is not the one being looked at", async () => {
    useFakeNotification("granted");
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    storeSession();
    let conversations: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /messages/conversations": () => ({ body: conversations }), ...THREADS });
    renderWithProviders(<App />, "/messages");
    await firstLoadDone(fetchMock, "GET /messages/conversations");

    conversations = [conversation(ANN, "Are you there?", "2026-11-30T06:00:00Z")];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
  });
});

describe("the prompt on the Home page", () => {
  const HOME_ROUTES = { "GET /celebrations": { body: [] }, "GET /leave/balances": { body: [] }, "GET /leave/approvals": { body: [] } };

  it("asks once, and 'Not now' makes it go away for good", async () => {
    useFakeNotification("default");
    storeSession({ role: "ceo", attendanceAccess: "none" });
    mockRoutes(HOME_ROUTES);
    const { unmount } = renderWithProviders(<App />, "/home");
    expect(await screen.findByText("Get alerts in your browser")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByText("Get alerts in your browser")).not.toBeInTheDocument();
    unmount();

    storeSession({ role: "ceo", attendanceAccess: "none" });
    mockRoutes(HOME_ROUTES);
    renderWithProviders(<App />, "/home");
    await screen.findByRole("link", { name: "Home" });
    expect(screen.queryByText("Get alerts in your browser")).not.toBeInTheDocument();
  });

  it("turns notifications on from the card and then goes away", async () => {
    useFakeNotification("default");
    storeSession({ role: "ceo", attendanceAccess: "none" });
    mockRoutes(HOME_ROUTES);
    renderWithProviders(<App />, "/home");
    await userEvent.click(await screen.findByRole("button", { name: "Enable notifications" }));
    await waitFor(() => expect(screen.queryByText("Get alerts in your browser")).not.toBeInTheDocument());
    expect(FakeNotification.permission).toBe("granted");
  });

  it("explains how to unblock when the browser says no", async () => {
    useFakeNotification("default");
    FakeNotification.answerWhenAsked = "denied";
    storeSession({ role: "ceo", attendanceAccess: "none" });
    mockRoutes(HOME_ROUTES);
    renderWithProviders(<App />, "/home");
    await userEvent.click(await screen.findByRole("button", { name: "Enable notifications" }));
    expect(await screen.findByText(/Your browser blocked notifications for this site/)).toBeInTheDocument();
  });

  it("is not shown when the browser has no notifications", async () => {
    storeSession({ role: "ceo", attendanceAccess: "none" });
    mockRoutes(HOME_ROUTES);
    renderWithProviders(<App />, "/home");
    await screen.findByRole("link", { name: "Home" });
    expect(screen.queryByText("Get alerts in your browser")).not.toBeInTheDocument();
  });
});

describe("browser notifications for requests that wait for the super admin", () => {
  const BASE_CORRECTION = { employee_id: 3, emp_id: "EMP003", full_name: "Ann Employee", dept: "IT", work_date: "2026-11-10", requested_check_in: null, requested_check_out: "2026-11-10T13:30:00+00:00", current_check_in_at: "2026-11-10T04:30:00Z", current_check_out_at: null, reason: "Forgot to check out", status: "pending", decided_at: null, decision_note: null, created_at: "2026-11-12T05:00:00Z" };

  it("tells the super admin when someone raises a leave request, but not about the ones already waiting", async () => {
    useFakeNotification("granted");
    storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
    const waiting = { id: 11, emp_id: "EMP003", full_name: "Ann Employee", leave_type: "casual", description: "Casual leave on Fri, 20 Nov 2026 (full day)", reason: "Family function", has_document: false, requested_at: "2026-11-18T05:00:00Z" };
    let approvals: unknown[] = [{ ...waiting, id: 10, description: "Old request" }];
    const fetchMock = mockRoutes({ "GET /leave/approvals": () => ({ body: approvals }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /leave/approvals");
    expect(FakeNotification.shown).toEqual([]);

    approvals = [waiting, ...approvals];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("New request from Ann Employee");
    expect(popupAt(0).options?.body).toBe("Casual leave on Fri, 20 Nov 2026 (full day)\nFamily function");

    await comeBackToTheTab(); // same list again: no second pop-up
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("tells the super admin when someone raises a work from home request, but not about the ones already waiting", async () => {
    useFakeNotification("granted");
    storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
    const waiting = { id: 11, emp_id: "EMP003", full_name: "Ann Employee", description: "Work From Home on Fri, 20 Nov 2026 (full day)", reason: "Plumber visit", requested_at: "2026-11-18T05:00:00Z" };
    let approvals: unknown[] = [{ ...waiting, id: 10, description: "Old request" }];
    const fetchMock = mockRoutes({ "GET /wfh/approvals": () => ({ body: approvals }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /wfh/approvals");
    expect(FakeNotification.shown).toEqual([]);

    approvals = [waiting, ...approvals];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("New work from home request from Ann Employee");
    expect(popupAt(0).options?.body).toBe("Work From Home on Fri, 20 Nov 2026 (full day)\nPlumber visit");

    await comeBackToTheTab(); // same list again: no second pop-up
    expect(FakeNotification.shown).toHaveLength(1);
  });

  it("tells the super admin when someone asks for a document (the super admin has no bell)", async () => {
    useFakeNotification("granted");
    storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
    let inbox: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /documents/requests/inbox": () => ({ body: inbox }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /documents/requests/inbox");

    inbox = [{ id: 7, document: { id: 9, original_filename: "handbook.pdf" }, requester: { emp_id: "EMP002", full_name: "Ann Employee" }, requested_at: "2026-11-10T00:00:00Z" }];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("Someone asked for a document");
    expect(popupAt(0).options?.body).toBe("Ann Employee asked for access to handbook.pdf");
  });

  it("tells the super admin when an attendance correction comes in", async () => {
    useFakeNotification("granted");
    storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
    let inbox: unknown[] = [];
    const fetchMock = mockRoutes({ "GET /attendance/corrections/inbox": () => ({ body: inbox }), "GET /attendance/today": { body: {} } });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /attendance/corrections/inbox");

    inbox = [{ ...BASE_CORRECTION, id: 9 }];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("Attendance correction from Ann Employee");
    expect(popupAt(0).options?.body).toContain("Forgot to check out");
  });

  it("tells the super admin when someone gives a reason for being late or leaving early, but not about the ones already there", async () => {
    useFakeNotification("granted");
    storeSession({ role: "superadmin", attendanceAccess: "superadmin" });
    const person = { emp_id: "EMP003", full_name: "Ann Employee", dept: "IT", date: "2026-11-30", weekday: "Mon", status: "present", check_in_at: "2026-11-30T06:00:00Z", check_out_at: null, worked_minutes: null, is_late: true, is_early_leave: false, check_in_reason: null, check_out_reason: null, note: null };
    let people: unknown[] = [{ ...person, emp_id: "EMP009", full_name: "Old Reason", check_in_reason: "Rain" }];
    const fetchMock = mockRoutes({ "GET /attendance/team": () => ({ body: { date: "2026-11-30", summary: {}, people } }) });
    renderWithProviders(<App />, "/change-password");
    await firstLoadDone(fetchMock, "GET /attendance/team");
    expect(FakeNotification.shown).toEqual([]);

    people = [{ ...person, check_in_reason: "Heavy traffic" }, ...people];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(1));
    expect(popupAt(0).title).toBe("Ann Employee checked in late");
    expect(popupAt(0).options?.body).toBe("Heavy traffic");

    people = [{ ...person, check_in_reason: "Heavy traffic", check_out_reason: "Doctor appointment" }, ...people.slice(1)];
    await comeBackToTheTab();
    await waitFor(() => expect(FakeNotification.shown).toHaveLength(2));
    expect(popupAt(1).title).toBe("Ann Employee left early");
    expect(popupAt(1).options?.body).toBe("Doctor appointment");

    await comeBackToTheTab(); // same list again: no third pop-up
    expect(FakeNotification.shown).toHaveLength(2);
  });

  it("does not look for requests at all for anyone else, since the server only sends them to the super admin", async () => {
    useFakeNotification("granted");
    for (const [role, attendanceAccess] of [["employee", "employee"], ["pm", "pm"], ["hr", "hr"], ["ceo", "none"]]) {
      storeSession({ role, attendanceAccess });
      const fetchMock = mockRoutes({});
      const { unmount } = renderWithProviders(<App />, "/change-password");
      await firstLoadDone(fetchMock, "GET /leave/mine");
      expect(callsTo(fetchMock, "GET /leave/approvals"), role).toHaveLength(0);
      expect(callsTo(fetchMock, "GET /wfh/approvals"), role).toHaveLength(0);
      expect(callsTo(fetchMock, "GET /attendance/corrections/inbox"), role).toHaveLength(0);
      expect(callsTo(fetchMock, "GET /attendance/team"), role).toHaveLength(0); // the team list is read in the background for the super admin only
      unmount();
    }
  });
});
