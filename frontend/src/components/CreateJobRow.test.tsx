// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CreateJobRow } from "./CreateJobRow.tsx";

/** The name in a create request's JSON body. */
function nameSent(init: RequestInit | undefined): string {
  if (typeof init?.body !== "string") throw new Error("Expected a JSON body");
  return (JSON.parse(init.body) as { name: string }).name;
}

/** Answers every create with 201 and the job, as the API does. */
const fetchMock = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
  const job = {
    id: 1,
    name: nameSent(init),
    current_status: "PENDING",
    created_at: "2026-12-13T12:00:00Z",
    updated_at: "2026-12-13T12:00:00Z",
  };
  return Promise.resolve(Response.json(job, { status: 201 }));
});

/** The names sent to the API, in order. */
const sentNames = () => fetchMock.mock.calls.map(([, init]) => nameSent(init));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

// No `globals: true`, so Testing Library can't register its own cleanup.
afterEach(() => {
  cleanup();
  fetchMock.mockClear();
  vi.unstubAllGlobals();
});

function renderOpenRow() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <CreateJobRow id="create-job" isOpen focusRequest={0} onClose={() => {}} />
    </QueryClientProvider>,
  );
  return {
    user: userEvent.setup(),
    field: screen.getByRole<HTMLInputElement>("textbox", { name: "Job name" }),
    create: screen.getByRole("button", { name: "Create" }),
  };
}

/** The field's error message, checked to be wired to the field for screen readers. */
function fieldError(field: HTMLElement): string | null {
  const alert = screen.getByRole("alert");
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(field.getAttribute("aria-describedby")).toBe(alert.id);
  return alert.textContent;
}

describe("CreateJobRow validation", () => {
  it.each([
    ["an empty", ""],
    ["a whitespace-only", "   "],
  ])("rejects %s name without sending it", async (_, name) => {
    const { user, field, create } = renderOpenRow();
    if (name) await user.type(field, name);

    await user.click(create);

    expect(fieldError(field)).toBe("Enter a job name.");
    expect(document.activeElement).toBe(field);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a name over 255 characters, counting an emoji as one, like the API", async () => {
    const { user, field } = renderOpenRow();

    await user.click(field);
    await user.paste("🙂".repeat(256));
    await user.keyboard("{Enter}");
    expect(fieldError(field)).toBe("Use 255 characters or fewer.");
    expect(fetchMock).not.toHaveBeenCalled();

    // 255 emoji are 510 UTF-16 units, and still allowed.
    await user.clear(field);
    await user.paste("🙂".repeat(255));
    await user.keyboard("{Enter}");
    await waitFor(() => expect(sentNames()).toEqual(["🙂".repeat(255)]));
  });

  it("clears the error as soon as the name changes", async () => {
    const { user, field, create } = renderOpenRow();
    await user.click(create);
    expect(fieldError(field)).toBe("Enter a job name.");

    await user.type(field, "a");

    expect(screen.queryByRole("alert")).toBeNull();
    expect(field.getAttribute("aria-invalid")).toBe("false");
    expect(field.hasAttribute("aria-describedby")).toBe(false);
  });

  it("sends the name trimmed, then empties the field for the next one", async () => {
    const { user, field } = renderOpenRow();

    await user.type(field, "  Render frames  {Enter}");

    await waitFor(() => expect(field.value).toBe(""));
    expect(sentNames()).toEqual(["Render frames"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the API's error about the name on the field, and keeps the name", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ name: ["Ensure this field has no more than 255 characters."] }, { status: 400 }),
    );
    const { user, field } = renderOpenRow();

    await user.type(field, "Too long for the server{Enter}");

    await screen.findByRole("alert");
    expect(fieldError(field)).toBe("Ensure this field has no more than 255 characters.");
    expect(field.value).toBe("Too long for the server");
  });
});
