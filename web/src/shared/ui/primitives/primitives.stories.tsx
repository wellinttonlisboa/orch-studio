import type { Story } from "@ladle/react";
import { useState } from "react";
import { t } from "../../../ui/i18n/index.ts";
import {
  Avatar,
  AvatarFallback,
  AvatarStack,
  Badge,
  Button,
  Chip,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  IconButton,
  Input,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  Segmented,
  SegmentedItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./index.ts";

const row = { display: "flex", flexWrap: "wrap" as const, gap: 12, alignItems: "center" };

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
    </svg>
  );
}

export const ButtonAttention: Story = () => <Button variant="attention">Revisar decisão</Button>;
export const ButtonPrimary: Story = () => <Button variant="primary">Novo projeto</Button>;
export const ButtonNeutral: Story = () => <Button variant="neutral">Abrir projeto</Button>;
export const ButtonGhost: Story = () => <Button variant="ghost">Cancelar</Button>;
export const ButtonDanger: Story = () => (
  <Button variant="danger">
    <TrashIcon /> Excluir
  </Button>
);
export const ButtonSizes: Story = () => (
  <div style={row}>
    <Button size="sm">Pequeno</Button>
    <Button size="md">Médio</Button>
  </div>
);
export const ButtonDisabled: Story = () => (
  <div style={row}>
    <Button variant="primary" disabled>
      Desabilitado
    </Button>
    <Button variant="attention" disabled>
      Desabilitado
    </Button>
  </div>
);

export const IconButtonClosed: Story = () => (
  <IconButton label={t("ui.settings")}>
    <GearIcon />
  </IconButton>
);
export const IconButtonOpen: Story = () => (
  <IconButton tone="open" label={t("ui.settings.open")}>
    <GearIcon />
  </IconButton>
);
export const IconButtonSizes: Story = () => (
  <div style={row}>
    <IconButton size="sm" label="Pequeno">
      <GearIcon />
    </IconButton>
    <IconButton size="md" label="ui.size.medium">
      <GearIcon />
    </IconButton>
  </div>
);

export const InputDefault: Story = () => <Input placeholder="Buscar projetos…" style={{ width: 280 }} />;
export const InputDisabled: Story = () => <Input disabled defaultValue="Campo bloqueado" style={{ width: 280 }} />;

export const SelectDefault: Story = () => (
  <Select defaultValue="all">
    <SelectTrigger style={{ width: 200 }}>
      <SelectValue placeholder="Filtrar" />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="all">Todos</SelectItem>
      <SelectItem value="you">Esperam por você</SelectItem>
      <SelectItem value="agent">Com agente</SelectItem>
    </SelectContent>
  </Select>
);

export const ChipVariants: Story = () => (
  <div style={row}>
    <Chip>feature</Chip>
    <Chip variant="you">Espera você</Chip>
    <Chip variant="ok">Em dia</Chip>
    <Chip variant="bad">Erro</Chip>
    <Chip variant="status">Agente rodando</Chip>
  </div>
);

export const BadgeVariants: Story = () => (
  <div style={row}>
    <Badge variant="you">2</Badge>
    <Badge variant="ok">✓</Badge>
    <Badge variant="bad">!</Badge>
    <Badge variant="neutral">5</Badge>
  </div>
);

export const AvatarSingle: Story = () => (
  <Avatar>
    <AvatarFallback>WL</AvatarFallback>
  </Avatar>
);

export const AvatarStackDefault: Story = () => <AvatarStack initials={["WL", "AD", "MS", "JR", "PK"]} />;

export const TooltipDefault: Story = () => (
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="neutral">Passe o mouse</Button>
      </TooltipTrigger>
      <TooltipContent>Dica curta do Orch Studio</TooltipContent>
    </Tooltip>
  </TooltipProvider>
);

export const DialogDefault: Story = () => (
  <Dialog>
    <DialogTrigger asChild>
      <Button variant="primary">Abrir diálogo</Button>
    </DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Novo card</DialogTitle>
        <DialogDescription>Os primitives usam Radix para foco e teclado.</DialogDescription>
      </DialogHeader>
      <div style={row}>
        <DialogClose asChild>
          <Button variant="ghost">Fechar</Button>
        </DialogClose>
        <Button variant="primary">Continuar</Button>
      </div>
    </DialogContent>
  </Dialog>
);

export const MenuDefault: Story = () => (
  <Menu>
    <MenuTrigger asChild>
      <Button variant="neutral">Menu</Button>
    </MenuTrigger>
    <MenuContent>
      <MenuLabel>Ações</MenuLabel>
      <MenuItem>Novo card</MenuItem>
      <MenuItem>Novo sprint</MenuItem>
      <MenuSeparator />
      <MenuItem>{t("ui.settings")}</MenuItem>
    </MenuContent>
  </Menu>
);

export const TabsDefault: Story = () => (
  <Tabs defaultValue="tab1" style={{ width: 360 }}>
    <TabsList>
      <TabsTrigger value="tab1">Resumo</TabsTrigger>
      <TabsTrigger value="tab2">Sessões</TabsTrigger>
      <TabsTrigger value="tab3">Git</TabsTrigger>
    </TabsList>
    <TabsContent value="tab1">Conteúdo do resumo.</TabsContent>
    <TabsContent value="tab2">Conteúdo de sessões.</TabsContent>
    <TabsContent value="tab3">Conteúdo de git.</TabsContent>
  </Tabs>
);

export const SegmentedDefault: Story = () => {
  const [value, setValue] = useState("list");
  return (
    <Segmented type="single" value={value} onValueChange={(v) => v && setValue(v)}>
      <SegmentedItem value="list" aria-label="ui.list">
        Lista
      </SegmentedItem>
      <SegmentedItem value="grid" aria-label="ui.grid">
        Grade
      </SegmentedItem>
    </Segmented>
  );
};
