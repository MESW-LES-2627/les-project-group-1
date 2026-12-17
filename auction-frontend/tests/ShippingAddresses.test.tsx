import { describe, it, expect, beforeEach, afterEach, mock } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShippingAddresses } from "../src/components/ShippingAddresses";

const originalFetch = globalThis.fetch;

describe("ShippingAddresses Component", () => {
  const mockToken = "fake-jwt-token";

  beforeEach(() => {
    mock.restore();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
  });

  it("shows loading state and then empty message when no addresses exist", async () => {
    global.fetch = mock(async () => ({
      ok: true,
      json: async () => [],
    })) as any;

    render(<ShippingAddresses token={mockToken} />);

    expect(screen.getByText("Loading addresses…")).toBeDefined();

    await waitFor(() => { expect(screen.getByText("No shipping addresses saved yet.")).toBeDefined();});
  });

  it("renders shipping addresses when successfully fetched", async () => {
    const mockAddresses = [
      {
        id: 1,
        fullName: "Maria Silva",
        street: "Avenida Central 42",
        city: "Porto",
        state: "Porto",
        postalCode: "4000-100",
        country: "PT",
        isDefault: true,
      },
    ];

    global.fetch = mock(async () => ({
      ok: true,
      json: async () => mockAddresses,
    })) as any;

    render(<ShippingAddresses token={mockToken} />);

    await waitFor(() => {
      expect(screen.getByText("Maria Silva")).toBeDefined();
      expect(screen.getByText("Default")).toBeDefined();
      expect(screen.getByText("Avenida Central 42, Porto 4000-100")).toBeDefined();
    });
  });

  it("allows opening the new address form", async () => {
    global.fetch = mock(async () => ({
      ok: true,
      json: async () => [],
    })) as any;

    render(<ShippingAddresses token={mockToken} />);
    
    const addButton = await waitFor(() => screen.getByText("+ ADD ADDRESS"));
    addButton.click();
    await waitFor(() => {
      expect(screen.getByText("New Address")).toBeDefined();
      expect(screen.getByText("Full Name")).toBeDefined();
      expect(screen.getByText("Street Address")).toBeDefined();
    });
  });

  it("creates, edits, and deletes shipping addresses", async () => {
    const user = userEvent.setup();
    let addresses: Array<{
      id: number;
      fullName: string;
      street: string;
      city: string;
      state?: string;
      postalCode: string;
      country: string;
      isDefault: boolean;
    }> = [];
    const calls: Array<{ method: string; url: string; body?: unknown }> = [];

    globalThis.fetch = mock(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url, body });

      if (method === "POST") {
        const created = { id: 10, ...body };
        addresses = [created];
        return new Response(JSON.stringify(created), { status: 201 });
      }
      if (method === "PUT") {
        addresses = addresses.map((a) => (a.id === 10 ? { ...a, ...body } : a));
        return new Response(JSON.stringify(addresses[0]), { status: 200 });
      }
      if (method === "DELETE") {
        addresses = [];
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify(addresses), { status: 200 });
    }) as unknown as typeof fetch;

    const { container } = render(<ShippingAddresses token={mockToken} />);
    await screen.findByText("No shipping addresses saved yet.");

    await user.click(screen.getByRole("button", { name: "+ ADD ADDRESS" }));
    const inputs = container.querySelectorAll("form input");
    await user.type(inputs[0], "Joao Costa");
    await user.type(inputs[1], "Rua da Boavista 10");
    await user.type(inputs[2], "Porto");
    await user.type(inputs[4], "4050-100");
    await user.click(screen.getByLabelText("Set as default shipping address"));
    fireEvent.submit(container.querySelector("form")!);

    expect(await screen.findByText("Joao Costa")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(true);

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByText("Edit Address")).toBeInTheDocument();
    const editInputs = container.querySelectorAll("form input");
    await user.clear(editInputs[2]);
    await user.type(editInputs[2], "Braga");
    fireEvent.submit(container.querySelector("form")!);

    expect(await screen.findByText("Rua da Boavista 10, Braga 4050-100")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "PUT" && c.url.endsWith("/api/addresses/10"))).toBe(true);

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("No shipping addresses saved yet.")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE" && c.url.endsWith("/api/addresses/10"))).toBe(true);
  });

  it("shows an error alert when saving fails and closes form on cancel", async () => {
    const user = userEvent.setup();
    globalThis.fetch = mock(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ error: "invalid" }), { status: 400 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }) as unknown as typeof fetch;

    const { container } = render(<ShippingAddresses token={mockToken} />);
    await screen.findByText("No shipping addresses saved yet.");

    await user.click(screen.getByRole("button", { name: "+ ADD ADDRESS" }));
    const inputs = container.querySelectorAll("form input");
    await user.type(inputs[0], "Maria");
    await user.type(inputs[1], "Rua 1");
    await user.type(inputs[2], "Lisbon");
    await user.type(inputs[4], "1000-001");
    fireEvent.submit(container.querySelector("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save address. Please check the fields.");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("New Address")).toBeNull();
  });
});