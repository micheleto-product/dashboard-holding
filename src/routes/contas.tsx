import { createFileRoute } from "@tanstack/react-router";
import { AccountsManager } from "@/components/bi/accounts-manager";

export const Route = createFileRoute("/contas")({
  head: () => ({
    meta: [
      { title: "Contas e permissões · Sinal" },
      {
        name: "description",
        content:
          "Administrador e coadministrador criam contas ligadas à holding, com permissões por cargo, empresa e canal.",
      },
    ],
  }),
  component: AccountsManager,
});
