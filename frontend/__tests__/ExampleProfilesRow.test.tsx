import { render, screen, fireEvent } from "@testing-library/react";
import ExampleProfilesRow from "../components/ExampleProfilesRow";
import { EXAMPLE_PROFILES } from "../data/exampleProfiles";

describe("ExampleProfilesRow (#550)", () => {
  it("renders all curated example profiles with accessible labels, tooltips, and a public-profile disclosure", () => {
    const onSelect = jest.fn();
    render(<ExampleProfilesRow onSelect={onSelect} />);

    expect(screen.getByRole("group", { name: /example/i })).toBeInTheDocument();
    expect(screen.getByTestId("example-profiles-disclosure")).toHaveTextContent(
      "Examples use public GitHub profiles"
    );

    for (const example of EXAMPLE_PROFILES) {
      const btn = screen.getByTestId(`example-profile-${example.username}`);
      expect(btn.tagName).toBe("BUTTON");
      expect(btn).toHaveAttribute("type", "button");
      expect(btn).toHaveAttribute("title", example.description);
      expect(btn.getAttribute("aria-label")).toContain(example.description);
      expect(btn.getAttribute("aria-label")).toContain("public");
      expect(btn).toHaveTextContent(`@${example.username}`);
    }
  });

  it("calls onSelect with the clicked username and respects keyboard focus", () => {
    const onSelect = jest.fn();
    render(<ExampleProfilesRow onSelect={onSelect} activeUsername="octocat" theme="light" />);

    const firstBtn = screen.getByTestId("example-profile-octocat");
    expect(firstBtn).toHaveAttribute("aria-pressed", "true");

    firstBtn.focus();
    expect(firstBtn).toHaveFocus();

    const vercelBtn = screen.getByTestId("example-profile-vercel");
    expect(vercelBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(vercelBtn);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith("vercel");
  });

  it("disables example buttons when analysis is already running", () => {
    const onSelect = jest.fn();
    render(<ExampleProfilesRow onSelect={onSelect} disabled />);

    const btn = screen.getByTestId("example-profile-octocat");
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("renders nothing when the example list is empty", () => {
    const { container } = render(<ExampleProfilesRow examples={[]} onSelect={jest.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});
