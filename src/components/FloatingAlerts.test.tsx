import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { FloatingAlertsProvider, useFloatingAlerts } from "./FloatingAlerts";

function Trigger({ alertKey = "a", title = "Title", body = "Body", onOpen }: { alertKey?: string; title?: string; body?: string; onOpen?: () => void }) {
  const { show } = useFloatingAlerts();
  return (
    <button type="button" onClick={() => show({ key: alertKey, title, body, onOpen })}>
      show {alertKey}
    </button>
  );
}

// Only the timers are faked, and the events are fired directly, so nothing in these tests waits on a real clock.
beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => vi.useRealTimers());

const pass = (milliseconds: number) => act(() => void vi.advanceTimersByTime(milliseconds));

describe("floating alerts", () => {
  it("shows the card and takes it away by itself after 8 seconds", () => {
    render(<FloatingAlertsProvider><Trigger /></FloatingAlertsProvider>);
    fireEvent.click(screen.getByRole("button", { name: "show a" }));
    expect(screen.getByTestId("floating-alert")).toHaveTextContent("TitleBody");
    pass(7900);
    expect(screen.getByTestId("floating-alert")).toBeInTheDocument();
    pass(200);
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
  });

  it("stays while the mouse is on it and goes 8 seconds after the mouse leaves", () => {
    render(<FloatingAlertsProvider><Trigger /></FloatingAlertsProvider>);
    fireEvent.click(screen.getByRole("button", { name: "show a" }));
    const card = screen.getByTestId("floating-alert");
    fireEvent.mouseEnter(card);
    pass(30_000);
    expect(screen.getByTestId("floating-alert")).toBeInTheDocument();
    fireEvent.mouseLeave(card);
    pass(7900);
    expect(screen.getByTestId("floating-alert")).toBeInTheDocument();
    pass(200);
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
  });

  it("closes the card and runs onOpen when it is clicked", () => {
    const onOpen = vi.fn();
    render(<FloatingAlertsProvider><Trigger onOpen={onOpen} /></FloatingAlertsProvider>);
    fireEvent.click(screen.getByRole("button", { name: "show a" }));
    fireEvent.click(screen.getByRole("button", { name: /Title/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
  });

  it("closes the card with its close button without running onOpen", () => {
    const onOpen = vi.fn();
    render(<FloatingAlertsProvider><Trigger onOpen={onOpen} /></FloatingAlertsProvider>);
    fireEvent.click(screen.getByRole("button", { name: "show a" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
  });

  it("shows one card per key (a newer one replaces it) and at most three at once", () => {
    function Many() {
      const { show } = useFloatingAlerts();
      return (
        <button
          type="button"
          onClick={() => {
            show({ key: "a", title: "A1", body: "" });
            show({ key: "a", title: "A2", body: "" });
            ["b", "c", "d"].forEach((key) => show({ key, title: key.toUpperCase(), body: "" }));
          }}
        >
          fire
        </button>
      );
    }
    render(<FloatingAlertsProvider><Many /></FloatingAlertsProvider>);
    fireEvent.click(screen.getByRole("button", { name: "fire" }));
    const shown = screen.getAllByTestId("floating-alert").map((card) => card.textContent);
    expect(shown).toHaveLength(3);
    expect(shown.join("|")).not.toContain("A1");           // replaced by A2 first, then pushed out as the oldest
    expect(shown.join("|")).not.toContain("A2");
    expect(shown.join("|")).toContain("D");
  });

  it("does nothing, and does not crash, outside a provider", () => {
    render(<Trigger />);
    fireEvent.click(screen.getByRole("button", { name: "show a" }));
    expect(screen.queryByTestId("floating-alert")).not.toBeInTheDocument();
  });
});
