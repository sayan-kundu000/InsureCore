import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import DocsPage from "@/app/docs/page";

describe("InsureCore UI Components", () => {
  it("renders OpenAPI & Architecture documentation view", () => {
    render(<DocsPage />);
    expect(screen.getByText(/OpenAPI Specification/i)).toBeInTheDocument();
    expect(screen.getByText(/\/api\/v1\/claims\/:id\/settle/i)).toBeInTheDocument();
  });
});
