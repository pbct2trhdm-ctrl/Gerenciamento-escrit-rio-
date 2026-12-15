"use client";

/** Caixa "marcar todos" que liga/desliga as caixas name="ids" do mesmo formulário. */
export function MarcarTodos({ rotulo = "Todos" }: { rotulo?: string }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-xs font-medium normal-case tracking-normal">
      <input
        type="checkbox"
        aria-label="Marcar todos"
        onChange={(e) => {
          const form = e.currentTarget.form;
          if (!form) return;
          form.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="ids"]').forEach((caixa) => {
            caixa.checked = e.currentTarget.checked;
          });
        }}
      />
      {rotulo}
    </label>
  );
}
