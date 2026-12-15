import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import DownloadShareCardButton from "../components/DownloadShareCardButton";
import * as shareCardUtils from "../utils/shareCard";

describe("DownloadShareCardButton component", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders accessible button with descriptive aria-label and filename title", () => {
    render(
      <DownloadShareCardButton
        username="octocat"
        name="The Octocat & Co."
        skills={[
          { name: "TypeScript", percentage: 55 },
          { name: "Python", percentage: 45 },
        ]}
        matchCount={9}
        repositoriesCount={8}
        theme="light"
      />
    );

    const button = screen.getByTestId("download-card-button");
    expect(button).toHaveTextContent(/Download card/i);
    expect(button.getAttribute("aria-label")).toContain("The Octocat & Co. (@octocat)");
    expect(button.getAttribute("aria-label")).toContain("TypeScript (55%)");
    expect(button.getAttribute("aria-label")).toContain("9 matched issues");
    expect(button.getAttribute("title")).toMatch(/^Download opensourcemate-octocat-card-\d{4}-\d{2}-\d{2}\.png$/);
    expect(button.className).toContain("bg-white text-gray-800");
  });

  it("downloads PNG card on click and displays saved status", async () => {
    const spy = jest.spyOn(shareCardUtils, "downloadShareCardPng").mockResolvedValue({
      filename: "opensourcemate-octocat-card-2026-12-05.png",
      altText: "OpenSourceMate summary card for @octocat",
    });

    render(
      <DownloadShareCardButton
        username="octocat"
        skills={[{ name: "Go", percentage: 80 }]}
        activeSkillNames={["Go"]}
        matchCount={4}
        theme="dark"
      />
    );

    fireEvent.click(screen.getByTestId("download-card-button"));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          username: "octocat",
          matchCount: 4,
          theme: "dark",
          activeSkillNames: ["Go"],
        })
      );
    });

    const status = await screen.findByTestId("download-card-status");
    expect(status).toHaveTextContent("Saved opensourcemate-octocat-card-2026-12-05.png");
    expect(screen.queryByTestId("download-card-error")).not.toBeInTheDocument();
  });

  it("shows a friendly error alert instead of crashing when rendering fails", async () => {
    jest
      .spyOn(shareCardUtils, "downloadShareCardPng")
      .mockRejectedValue(new Error("Canvas failure"));

    render(<DownloadShareCardButton username="octocat" skills={[]} matchCount={0} />);

    fireEvent.click(screen.getByTestId("download-card-button"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Unable to create your PNG card in this browser/i);
    expect(screen.queryByTestId("download-card-status")).not.toBeInTheDocument();
  });
});
