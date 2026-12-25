// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { GET } from "@/app/api/option-study/route";
import { OptionStudy } from "@/components/option-study";
import type { OptionStudyStatus } from "@/lib/option-study/status";

const recording: OptionStudyStatus = {
  state: "recording",
  daysRecorded: 12,
  missedDays: 1,
  firstDay: "2027-01-04",
  lastDay: "2027-01-21",
  stalled: false,
  incompleteSymbols: ["TNA"],
  readyOn: "2027-07-20",
  ready: false,
};

function respondWith(status: OptionStudyStatus | null) {
  vi.spyOn(global, "fetch").mockResolvedValue({ ok: status !== null, json: async () => status } as Response);
}

describe("OptionStudy", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows days saved, the earliest answer and gaps", async () => {
    respondWith(recording);
    render(<OptionStudy locale="en" />);
    expect(await screen.findByText("12")).toBeInTheDocument();
    for (const text of ["1 day missed", "Thu, Jan 21", "July 2027", "Some prices were missing on the last day: TNA."]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it("drops the estimate once there is enough and warns when recording stopped, in Spanish", async () => {
    respondWith({ ...recording, ready: true, stalled: true });
    render(<OptionStudy locale="es" />);
    expect(await screen.findByText(/Puede que ya haya datos suficientes/)).toBeInTheDocument();
    expect(screen.getByText(/Puede que el registro se haya detenido/)).toBeInTheDocument();
    expect(screen.queryByText("Primera respuesta posible")).not.toBeInTheDocument();
  });

  it("explains a missing database and a failed request", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const response = await GET(new Request("http://localhost/api/option-study"));
    vi.unstubAllEnvs();
    respondWith(await response.json());
    const { unmount } = render(<OptionStudy locale="en" />);
    expect(await screen.findByText(/database is not connected/)).toBeInTheDocument();
    unmount();
    respondWith(null);
    render(<OptionStudy locale="en" />);
    expect(await screen.findByText(/Could not load the progress/)).toBeInTheDocument();
    respondWith(recording);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("12")).toBeInTheDocument();
  });
});
