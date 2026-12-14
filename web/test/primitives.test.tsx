/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test } from "vitest";
import {
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  IconButton,
  Input,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Segmented,
  SegmentedItem,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/shared/ui/primitives/index.ts";

afterEach(() => cleanup());

describe("Button", () => {
  test("exposes action variants (no blue on primary action)", () => {
    const { rerender } = render(<Button variant="attention">Revisar</Button>);
    expect(screen.getByRole("button", { name: "Revisar" })).toHaveClass("bg-you");

    rerender(<Button variant="primary">Novo</Button>);
    expect(screen.getByRole("button", { name: "Novo" })).toHaveClass("from-violet");

    rerender(<Button variant="danger">Apagar</Button>);
    expect(screen.getByRole("button", { name: "Apagar" })).toHaveClass("border-line-2");
  });

  test("sm and md sizes", () => {
    const { rerender } = render(<Button size="sm">Pequeno</Button>);
    expect(screen.getByRole("button")).toHaveClass("h-8");

    rerender(<Button size="md">Médio</Button>);
    expect(screen.getByRole("button")).toHaveClass("h-9");
  });
});

describe("IconButton", () => {
  test("requires aria-label", () => {
    render(
      <IconButton label="Configurações">
        <span aria-hidden>⚙</span>
      </IconButton>,
    );
    expect(screen.getByRole("button", { name: "Configurações" })).toBeInTheDocument();
  });

  test("open tone uses the violet selected gradient", () => {
    render(
      <IconButton tone="open" label="Aberto">
        <span aria-hidden>⚙</span>
      </IconButton>,
    );
    expect(screen.getByRole("button")).toHaveClass("from-[#6c57ff]", "to-[#4e61ff]", "text-white");
    expect(screen.getByRole("button")).not.toHaveClass("bg-text");
  });
});

describe("Input", () => {
  test("forces dark color-scheme", () => {
    render(<Input aria-label="Busca" />);
    expect(screen.getByRole("textbox", { name: "Busca" })).toHaveClass("color-scheme-dark");
  });
});

describe("Chip", () => {
  test("you variant keeps amber", () => {
    render(<Chip variant="you">Espera você</Chip>);
    expect(screen.getByText("Espera você")).toHaveClass("text-you-ink");
  });
});

describe("Tabs", () => {
  test("keyboard navigation between tabs", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="a">
        <TabsList aria-label="Demonstração">
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </TabsList>
        <TabsContent value="a">Painel A</TabsContent>
        <TabsContent value="b">Painel B</TabsContent>
      </Tabs>,
    );

    const tabA = screen.getByRole("tab", { name: "A" });
    const tabB = screen.getByRole("tab", { name: "B" });
    tabA.focus();
    await user.keyboard("{ArrowRight}");
    expect(tabB).toHaveFocus();
  });
});

describe("Menu", () => {
  test("opens with Enter and focuses first item", async () => {
    const user = userEvent.setup();
    render(
      <Menu>
        <MenuTrigger asChild>
          <Button variant="neutral">Abrir</Button>
        </MenuTrigger>
        <MenuContent>
          <MenuItem>Primeiro</MenuItem>
          <MenuItem>Segundo</MenuItem>
        </MenuContent>
      </Menu>,
    );

    const trigger = screen.getByRole("button", { name: "Abrir" });
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("menuitem", { name: "Primeiro" })).toBeVisible();
  });
});

describe("Dialog", () => {
  test("opens on click and exposes accessible title", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="primary">Abrir modal</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Título do modal</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Abrir modal" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Título do modal" })).toBeInTheDocument();
  });
});

describe("Segmented", () => {
  test("toggles selection on click", async () => {
    const user = userEvent.setup();
    render(
      <Segmented type="single" defaultValue="list">
        <SegmentedItem value="list">Lista</SegmentedItem>
        <SegmentedItem value="grid">Grade</SegmentedItem>
      </Segmented>,
    );

    const grid = screen.getByRole("radio", { name: "Grade" });
    await user.click(grid);
    expect(grid).toHaveAttribute("data-state", "on");
  });
});
