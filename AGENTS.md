<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Brands live in `src/lib/bi/brands.ts` and the 9 brand pages in `src/lib/bi/sections.meta.ts`; everything else (sidebar, summary, integrations, routes) derives from them, so adding a company is a config change only.
- All brand pages render through one dynamic route `/marca/$brandId/$section` driven by `SectionData` specs (`src/lib/bi/types.ts`) — keeps the 4–5 KPI / 2 chart / 1 table layout consistent.
- Demo numbers are deterministic sample data from `src/lib/bi/*.data.ts`/`holding.ts` (seeded RNG) and must stay identified as demonstration; the Growth dataset (`src/lib/bi/growth-data.ts`) also accepts validated CSV import, and the Micheleto Growth LinkedIn page shows identified real readings. Absence of data is never a fake zero, and ratios (CAC/CPL/ROAS) need numerator and denominator in the same scope.
- Global period, selected brand and theme live in `AppStateProvider` (React context in `__root`), not search params; theme defaults to dark via an inline head script.
