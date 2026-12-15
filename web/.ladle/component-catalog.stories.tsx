import { useState } from "react";
import {
  Button,
  Count,
  EmptyState,
  FilterField,
  IconButton,
  Kbd,
  KpiCard,
  PageHead,
  Panel,
  PeopleCombo,
  ProgressBar,
  SegGroup,
  Skeleton,
  StatusChip,
  Toast,
  TopActions,
  TypeChip,
} from "../src/shared/ui/ds/index.ts";
import { t } from "../src/ui/i18n/index.ts";
const KB_PEOPLE = [
  { id: "WL", name: "Wellintton Lisboa", me: true },
  { id: "AG", name: "Agente Orch", ex: true },
  { id: "MR", name: "Maria Rosa" },
];

function CatRow({ name, desc, children }: { name: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-4 border-t border-line px-4 py-4 first:border-t-0">
      <div className="min-w-0">
        <code className="text-[13px] font-semibold text-text">{name}</code>
        <div className="mt-0.5 text-[12.5px] text-faint">{desc}</div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">{children}</div>
    </div>
  );
}

export const ComponentCatalog = () => {
  const [seg, setSeg] = useState<"a" | "b" | "c">("a");
  const [who, setWho] = useState<string[]>(["WL"]);
  const [toast, setToast] = useState("");
  const [q, setQ] = useState("");
  const [st, setSt] = useState("todos");

  return (
    <div className="rounded-[18px] border border-line bg-bg p-0 text-text">
      <CatRow name="Button" desc="primary, you, neutral, ghost, destructive · 36 e 32 px">
        <Button variant="primary" icon="plus">
          Primary
        </Button>
        <Button variant="you" icon="hand">
          You
        </Button>
        <Button icon="code">Neutral</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="destructive" icon="trash">
          Destructive
        </Button>
        <Button variant="primary" size={32}>
          32 px
        </Button>
      </CatRow>
      <CatRow name="IconButton" desc="ui.ladle.component.icon.button.spec">
        <IconButton icon="bell" label="ui.default" />
        <IconButton icon="bell" label="Aberto" open />
        <IconButton icon="copy" label="32 px" size={32} />
      </CatRow>
      <CatRow name="TopActions" desc="grupo da direita da barra superior">
        <TopActions
          profile={{
            user: "w",
            name: "Wellintton Lisboa",
            email: "wl@example.com",
            login: "wl",
            host: "",
            client: "",
            since: "",
            fromGit: true,
            avatar: null,
          }}
          appTheme="dark"
          onAppTheme={() => undefined}
          onSettings={() => setToast(t("ui.settings"))}
          onProfile={() => setToast("Perfil")}
          showDoctor={false}
          notifications={<IconButton icon="bell" label="ui.notifications" />}
        />
      </CatRow>
      <CatRow
        name="SegGroup"
        desc="the one segmented/toggle: 36 px (44 px touch), radius 10, 8 px gap, transparent neutral items with raised hover, selected = violet gradient, white text"
      >
        <SegGroup<"a" | "b" | "c">
          label="Exemplo"
          value={seg}
          onChange={setSeg}
          items={[
            { k: "a", label: "ui.all.3", count: 7 },
            { k: "b", label: "ui.needs.you", count: 3, bar: "#f5a524" },
            { k: "c", label: "Com erro", count: 1, bar: "#f87171" },
          ]}
        />
      </CatRow>
      <CatRow name="FilterField" desc="busca + filtros + tokens">
        <div className="flex w-full max-w-[460px]">
          <FilterField
            value={q}
            onValue={setQ}
            placeholder={t("ui.search.or.filter")}
            label="Busca"
            onClear={() => {
              setQ("");
              setSt("todos");
            }}
            sections={[
              {
                id: "st",
                title: "Estado",
                value: st,
                onChange: setSt,
                options: [
                  { k: "todos", label: "ui.all" },
                  { k: "abertos", label: "ui.open.5" },
                ],
              },
            ]}
            tokens={st === "todos" ? [] : [{ id: "st", label: `Estado: ${st}`, onRemove: () => setSt("todos") }]}
          />
        </div>
      </CatRow>
      <CatRow name="PeopleCombo" desc="ui.demo.searchable.multi.select">
        <div className="w-full max-w-[320px]">
          <PeopleCombo id="cat" title="Dono" people={KB_PEOPLE} selected={who} onChange={setWho} />
        </div>
      </CatRow>
      <CatRow name="StatusChip · TypeChip" desc="faixa de 3 px">
        <StatusChip tone="you">Precisa de você</StatusChip>
        <StatusChip tone="bad">Com erro</StatusChip>
        <StatusChip tone="agent">Rodando</StatusChip>
        <StatusChip tone="ok">Entregue</StatusChip>
        <TypeChip type="feature" />
        <TypeChip type="bug" />
        <TypeChip type="hotfix" />
      </CatRow>
      <CatRow name="KpiCard · PageHead · Panel" desc="ui.demo.cards.and.headers">
        <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-2">
          <KpiCard label={t("ui.waiting.on.you.2")} value="2" sub="31 e 33" tone="you" icon="hand" />
          <KpiCard label="ui.agents.2" value="1" sub="card 34" tone="agent" icon="bot" />
        </div>
        <PageHead eyebrow="Sprints ›" title="Sprint 1" sub="30 nov – 14 dez" className="w-full" />
        <Panel title="Agora" icon="pulse" sub="o que os agentes fazem" className="w-full">
          <span className="text-[13px] text-muted">Conteúdo do painel</span>
        </Panel>
      </CatRow>
      <CatRow name="Toast · Kbd · Count · ProgressBar" desc="ui.demo.utilities">
        <Toast text="Sprint 2 removida" className="relative" />
        <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-raised px-2 py-1 text-xs">
          Notificações <Kbd>G N</Kbd>
        </span>
        <Count n={7} />
        <Count n={2} tone="you" />
        <ProgressBar pct={64} tone="neutral" label="Sprint" className="w-40" />
      </CatRow>
      <CatRow name="EmptyState · Skeleton" desc="vazio e carregamento">
        <EmptyState
          icon="inbox"
          title={t("ui.all.caught.up")}
          text={t("ui.no.decision.waiting.for.you")}
          className="min-w-[240px]"
        />
        <div className="grid gap-2">
          <Skeleton h={18} w={140} />
          <Skeleton h={64} r={14} />
        </div>
      </CatRow>
      <div className="p-4">
        <Toast text={toast} />
      </div>
    </div>
  );
};

export default { title: "Design system/Component catalog" };
