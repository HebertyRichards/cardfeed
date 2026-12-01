import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { messages } from "@/lib/i18n";
import { PageClient } from "./PageClient";

afterEach(cleanup);

describe("Home PageClient", () => {
  it("shows ready status for API, database and Redis", () => {
    render(
      <PageClient
        health={{
          state: "ready",
          data: { status: "ok", checks: { database: "ok", redis: "ok" } },
        }}
      />,
    );

    expect(screen.getByTestId("health-overall")).toHaveTextContent(messages.health.states.ready);
    expect(screen.getByTestId("health-database")).toHaveTextContent(
      messages.health.checkStates.ok,
    );
    expect(screen.getByTestId("health-redis")).toHaveTextContent(messages.health.checkStates.ok);
  });

  it("shows degraded status when a dependency fails", () => {
    render(
      <PageClient
        health={{
          state: "degraded",
          data: { status: "unavailable", checks: { database: "ok", redis: "fail" } },
        }}
      />,
    );

    expect(screen.getByTestId("health-overall")).toHaveTextContent(
      messages.health.states.degraded,
    );
    expect(screen.getByTestId("health-redis")).toHaveTextContent(
      messages.health.checkStates.fail,
    );
  });

  it("shows unreachable reason when API cannot be contacted", () => {
    render(<PageClient health={{ state: "unreachable", reason: "timeout" }} />);

    expect(screen.getByTestId("health-overall")).toHaveTextContent(
      messages.health.states.unreachable,
    );
    expect(screen.getByRole("status")).toHaveTextContent(messages.health.reasons.timeout);
  });
});
